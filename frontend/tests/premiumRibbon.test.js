import test from 'node:test';
import assert from 'node:assert/strict';
import { ribbonFor } from '../src/premium/ribbon.js';

test('men get the blue bow tie', () => {
  assert.equal(ribbonFor('He/Him'), 'bowtie');
  assert.equal(ribbonFor('man'), 'bowtie');
});

test('women get the pink ribbon', () => {
  assert.equal(ribbonFor('She/Her'), 'pink');
  assert.equal(ribbonFor('woman'), 'pink');
});

test('They, LGBTQ+ and other people get the rainbow ribbon', () => {
  assert.equal(ribbonFor('They'), 'rainbow');
  assert.equal(ribbonFor('LSBTQ'), 'rainbow');
  assert.equal(ribbonFor('LGBTQ+'), 'rainbow');
  assert.equal(ribbonFor('gay man'), 'rainbow'); // must not fall back to the men's ribbon
  assert.equal(ribbonFor('queer'), 'rainbow');
  assert.equal(ribbonFor('Other'), 'rainbow');
  assert.equal(ribbonFor(''), 'rainbow');
});
