import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createVerifier,
  decryptPasswordField,
  deriveKey,
  encryptPasswordField,
  verifyVerifier,
} from './crypto.js';

const fixedSalt = Buffer.alloc(32, 7);

test('deriveKey 对同一盐与密码输出 32 字节密钥', () => {
  const k1 = deriveKey('master', fixedSalt);
  const k2 = deriveKey('master', fixedSalt);
  assert.equal(k1.length, 32);
  assert.deepEqual(k1, k2);
});

test('deriveKey 密码不同则密钥不同', () => {
  const k1 = deriveKey('a', fixedSalt);
  const k2 = deriveKey('b', fixedSalt);
  assert.notDeepEqual(k1, k2);
});

test('encryptPasswordField / decryptPasswordField 往返', () => {
  const key = deriveKey('pw', fixedSalt);
  const plain = 'my-secret-password';
  const enc = encryptPasswordField(plain, key);
  assert.ok(enc.startsWith('v1:'));
  assert.equal(decryptPasswordField(enc, key), plain);
});

test('decryptPasswordField 非密文前缀时原样返回', () => {
  const key = deriveKey('x', fixedSalt);
  assert.equal(decryptPasswordField('plaintext', key), 'plaintext');
});

test('createVerifier / verifyVerifier 正确密钥通过', () => {
  const key = deriveKey('mp', fixedSalt);
  const v = createVerifier(key);
  assert.equal(verifyVerifier(v, key), true);
});

test('verifyVerifier 错误密钥失败', () => {
  const key = deriveKey('ok', fixedSalt);
  const bad = deriveKey('bad', fixedSalt);
  const v = createVerifier(key);
  assert.equal(verifyVerifier(v, bad), false);
});
