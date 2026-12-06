import { Pool } from "pg";
import { resolveWorkingPool } from "./cloud-store";

export interface MediaMeta {
  id: string;
  filename: string;
  mimeType: string;
  totalSize: number;
  chunkCount: number;
  chunkSize: number;
}

export const DEFAULT_MEDIA_CHUNK_SIZE = 768 * 1024; // 750 KB per chunk for fast, reliable Postgres writes

const globalForMedia = globalThis as unknown as {
  __limMediaTablesReady?: boolean;
  __limMemoryMedia?: Map<string, { meta: MediaMeta; chunks: Map<number, Buffer> }>;
  __limKnownMediaIds?: Map<string, number>;
};

if (!globalForMedia.__limMemoryMedia) {
  globalForMedia.__limMemoryMedia = new Map();
}
if (!globalForMedia.__limKnownMediaIds) {
  globalForMedia.__limKnownMediaIds = new Map();
}

async function ensureMediaTables(pool: Pool): Promise<void> {
  if (globalForMedia.__limMediaTablesReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS lim_media_meta (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      total_size INTEGER NOT NULL,
      chunk_count INTEGER NOT NULL,
      chunk_size INTEGER NOT NULL DEFAULT 1572864,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS lim_media_chunks (
      media_id TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      data BYTEA NOT NULL,
      PRIMARY KEY (media_id, chunk_index)
    );
  `);
  globalForMedia.__limMediaTablesReady = true;
}

export async function saveMediaMeta(meta: MediaMeta): Promise<boolean> {
  globalForMedia.__limMemoryMedia!.set(meta.id, {
    meta,
    chunks: globalForMedia.__limMemoryMedia!.get(meta.id)?.chunks || new Map(),
  });

  const { pool } = await resolveWorkingPool();
  if (!pool) return false;

  await ensureMediaTables(pool);
  await pool.query(
    `
    INSERT INTO lim_media_meta (id, filename, mime_type, total_size, chunk_count, chunk_size)
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (id)
    DO UPDATE SET
      filename = EXCLUDED.filename,
      mime_type = EXCLUDED.mime_type,
      total_size = EXCLUDED.total_size,
      chunk_count = EXCLUDED.chunk_count,
      chunk_size = EXCLUDED.chunk_size;
    `,
    [meta.id, meta.filename, meta.mimeType, meta.totalSize, meta.chunkCount, meta.chunkSize]
  );
  return true;
}

export async function saveMediaChunk(
  mediaId: string,
  chunkIndex: number,
  data: Buffer
): Promise<boolean> {
  const mem = globalForMedia.__limMemoryMedia!.get(mediaId);
  if (mem) {
    mem.chunks.set(chunkIndex, data);
  }

  const { pool } = await resolveWorkingPool();
  if (!pool) return false;

  await ensureMediaTables(pool);
  await pool.query(
    `
    INSERT INTO lim_media_chunks (media_id, chunk_index, data)
    VALUES ($1, $2, $3)
    ON CONFLICT (media_id, chunk_index)
    DO UPDATE SET data = EXCLUDED.data;
    `,
    [mediaId, chunkIndex, data]
  );
  return true;
}

export async function getMediaMeta(mediaId: string): Promise<MediaMeta | null> {
  const cached = globalForMedia.__limMemoryMedia!.get(mediaId);
  if (cached?.meta) {
    return cached.meta;
  }

  const { pool } = await resolveWorkingPool();
  if (pool) {
    try {
      await ensureMediaTables(pool);
      const res = await pool.query(
        `SELECT id, filename, mime_type, total_size, chunk_count, chunk_size FROM lim_media_meta WHERE id = $1 LIMIT 1`,
        [mediaId]
      );
      if (res.rows.length > 0) {
        const r = res.rows[0];
        const meta: MediaMeta = {
          id: r.id,
          filename: r.filename,
          mimeType: r.mime_type,
          totalSize: Number(r.total_size),
          chunkCount: Number(r.chunk_count),
          chunkSize: Number(r.chunk_size) || DEFAULT_MEDIA_CHUNK_SIZE,
        };
        if (globalForMedia.__limMemoryMedia!.size > 80) {
          const oldestKey = globalForMedia.__limMemoryMedia!.keys().next().value;
          if (oldestKey) globalForMedia.__limMemoryMedia!.delete(oldestKey);
        }
        globalForMedia.__limMemoryMedia!.set(mediaId, {
          meta,
          chunks: new Map(),
        });
        return meta;
      }
    } catch (err) {
      console.warn("Postgres getMediaMeta error:", (err as Error).message);
    }
  }

  return null;
}

export async function getMediaChunk(mediaId: string, chunkIndex: number): Promise<Buffer | null> {
  const cached = globalForMedia.__limMemoryMedia!.get(mediaId);
  const memChunk = cached?.chunks.get(chunkIndex);
  if (memChunk) {
    return memChunk;
  }

  const { pool } = await resolveWorkingPool();
  if (pool) {
    try {
      await ensureMediaTables(pool);
      const res = await pool.query(
        `SELECT data FROM lim_media_chunks WHERE media_id = $1 AND chunk_index = $2 LIMIT 1`,
        [mediaId, chunkIndex]
      );
      if (res.rows.length > 0 && res.rows[0].data) {
        const buf = Buffer.isBuffer(res.rows[0].data)
          ? res.rows[0].data
          : Buffer.from(res.rows[0].data);
        if (cached && buf.length <= 2 * 1024 * 1024 && cached.chunks.size < 20) {
          cached.chunks.set(chunkIndex, buf);
        }
        return buf;
      }
    } catch (err) {
      console.warn("Postgres getMediaChunk error:", (err as Error).message);
    }
  }

  return null;
}

export async function getExistingMediaIds(mediaIds: string[]): Promise<Set<string>> {
  const existing = new Set<string>();
  const uniqueIds = Array.from(new Set(mediaIds.filter(Boolean)));
  if (uniqueIds.length === 0) return existing;

  const now = Date.now();
  const missingFromMem: string[] = [];
  for (const id of uniqueIds) {
    const knownTs = globalForMedia.__limKnownMediaIds?.get(id) || 0;
    if (globalForMedia.__limMemoryMedia!.get(id)?.meta || now - knownTs < 60_000) {
      existing.add(id);
    } else {
      missingFromMem.push(id);
    }
  }

  if (missingFromMem.length === 0) return existing;

  const { pool } = await resolveWorkingPool();
  if (pool) {
    try {
      await ensureMediaTables(pool);
      const res = await pool.query<{ id: string }>(
        `SELECT id FROM lim_media_meta WHERE id = ANY($1::text[]) AND total_size > 0`,
        [missingFromMem]
      );
      for (const row of res.rows) {
        if (row.id) {
          existing.add(row.id);
          globalForMedia.__limKnownMediaIds?.set(row.id, now);
        }
      }
    } catch (err) {
      console.warn("Postgres getExistingMediaIds warning:", (err as Error).message);
    }
  }

  return existing;
}
