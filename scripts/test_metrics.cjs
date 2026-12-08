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

// These exact half-gray values used to round down under floating-point compositing.
const {grayscale} = require('../assets/metrics-core.js');
const ties = Uint8Array.of(0,36,12,255, 0,6,2,102, 255,0,0,0, 15,15,15,255);
assert.deepEqual(Array.from(grayscale(ties,4,1)),[23,155,255,15]);

// A nonconstant image compared with itself preserves structure and information.
const {measure,measureBase} = require('../assets/metrics-core.js');
// The four edges of a 3×3 checker have one vanishing centered derivative;
// both vanish at the center, and the four corners use one-sided differences.
const smallChecker=Uint8Array.from({length:9},(_,i)=>255*(i%2));
near(measure([smallChecker],3,3).ag,255*(4+4/Math.SQRT2)/9);
const side = 64;
const ramp = Uint8Array.from({length:side**2},(_,i)=>i%side);
const identity = measure([ramp,ramp,ramp],side,side);
near(identity.mi,12); near(identity.nmi,2); near(identity.cc,1);
near(identity.ssim,1);near(identity.uiqi,1);near(identity.qw,1);
assert.ok(Math.abs(identity.vifp-1)<1e-8);
near(identity.vif,2);
assert.equal(identity.mse,0);assert.equal(identity.psnr,Infinity);
assert.equal(identity.scd,null); // Both difference images are constant.
const tiny = Uint8Array.of(0);
const unequal = measure([tiny,Uint8Array.of(4),Uint8Array.of(1)],1,1);
near(unequal.mse,5);near(unequal.rmse,Math.sqrt(5));near(unequal.mae,2);near(unequal.psnr,10*Math.log10(255**2/5));
for(const id of ['cc','scd','vif','vifp','qabf','ssim','qw','uiqi','nmi']) assert.equal(unequal[id],null,id);
near(identity.ce,0);
near(unequal.ce,0);
assert.equal(unequal.oce,Infinity);
// One source shares only bin 10 with the fusion. Its CE is (1/2)log2(1/2).
const mixed=Uint8Array.of(10,10,20,20), oneLevel=Uint8Array.of(10,10,10,10);
const partial=measure([mixed,oneLevel,oneLevel],2,2);
near(partial.ce,-0.25);
assert.equal(partial.oce,Infinity);
const allBlack=measure([tiny],1,1);
assert.equal(allBlack.clip,100);assert.equal(allBlack.dr,0);
assert.equal(allBlack.ei,null);assert.equal(allBlack.ag,null);
assert.throws(()=>measure([tiny,ramp,tiny],1,1));
console.log('PASS: original single and comparative metrics, analytical identical and unequal sources, constant windows, undefined and infinite scores.');

// Direct 2-D window evaluation of LIVE's pixel-domain formula, with Tang's sum.
// Test a nontrivial asymmetric pair, the four-scale size boundary and zero information.
{
  const w=43,h=41;
  const a=Uint8Array.from({length:w*h},(_,i)=>(9*(i%w)+7*Math.floor(i/w))%251);
  const b=Uint8Array.from(a,(_,i)=>(3*(i%w)**2+2*Math.floor(i/w))%187);
  const f=Uint8Array.from(a,(value,i)=>Math.floor((2*value+b[i])/3));
  const scores=measureBase([a,b,f],w,h);
  near(scores.vif,0.3152494670029353);
  near(scores.vif,2*scores.vifp);
  near(measureBase([b,a,f],w,h).vif,scores.vif);
  assert.equal(measureBase([new Uint8Array(w*h),b,f],w,h).vif,null);
  assert.equal(measureBase([a,b,f].map(im=>im.slice(w)),w,h-1).vif,null);
}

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

// Independently evaluated with direct 2D Gaussian/Prewitt convolutions. Odd-sized
// boundary damage distinguishes GMSD padding; QY takes both sides of its 0.75 gate.
{
  const w=15, h=13;
  const source=Uint8Array.from({length:w*h},(_,i)=>{
    const x=i%w, y=Math.floor(i/w);
    return 13*x+19*y+7*x*y;
  });
  const second=Uint8Array.from(source,(v,i)=>{
    const x=i%w, y=Math.floor(i/w);
    return x<8 ? v : 210+9*x-4*y-6*x*y;
  });
  const fused=Uint8Array.from(source,(v,i)=>{
    if(i%w===w-1) return 7;
    if(i<w) return 250;
    return Math.floor((v+2*second[i])/3);
  });
  const scores=measureBase([source,second,fused],w,h);
  near(scores.ssim,0.8478094957220204);
  near(scores.qy,0.9096056823083477);
  near(scores.gmsd,0.13747604799217772);
  for(const edge of [6,7,10,11]) {
    const flat=new Uint8Array(edge*edge).fill(77);
    const small=measureBase([flat,flat,flat],edge,edge);
    if(edge<11) assert.equal(small.ssim,null); else near(small.ssim,1);
    if(edge<7) assert.equal(small.qy,null); else near(small.qy,1);
  }
}

// Every joint count factorizes exactly, even though the marginal entropies of
// three and five equiprobable levels are irrational.
{
  const a=[],b=[],f=[];
  for(let x=0;x<2;x++) for(let y=0;y<3;y++) for(let z=0;z<5;z++) {
    a.push(32*x); b.push(32*y); f.push(32*z);
  }
  const scores=measureBase([a,b,f].map(v=>Uint8Array.from(v)),6,5);
  for(const id of ['mi','qmi','qte','joint-mi','cmi-ir','cmi-vis']) assert.equal(scores[id],0,id);
  assert.equal(scores.nmi,1);assert.equal(scores.fs,null);
}

// A contingency table with determinant -1 retains tiny but genuine information.
// Reference values were calculated with 65 decimal digits from the exact counts.
{
  const a=[],b=[],f=[];
  for(const [x,y,count] of [[0,0,1000],[0,128,1001],[128,0,1001],[128,128,1002]]){
    for(let i=0;i<count;i++){a.push(x);b.push(0);f.push(y);}
  }
  const scores=measureBase([a,b,f].map(v=>Uint8Array.from(v)),52,77);
  for(const id of ['mi','joint-mi','cmi-ir']) assert.ok(Math.abs(scores[id]-4.490435549710235e-14)<1e-25,id);
  assert.ok(Math.abs(scores.qte-5.758185570419964e-14)<1e-25);
  assert.equal(scores['cmi-vis'],0);assert.equal(scores.fs,1.5);
}
console.log('PASS: exact independence and analytically resolved weak dependence.');

// A single one-level dip on a bright background has a known population SD.
{
  const n=250001, image=new Uint8ClampedArray(4*n).fill(255);
  image[0]=image[1]=image[2]=254;
  assert.ok(Math.abs(evaluate(image,n,1).sd-Math.sqrt(n-1)/n)<1e-15);
}

// Each 3×3 ramp has a single valid Sobel window. Magnitude weights are 1:2,
// with perfectly aligned edges in A and perpendicular edges in B.
{
  const a=Uint8Array.from({length:9},(_,i)=>30+20*(i%3));
  const b=Uint8Array.from({length:9},(_,i)=>40+40*Math.floor(i/3));
  const q=(strength,angle)=>.9994/(1+Math.exp(-15*(strength-.5)))*.9879/(1+Math.exp(-22*(angle-.8)));
  const check=(a,b,f)=>measureBase([a,b,f],3,3).qabf;
  near(check(a,a,a),.9747936249694976);
  near(check(a,b,a),(q(1,1)+2*q(.5,0))/3);
  near(check(b,a,a),check(a,b,a));
  near(check(a,a,Uint8Array.from(a,v=>255-v)),q(1,1));  // Unoriented edges.
  const flat=new Uint8Array(9).fill(130);assert.equal(check(flat,flat,a),null);
}
console.log('PASS: Qabf identity bound, Sobel magnitudes, orientation and zero edge weight.');
