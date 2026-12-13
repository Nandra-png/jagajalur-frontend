import crypto from "node:crypto";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const KEY_MIN_LENGTH = 16;

function getKeyMaterial(envName: string): Buffer {
  const raw = process.env[envName];
  if (!raw || raw.length < KEY_MIN_LENGTH) {
    throw new Error(
      `${envName} wajib diisi, minimal ${KEY_MIN_LENGTH} karakter.`
    );
  }
  return crypto.createHash("sha256").update(raw).digest();
}

export function generateCode(length = 10): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function normalizeIndonesianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) return null;

  if (digits.startsWith("0")) {
    return `+62${digits.slice(1)}`;
  }
  if (digits.startsWith("62")) {
    return `+${digits}`;
  }
  if (digits.startsWith("8")) {
    return `+62${digits}`;
  }
  return null;
}

export interface EncryptedPhone {
  ciphertext: string;
  hmac: string;
}

export function encryptPhone(normalizedPhone: string): EncryptedPhone {
  const encKey = getKeyMaterial("PHONE_ENC_KEY");
  const hmacKey = getKeyMaterial("PHONE_HMAC_KEY");

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encKey, iv);
  const encrypted = Buffer.concat([
    cipher.update(normalizedPhone, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  const payload = Buffer.concat([iv, tag, encrypted]).toString("base64");

  const hmac = crypto
    .createHmac("sha256", hmacKey)
    .update(normalizedPhone)
    .digest("hex");

  return { ciphertext: payload, hmac };
}
