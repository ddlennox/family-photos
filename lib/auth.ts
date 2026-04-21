// Tiny HMAC-signed cookie session. Thirty-odd lines of actual logic.
// See DESIGN.md §5 for why we're not reaching for NextAuth.

import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "hayley_session";
const THIRTY_DAYS_SEC = 60 * 60 * 24 * 30;

function getSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    // In dev we want a loud warning, but not a crash, so the starter runs
    // immediately after `git clone`. In production this should throw.
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set to a 32+ char random value.");
    }
    return "dev-insecure-secret-please-change";
  }
  return s;
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("hex");
}

/** Build the cookie value: `<expiryUnix>.<hmac>`. */
export function buildSessionCookie(): string {
  const expiry = Math.floor(Date.now() / 1000) + THIRTY_DAYS_SEC;
  const payload = String(expiry);
  return `${payload}.${sign(payload)}`;
}

/** Returns true iff the cookie is well-formed, signed by us, and unexpired. */
export function verifySessionCookie(value: string | undefined): boolean {
  if (!value) return false;
  const [payload, mac] = value.split(".");
  if (!payload || !mac) return false;
  const expected = sign(payload);
  // Timing-safe compare of hex strings.
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  if (!timingSafeEqual(a, b)) return false;
  const expiry = Number(payload);
  if (!Number.isFinite(expiry)) return false;
  return expiry > Math.floor(Date.now() / 1000);
}

export const SESSION_MAX_AGE = THIRTY_DAYS_SEC;

export function isCorrectPassword(submitted: string): boolean {
  const expected = process.env.APP_PASSWORD ?? "";
  if (!expected) return false;
  const a = Buffer.from(submitted);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
