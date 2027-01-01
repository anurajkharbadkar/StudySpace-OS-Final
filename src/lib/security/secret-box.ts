import crypto from "node:crypto";

const PREFIX = "enc:v1:";

function getSecretEncryptionKey(): Buffer {
  const raw =
    process.env.SECRET_ENCRYPTION_KEY ||
    process.env.SESSION_SECRET ||
    process.env.AUTH_SESSION_SECRET ||
    process.env.QR_TOKEN_SECRET ||
    "";
  if (!raw.trim()) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "SECRET_ENCRYPTION_KEY or SESSION_SECRET must be set in production to protect stored credentials."
      );
    }
    return crypto
      .createHash("sha256")
      .update("studyspace-dev-secret-box-key")
      .digest();
  }
  return crypto.createHash("sha256").update(raw).digest();
}

/**
 * Encrypts sensitive tenant credentials (such as payment gateway secrets) using
 * authenticated AES-256-GCM before storage.
 */
export function encryptSecret(plaintext: string): string {
  const value = plaintext.trim();
  if (!value) return "";
  const key = getSecretEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64url")}.${tag.toString("base64url")}.${ciphertext.toString("base64url")}`;
}

/**
 * Decrypts credentials stored by `encryptSecret`, while gracefully supporting
 * legacy plain Base64 values until they are rotated.
 */
export function decryptSecret(stored?: string | null): string {
  if (!stored || !stored.trim()) return "";
  const trimmed = stored.trim();
  if (!trimmed.startsWith(PREFIX)) {
    try {
      return Buffer.from(trimmed, "base64").toString("utf8");
    } catch {
      return "";
    }
  }

  const parts = trimmed.slice(PREFIX.length).split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted secret payload.");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const ciphertext = Buffer.from(dataB64, "base64url");

  const decipher = crypto.createDecipheriv("aes-256-gcm", getSecretEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
