import {
  scryptSync,
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "crypto";

const ALGO = "aes-256-gcm";

/**
 * Encripta un texto (ej. private key en formato JSON array) con una contraseña.
 * Resultado: "salt:iv:authTag:data" — todos en base64.
 */
export function encryptSecret(plaintext: string, password: string): string {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = scryptSync(password, salt, 32);
  const cipher = createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return [salt, iv, authTag, encrypted]
    .map((b) => b.toString("base64"))
    .join(":");
}

/**
 * Desencripta un texto encriptado con `encryptSecret`.
 * Lanza error si la contraseña es incorrecta.
 */
export function decryptSecret(encrypted: string, password: string): string {
  const parts = encrypted.split(":");
  if (parts.length !== 4) throw new Error("Formato de cifrado inválido");
  const [saltB64, ivB64, authTagB64, dataB64] = parts;
  const salt = Buffer.from(saltB64, "base64");
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(authTagB64, "base64");
  const data = Buffer.from(dataB64, "base64");
  const key = scryptSync(password, salt, 32);
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(authTag);
  return decipher.update(data).toString("utf8") + decipher.final("utf8");
}
