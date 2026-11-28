const assert=require('node:assert/strict');
const {measure}=require('../assets/metrics-single-natural.js');
const score=(f,w,h)=>measure(f,w,h).niqe;
const plane=(w,h,fill)=>Uint8Array.from({length:w*h},(_,i)=>fill(i%w,Math.floor(i/w)));
const pattern=(x,y)=>(7*x+11*y+(x*y)%31)%256;
for(const [w,h] of [[1,1],[95,600],[96,96],[191,191]]) {
  assert.equal(score(plane(w,h,pattern),w,h),null,'sample covariance needs two complete 96² blocks');
}
for(const value of [0,128,255]) assert.equal(score(new Uint8Array(288*192).fill(value),288,192),null);
const synthetic=score(plane(288,192,pattern),288,192);
assert.ok(Math.abs(synthetic-23.85163683833951)<2e-8,'independent float64 reference');
// Original BasicSR/scipy/PyTorch test, using its float32 convolution and resize.
assert.ok(Math.abs(synthetic-23.85143689002836)<0.0003,'BasicSR float32');
const mixed=score(plane(288,192,(x,y)=>x<90?0:pattern(x,y)),288,192);
assert.ok(Math.abs(mixed-20.24843746137922)<.0001,'partial flat regions, reference BasicSR');
const crop=plane(301,211,(x,y)=>x<288 && y<192 ? pattern(x,y) : 255);
assert.equal(score(crop,301,211),synthetic,'right/bottom crop precedes local normalization');
assert.ok(Number.isFinite(score(plane(192,96,pattern),192,96)),'minimum valid number of blocks');
console.log('PASS NIQE: two-scale fit, pristine model, BasicSR reference, small/constant/mixed blocks and exact crop.');
