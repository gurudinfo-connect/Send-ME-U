import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProfileCode, profileLink, isReservedUsername } from '../src/profileCode.js';

test('a profile QR link gives the username back', () => {
  assert.equal(parseProfileCode(profileLink('Asha.Rao')), 'asha.rao');
  assert.equal(parseProfileCode('https://sendmeu.app/@mrdgs020420'), 'mrdgs020420');
  assert.equal(parseProfileCode('  https://www.sendmeu.app/@ben_k/  '), 'ben_k');
});

test('anything that is not a Send ME/U profile link is rejected', () => {
  assert.equal(parseProfileCode('https://example.com/@asha'), null);
  assert.equal(parseProfileCode('https://sendmeu.app/post/123'), null);
  assert.equal(parseProfileCode(''), null);
  assert.equal(parseProfileCode(undefined), null);
});

test('reserved usernames are blocked whatever the case or separators', () => {
  for (const u of ['admin', 'Admin', 'ADMIN', 'a.d.m.i.n', 'support', 'help', 'root', 'sendmeu', 'send_me_u', '@official']) {
    assert.equal(isReservedUsername(u), true, u);
  }
});

test('ordinary usernames are allowed, and a display name is never the question', () => {
  for (const u of ['asha', 'guru.d', 'mrdgs020420', 'administrator_fan_club', 'helpful_bob']) {
    assert.equal(isReservedUsername(u), false, u);
  }
});
