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
for(const k of ['ccc','qs','qy','qc','qe','hist-i','epi']) near(all[k],1);
for(const k of ['vi','gmsd','hell','js-d','w1','bias','maxae','medae','nrmse','p95ae','qsf','nabf','oce','q-delta']) near(all[k],0);
near(all.fs,2);near(all.qmi,2);
for(const n of [7,19,49,144,1024]){
  const f=Uint8Array.from({length:n},(_,i)=>(17*i+150)%255);
  const exact=measure(f,f.map(x=>255-x),f,n,1,true);
  assert.equal(exact.nmi,2);assert.equal(exact.qmi,2);
  const changed=f.slice();changed[0]=changed[1];
  const altered=measure(f,f,changed,n,1,true);
  assert.ok(altered.nmi<2 && altered.qmi<2);
}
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
  if(!Number.isFinite(ab[k])) assert.equal(ba[k],ab[k],k);
  else near(ab[k],ba[k],1e-8);
}
assert.throws(()=>measure(a,b,tex,2,2));
assert.equal(y.oce,Infinity);
assert.equal(constant.epi,null);
assert.equal(constant['q-delta'],0);
const half=Uint8Array.of(0,0,255,255), quarters=Uint8Array.of(0,0,0,255);
near(measure(quarters,half,half,2,2).oce,(.75*Math.log2(1.5)+.25*Math.log2(.5))/2);

// Numerical oracle uses mirrored normalized SciPy Sobel, an independent
// full histogram, four directional finite differences and the valid Laplacian.
{
  const w=13,h=11, a=[],b=[],f=[];
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const v=53+x+2*y+(x+2*y)%4,z=58+2*x-y+(x*y)%9;
    a.push(v);b.push(z);f.push(x===w-1?80:y===0?52:Math.floor((2*v+z)/3));
  }
  const result=measure(...[a,b,f].map(p=>Uint8Array.from(p)),w,h);
  near(result.labf,.42031714544686);near(result.nabf,.07819395999259);
  near(result['q-delta'],.15580296221723);near(result.epi,.58747523023173);
  near(result.qsf,.00149226515217);
  const reverse=Uint8Array.from(a,v=>255-v),input=Uint8Array.from(a);
  near(measure(input,input,reverse,w,h).epi,-1);
}
// Two pixels per plane are one gray level above the background. Overlap counts
// supply exact centered dot products for Pearson, concordance and the SCD residuals.
{
  const {measureBase}=require('../scripts/metrics_base.js'), n=10001;
  const variance=2-4/n, expected=(.5-4/n)/variance;
  for(const background of [0,254]) {
    const planes=[[0,1],[0,2],[1,3]].map(indices=>{
      const p=new Uint8Array(n).fill(background);
      for(const i of indices) p[i]++;
      return p;
    });
    const result=measureBase(planes,73,137);
    for(const k of ['cc','ccc']) assert.ok(Math.abs(result[k]-expected)<1e-14,k);
    assert.ok(Math.abs(result.scd+1/Math.sqrt(2*variance))<1e-14);
  }
  const white=new Uint8Array(372183).fill(255);
  const flat=measureBase([white,white,white],white.length,1);
  for(const k of ['cc','scd','ccc']) assert.equal(flat[k],null,k);
}
console.log('PASS extra fusion measures, analytical references, symmetry, constants and sparse high-luminance correlations.');

// Only one pixel changes bin. Values below were independently evaluated from
// the two-bin definitions using decimal logarithms at 65 digits of precision.
{
  const n=250001, a=new Uint8Array(n).fill(230); a.fill(15,0,107500);
  const f=a.slice(); f[107500]=15;
  const v=measure(a,a,f,n,1), rel=(x,y)=>assert.ok(Math.abs(x-y)<=Math.abs(y)*2e-13,`${x} != ${y}`);
  rel(v['js-d'],3.431064163597567771376767574319e-6);
  rel(v.ce,4.70887872479049856483823800093e-11);
  rel(v.oce,v.ce); rel(v['hist-i'],(n-1)/n); rel(v.w1,215/n);
}
console.log('PASS: one-pixel histogram changes retain the 65-digit reference to double precision.');
