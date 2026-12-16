import test from 'node:test';
import assert from 'node:assert/strict';
import { bestFix, usable } from '../src/couple/fix.js';

const feed = (list) => (onFix) => { const t = setTimeout(() => list.forEach((accuracy) => onFix({ accuracy })), 0); return () => clearTimeout(t); };

test('waits past a rough first reading', async () => assert.equal((await bestFix(feed([3000, 400, 12]), { wait: 50 })).accuracy, 12));
test('keeps the sharpest reading when time runs out', async () => assert.equal((await bestFix(feed([900, 60, 80]), { wait: 20 })).accuracy, 60));
test('a kilometres-wide reading is not shared', () => assert.equal(usable({ accuracy: 2000 }), false));
test('no reading at all is a timeout', async () => assert.rejects(bestFix(() => () => {}, { wait: 10 }), { kind: 'timeout' }));
