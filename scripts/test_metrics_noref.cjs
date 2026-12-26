'use strict';
const assert = require('node:assert/strict');
const {measure} = require('../assets/metrics-single-quality.js');

function fixture(w, h, pixel) {
  return measure(Uint8Array.from({length: w * h}, (_, i) => pixel(i % w, Math.floor(i / w))), w, h);
}
function near(actual, expected, tolerance = 1e-9) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < tolerance,
    'expected ' + expected + ', got ' + actual);
}
for(const [w,h] of [[1,19],[29,1],[5,10],[41,43],[255,257]]){
  for(const gray of [1,127,254])assert.equal(fixture(w,h,()=>gray).gcf,0);
  assert.ok(fixture(w,h,(x,y)=>x+y?254:253).gcf>0);
}
for (const gray of [0, 80, 255]) {
  const flat = fixture(32, 32, () => gray);
  near(flat.gcf, 0);
  near(flat.emee, 0);
  near(flat.piqe, 100);
  assert.equal(flat.ame, null);
  assert.equal(flat['edge-width'], null);
}
assert.ok(Object.values(fixture(1, 1, () => 0)).every(v => v === null));

const checker = fixture(8, 8, (x, y) => (x + y) % 2 ? 255 : 0);
const t = 1 / 9;
near(checker.gcf, 100 * ((-.406385 * t + .334573) * t + .0877526));
near(checker.ame, 0);
near(checker.emee, 256 * Math.log(256));
assert.equal(checker.piqe, null);
const bands = fixture(8, 8, x => x < 4 ? 1 : 3);
near(bands.ame, -20 * Math.log(.5));
near(bands.emee, 2 * Math.log(2));
assert.equal(fixture(64, 32, x => x < 32 ? 0 : 255)['edge-width'], 1);
assert.equal(fixture(64, 32, x => Math.max(0, Math.min(255, (x - 30) * 51)))['edge-width'], 5);

// Reference PIQE results from pypiqe 1.2, including partial edge blocks and a tile boundary.
for (const [w, h, score] of [[37, 33, 67.88179902448223], [149, 131, 66.56801545709865]]) {
  const actual = fixture(w, h, (x, y) => x < Math.floor(w / 3) && y < Math.floor(h / 2)
    ? 45 : (x * 53 + y * 29 + x * y % 47) % 256);
  near(actual.piqe, score);
}
// Independent SciPy Gaussian/reference calculation using the disjoint center and surround
// from Fig. 4. Including the ninth column in the surround gives 69.62558496017402 instead.
const columnPattern=fixture(32,32,(x,y)=>{
  const raw=x*53+y*7+(x*y)%20;
  return Math.floor(Math.floor(raw/(1+Math.abs(x%16-7)))*15/14)%256;
});
near(columnPattern.piqe,75.8571760269331);
console.log('Five no-reference metrics passed constant, analytic and reference-score checks.');
