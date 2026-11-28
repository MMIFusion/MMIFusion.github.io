// Fixed reference values use SciPy's Prewitt, Gaussian convolution, orthonormal DCT
// and Laparra's NLPdist_lum implementation. These fixtures do not require those dependencies.
const assert = require('node:assert/strict');
const {measure} = require('../assets/metrics-fusion-quality.js');
const definitions = require('../data/metrics-fusion-quality.json');

function near(result, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(result - expected) < tolerance, `${result} != ${expected}`);
}
function inputs(w, h) {
  const a = Uint8Array.from({length: w*h}, (_, i) => (7*i + (i%5)**2) % 256);
  const b = Uint8Array.from(a, (_, i) => (3*i + (i%8)**2 + 13) % 256);
  const f = Uint8Array.from(a, (v, i) => Math.floor((v+b[i])/2));
  return [a,b,f];
}
const [a,b,f] = inputs(41,29);
const mixed = measure(a,b,f,41,29);
assert.deepEqual(Object.keys(mixed).sort(), definitions.map(d => d.id.toLowerCase()).sort());
for (const [key, expected] of Object.entries({
  'ms-gmsd': 0.15931400365919945, qilv: 0.2587049008533523, nlpd: 0.32059523960882946,
  'psnr-hvs': 11.061338858322863, 'psnr-hvs-m': 12.492632511471056
})) near(mixed[key], expected);
const swapped = measure(b,a,f,41,29);
for (const key of Object.keys(mixed)) near(swapped[key],mixed[key]);
const identity = measure(a,a,a,41,29);
near(identity['ms-gmsd'],0); near(identity.qilv,1); near(identity.nlpd,0);
assert.equal(identity['psnr-hvs'],Infinity); assert.equal(identity['psnr-hvs-m'],Infinity);
const flat = new Uint8Array(17*18).fill(90), bright = new Uint8Array(17*18).fill(100);
const shifted = measure(bright,bright,flat,17,18);
near(shifted.qilv,1);
const dcExpected = 20*Math.log10(255 / (1.608443*10));
near(shifted['psnr-hvs'],dcExpected); near(shifted['psnr-hvs-m'],dcExpected);
assert.ok(shifted.nlpd > 0);
// A one-count redistribution conserves DC; textured AC differences are fully masked.
const pattern = Uint8Array.from({length:64}, (_, i) => (i*59 + i%7)%255);
const perturb = pattern.slice();
perturb[0] += 1; perturb[1] -= 1;
const invisible = measure(pattern,pattern,perturb,8,8);
assert.ok(Number.isFinite(invisible['psnr-hvs']));
assert.equal(invisible['psnr-hvs-m'], Infinity);
const tiny = new Uint8Array(7*7);
assert.ok(Object.values(measure(tiny,tiny,tiny,7,7)).every(v => v === null));
const eleven = new Uint8Array(121);
assert.equal(measure(eleven,eleven,eleven,11,11).qilv,null);
assert.throws(() => measure(a,b,f,41,28));
for (const [w,h,expected] of [[145,128,0.3657156043088453],[283,256,0.2730806057930252]]) {
  near(measure(...inputs(w,h),w,h).nlpd,expected);
}
console.log('PASS five source-referenced IQA measures, source symmetry, analytical DC and constant cases, calibrated NLPD, odd sizes and defined scale limits.');
