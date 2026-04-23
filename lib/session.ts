// Session cookie verification.
//
// Used by both middleware (edge runtime) and /api/upload (node runtime),
// hence the Web Crypto HMAC — works in both without Node-only imports.
//
// Cookie format: `<expiry-seconds>.<hex-hmac>` signed with SESSION_SECRET.

export const SESSION_COOKIE = "hayley_session";

async function hmac(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload)
  );
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function secret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : "dev-insecure-secret-please-change";
}

/** Pull the session cookie value from a bare Web Request. Used by route
 *  handlers that middleware skips (e.g. /api/upload*) so they can
 *  authenticate without pulling in NextRequest. */
export function readSessionCookieFromRequest(req: Request): string | undefined {
  const header = req.headers.get("cookie") ?? "";
  for (const chunk of header.split(";")) {
    const [name, ...rest] = chunk.trim().split("=");
    if (name === SESSION_COOKIE) return rest.join("=");
  }
  return undefined;
}

/** Returns true iff the cookie value is a valid, unexpired session. */
export async function verifySession(
  value: string | undefined
): Promise<boolean> {
  if (!value) return false;
  const [payload, mac] = value.split(".");
  if (!payload || !mac) return false;
  const expected = await hmac(secret(), payload);
  if (expected !== mac) return false;
  const expiry = Number(payload);
  return Number.isFinite(expiry) && expiry > Math.floor(Date.now() / 1000);
}
