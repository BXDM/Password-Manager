import crypto from 'crypto';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

/** @type {Map<string, { key: Buffer, expires: number }>} */
const sessions = new Map();

export function createSession(key) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { key, expires: Date.now() + SESSION_TTL_MS });
  return token;
}

export function getSessionKey(token) {
  if (!token) return null;
  const s = sessions.get(token);
  if (!s) return null;
  if (Date.now() > s.expires) {
    sessions.delete(token);
    return null;
  }
  return s.key;
}

export function revokeSession(token) {
  if (token) sessions.delete(token);
}

export function revokeAllSessions() {
  sessions.clear();
}
