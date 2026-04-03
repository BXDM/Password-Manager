import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bool01, normalizePasswordBody, trimStr } from './body.js';

test('trimStr 空值与去空格', () => {
  assert.equal(trimStr(null), '');
  assert.equal(trimStr(undefined), '');
  assert.equal(trimStr('  ab  '), 'ab');
});

test('bool01', () => {
  assert.equal(bool01(true), 1);
  assert.equal(bool01(1), 1);
  assert.equal(bool01('1'), 1);
  assert.equal(bool01(false), 0);
  assert.equal(bool01(0), 0);
});

test('normalizePasswordBody 保留帐号与其它文本字段', () => {
  const p = normalizePasswordBody({
    title: '  t ',
    account: ' my@mail.com ',
    username: ' u ',
    phone: ' 138 ',
    password: ' secret ',
    url: ' https://x.com ',
    notes: ' n ',
    login_use_account: true,
    login_use_username: false,
    login_use_phone: 1,
  });
  assert.equal(p.title, 't');
  assert.equal(p.account, 'my@mail.com');
  assert.equal(p.username, 'u');
  assert.equal(p.phone, '138');
  assert.equal(p.password, 'secret');
  assert.equal(p.url, 'https://x.com');
  assert.equal(p.notes, 'n');
  assert.equal(p.login_use_account, 1);
  assert.equal(p.login_use_username, 0);
  assert.equal(p.login_use_phone, 1);
});

test('normalizePasswordBody 缺省帐号为空串', () => {
  const p = normalizePasswordBody({ title: 'a', password: 'p' });
  assert.equal(p.account, '');
  assert.equal(p.username, '');
});
