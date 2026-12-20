import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  signSession,
  verifySession,
  parseCookies,
} from './auth.ts';

test('password test-pass-123 cocok, password lain ditolak', () => {
  const hash = hashPassword('test-pass-123');
  assert.equal(verifyPassword('test-pass-123', hash), true);
  assert.equal(verifyPassword('penam124', hash), false);
});

test('session token roundtrip dan bisa diverifikasi', () => {
  const token = signSession({ uid: 'u-1' }, 'secret-test', 60_000, 1_000_000);
  assert.deepEqual(verifySession(token, 'secret-test', 1_030_000), { uid: 'u-1' });
});

test('session token modif atau secret salah ditolak', () => {
  const token = signSession({ uid: 'u-1' }, 'secret-test', 60_000, 1_000_000);
  assert.equal(verifySession(`${token}x`, 'secret-test', 1_030_000), null);
  assert.equal(verifySession(token, 'secret-lain', 1_030_000), null);
});

test('session expired ditolak', () => {
  const token = signSession({ uid: 'u-1' }, 'secret-test', 60_000, 1_000_000);
  assert.equal(verifySession(token, 'secret-test', 1_061_000), null);
});

test('parse cookie header', () => {
  assert.deepEqual(parseCookies('p6_session=abc.def; lain=1'), {
    p6_session: 'abc.def',
    lain: '1',
  });
  assert.deepEqual(parseCookies(''), {});
});
