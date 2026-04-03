import crypto from 'crypto';

export const PBKDF2_ITERATIONS = 310_000;
export const SALT_LENGTH = 32;
const ALGO = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const PREFIX = 'v1:';

const VERIFIER_PLAINTEXT = 'VAULT_AUTH_OK';

export function randomSalt() {
  return crypto.randomBytes(SALT_LENGTH);
}

export function deriveKey(masterPassword, salt) {
  return crypto.pbkdf2Sync(masterPassword, salt, PBKDF2_ITERATIONS, 32, 'sha256');
}

export function encryptSecret(plaintext, key) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const combined = Buffer.concat([iv, tag, enc]);
  return PREFIX + combined.toString('base64');
}

export function decryptSecret(ciphertextWithPrefix, key) {
  if (!ciphertextWithPrefix.startsWith(PREFIX)) {
    throw new Error('Invalid ciphertext format');
  }
  const raw = Buffer.from(ciphertextWithPrefix.slice(PREFIX.length), 'base64');
  const iv = raw.slice(0, IV_LENGTH);
  const tag = raw.slice(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const data = raw.slice(IV_LENGTH + TAG_LENGTH);
  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export function createVerifier(key) {
  return encryptSecret(VERIFIER_PLAINTEXT, key);
}

export function verifyVerifier(verifierCipher, key) {
  try {
    return decryptSecret(verifierCipher, key) === VERIFIER_PLAINTEXT;
  } catch {
    return false;
  }
}

export function decryptPasswordField(stored, key) {
  if (!stored) return '';
  if (!stored.startsWith(PREFIX)) return stored;
  try {
    return decryptSecret(stored, key);
  } catch {
    return '[解密失败]';
  }
}

export function encryptPasswordField(plaintext, key) {
  return encryptSecret(plaintext, key);
}
