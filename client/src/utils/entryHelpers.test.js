import { describe, expect, it } from 'vitest';
import {
  formatUpdatedAt,
  isLoginFlag,
  maskPassword,
  mergeFormEntryValues,
  trimEntryFields,
} from './entryHelpers.js';

describe('maskPassword', () => {
  it('空值显示占位', () => {
    expect(maskPassword('')).toBe('—');
    expect(maskPassword(null)).toBe('—');
    expect(maskPassword(undefined)).toBe('—');
  });

  it('长度不超过 12 时点数与密码长度一致', () => {
    expect(maskPassword('ab')).toBe('••');
    expect(maskPassword('x'.repeat(12))).toBe('•'.repeat(12));
  });

  it('长密码只显示 12 个点', () => {
    expect(maskPassword('x'.repeat(100))).toBe('•'.repeat(12));
  });
});

describe('formatUpdatedAt', () => {
  it('空值返回占位', () => {
    expect(formatUpdatedAt('')).toBe('—');
    expect(formatUpdatedAt(null)).toBe('—');
    expect(formatUpdatedAt(undefined)).toBe('—');
  });

  it('非法日期返回原字符串', () => {
    expect(formatUpdatedAt('not-a-date')).toBe('not-a-date');
  });

  it('合法 ISO 字符串可解析为本地化时间', () => {
    const s = formatUpdatedAt('2024-01-15T08:30:00.000Z');
    expect(s).not.toBe('—');
    expect(s.length).toBeGreaterThan(4);
  });
});

describe('isLoginFlag', () => {
  it('真值', () => {
    expect(isLoginFlag(true)).toBe(true);
    expect(isLoginFlag(1)).toBe(true);
    expect(isLoginFlag('1')).toBe(true);
    expect(isLoginFlag('true')).toBe(true);
    expect(isLoginFlag(2)).toBe(true);
  });

  it('假值', () => {
    expect(isLoginFlag(false)).toBe(false);
    expect(isLoginFlag(0)).toBe(false);
    expect(isLoginFlag(undefined)).toBe(false);
    expect(isLoginFlag(null)).toBe(false);
    expect(isLoginFlag('0')).toBe(false);
    expect(isLoginFlag('')).toBe(false);
  });
});

describe('mergeFormEntryValues', () => {
  it('getFieldsValue 未含 account 时以 getFieldValue 为准（嵌套 Form.Item 场景）', () => {
    const form = {
      getFieldsValue: () => ({
        title: '站点',
        password: 'pw',
        account: undefined,
        username: undefined,
        phone: undefined,
      }),
      getFieldValue: (k) => {
        if (k === 'account') return 'user@example.com';
        if (k === 'username') return 'nick';
        if (k === 'phone') return '';
        return undefined;
      },
    };
    const out = mergeFormEntryValues(form);
    expect(out.account).toBe('user@example.com');
    expect(out.username).toBe('nick');
    expect(out.phone).toBe('');
    expect(out.title).toBe('站点');
    expect(out.password).toBe('pw');
  });

  it('空字符串帐号仍提交为空串', () => {
    const form = {
      getFieldsValue: () => ({ title: 't', password: 'p', account: 'old' }),
      getFieldValue: (k) => (k === 'account' ? '' : undefined),
    };
    expect(mergeFormEntryValues(form).account).toBe('');
  });
});

describe('trimEntryFields', () => {
  it('裁剪字符串字段并规范化登录标志', () => {
    const out = trimEntryFields({
      title: '  hi  ',
      account: ' a ',
      username: '',
      phone: null,
      password: ' p ',
      url: ' u ',
      notes: ' n ',
      login_use_account: true,
      login_use_username: 1,
      login_use_phone: '0',
    });
    expect(out).toEqual({
      title: 'hi',
      account: 'a',
      username: '',
      phone: '',
      password: 'p',
      url: 'u',
      notes: 'n',
      login_use_account: true,
      login_use_username: true,
      login_use_phone: false,
    });
  });

  it('未勾选时 login 标志为 false', () => {
    const out = trimEntryFields({
      title: 't',
      account: '',
      username: '',
      phone: '',
      password: 'x',
      url: '',
      notes: '',
      login_use_account: false,
      login_use_username: 0,
      login_use_phone: undefined,
    });
    expect(out.login_use_account).toBe(false);
    expect(out.login_use_username).toBe(false);
    expect(out.login_use_phone).toBe(false);
  });
});
