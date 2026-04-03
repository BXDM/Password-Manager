const BASE = '/api';
const TOKEN_KEY = 'vault_token';

export function getVaultToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setVaultToken(token) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

function authHeaders(includeJson = false) {
  const h = {};
  if (includeJson) h['Content-Type'] = 'application/json';
  const token = getVaultToken();
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

async function handle(res) {
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `请求失败: ${res.status}`);
    err.code = data.code;
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchVaultStatus() {
  const res = await fetch(`${BASE}/vault/status`);
  return handle(res);
}

export async function vaultSetup(masterPassword) {
  const res = await fetch(`${BASE}/vault/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ masterPassword }),
  });
  const data = await handle(res);
  if (data?.token) setVaultToken(data.token);
  return data;
}

export async function vaultUnlock(masterPassword) {
  const res = await fetch(`${BASE}/vault/unlock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ masterPassword }),
  });
  const data = await handle(res);
  if (data?.token) setVaultToken(data.token);
  return data;
}

export async function vaultLock() {
  const res = await fetch(`${BASE}/vault/lock`, {
    method: 'POST',
    headers: authHeaders(true),
  });
  setVaultToken(null);
  if (!res.ok && res.status !== 204) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `请求失败: ${res.status}`);
  }
}

export async function fetchPasswords() {
  const res = await fetch(`${BASE}/passwords`, { headers: authHeaders() });
  return handle(res);
}

export async function fetchPassword(id) {
  const res = await fetch(`${BASE}/passwords/${id}`, { headers: authHeaders() });
  return handle(res);
}

export async function createPassword(body) {
  const res = await fetch(`${BASE}/passwords`, {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(body),
  });
  return handle(res);
}

export async function updatePassword(id, body) {
  const res = await fetch(`${BASE}/passwords/${id}`, {
    method: 'PUT',
    headers: authHeaders(true),
    body: JSON.stringify(body),
  });
  return handle(res);
}

export async function deletePassword(id) {
  const res = await fetch(`${BASE}/passwords/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  return handle(res);
}
