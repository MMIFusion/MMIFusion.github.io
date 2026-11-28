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
// IBSI digital phantom, first xy slice (the ROI includes all 20 pixels).
// Encode the original IBSI 1-based grey-level labels in the site's 16 bins.
// Expected values are computed from the IBSI 2D merged matrix counts:
// https://ibsi.readthedocs.io/en/latest/06_Digital_phantom_texture_matrices.html
const phantom = Uint8Array.from([1,4,4,1,1, 1,4,6,1,1, 4,1,6,4,1, 4,4,6,4,1], n=>16*(n-1));
const scores = measure(phantom,5,4);
for (const [id, target] of Object.entries({
  'glcm-con':6.309090909090909, 'glcm-hom':0.4569230769230769, 'glcm-en':2.9976480968773274,
  'glcm-asm':0.13619834710743803, 'glcm-cor':0.15442723909527908, 'glcm-max':0.2,
  'glcm-den':1.8670132228165333, 'glcm-iv':0.0887070707070707, 'glcm-shade':0.8015386927122385,
  'glcm-prom':146.33511831159075,
  'glcm-javg':3.1545454545454543, 'glcm-jvar':3.7306611570247936, 'glcm-diss':1.8727272727272726,
  'glcm-dvar':2.8019834710743803, 'glcm-svar':8.613553719008266, 'glcm-sen':2.379466278695509,
  'glcm-id':.543939393939394, 'glcm-idn':.7973829201101928, 'glcm-idmn':.8734724292101341,
  'glcm-auto':10.527272727272727, 'glcm-imc1':-.017935250172999073, 'glcm-imc2':.22979290976300887
})) near(scores[id],target,id);
near(measure(Uint8Array.from(phantom,x=>255-x),5,4)['glcm-shade'],-scores['glcm-shade'],'signed cluster shade');
for (const id of ['glcm-max','glcm-den','glcm-iv','glcm-shade','glcm-prom']) assert.equal(pixel[id],null);
near(flat['glcm-max'],1,'largest uniform co-occurrence');
for (const id of ['glcm-den','glcm-iv','glcm-shade','glcm-prom']) near(flat[id],0,id);
// Only the two ordered transitions connect the rare level to its neighbors.
const almostFlat = new Uint8Array(1000000).fill(240);
almostFlat[500000] = 224;
const rareCorrelation = measure(almostFlat, almostFlat.length, 1)['glcm-cor'];
assert.ok(Math.abs(rareCorrelation + 1/(almostFlat.length-2)) < 1e-15);
assert.equal(flat['glcm-imc1'],null);
near(flat['glcm-imc2'],0,'constant information');
near(two['glcm-javg'],8.5,'one-based ranks 1 and 16');
near(two['glcm-imc1'],-1,'perfect prediction');
near(two['glcm-imc2'],Math.sqrt(1-Math.exp(-2)),'perfect prediction in bits');
console.log('PASS '+catalog.length+' single-image descriptors, analytical fixtures, IBSI matrix, null cases and metadata agreement.');
