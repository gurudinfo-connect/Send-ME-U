import test from 'node:test';
import assert from 'node:assert/strict';
import { figureSVG, bustSVG, defaultConfig, fitConfig, ITEMS, HAIRS, OUTFITS, BODY, SKIN, HAIR_COLORS, findItem, ownedKindsFor, BUST_VIEW } from '../src/avatar/avatarArt.js';

test('men and women both get a complete figure with the default look', () => {
  for (const g of ['men', 'women']) {
    const svg = figureSVG(defaultConfig(g));
    assert.match(svg, /^<svg /);
    assert.match(svg, /viewBox="0 0 400 560"/);
    assert.ok(svg.length > 1500);
  }
});

test('every garment, hair style, body build and skin tone draws', () => {
  for (const g of ['men', 'women']) {
    const base = defaultConfig(g);
    for (const kind of ['top', 'bottom', 'shoes']) {
      for (const item of ITEMS[kind].filter((i) => i.g.includes(g))) {
        const svg = figureSVG({ ...base, [kind]: item.id });
        assert.match(svg, /<svg /, `${g} ${kind} ${item.id}`);
      }
    }
    for (const h of HAIRS[g]) assert.match(figureSVG({ ...base, hair: h.id }), /<svg /, `${g} hair ${h.id}`);
    for (const b of Object.keys(BODY)) assert.match(figureSVG({ ...base, body: b }), /<svg /);
    SKIN.forEach((_, i) => assert.match(figureSVG({ ...base, skin: i }), /<svg /));
    HAIR_COLORS.forEach((_, i) => assert.match(figureSVG({ ...base, hairColor: i }), /<svg /));
  }
});

test('the same config always draws the same picture', () => {
  const c = defaultConfig('women');
  assert.equal(figureSVG(c), figureSVG({ ...c }));
});

test('the profile photo is a square head-and-shoulders crop with a backdrop', () => {
  const svg = bustSVG(defaultConfig('men'), 512);
  assert.ok(svg.includes(`viewBox="${BUST_VIEW}"`));
  assert.ok(svg.includes('width="512" height="512"'));
  assert.ok(svg.includes('url(#avbg)'));
});

test('a garment or hair the style cannot use is swapped for that style default', () => {
  const men = fitConfig({ ...defaultConfig('men'), top: 'blouse-mint', hair: 'bun', beard: 'beard' }, 'men');
  assert.equal(men.top, defaultConfig('men').top);
  assert.equal(men.hair, defaultConfig('men').hair);
  assert.equal(men.beard, 'beard');
  const women = fitConfig({ ...defaultConfig('women'), beard: 'beard', top: 'tee-navy' }, 'women');
  assert.equal(women.beard, 'none');
  assert.equal(women.top, 'tee-navy');
});

test('every ready-made outfit uses garments that exist for its style', () => {
  for (const g of ['men', 'women']) {
    for (const o of OUTFITS[g]) {
      assert.ok(findItem('top', o.top)?.g.includes(g), `${g} ${o.name} top`);
      assert.ok(findItem('bottom', o.bottom)?.g.includes(g), `${g} ${o.name} bottom`);
      assert.ok(findItem('shoes', o.shoes)?.g.includes(g), `${g} ${o.name} shoes`);
      assert.ok(HAIRS[g].some((h) => h.id === o.hair), `${g} ${o.name} hair`);
    }
  }
});

test('starting closet holds the default garments for each style', () => {
  const owned = ownedKindsFor('women');
  assert.ok(owned.top.includes('blouse-mint'));
  assert.ok(!owned.top.includes('shirt-blue'));
});
