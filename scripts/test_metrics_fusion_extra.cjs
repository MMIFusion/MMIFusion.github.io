const assert = require('node:assert/strict');
const {measure} = require('../assets/metrics-fusion-extra.js');
const definitions = require('../data/metrics-fusion-extra.json');
function near(a,b,tolerance=1e-9) {
  assert.ok(typeof a==='number' && Math.abs(a-b)<tolerance,`${a} != ${b}`);
}
const w=17,h=16,n=w*h;
const tex=Uint8Array.from({length:n},(_,i)=>(89*i + 23*(i%17)**2)%256);
const all=measure(tex,tex,tex,w,h);
assert.deepEqual(Object.keys(all).sort(),definitions.map(v=>v.id.toLowerCase()).sort());
for(const k of ['ccc','qs','qy','qc','qe','hist-i']) near(all[k],1);
for(const k of ['vi','gmsd','hell','js-d','w1','bias','maxae','medae','nrmse','p95ae','qsf','nabf']) near(all[k],0);
near(all.fs,2);near(all.qmi,2);
// A balanced binary signal equidistributed with an independent binary source.
const a=Uint8Array.from([0,0,255,255]),b=Uint8Array.from([0,255,0,255]);
const x=measure(a,b,a,2,2);
near(x.qmi,1);near(x.fs,1.5);near(x.qte,(2**.85-1)/.85);near(x.vi,1);near(x.ccc,.5);
near(x.qncie,1+[1.125,1,.875].reduce((s,v)=>s+v/3*Math.log2(v/3)/8,0));
const y=measure(Uint8Array.of(0),Uint8Array.of(4),Uint8Array.of(3),1,1);
near(y.maxae,3);near(y.medae,2);near(y.p95ae,2.9);near(y.bias,1);near(y.w1,2);
near(y.hell,1);near(y['js-d'],1);near(y['hist-i'],0);near(y.qte,0);
near(y.gmsd,0);
for(const k of ['nrmse','qs','qy','qc','qe','qsf','nabf','labf','qmi','fs']) assert.equal(y[k],null,k);
const flat=new Uint8Array(n).fill(128);
const constant=measure(flat,flat,flat,w,h);
assert.equal(constant.ccc,null);assert.equal(constant.qe,null);near(constant.qs,1);near(constant.gmsd,0);
const bright=Uint8Array.from(tex,v=>Math.min(255,v+17));
const mixed=Uint8Array.from(tex,(v,i)=>Math.floor((v+bright[i])/2));
const ab=measure(tex,bright,mixed,w,h),ba=measure(bright,tex,mixed,w,h);
for(const k of Object.keys(ab)) {
  if(ab[k]===null) assert.equal(ba[k],null,k);
  else near(ab[k],ba[k],1e-8);
}
assert.throws(()=>measure(a,b,tex,2,2));
console.log('PASS 23 extra fusion measures, catalog coverage, analytical identity / independent binary / constants / fractional error quantiles / source symmetry.');
