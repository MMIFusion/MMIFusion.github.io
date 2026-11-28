// Independent cases exercise interpolation, quantization, neighborhood bounds and units.
const assert = require('node:assert/strict');
const {measure} = require('../assets/metrics-single-extra.js');
const catalog = require('../data/metrics-single-extra.json');
const near = (value, expected, key) => assert.ok(typeof value === 'number' &&
  Math.abs(value - expected) < 1e-8, key + ': ' + value + ' != ' + expected);

const two = measure(Uint8Array.of(0, 255), 2, 1);
assert.deepEqual(Object.keys(two).sort(), catalog.map(m => m.id.toLowerCase()).sort());
for (const [key, expected] of Object.entries({
  med: 127.5, iqr: 127.5, mad: 127.5, skew: 0, kurt: -2, 'hist-u': .5, 'otsu-eta': 1, mic: 1,
  tv: 127.5, 'glcm-con': 225, 'glcm-hom': 1 / 226, 'glcm-asm': .5, 'glcm-cor': -1, 'glcm-en': 1,
})) near(two[key], expected, key);
for (const key of ['eme', 'ten', 'lap-var', 'sml', 'immer', 'lbp-en', 'bren']) assert.equal(two[key], null, key);

const rowRamp = Uint8Array.from({length:64}, (_, i) => (i % 8) * 10);
const ramp = measure(rowRamp, 8, 8);
for (const [key, expected] of Object.entries({eme: 20 * Math.log(71), ten: 6400,
  'lap-var': 0, sml: 0, bren: 400, tv: 8.75, immer: 0, 'lbp-en': 0})) near(ramp[key], expected, key);

const impulse = measure(Uint8Array.of(0,0,0,0,255,0,0,0,0), 3, 3);
near(impulse.sml, 1020, 'SML impulse');
near(impulse.immer, 170 * Math.sqrt(Math.PI / 2), 'Immerkaer impulse');
const checker = measure(Uint8Array.of(0,255,255,0), 2, 2);
near(checker['glcm-con'], 150, 'GLCM pooled axial + diagonal neighbors');
near(checker['glcm-cor'], -1/3, 'GLCM correlation');
const flat = measure(new Uint8Array(64), 8, 8);
for (const key of ['skew', 'kurt', 'mic', 'glcm-cor']) assert.equal(flat[key], null, key);
for (const key of ['eme','immer','otsu-eta','lbp-en','ten','glcm-en']) near(flat[key], 0, key);
const pixel = measure(Uint8Array.of(7), 1, 1);
assert.equal(pixel['glcm-asm'], null);
assert.throws(()=>measure(new Uint8Array(2), 2, 2));
console.log('PASS 21 single-image descriptors, analytical fixtures, null cases and metadata agreement.');
