const assert = require('node:assert/strict');
const {measure}=require('../assets/metrics-fusion-exposure.js');
const key='mef-ssim';
const flat=(w,h,v)=>new Uint8Array(w*h).fill(v);
assert.equal(measure(...[0,64,200].map(v=>flat(44,44,v)),44,44)[key],1);
assert.equal(measure(...[0,64,200].map(v=>flat(43,99,v)),43,99)[key],null);

// Expected values use independent, explicit 121-pixel ideal patches at every scale.
for(const [w,h,expected] of [[45,47,.8567563881973551],[64,61,.9103518133002302],[44,44,.7781192266435042]]) {
  const a=new Uint8Array(w*h),b=new Uint8Array(w*h),f=new Uint8Array(w*h);
  for(let i=0;i<a.length;i++){
    const x=i%w,y=Math.floor(i/w);
    a[i]=(41*i+3*x*x+13*y)%256;b[i]=(57*i+19*x+3*y*y)%256;
    f[i]=Math.floor((a[i]+2*b[i]+1)/3);
  }
  assert.ok(Math.abs(measure(a,b,f,w,h)[key]-expected)<1e-9);
  assert.ok(Math.abs(measure(b,a,f,w,h)[key]-expected)<1e-9);
  assert.equal(measure(a,a,Uint8Array.from(a,v=>255-v),w,h)[key],null);
}
console.log('PASS three-scale MEF-SSIM, explicit ideal-patch reference, flat images, inverse contrast, minimum size and source symmetry.');
