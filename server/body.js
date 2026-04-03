/** 请求体字段规范化（单测与路由共用） */

export function trimStr(s) {
  if (s == null || s === undefined) return '';
  return String(s).trim();
}

export function bool01(v) {
  return v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
}

/** POST/PUT /api/passwords 的请求体 */
export function normalizePasswordBody(body) {
  return {
    title: trimStr(body?.title),
    account: trimStr(body?.account),
    username: trimStr(body?.username),
    phone: trimStr(body?.phone),
    login_use_account: bool01(body?.login_use_account),
    login_use_username: bool01(body?.login_use_username),
    login_use_phone: bool01(body?.login_use_phone),
    password: trimStr(body?.password),
    url: trimStr(body?.url),
    notes: trimStr(body?.notes),
  };
}
