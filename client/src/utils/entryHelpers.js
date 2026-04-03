/** 密码列表与表单共用的纯函数（便于单测） */

/** 弹窗内条目表单注册的字段（含嵌套 noStyle 项） */
export const ENTRY_FORM_FIELD_KEYS = [
  'title',
  'account',
  'username',
  'phone',
  'password',
  'url',
  'notes',
  'login_use_account',
  'login_use_username',
  'login_use_phone',
];

/**
 * 嵌套在 Space.Compact 内的 account / username / phone 等有时不进入 getFieldsValue(true)，
 * 需用 getFieldValue 逐项覆盖后再 trimEntryFields。
 */
export function mergeFormEntryValues(form) {
  const store = form.getFieldsValue(true);
  const merged = { ...store };
  for (const k of ENTRY_FORM_FIELD_KEYS) {
    merged[k] = form.getFieldValue(k) ?? store[k];
  }
  return trimEntryFields(merged);
}

export function maskPassword(pwd) {
  if (!pwd) return '—';
  return '•'.repeat(Math.min(pwd.length, 12));
}

export function formatUpdatedAt(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('zh-CN', { hour12: false });
}

export function trimEntryFields(values) {
  const t = (s) => (s == null ? '' : String(s).trim());
  const b = (x) =>
    x === true ||
    x === 1 ||
    x === '1' ||
    x === 'true' ||
    (typeof x === 'number' && !Number.isNaN(x) && x !== 0);
  return {
    title: t(values.title),
    account: t(values.account),
    username: t(values.username),
    phone: t(values.phone),
    password: t(values.password),
    url: t(values.url),
    notes: t(values.notes),
    login_use_account: b(values.login_use_account),
    login_use_username: b(values.login_use_username),
    login_use_phone: b(values.login_use_phone),
  };
}

/** SQLite / JSON 可能为 1、true、'1'、数字非 0 等 */
export function isLoginFlag(v) {
  if (v === true || v === 1 || v === '1' || v === 'true') return true;
  if (typeof v === 'number' && !Number.isNaN(v)) return v !== 0;
  return false;
}
