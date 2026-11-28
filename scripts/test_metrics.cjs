/* Analytical fixtures, independent of implementation details. No dependencies. */
const assert = require('node:assert/strict');
const {evaluate} = require('../assets/metrics-core.js');
const rgba = values => Uint8ClampedArray.from(values.flatMap(value => [value,value,value,255]));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
let r = evaluate(rgba([128,128,128,128]),2,2);
for (const v of Object.values(r)) near(v,0);
r = evaluate(rgba([0,255,255,0]),2,2);
near(r.en,1); near(r.sd,127.5); near(r.sf,255*Math.SQRT2);
r = evaluate(rgba(Array.from({length:256},(_,i)=>i)),256,1);
near(r.en,8); near(r.sd,Math.sqrt((256**2-1)/12)); near(r.sf,1);
r = evaluate(Uint8ClampedArray.from([0,0,0,0,255,255,255,255]),2,1);
for (const v of Object.values(r)) near(v,0);
r = evaluate(rgba([42]),1,1);
for (const v of Object.values(r)) near(v,0);
assert.throws(()=>evaluate(new Uint8Array(3),1,1));
console.log('PASS: EN / population SD / valid-neighbour SF; flat, checker, ramp, transparency, 1px, invalid dimensions.');

// A nonconstant image compared with itself preserves structure and information.
const {measure} = require('../assets/metrics-core.js');
const side = 64;
const ramp = Uint8Array.from({length:side**2},(_,i)=>i%side);
const identity = measure([ramp,ramp,ramp],side,side);
near(identity.mi,12); near(identity.nmi,2); near(identity.cc,1);
near(identity.ssim,1);near(identity.uiqi,1);near(identity.qw,1);
assert.ok(Math.abs(identity.vifp-1)<1e-8);
assert.equal(identity.mse,0);assert.equal(identity.psnr,Infinity);
assert.equal(identity.scd,null); // Both difference images are constant.
const tiny = Uint8Array.of(0);
const unequal = measure([tiny,Uint8Array.of(4),Uint8Array.of(1)],1,1);
near(unequal.mse,5);near(unequal.rmse,Math.sqrt(5));near(unequal.mae,2);near(unequal.psnr,10*Math.log10(255**2/5));
for(const id of ['cc','scd','vifp','qabf','ssim','qw','uiqi','nmi']) assert.equal(unequal[id],null,id);
const allBlack=measure([tiny],1,1);
assert.equal(allBlack.clip,100);assert.equal(allBlack.dr,0);
assert.equal(allBlack.ei,null);assert.equal(allBlack.ag,null);
assert.throws(()=>measure([tiny,ramp,tiny],1,1));
console.log('PASS: original single and comparative metrics, analytical identical and unequal sources, constant windows, undefined and infinite scores.');

// Flat pairs have unit contrast at every scale, leaving only the coarsest luminance.
const dim=161, flat=x=>new Uint8Array(dim*dim).fill(x);
const luminance=(x,y)=>(2*x*y+6.5025)/(x*x+y*y+6.5025);
const expected=(luminance(40,70)**.1333+luminance(100,70)**.1333)/2;
near(measure([flat(40),flat(100),flat(70)],dim,dim)['ms-ssim'],expected);
assert.equal(identity['ms-ssim'],null);
console.log('PASS: five-scale MS-SSIM odd dimensions, cutoff and constant-image luminance.');

// Independent balanced inputs: copying A and taking XOR retain different conditional information.
const sourceA=Uint8Array.of(0,0,255,255), sourceB=Uint8Array.of(0,255,0,255);
const xor=Uint8Array.of(0,255,255,0);
for(const [output,ir,vis] of [[sourceA,1,0],[sourceB,0,1],[xor,1,1]]){
  const m=measure([sourceA,sourceB,output],2,2);
  near(m['joint-mi'],1);near(m['cmi-ir'],ir);near(m['cmi-vis'],vis);
}
console.log('PASS: joint and conditional source information for copying, independent inputs and XOR.');
