import fs from "fs";
import path from "path";
import { Pool } from "pg";

const LOCAL_FALLBACK_PATH =
  process.env.VERCEL || process.env.NODE_ENV === "production"
    ? path.join("/tmp", "lim-kv-store.json")
    : path.join(process.cwd(), "lib", "data", "lim-kv-store.json");

interface PgCandidate {
  key: string;
  host: string;
  url: string;
}

export interface CheckedPgTarget {
  envKey: string;
  host: string;
  ok: boolean;
  error?: string;
}

const globalForStore = globalThis as unknown as {
  __limPgPool?: Pool;
  __limPgPoolUrl?: string;
  __limPgEnvKey?: string;
  __limPgHost?: string;
  __limPgHealthyUntil?: number;
  __limResolvePoolPromise?: Promise<{
    pool: Pool | null;
    envKey?: string;
    host?: string;
    lastError?: string;
    checkedTargets: CheckedPgTarget[];
  }> | null;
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

function normalizePgUrl(rawUrl: string): string {
  let cleaned = rawUrl.trim().replace(/^["'`\s]+|["'`\s]+$/g, "");
  if (!cleaned.includes("localhost") && !cleaned.includes("127.0.0.1")) {
    // Avoid pg-connection-string sslmode=require overriding ssl: { rejectUnauthorized: false }
    cleaned = cleaned.replace(/([?&])sslmode=[^&]+&?/gi, "$1").replace(/[?&]$/, "");
  }

  try {
    const parsed = new URL(cleaned);
    if (
      parsed.password &&
      parsed.password.startsWith("[") &&
      parsed.password.endsWith("]") &&
      parsed.password.toUpperCase() !== "[YOUR-PASSWORD]"
    ) {
      parsed.password = parsed.password.slice(1, -1);
      return parsed.toString();
    }
    return cleaned;
  } catch {
    const m = cleaned.match(
      /^(postgres(?:ql)?:\/\/)([^:@\s]+):(.+)@([a-zA-Z0-9.-]+(?::\d+)?)(\/.*)?$/
    );
    if (!m) return cleaned;
    const [, scheme, user, pass, hostPort, rest = "/postgres"] = m;
    const cleanPass =
      pass.startsWith("[") && pass.endsWith("]") && pass.toUpperCase() !== "[YOUR-PASSWORD]"
        ? pass.slice(1, -1)
        : pass;
    return `${scheme}${user}:${encodeURIComponent(cleanPass)}@${hostPort}${rest}`;
  }
}

function extractSafeHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname || "unknown-host";
  } catch {
    return "unknown-host";
  }
}

function collectPostgresCandidates(): PgCandidate[] {
  const priorityOrder = [
    "DATABASE_URL",
    "NEON_DATABASE_URL",
    "NEON_POSTGRES_URL",
    "POSTGRES_URL",
    "POSTGRES_PRISMA_URL",
    "STORAGE_POSTGRES_URL",
    "STORAGE_POSTGRES_PRISMA_URL",
    "STORAGE_DATABASE_URL",
    "STORAGE_URL",
    "DIRECT_URL",
  ];

  const entries: Array<[string, string | undefined]> = priorityOrder.map((k) => [k, process.env[k]]);

  const dynamicEntries = Object.entries(process.env)
    .filter(
      ([k, v]) =>
        !priorityOrder.includes(k) &&
        (k.endsWith("_URL") || k.includes("POSTGRES") || k.includes("DATABASE")) &&
        typeof v === "string"
    )
    .sort(([a], [b]) => {
      const score = (key: string) =>
        (key.includes("UNPOOLED") ? 10 : 0) +
        (key.startsWith("STORAGE") ? 2 : 0) +
        (key.includes("PRISMA") ? -1 : 0);
      return score(a) - score(b);
    });

  entries.push(...dynamicEntries);

  const seenNormalized = new Set<string>();
  const out: PgCandidate[] = [];

  for (const [key, raw] of entries) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim().replace(/^["'`\s]+|["'`\s]+$/g, "");
    if (
      !trimmed ||
      trimmed.includes("placeholder") ||
      trimmed.includes("gkliawcdemqnzxvzreiz") ||
      (!trimmed.startsWith("postgres://") && !trimmed.startsWith("postgresql://"))
    ) {
      continue;
    }
    const normalized = normalizePgUrl(trimmed);
    const host = extractSafeHost(normalized);

    // For Supabase Supavisor, prefer transaction pooler (:6543, 200+ clients) before session mode (:5432, max 15 clients)
    if (host.includes("pooler.supabase.com") && normalized.includes(`${host}:5432`)) {
      const txUrl = normalized.replace(`${host}:5432`, `${host}:6543`);
      if (!seenNormalized.has(txUrl)) {
        seenNormalized.add(txUrl);
        out.push({
          key: `${key} (tx:6543)`,
          host: `${host}:6543`,
          url: txUrl,
        });
      }
    }

    if (seenNormalized.has(normalized)) continue;
    seenNormalized.add(normalized);
    out.push({
      key,
      host,
      url: normalized,
    });
  }

  return out;
}

function createPoolForUrl(conn: string): Pool {
  const isLocal = conn.includes("localhost") || conn.includes("127.0.0.1");
  return new Pool({
    connectionString: conn,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 2,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 5000,
    allowExitOnIdle: true,
  });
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
  if (globalForStore.__limPgPool) {
    return globalForStore.__limPgPool;
  }
  const candidates = collectPostgresCandidates();
  if (candidates.length === 0) return null;

  const first = candidates[0];
  globalForStore.__limPgPool = createPoolForUrl(first.url);
  globalForStore.__limPgPoolUrl = first.url;
  globalForStore.__limPgEnvKey = first.key;
  globalForStore.__limPgHost = first.host;
  return globalForStore.__limPgPool;
}

export async function resolveWorkingPool(forceVerify = false): Promise<{
  pool: Pool | null;
  envKey?: string;
  host?: string;
  lastError?: string;
  checkedTargets: CheckedPgTarget[];
}> {
  const now = Date.now();
  if (
    !forceVerify &&
    globalForStore.__limPgPool &&
    globalForStore.__limPgHealthyUntil &&
    now < globalForStore.__limPgHealthyUntil
  ) {
    return {
      pool: globalForStore.__limPgPool,
      envKey: globalForStore.__limPgEnvKey,
      host: globalForStore.__limPgHost,
      checkedTargets: [],
    };
  }

  if (!forceVerify && globalForStore.__limResolvePoolPromise) {
    return globalForStore.__limResolvePoolPromise;
  }

  const runResolve = async () => {
    const candidates = collectPostgresCandidates();
    if (candidates.length === 0) {
      return {
        pool: null,
        lastError: "DATABASE_URL / POSTGRES_URL not configured",
        checkedTargets: [],
      };
    }

    const checkedTargets: CheckedPgTarget[] = [];
    let lastError: string | undefined;

    for (const cand of candidates) {
      const reuseCurrent = globalForStore.__limPgPoolUrl === cand.url && globalForStore.__limPgPool;
      const testPool = reuseCurrent ? globalForStore.__limPgPool! : createPoolForUrl(cand.url);
      try {
        await testPool.query("SELECT 1");
        if (globalForStore.__limPgPool && globalForStore.__limPgPool !== testPool) {
          globalForStore.__limPgPool.end().catch(() => {});
        }
        if (globalForStore.__limPgPoolUrl !== cand.url) {
          globalForStore.__limTableReady = false;
        }
        globalForStore.__limPgPool = testPool;
        globalForStore.__limPgPoolUrl = cand.url;
        globalForStore.__limPgEnvKey = cand.key;
        globalForStore.__limPgHost = cand.host;
        globalForStore.__limPgHealthyUntil = Date.now() + 30000;
        checkedTargets.push({ envKey: cand.key, host: cand.host, ok: true });
        return {
          pool: testPool,
          envKey: cand.key,
          host: cand.host,
          checkedTargets,
        };
      } catch (err) {
        const msg = (err as Error).message || "Connection failed";
        if (!lastError) {
          lastError = msg;
        }
        checkedTargets.push({ envKey: cand.key, host: cand.host, ok: false, error: msg });
        if (!reuseCurrent) {
          testPool.end().catch(() => {});
        } else {
          globalForStore.__limPgHealthyUntil = 0;
        }
      }
    }

    return {
      pool: null,
      envKey: checkedTargets[0]?.envKey,
      host: checkedTargets[0]?.host,
      lastError,
      checkedTargets,
    };
  };

  const pending = runResolve().finally(() => {
    if (globalForStore.__limResolvePoolPromise === pending) {
      globalForStore.__limResolvePoolPromise = null;
    }
  });
  globalForStore.__limResolvePoolPromise = pending;
  return pending;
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
  if (globalForStore.__limMemoryKv?.[key] !== undefined && now - cachedTs < 30000) {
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

  // 2. Try PostgreSQL (with automatic multi-URL failover)
  const { pool } = await resolveWorkingPool();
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
      globalForStore.__limPgHealthyUntil = 0;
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

  // 2. Try PostgreSQL (with automatic multi-URL failover)
  const { pool, lastError } = await resolveWorkingPool();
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
      globalForStore.__limPgHealthyUntil = 0;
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
    error: lastError || "No active cloud database (DATABASE_URL / KV_REST_API_URL) connected.",
  };
}

export async function checkCloudStatus(): Promise<{
  databaseConnected: boolean;
  databaseProvider: string;
  databaseError?: string;
  activeEnvKey?: string;
  activeDbHost?: string;
  checkedTargets?: CheckedPgTarget[];
  mediaStorageConfigured: boolean;
  mediaProvider: string;
}> {
  let databaseConnected = false;
  let databaseProvider = "none";
  let databaseError: string | undefined;
  let activeEnvKey: string | undefined;
  let activeDbHost: string | undefined;
  let checkedTargets: CheckedPgTarget[] | undefined;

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
        activeEnvKey = "KV_REST_API_URL";
        activeDbHost = extractSafeHost(kvRest.url);
      }
    } catch (err) {
      databaseError = (err as Error).message;
    }
  }

  if (!databaseConnected) {
    const resolved = await resolveWorkingPool(true);
    checkedTargets = resolved.checkedTargets;
    activeEnvKey = resolved.envKey;
    activeDbHost = resolved.host;
    if (resolved.pool) {
      try {
        await ensurePgTable(resolved.pool);
        databaseConnected = true;
        databaseProvider = "postgresql";
      } catch (err) {
        databaseError = (err as Error).message;
        databaseProvider = "postgresql-unreachable";
      }
    } else {
      databaseProvider = checkedTargets.length > 0 ? "postgresql-unreachable" : "none";
      if (!databaseError) {
        databaseError = resolved.lastError || "DATABASE_URL / POSTGRES_URL not configured";
      }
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

  const hasSupabaseStorage = Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 20 &&
      !process.env.SUPABASE_SERVICE_ROLE_KEY.includes("placeholder")
  );

  const mediaStorageConfigured = hasSupabaseStorage || hasCloudinary || hasBlob || databaseConnected;
  const mediaProvider = hasSupabaseStorage
    ? "supabase-storage"
    : hasBlob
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
    activeEnvKey,
    activeDbHost,
    checkedTargets,
    mediaStorageConfigured,
    mediaProvider,
  };
}
