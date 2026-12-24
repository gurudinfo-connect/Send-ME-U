// Avatar art: a stylised, flat, 3D-look figure drawn as SVG from a small config.
// The same config always gives the same picture: in the creator, in the wardrobe cards and in the saved profile photo.
// Nothing here loads from the network, so it works offline and in every browser.

export const GENDERS = [{ id: 'men', label: 'Men' }, { id: 'women', label: 'Women' }];

export const SKIN = ['#fbe0c8', '#f0c39f', '#dd9f74', '#bb7a50', '#8d5632', '#5e3a22'];
export const HAIR_COLORS = ['#1b1714', '#3d2a1f', '#6e4526', '#a86e2f', '#dcb46f', '#9a9a9a', '#b8431f', '#2a6fdb'];
export const LIPS = [null, '#d2356b', '#b5302f', '#e0797f', '#8b2e52'];
export const SHADOWS = [null, '#8a6fd1', '#c9826b', '#5b8f8a', '#2c3556'];

export const BODY = {
  slim: { id: 'slim', label: 'Slim', sw: 74, ww: 48, hw: 58, arm: 18 },
  regular: { id: 'regular', label: 'Regular', sw: 86, ww: 56, hw: 68, arm: 22 },
  broad: { id: 'broad', label: 'Broad', sw: 98, ww: 66, hw: 80, arm: 26 },
};

// Garments. `g` = which avatar styles may wear it.
export const ITEMS = {
  top: [
    { id: 'tee-white', name: 'Basic tee', kind: 'tee', color: '#f4f4f2', g: ['men', 'women'] },
    { id: 'tee-navy', name: 'Navy tee', kind: 'tee', color: '#22325c', g: ['men', 'women'] },
    { id: 'shirt-blue', name: 'Button shirt', kind: 'shirt', color: '#a9d3f5', g: ['men'] },
    { id: 'shirt-pink', name: 'Print shirt', kind: 'shirt', color: '#c2307a', g: ['men'] },
    { id: 'hoodie-black', name: 'Hoodie', kind: 'hoodie', color: '#1f1f22', g: ['men', 'women'] },
    { id: 'hoodie-coral', name: 'Zip hoodie', kind: 'hoodie', color: '#f08a6c', g: ['men', 'women'] },
    { id: 'jacket-tan', name: 'Jacket', kind: 'jacket', color: '#c49a5a', g: ['men', 'women'] },
    { id: 'sweater-cream', name: 'Knit sweater', kind: 'sweater', color: '#efe3c8', g: ['men', 'women'] },
    { id: 'blouse-mint', name: 'Blouse', kind: 'blouse', color: '#bfe8d6', g: ['women'] },
    { id: 'crop-red', name: 'Crop top', kind: 'crop', color: '#d6444c', g: ['women'] },
    { id: 'dress-plum', name: 'Wrap dress', kind: 'dress', color: '#7a2a6b', g: ['women'] },
  ],
  bottom: [
    { id: 'pants-khaki', name: 'Chinos', kind: 'pants', color: '#c8b08a', g: ['men', 'women'] },
    { id: 'cargo-cream', name: 'Cargo pants', kind: 'cargo', color: '#eee6d6', g: ['men', 'women'] },
    { id: 'jeans-blue', name: 'Jeans', kind: 'jeans', color: '#2f5fa8', g: ['men', 'women'] },
    { id: 'shorts-navy', name: 'Shorts', kind: 'shorts', color: '#2c3556', g: ['men', 'women'] },
    { id: 'skirt-check', name: 'Pleated skirt', kind: 'skirt', color: '#5b5b6e', g: ['women'] },
    { id: 'skirt-denim', name: 'Denim skirt', kind: 'skirt', color: '#3d6cb4', g: ['women'] },
  ],
  shoes: [
    { id: 'sneaker-white', name: 'Sneakers', kind: 'sneaker', color: '#ffffff', g: ['men', 'women'] },
    { id: 'boot-black', name: 'Boots', kind: 'boot', color: '#1d1d1f', g: ['men', 'women'] },
    { id: 'heel-red', name: 'Heels', kind: 'heel', color: '#c4142b', g: ['women'] },
  ],
};

// Hair styles per avatar style
export const HAIRS = {
  men: [
    { id: 'short', name: 'Short' }, { id: 'buzz', name: 'Buzz' }, { id: 'wavy', name: 'Wavy' },
    { id: 'curly', name: 'Curly' }, { id: 'long', name: 'Long' }, { id: 'bald', name: 'Bald' },
  ],
  women: [
    { id: 'long', name: 'Long' }, { id: 'bob', name: 'Bob' }, { id: 'bun', name: 'Bun' },
    { id: 'ponytail', name: 'Ponytail' }, { id: 'curly', name: 'Curly' }, { id: 'short', name: 'Pixie' },
  ],
};

// Ready-made looks ("Discover")
export const OUTFITS = {
  men: [
    { name: 'Pop punk', top: 'shirt-pink', bottom: 'pants-khaki', shoes: 'sneaker-white', hair: 'wavy', hairColor: 1 },
    { name: 'Street', top: 'hoodie-black', bottom: 'cargo-cream', shoes: 'boot-black', hair: 'short', hairColor: 0 },
    { name: 'Smart casual', top: 'shirt-blue', bottom: 'jeans-blue', shoes: 'sneaker-white', hair: 'short', hairColor: 1 },
    { name: 'Cozy', top: 'sweater-cream', bottom: 'jeans-blue', shoes: 'boot-black', hair: 'curly', hairColor: 0 },
  ],
  women: [
    { name: 'Date night', top: 'dress-plum', bottom: 'skirt-check', shoes: 'heel-red', hair: 'long', hairColor: 1 },
    { name: 'Easy day', top: 'tee-white', bottom: 'jeans-blue', shoes: 'sneaker-white', hair: 'ponytail', hairColor: 0 },
    { name: 'Office', top: 'blouse-mint', bottom: 'skirt-denim', shoes: 'heel-red', hair: 'bob', hairColor: 2 },
    { name: 'Cozy', top: 'hoodie-coral', bottom: 'shorts-navy', shoes: 'boot-black', hair: 'bun', hairColor: 3 },
  ],
};

export const defaultConfig = (gender = 'men') => (gender === 'women'
  ? { gender: 'women', skin: 2, hair: 'long', hairColor: 0, lip: 1, blush: true, shadow: 0, eyes: 'almond', brows: 'thin', mouth: 'smile', glasses: 'none', beard: 'none', body: 'regular', top: 'blouse-mint', bottom: 'skirt-check', shoes: 'sneaker-white' }
  : { gender: 'men', skin: 2, hair: 'short', hairColor: 0, lip: 0, blush: false, shadow: 0, eyes: 'dot', brows: 'thick', mouth: 'smile', glasses: 'none', beard: 'stubble', body: 'regular', top: 'tee-white', bottom: 'pants-khaki', shoes: 'sneaker-white' });

// Make a config valid for a style: a garment or hair that style cannot use is swapped for that style's default
export function fitConfig(cfg, gender) {
  const base = defaultConfig(gender);
  const c = { ...base, ...cfg, gender };
  const hasHair = HAIRS[gender].some((h) => h.id === c.hair);
  if (!hasHair) c.hair = base.hair;
  for (const kind of ['top', 'bottom', 'shoes']) {
    const item = ITEMS[kind].find((i) => i.id === c[kind]);
    if (!item || !item.g.includes(gender)) c[kind] = base[kind];
  }
  if (gender === 'women') c.beard = 'none';
  return c;
}

export const findItem = (kind, id) => ITEMS[kind].find((i) => i.id === id) || null;

// ---------- drawing helpers ----------
const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
};
const lighten = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
};
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const S = (d, stroke, w = 3, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const C = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;

// hair behind the head (back) and in front (front)
const CAP = 'M147 120 Q142 58 200 56 Q258 58 253 120 Q246 96 226 92 Q206 84 176 88 Q154 96 147 120 Z';
const CURLY_FRONT = [[160, 86, 18], [180, 68, 20], [204, 62, 21], [228, 68, 20], [246, 86, 18], [158, 110, 14], [248, 110, 14], [200, 86, 28]];
const CURLY_BACK = [[150, 128, 17], [250, 128, 17], [160, 150, 15], [240, 150, 15]];
function hairParts(style, col) {
  switch (style) {
    case 'buzz': return { back: '', front: P('M151 114 Q150 66 200 64 Q250 66 249 114 Q240 84 200 82 Q160 84 151 114 Z', col) };
    case 'wavy': return { back: '', front: P('M146 122 Q140 56 200 54 Q262 56 254 122 Q252 104 236 96 Q210 90 186 100 Q164 106 146 122 Z', col) };
    case 'curly': return {
      back: CURLY_BACK.map(([x, y, r]) => C(x, y, r, col)).join(''),
      front: CURLY_FRONT.map(([x, y, r]) => C(x, y, r, col)).join(''),
    };
    case 'long': return { back: P('M146 110 Q140 58 200 54 Q260 58 254 110 L262 262 Q200 282 138 262 Z', col), front: P(CAP, col) };
    case 'bob': return { back: P('M144 116 Q138 56 200 54 Q262 56 256 116 L262 190 Q200 206 138 190 Z', col), front: P('M147 120 Q142 58 200 56 Q258 58 253 120 Q236 100 200 100 Q164 100 147 120 Z', col) };
    case 'bun': return { back: C(200, 40, 20, col), front: P(CAP, col) };
    case 'ponytail': return {
      back: P('M230 84 Q272 112 264 202 Q260 238 246 252 Q240 216 238 178 Q238 122 230 84 Z', col) + C(240, 88, 6, '#ff5c8a'),
      front: P(CAP, col),
    };
    case 'bald': return { back: '', front: '' };
    default: return { back: '', front: P(CAP, col) }; // short
  }
}

// one geometry set per body build
function geom(body) {
  const B = BODY[body] || BODY.regular;
  const { sw, ww, hw } = B;
  const torso = (yHem) => (yHem <= 300
    ? `M${200 - sw} 196 Q${200 - sw - 4} 250 ${200 - ww} 300 L${200 + ww} 300 Q${200 + sw + 4} 250 ${200 + sw} 196 Q200 184 ${200 - sw} 196 Z`
    : `M${200 - sw} 196 Q${200 - sw - 4} 250 ${200 - ww} 300 Q${200 - hw - 2} 318 ${200 - hw} ${yHem} L${200 + hw} ${yHem} Q${200 + hw + 2} 318 ${200 + ww} 300 Q${200 + sw + 4} 250 ${200 + sw} 196 Q200 184 ${200 - sw} 196 Z`);
  return { B, sw, ww, hw, torso };
}

// arms are thick strokes from the shoulder to the wrist; sleeves are the same stroke in the garment colour
function arms(g, skin, sleeveColor, sleeveT) {
  let out = '';
  for (const side of [-1, 1]) {
    const sx = 200 + side * (g.sw - 8), sy = 206;
    const wx = 200 + side * (g.sw + 6), wy = 332;
    out += S(`M${sx} ${sy} L${wx} ${wy}`, skin, g.B.arm, 'style="stroke-linecap:round"');
    out += C(wx, wy + 12, g.B.arm * 0.5, skin);
    if (sleeveColor && sleeveT > 0) {
      const px = sx + (wx - sx) * sleeveT, py = sy + (wy - sy) * sleeveT;
      out += S(`M${sx} ${sy} L${px} ${py}`, sleeveColor, g.B.arm + 3, 'style="stroke-linecap:round"');
    }
  }
  return out;
}

function legs(g, skin, bottom) {
  const { hw } = g;
  const leg = (x0, x1, yTop, yBot, fill) => P(`M${x0} ${yTop} L${x1} ${yTop} L${x1 - 2} ${yBot} L${x0 + 4} ${yBot} Z`, fill);
  const skinLegs = leg(200 - hw + 3, 197, 330, 524, skin) + leg(203, 200 + hw - 3, 330, 524, skin);
  if (!bottom) return skinLegs;
  const k = bottom.kind;
  const L = [200 - hw + 3, 197], R = [203, 200 + hw - 3];
  if (k === 'skirt') {
    const hemW = hw + 22;
    return skinLegs
      + P(`M${200 - hw - 4} 328 L${200 + hw + 4} 328 L${200 + hemW} 432 L${200 - hemW} 432 Z`, bottom.color)
      + [-hemW * 0.4, 0, hemW * 0.4].map((dx) => S(`M${200 + dx} 340 L${200 + dx * 1.25} 428`, shade(bottom.color, 0.72), 2)).join('');
  }
  if (k === 'shorts') {
    return skinLegs + leg(L[0], L[1], 330, 402, bottom.color) + leg(R[0], R[1], 330, 402, bottom.color);
  }
  let out = leg(L[0], L[1], 330, 520, bottom.color) + leg(R[0], R[1], 330, 520, bottom.color);
  out += P(`M${200 - hw - 2} 330 L${200 + hw + 2} 330 L${200 + hw + 2} 340 L${200 - hw - 2} 340 Z`, shade(bottom.color, 0.7));
  if (k === 'cargo') {
    out += P(`M${L[0] + 6} 378 h16 v30 h-16 Z`, shade(bottom.color, 0.78), 'rx="3"') + P(`M${R[1] - 22} 378 h16 v30 h-16 Z`, shade(bottom.color, 0.78), 'rx="3"');
  }
  if (k === 'jeans') {
    out += S(`M${(L[0] + L[1]) / 2} 346 L${(L[0] + L[1]) / 2 - 1} 512`, shade(bottom.color, 0.6), 2, 'stroke-dasharray="4 5"');
    out += S(`M${(R[0] + R[1]) / 2} 346 L${(R[0] + R[1]) / 2 + 1} 512`, shade(bottom.color, 0.6), 2, 'stroke-dasharray="4 5"');
  }
  return out;
}

function torsoDetails(kind, color, g) {
  const { hw, sw } = g;
  const dark = shade(color, 0.72), light = lighten(color, 0.55);
  switch (kind) {
    case 'tee': return S('M186 186 Q200 206 214 186', dark, 3);
    case 'shirt': return S('M180 190 L200 210 L220 190', dark, 3) + S('M200 210 L200 332', dark, 2.5) + [250, 280, 310].map((y) => C(200, y, 2.2, dark)).join('');
    case 'hoodie': return S('M196 190 L194 216', light, 2.5) + S('M204 190 L206 216', light, 2.5)
      + P('M176 288 L224 288 L228 316 L172 316 Z', dark, 'rx="4"')
      + P(`M${200 - hw - 2} 324 L${200 + hw + 2} 324 L${200 + hw + 2} 336 L${200 - hw - 2} 336 Z`, dark);
    case 'jacket': return S('M186 190 L200 252 L214 190', dark, 3) + S('M200 252 L200 336', dark, 2.5)
      + P(`M${200 - hw - 2} 324 L${200 + hw + 2} 324 L${200 + hw + 2} 336 L${200 - hw - 2} 336 Z`, dark);
    case 'sweater': return S('M184 188 Q200 200 216 188', dark, 6)
      + P(`M${200 - hw} 322 L${200 + hw} 322 L${200 + hw} 336 L${200 - hw} 336 Z`, dark);
    case 'blouse': return S('M180 190 Q200 212 220 190', light, 4) + S('M200 214 L200 330', dark, 1.6, 'stroke-dasharray="2 5"');
    case 'crop': return S('M184 190 Q200 204 216 190', dark, 3);
    default: return '';
  }
}

// Figure: layers from back to front. Returns the SVG inner markup.
function figureInner(cfg) {
  const c = { ...defaultConfig(cfg.gender), ...cfg };
  const g = geom(c.body);
  const skin = SKIN[c.skin] ?? SKIN[2];
  const skinDark = shade(skin, 0.86);
  const hairCol = HAIR_COLORS[c.hairColor] ?? HAIR_COLORS[0];
  const top = findItem('top', c.top) || findItem('top', defaultConfig(c.gender).top);
  const bottom = findItem('bottom', c.bottom) || findItem('bottom', defaultConfig(c.gender).bottom);
  const shoe = findItem('shoes', c.shoes) || findItem('shoes', defaultConfig(c.gender).shoes);
  const dress = top.kind === 'dress';
  const crop = top.kind === 'crop';

  let out = '';
  // 1. hair behind + hood
  const hair = hairParts(c.hair, hairCol);
  if (top.kind === 'hoodie') out += P('M148 150 Q146 92 200 90 Q254 92 252 150 Q238 178 200 180 Q162 178 148 150 Z', top.color);
  out += hair.back;
  // 2. legs and lower garment
  out += legs(g, skin, dress ? null : bottom);
  if (dress) {
    out += P(`M${200 - g.hw - 4} 330 L${200 + g.hw + 4} 330 L${200 + g.hw + 34} 482 L${200 - g.hw - 34} 482 Z`, top.color);
  }
  // 3. arms + neck + torso skin
  const sleeveT = { tee: 0.45, shirt: 1, hoodie: 1, jacket: 1, sweater: 1, blouse: 0.7, crop: 0.45, dress: 0 }[top.kind] ?? 0;
  out += arms(g, skin, sleeveT > 0 ? top.color : null, sleeveT);
  out += P(`M186 166 L214 166 L214 200 L186 200 Z`, skinDark);
  out += P(g.torso(336), crop ? skin : top.color);
  if (crop) out += P(g.torso(300), top.color);
  // 4. top garment details
  out += torsoDetails(top.kind, top.color, g);
  // 5. shoes
  const lfx = 200 - g.hw / 2 + 1, rfx = 200 + g.hw / 2 - 1, fy = 526;
  for (const fx of [lfx, rfx]) {
    if (shoe.kind === 'boot') {
      out += P(`M${fx - 14} 470 L${fx + 14} 470 L${fx + 14} 518 L${fx - 14} 518 Z`, shoe.color, 'rx="6"');
      out += P(`M${fx - 20} 514 L${fx + 22} 514 L${fx + 22} 532 L${fx - 20} 532 Z`, '#111', 'rx="6"');
    } else if (shoe.kind === 'heel') {
      out += P(`M${fx - 18} 518 Q${fx} 506 ${fx + 18} 518 L${fx + 18} 528 Q${fx} 534 ${fx - 18} 528 Z`, shoe.color);
      out += S(`M${fx + 12} 528 L${fx + 12} 546`, shoe.color, 4);
    } else {
      out += P(`M${fx - 22} 520 Q${fx - 22} 538 ${fx + 2} 538 L${fx + 20} 538 Q${fx + 24} 538 ${fx + 22} 526 Q${fx + 18} 516 ${fx} 516 Z`, shoe.color);
      out += P(`M${fx - 22} 536 L${fx + 24} 536 L${fx + 24} 540 L${fx - 22} 540 Z`, '#d9d9d9', 'rx="2"');
    }
  }
  // 6. neck, head, ears
  out += P('M186 160 L214 160 L214 200 L186 200 Z', skin);
  out += P('M186 160 L214 160 L214 200 L186 200 Z', skinDark, 'opacity=".18"');
  out += P('M200 62 C160 62 146 92 146 124 C146 160 168 180 200 180 C232 180 254 160 254 124 C254 92 240 62 200 62 Z', skin);
  out += C(149, 124, 8, skin) + C(251, 124, 8, skin);
  // 7. beard (men)
  if (c.beard === 'stubble') out += P('M158 140 Q160 170 200 176 Q240 170 242 140 Q236 162 200 166 Q164 162 158 140 Z', hairCol, 'opacity=".3"');
  if (c.beard === 'beard') out += P('M150 128 Q148 184 200 186 Q252 184 250 128 Q246 150 236 158 Q200 152 164 158 Q154 150 150 128 Z', hairCol)
    + P('M190 142 Q200 136 210 142 Q200 146 190 142 Z', hairCol);
  // 8. face
  if (c.shadow) {
    const sh = SHADOWS[c.shadow];
    out += `<ellipse cx="180" cy="112" rx="13" ry="6" fill="${sh}" opacity=".55"/><ellipse cx="220" cy="112" rx="13" ry="6" fill="${sh}" opacity=".55"/>`;
  }
  if (c.blush) out += `<circle cx="170" cy="134" r="9" fill="#ff7f98" opacity=".4"/><circle cx="230" cy="134" r="9" fill="#ff7f98" opacity=".4"/>`;
  const browW = c.brows === 'thick' ? 5 : 2.5;
  out += S('M170 104 Q180 98 190 103', shade(hairCol, 1), browW) + S('M210 103 Q220 98 230 104', shade(hairCol, 1), browW);
  for (const x of [180, 220]) {
    if (c.eyes === 'almond') {
      out += P(`M${x - 9} 118 Q${x} 110 ${x + 9} 118 Q${x} 125 ${x - 9} 118 Z`, '#2a1d17');
      out += S(`M${x - 10} 117 Q${x} 107 ${x + 10} 117`, '#2a1d17', 2);
    } else {
      out += C(x, 118, 4.4, '#2a1d17') + C(x + 1.5, 116.5, 1.2, '#fff');
    }
  }
  out += P('M200 122 q-3 9 1 11 q2 1 4 0', 'none', `stroke="${skinDark}" stroke-width="2" stroke-linecap="round"`);
  if (c.lip) out += P('M184 146 Q200 139 216 146 Q200 157 184 146 Z', LIPS[c.lip]);
  const mouthLine = { smile: 'M186 146 Q200 158 214 146', grin: 'M186 144 Q200 162 214 144 Z', neutral: 'M190 149 L210 149' }[c.mouth] || 'M186 146 Q200 158 214 146';
  out += c.mouth === 'grin' ? P(mouthLine, '#6b2d2d') : S(mouthLine, c.lip ? shade(LIPS[c.lip], 0.6) : '#6b2d2d', 3);
  // 9. glasses
  if (c.glasses === 'round') {
    out += `<circle cx="180" cy="118" r="13" fill="rgba(255,255,255,.12)" stroke="#1d1d1d" stroke-width="3"/><circle cx="220" cy="118" r="13" fill="rgba(255,255,255,.12)" stroke="#1d1d1d" stroke-width="3"/>`;
    out += S('M193 118 L207 118', '#1d1d1d', 3) + S('M167 116 L150 112', '#1d1d1d', 2.5) + S('M233 116 L250 112', '#1d1d1d', 2.5);
  } else if (c.glasses === 'square') {
    out += `<rect x="165" y="106" width="30" height="24" rx="5" fill="rgba(255,255,255,.12)" stroke="#1d1d1d" stroke-width="3"/><rect x="205" y="106" width="30" height="24" rx="5" fill="rgba(255,255,255,.12)" stroke="#1d1d1d" stroke-width="3"/>`;
    out += S('M195 116 L205 116', '#1d1d1d', 3) + S('M165 116 L150 112', '#1d1d1d', 2.5) + S('M235 116 L250 112', '#1d1d1d', 2.5);
  }
  // 10. front hair
  out += hair.front;
  return out;
}

const bgDefs = '<defs><linearGradient id="avbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b5cff"/><stop offset=".6" stop-color="#1640c9"/><stop offset="1" stop-color="#0b2384"/></linearGradient></defs>';

// Full body (creator, wardrobe cards). `bg` adds the blue backdrop.
export function figureSVG(cfg, { bg = false, view = '0 0 400 560', size } = {}) {
  const c = fitConfig(cfg, cfg.gender || 'men');
  const [, , vw, vh] = view.split(' ').map(Number);
  const w = size || vw, h = size ? Math.round(size * vh / vw) : vh;
  const back = bg ? `${bgDefs}<rect x="${view.split(' ')[0]}" y="${view.split(' ')[1]}" width="${vw}" height="${vh}" fill="url(#avbg)"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="${w}" height="${h}">${back}${figureInner(c)}</svg>`;
}

// Head and shoulders, square: this is what becomes the profile photo
export const BUST_VIEW = '88 0 224 224';
export function bustSVG(cfg, size) {
  return figureSVG(cfg, { bg: true, view: BUST_VIEW, size });
}

// Renders the bust to a PNG Blob (used when the person presses Save)
export function avatarPngBlob(cfg, px = 512) {
  return new Promise((resolve, reject) => {
    const svg = bustSVG(cfg, px);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = px;
      canvas.getContext('2d').drawImage(img, 0, 0, px, px);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the picture'))), 'image/png');
    };
    img.onerror = () => reject(new Error('Could not draw the avatar'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

export const ownedKindsFor = (gender) => ({
  top: ITEMS.top.filter((i) => i.g.includes(gender)).map((i) => i.id),
  bottom: ITEMS.bottom.filter((i) => i.g.includes(gender)).map((i) => i.id),
  shoes: ITEMS.shoes.filter((i) => i.g.includes(gender)).map((i) => i.id),
});
