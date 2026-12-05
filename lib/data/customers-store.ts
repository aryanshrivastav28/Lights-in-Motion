import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCloudValue, resolveWorkingPool, setCloudValue } from "./cloud-store";

export interface CustomerRecord {
  id: string;
  email: string;
  name: string;
  passwordHash?: string;
  authProvider: "email" | "google";
  googleId?: string;
  avatar?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
}

export interface PublicCustomerUser {
  id: string;
  email: string;
  name: string;
  authProvider: "email" | "google";
  avatar?: string;
}

export const SESSION_COOKIE_NAME = "lim_customer_session";
const CUSTOMERS_KV_KEY = "lim_customers_v1";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

const globalForCustomers = globalThis as unknown as {
  __limCustomersTableReady?: boolean;
};

function getAuthSecret(): Buffer {
  const raw =
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.STORAGE_POSTGRES_URL ||
    process.env.STORAGE_DATABASE_URL ||
    process.env.POSTGRES_URL ||
    "lim-development-session-signing-key-2026";
  return crypto.createHash("sha256").update(raw).digest();
}

function toPublicUser(record: CustomerRecord): PublicCustomerUser {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    authProvider: record.authProvider,
    avatar: record.avatar,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, "hex");
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

async function ensureCustomersTable(): Promise<boolean> {
  const { pool } = await resolveWorkingPool();
  if (!pool) return false;
  if (globalForCustomers.__limCustomersTableReady) return true;

  await pool.query(`
    CREATE TABLE IF NOT EXISTS lim_customers (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT,
      auth_provider TEXT NOT NULL DEFAULT 'email',
      google_id TEXT,
      avatar TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  globalForCustomers.__limCustomersTableReady = true;
  return true;
}

async function findCustomerByEmail(email: string): Promise<CustomerRecord | null> {
  const norm = normalizeEmail(email);
  const { pool } = await resolveWorkingPool();

  if (pool) {
    try {
      await ensureCustomersTable();
      const res = await pool.query(
        `SELECT id, email, name, password_hash, auth_provider, google_id, avatar, created_at, updated_at, last_login_at
         FROM lim_customers WHERE email = $1 LIMIT 1`,
        [norm]
      );
      if (res.rows.length > 0) {
        const r = res.rows[0];
        return {
          id: r.id,
          email: r.email,
          name: r.name,
          passwordHash: r.password_hash || undefined,
          authProvider: r.auth_provider === "google" ? "google" : "email",
          googleId: r.google_id || undefined,
          avatar: r.avatar || undefined,
          createdAt: new Date(r.created_at).toISOString(),
          updatedAt: new Date(r.updated_at).toISOString(),
          lastLoginAt: new Date(r.last_login_at).toISOString(),
        };
      }
      return null;
    } catch (err) {
      console.warn("Postgres findCustomerByEmail warning:", (err as Error).message);
    }
  }

  const kv = await getCloudValue<Record<string, CustomerRecord>>(CUSTOMERS_KV_KEY, {});
  return kv[norm] || null;
}

async function saveCustomerRecord(record: CustomerRecord): Promise<void> {
  const { pool } = await resolveWorkingPool();
  if (pool) {
    try {
      await ensureCustomersTable();
      await pool.query(
        `INSERT INTO lim_customers (id, email, name, password_hash, auth_provider, google_id, avatar, created_at, updated_at, last_login_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9::timestamptz, $10::timestamptz)
         ON CONFLICT (email)
         DO UPDATE SET
           name = EXCLUDED.name,
           password_hash = COALESCE(EXCLUDED.password_hash, lim_customers.password_hash),
           auth_provider = EXCLUDED.auth_provider,
           google_id = COALESCE(EXCLUDED.google_id, lim_customers.google_id),
           avatar = COALESCE(EXCLUDED.avatar, lim_customers.avatar),
           updated_at = EXCLUDED.updated_at,
           last_login_at = EXCLUDED.last_login_at`,
        [
          record.id,
          record.email,
          record.name,
          record.passwordHash || null,
          record.authProvider,
          record.googleId || null,
          record.avatar || null,
          record.createdAt,
          record.updatedAt,
          record.lastLoginAt,
        ]
      );
      return;
    } catch (err) {
      console.warn("Postgres saveCustomerRecord warning:", (err as Error).message);
    }
  }

  const kv = await getCloudValue<Record<string, CustomerRecord>>(CUSTOMERS_KV_KEY, {});
  kv[record.email] = record;
  await setCloudValue(CUSTOMERS_KV_KEY, kv);
}

export async function registerCustomer(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ ok: true; user: PublicCustomerUser } | { ok: false; error: string; status: number }> {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  const password = input.password;

  if (!name || name.length < 2) {
    return { ok: false, error: "Please enter your full name.", status: 400 };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Please enter a valid email address.", status: 400 };
  }
  if (!password || password.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters.", status: 400 };
  }

  const existing = await findCustomerByEmail(email);
  if (existing) {
    if (existing.authProvider === "google" && !existing.passwordHash) {
      return {
        ok: false,
        error: "An account with this email already exists via Google Sign-In. Please click 'Continue with Google' or sign in.",
        status: 409,
      };
    }
    return {
      ok: false,
      error: "An account with this email already exists. Please switch to Sign In.",
      status: 409,
    };
  }

  const now = new Date().toISOString();
  const record: CustomerRecord = {
    id: `cust_${crypto.randomUUID()}`,
    email,
    name,
    passwordHash: hashPassword(password),
    authProvider: "email",
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };

  await saveCustomerRecord(record);
  return { ok: true, user: toPublicUser(record) };
}

export async function authenticateCustomer(input: {
  email: string;
  password: string;
}): Promise<{ ok: true; user: PublicCustomerUser } | { ok: false; error: string; status: number }> {
  const email = normalizeEmail(input.email);
  const password = input.password;

  if (!email || !password) {
    return { ok: false, error: "Please enter both your email and password.", status: 400 };
  }

  const existing = await findCustomerByEmail(email);
  if (!existing) {
    return {
      ok: false,
      error: "No account found with this email. Please register first using the Register tab.",
      status: 401,
    };
  }

  if (existing.authProvider === "google" && !existing.passwordHash) {
    return {
      ok: false,
      error: "This account is linked to Google Sign-In. Click 'Continue with Google' above.",
      status: 401,
    };
  }

  if (!existing.passwordHash || !verifyPassword(password, existing.passwordHash)) {
    return { ok: false, error: "Incorrect password. Please check and try again.", status: 401 };
  }

  const updated: CustomerRecord = {
    ...existing,
    lastLoginAt: new Date().toISOString(),
  };
  await saveCustomerRecord(updated);
  return { ok: true, user: toPublicUser(updated) };
}

export async function upsertGoogleCustomer(input: {
  email: string;
  name: string;
  googleId: string;
  avatar?: string;
}): Promise<PublicCustomerUser> {
  const email = normalizeEmail(input.email);
  const existing = await findCustomerByEmail(email);
  const now = new Date().toISOString();

  const record: CustomerRecord = {
    id: existing?.id || `cust_${crypto.randomUUID()}`,
    email,
    name: input.name.trim() || existing?.name || email.split("@")[0],
    passwordHash: existing?.passwordHash,
    authProvider: "google",
    googleId: input.googleId,
    avatar: input.avatar || existing?.avatar,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    lastLoginAt: now,
  };

  await saveCustomerRecord(record);
  return toPublicUser(record);
}

interface SessionPayload {
  user: PublicCustomerUser;
  exp: number;
}

export function signSessionToken(user: PublicCustomerUser): string {
  const payload: SessionPayload = {
    user,
    exp: Date.now() + SESSION_MAX_AGE_SEC * 1000,
  };
  const dataB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getAuthSecret()).update(dataB64).digest("base64url");
  return `${dataB64}.${sig}`;
}

export function verifySessionToken(token?: string | null): PublicCustomerUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [dataB64, sigB64] = parts;
  if (!dataB64 || !sigB64) return null;

  try {
    const expectedSig = crypto.createHmac("sha256", getAuthSecret()).update(dataB64).digest("base64url");
    const sigBuf = Buffer.from(sigB64);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(dataB64, "base64url").toString("utf8")) as SessionPayload;
    if (!decoded?.user?.email || !decoded?.exp || Date.now() > decoded.exp) {
      return null;
    }
    return decoded.user;
  } catch {
    return null;
  }
}

export function getSessionUserFromRequest(request: NextRequest): PublicCustomerUser | null {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function attachSessionCookie(response: NextResponse, user: PublicCustomerUser): void {
  const token = signSessionToken(user);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}
