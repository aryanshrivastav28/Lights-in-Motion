import fs from "fs";
import path from "path";
import { Pool } from "pg";

const LOCAL_FALLBACK_PATH =
  process.env.VERCEL || process.env.NODE_ENV === "production"
    ? path.join("/tmp", "lim-kv-store.json")
    : path.join(process.cwd(), "lib", "data", "lim-kv-store.json");

const globalForStore = globalThis as unknown as {
  __limPgPool?: Pool;
  __limTableReady?: boolean;
  __limMemoryKv?: Record<string, unknown>;
  __limMemoryKvTs?: Record<string, number>;
};

if (!globalForStore.__limMemoryKv) {
  globalForStore.__limMemoryKv = {};
}
if (!globalForStore.__limMemoryKvTs) {
  globalForStore.__limMemoryKvTs = {};
}

function getPostgresUrl(): string | undefined {
  const dynamicPrefixed = Object.entries(process.env)
    .filter(
      ([k, v]) =>
        (k.endsWith("_URL") || k.includes("POSTGRES") || k.includes("DATABASE")) &&
        typeof v === "string" &&
        (v.startsWith("postgres://") || v.startsWith("postgresql://")) &&
        !v.includes("gkliawcdemqnzxvzreiz")
    )
    .sort(([a], [b]) => {
      // Prefer non-unpooled / prisma / storage URLs first
      const score = (key: string) =>
        (key.includes("UNPOOLED") ? 10 : 0) +
        (key.startsWith("STORAGE") ? -5 : 0) +
        (key.includes("PRISMA") ? -2 : 0);
      return score(a) - score(b);
    })
    .map(([, v]) => v);

  const candidates = [
    process.env.STORAGE_POSTGRES_PRISMA_URL,
    process.env.STORAGE_POSTGRES_URL,
    process.env.STORAGE_DATABASE_URL,
    process.env.STORAGE_URL,
    process.env.NEON_DATABASE_URL,
    process.env.NEON_POSTGRES_URL,
    ...dynamicPrefixed,
    process.env.POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL,
    process.env.DATABASE_URL,
    process.env.DIRECT_URL,
  ];
  return candidates.find(
    (url) =>
      typeof url === "string" &&
      url.trim().length > 0 &&
      !url.includes("placeholder") &&
      !url.includes("gkliawcdemqnzxvzreiz") &&
      (url.startsWith("postgres://") || url.startsWith("postgresql://"))
  );
}

function getKvRestConfig(): { url: string; token: string } | null {
  const url =
    process.env.STORAGE_KV_REST_API_URL ||
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.STORAGE_KV_REST_API_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token && !url.includes("placeholder")) {
    return { url: url.replace(/\/$/, ""), token };
  }
  return null;
}

export function getPool(): Pool | null {
  const conn = getPostgresUrl();
  if (!conn) return null;

  if (!globalForStore.__limPgPool) {
    globalForStore.__limPgPool = new Pool({
      connectionString: conn,
      ssl: conn.includes("localhost") || conn.includes("127.0.0.1") ? false : { rejectUnauthorized: false },
      max: 15,
      connectionTimeoutMillis: 4500,
      idleTimeoutMillis: 20000,
    });
  }
  return globalForStore.__limPgPool;
}

async function ensurePgTable(pool: Pool): Promise<void> {
  if (globalForStore.__limTableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS lim_kv_store (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  globalForStore.__limTableReady = true;
}

function readLocalFallbackFile(): Record<string, unknown> {
  try {
    if (fs.existsSync(LOCAL_FALLBACK_PATH)) {
      const raw = fs.readFileSync(LOCAL_FALLBACK_PATH, "utf-8");
      const parsed = JSON.parse(raw || "{}");
      if (parsed && typeof parsed === "object") {
        globalForStore.__limMemoryKv = {
          ...parsed,
          ...(globalForStore.__limMemoryKv || {}),
        };
      }
    }
  } catch {
    // ignore corrupted local cache
  }
  return globalForStore.__limMemoryKv || {};
}

function writeLocalFallbackFile(key: string, value: unknown): void {
  const store = readLocalFallbackFile();
  store[key] = value;
  globalForStore.__limMemoryKv = store;
  try {
    const dir = path.dirname(LOCAL_FALLBACK_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(LOCAL_FALLBACK_PATH, JSON.stringify(store), "utf-8");
  } catch {
    // ephemeral fs fallback is non-fatal
  }
}

export async function getCloudValue<T>(key: string, fallbackValue: T): Promise<T> {
  const now = Date.now();
  const cachedTs = globalForStore.__limMemoryKvTs?.[key] || 0;
  if (globalForStore.__limMemoryKv?.[key] !== undefined && now - cachedTs < 5000) {
    return globalForStore.__limMemoryKv[key] as T;
  }

  // 1. Try Upstash / Vercel KV REST API if configured
  const kvRest = getKvRestConfig();
  if (kvRest) {
    try {
      const res = await fetch(`${kvRest.url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${kvRest.token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.result !== undefined && json.result !== null) {
          const parsed = typeof json.result === "string" ? JSON.parse(json.result) : json.result;
          globalForStore.__limMemoryKv![key] = parsed;
          globalForStore.__limMemoryKvTs![key] = now;
          return parsed as T;
        }
      }
    } catch (err) {
      console.warn("KV REST read warning:", (err as Error).message);
    }
  }

  // 2. Try PostgreSQL (Neon / Supabase / Vercel Postgres)
  const pool = getPool();
  if (pool) {
    try {
      await ensurePgTable(pool);
      const result = await pool.query("SELECT value FROM lim_kv_store WHERE key = $1 LIMIT 1", [key]);
      if (result.rows.length > 0 && result.rows[0].value !== undefined) {
        const val = result.rows[0].value as T;
        globalForStore.__limMemoryKv![key] = val;
        globalForStore.__limMemoryKvTs![key] = now;
        return val;
      }
    } catch (err) {
      console.warn("Postgres read fallback:", (err as Error).message);
    }
  }

  // 3. Fallback to memory + local file
  const localStore = readLocalFallbackFile();
  if (localStore[key] !== undefined) {
    return localStore[key] as T;
  }

  return fallbackValue;
}

export async function setCloudValue<T>(
  key: string,
  value: T
): Promise<{ persistedToCloud: boolean; provider: string; error?: string }> {
  writeLocalFallbackFile(key, value);
  if (globalForStore.__limMemoryKvTs) {
    globalForStore.__limMemoryKvTs[key] = Date.now();
  }

  // 1. Try Upstash / Vercel KV REST API
  const kvRest = getKvRestConfig();
  if (kvRest) {
    try {
      const res = await fetch(`${kvRest.url}/set/${encodeURIComponent(key)}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${kvRest.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(JSON.stringify(value)),
      });
      if (res.ok) {
        return { persistedToCloud: true, provider: "vercel-kv-rest" };
      }
    } catch (err) {
      console.warn("KV REST write warning:", (err as Error).message);
    }
  }

  // 2. Try PostgreSQL
  const pool = getPool();
  if (pool) {
    try {
      await ensurePgTable(pool);
      await pool.query(
        `
        INSERT INTO lim_kv_store (key, value, updated_at)
        VALUES ($1, $2::jsonb, NOW())
        ON CONFLICT (key)
        DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();
      `,
        [key, JSON.stringify(value)]
      );
      return { persistedToCloud: true, provider: "postgresql" };
    } catch (err) {
      return {
        persistedToCloud: false,
        provider: "local-ephemeral",
        error: (err as Error).message,
      };
    }
  }

  return {
    persistedToCloud: false,
    provider: "local-ephemeral",
    error: "No active cloud database (DATABASE_URL / KV_REST_API_URL) connected.",
  };
}

export async function checkCloudStatus(): Promise<{
  databaseConnected: boolean;
  databaseProvider: string;
  databaseError?: string;
  mediaStorageConfigured: boolean;
  mediaProvider: string;
}> {
  let databaseConnected = false;
  let databaseProvider = "none";
  let databaseError: string | undefined;

  const kvRest = getKvRestConfig();
  if (kvRest) {
    try {
      const res = await fetch(`${kvRest.url}/ping`, {
        headers: { Authorization: `Bearer ${kvRest.token}` },
        cache: "no-store",
      });
      if (res.ok) {
        databaseConnected = true;
        databaseProvider = "vercel-kv";
      }
    } catch (err) {
      databaseError = (err as Error).message;
    }
  }

  if (!databaseConnected) {
    const pool = getPool();
    if (pool) {
      try {
        await ensurePgTable(pool);
        await pool.query("SELECT 1");
        databaseConnected = true;
        databaseProvider = "postgresql";
      } catch (err) {
        databaseError = (err as Error).message;
        databaseProvider = "postgresql-unreachable";
      }
    } else if (!databaseError) {
      databaseError = "DATABASE_URL / POSTGRES_URL not configured";
    }
  }

  const hasCloudinary =
    Boolean(process.env.CLOUDINARY_CLOUD_NAME && !process.env.CLOUDINARY_CLOUD_NAME.includes("placeholder")) &&
    Boolean(process.env.CLOUDINARY_API_KEY && !process.env.CLOUDINARY_API_KEY.includes("placeholder")) &&
    Boolean(process.env.CLOUDINARY_API_SECRET && !process.env.CLOUDINARY_API_SECRET.includes("placeholder"));

  const blobTokenEntry = Object.entries(process.env).find(
    ([k, v]) =>
      (k === "BLOB_READ_WRITE_TOKEN" || k.endsWith("_BLOB_READ_WRITE_TOKEN")) &&
      typeof v === "string" &&
      v.trim().length > 0 &&
      !v.includes("placeholder")
  );
  const hasBlob = Boolean(blobTokenEntry);

  const mediaStorageConfigured = hasCloudinary || hasBlob || databaseConnected;
  const mediaProvider = hasBlob
    ? "vercel-blob"
    : hasCloudinary
      ? "cloudinary"
      : databaseConnected
        ? "postgresql-stream"
        : "inline-data";

  return {
    databaseConnected,
    databaseProvider,
    databaseError,
    mediaStorageConfigured,
    mediaProvider,
  };
}
