import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng, hashSeed } from '../../shared/js/rng.js';

describe('shared/js/rng', () => {
  it('produces identical sequences for the same seed', () => {
    const a = createRng('puzzle-001');
    const b = createRng('puzzle-001');
    const seqA = Array.from({ length: 10 }, () => a.next());
    const seqB = Array.from({ length: 10 }, () => b.next());
    assert.deepEqual(seqA, seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = createRng(100);
    const b = createRng(101);
    assert.notEqual(a.next(), b.next());
  });

  it('hashes numeric and string seeds to positive uint32', () => {
    assert.ok(hashSeed(0) >= 1);
    assert.ok(hashSeed('seed-abc') >= 1);
  });

  it('generates bounded integers and shuffles without mutating source', () => {
    const rng = createRng(42);
    for (let i = 0; i < 50; i += 1) {
      const val = rng.int(3, 7);
      assert.ok(val >= 3 && val <= 7);
    }
    const source = [1, 2, 3, 4, 5, 6];
    const shuffled = rng.shuffle(source);
    assert.deepEqual(source, [1, 2, 3, 4, 5, 6]);
    assert.deepEqual([...shuffled].sort((x, y) => x - y), source);
    assert.ok(source.includes(rng.pick(source)));
    assert.equal(rng.pick([]), undefined);
  });
});
