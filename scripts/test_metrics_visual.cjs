/* Synthetic, independently computed references for FSIM use spatial noise kernels and NumPy FFTs. */
'use strict';
const assert=require('node:assert/strict');
require('../assets/metrics-fusion-perceptual.js');
const {measure,supportsTransform}=require('../assets/metrics-fusion-visual.js');
const catalog=require('../data/metrics-fusion-visual.json');

function pattern(w,h) {
  const a=new Uint8Array(w*h),b=new Uint8Array(w*h),f=new Uint8Array(w*h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const i=y*w+x;
    a[i]=(7*x+11*y+x*y)%251;b[i]=(3*x*x+2*y*y+19)%237;
    f[i]=Math.floor(a[i]/3)+Math.floor(2*b[i]/3);
  }
  return [a,b,f];
}

assert.deepEqual(catalog.map(m=>m.id),['FSIM']);
for(const [w,h,expected] of [[27,21,.8648596328903908],[48,39,.8469842747250949],
    [64,64,.8357700654064114],[389,384,.7887306912616948]]) {
  const sources=pattern(w,h);
  const actual=measure(...sources,w,h).fsim;
  assert.ok(Math.abs(actual-expected)<2e-10,`${w}×${h}: ${actual} != ${expected}`);
}
const [a,b,f]=pattern(48,39),flat=new Uint8Array(f.length).fill(80);
assert.ok(Math.abs(measure(a,a,a,48,39).fsim-1)<1e-14);
assert.equal(measure(a,b,f,48,39).fsim,measure(b,a,f,48,39).fsim);
assert.equal(measure(flat,a,flat,48,39).fsim,null);
assert.ok(measure(flat,b,a,48,39).fsim>0);
const tiny=Uint8Array.of(1,2,3);
assert.equal(measure(tiny,tiny,tiny,3,1).fsim,null);
assert.ok(supportsTransform(2000,2000)); // author downsampling gives 250×250
assert.ok(supportsTransform(8193,1)); // report undefined rather than an FFT budget failure
assert.ok(!supportsTransform(4097,2));
assert.ok(!supportsTransform(1024,300));
assert.equal(measure([],[],[],1024,300).fsim,null);
// Original box filtering (zero extension): at factor two an even grid can
// stay perfectly flat; an unmatched last row/column creates measurable structure.
for(const [w,h,expected] of [[386,384,null],[387,385,.9981643823461326]]) {
  const [sa,sb,sf]=[77,120,99].map(v=>new Uint8Array(w*h).fill(v));
  const score=measure(sa,sb,sf,w,h).fsim;
  if(expected===null) assert.equal(score,null); else assert.ok(Math.abs(score-expected)<2e-10);
}
{
  const w=91,h=96;
  const a=Uint8Array.from({length:w*h},(_,i)=>127+((Math.floor((i%w)/7)+Math.floor(Math.floor(i/w)/11))%2));
  const b=Uint8Array.from(a,(_,i)=>a[i-i%w+((i%w)-3+w)%w]);
  const f=Uint8Array.from(a,(v,i)=>Math.max(v,b[i]));
  assert.ok(Math.abs(measure(a,b,f,w,h).fsim-.9496272929779441)<2e-10);
}
console.log('PASS FSIM: direct references, odd/even sizes, native downsampling, source symmetry, zero weight and FFT limits.');
