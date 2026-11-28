const assert = require('node:assert/strict');
const {measure} = require('../assets/metrics-single-supplement.js');
const catalog = require('../data/metrics-single-supplement.json');

const tiny = measure(Uint8Array.of(0, 1), 2, 1);
assert.deepEqual(Object.keys(tiny).sort(), catalog.map(m => m.id.toLowerCase()).sort());
assert.deepEqual(Object.values(tiny), [null, null]);
assert.equal(measure(Uint8Array.of(8, 0, 8), 3, 1)['voll-f4'], -64);
const constant = measure(new Uint8Array(21*22).fill(37), 21, 22);
assert.equal(constant['voll-f4'], 22*37**2);
assert.equal(constant['tmqi-n'], 0);
const extreme = Uint8Array.from({length:121}, (_, i) => 255*(i%2));
assert.equal(measure(extreme,11,11)['tmqi-n'], 0);

// Expected naturalness uses scipy.stats normal and beta PDFs and sample SDs
// on full 11×11 blocks. The global brightness still includes boundary pixels.
for (const [width,height,expected,focus] of [
  [11,11,0.803247632691306,194812],
  [25,23,0.8034232398037199,418304],
  [12,11,0.8099956545845257,183940]
]) {
  const image = Uint8Array.from({length:width*height}, (_, i) => 105 + (7*i)%47);
  const scores = measure(image,width,height);
  assert.equal(scores['voll-f4'], focus);
  assert.ok(Math.abs(scores['tmqi-n']-expected) < 1e-12);
}
console.log('PASS Vollath F4 and TMQI naturalness, PDF references, sign, constant images and partial blocks.');
