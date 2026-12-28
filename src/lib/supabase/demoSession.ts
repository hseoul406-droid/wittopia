/**
 * Web-Crypto HMAC token signer/verifier (Edge Middleware + Node API compatible).
 * Used ONLY as fallback when Supabase keys are not yet configured in `.env.local`.
 */

const SECRET =
  process.env.QUZIA_AUTH_SECRET || "quzia-local-dev-secret-change-in-production";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function getKey(): Promise<CryptoKey> {
  const enc = new TextEncoder().encode(SECRET);
  return crypto.subtle.importKey(
    "raw",
    enc,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signDemoTeacherToken(email: string): Promise<string> {
  const payload = JSON.stringify({
    email: email.toLowerCase(),
    role: "teacher",
    exp: Date.now() + 1000 * 60 * 60 * 12,
  });
  const encodedPayload = toBase64Url(new TextEncoder().encode(payload));
  const key = await getKey();
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(encodedPayload)
  );
  return `${encodedPayload}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyDemoTeacherToken(
  token?: string | null
): Promise<{ email: string; role: "teacher" } | null> {
  if (!token || !token.includes(".")) return null;
  try {
    const [encodedPayload, encodedSig] = token.split(".");
    if (!encodedPayload || !encodedSig) return null;
    const key = await getKey();
    const sigBytes = fromBase64Url(encodedSig);
    const sigBuf = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength
    ) as ArrayBuffer;
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBuf,
      new TextEncoder().encode(encodedPayload)
    );
    if (!valid) return null;

    const decoded = JSON.parse(
      new TextDecoder().decode(fromBase64Url(encodedPayload))
    ) as { email?: string; role?: string; exp?: number };

    if (
      decoded.role !== "teacher" ||
      !decoded.email ||
      !decoded.exp ||
      decoded.exp < Date.now()
    ) {
      return null;
    }
    return { email: decoded.email, role: "teacher" };
  } catch {
    return null;
  }
}
