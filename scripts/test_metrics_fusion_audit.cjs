/* NumPy complex-filter reference for Zhao; independent closed forms for information measures. */
'use strict';
const assert=require('node:assert/strict');
require('../assets/metrics-fusion-perceptual.js');
require('../assets/metrics-fusion-visual.js');
const {measure,phaseScore,supportsPhase}=require('../assets/metrics-fusion-audit.js');
const catalog=require('../data/metrics-fusion-audit.json');
const expectedIds=['DIFF-EN','HIST-CHI2','HIST-COR','HIST-KS','KENDALL','Q-ARIMOTO','Q-NAVA-2010','QP','SPEARMAN'];
assert.deepEqual(catalog.map(m=>m.id).sort(),expectedIds);
function close(actual,expected,epsilon=3e-10){
  assert.ok(typeof actual==='number' && Math.abs(actual-expected)<epsilon,`${actual} != ${expected}`);
}
function edgePlanes(w,h){
  const a=new Uint8Array(w*h),b=new Uint8Array(w*h),f=new Uint8Array(w*h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const i=y*w+x;
    a[i]=x>=Math.floor(w/2)?210:Math.min(255,50+6*x+2*y);
    b[i]=y>=Math.floor(h/2)?240:30+5*y+2*x;
    f[i]=Math.floor(a[i]/3)+Math.floor(2*b[i]/3);
  }
  return [a,b,f];
}
for(const [w,h,gold] of [[21,17,.8099451391455029],[24,20,.8544897862604618],[33,32,.8465732367574481]]){
  const [a,b,f]=edgePlanes(w,h),out=measure(a,b,f,w,h),reverse=measure(b,a,f,w,h);
  close(out.qp,gold);
  for(const key in out) close(out[key],reverse[key]);
}
const sample=edgePlanes(21,17),scored=measure(...sample,21,17);
const fast=measure(...sample,21,17,false);
assert.deepEqual(Object.keys(fast).sort(),Object.keys(scored).filter(key=>key!=='qp').sort());
for(const key in fast) close(fast[key],scored[key]);
close(phaseScore(...sample,21,17),scored.qp);
// Rank and KS from scipy.stats on the aligned 8-bit sample. Histogram alt-chi²
// and correlation follow OpenCV's published equations on normalized histograms.
for(const [id,value] of Object.entries({'spearman':.7346375766624688,'kendall':.6626575220912112,
    'hist-ks':.40336134453781525,'hist-chi2':2.8969899070739404,'hist-cor':-.01132128365310138,
    'diff-en':5.334754960736988,'q-arimoto':10.954746323242336,'q-nava-2010':.010155197855568194})){
  close(scored[id],value);
}
const a=Uint8Array.of(0,0,255,255),b=Uint8Array.of(0,255,0,255),f=Uint8Array.of(0,255,255,0);
const independent=measure(a,b,f,4,1); // pairwise independent; triple is not
assert.equal(independent['q-arimoto'],0);assert.equal(independent['q-nava-2010'],0);
for(const id of ['hist-ks','hist-chi2','spearman','kendall']) close(independent[id],0);
close(independent['diff-en'],1.5);close(independent['hist-cor'],1);assert.equal(independent.qp,null);
const binary=measure(a,a,a,4,1),q=.1;
const h=(2**(1-q)-1)/(1-q),d2=(1-2**(q-1))/(1-q),d3=(1-2**(2*(q-1)))/(1-q);
close(binary['q-nava-2010'],2*d2/(3*h-3*d2+2*d3));
close(binary['q-arimoto'],6*(2**(1/3)-1));close(binary.spearman,1);close(binary.kendall,1);
const inverse=Uint8Array.of(255,255,0,0),anti=measure(a,a,inverse,4,1);
close(anti.spearman,-1);close(anti.kendall,-1);
const p=new Uint8Array(16),white=new Uint8Array(16).fill(255),flat=measure(p,p,white,4,4);
close(flat['hist-ks'],1);close(flat['hist-chi2'],4);close(flat['diff-en'],0);
assert.equal(flat['q-nava-2010'],null);assert.equal(flat.qp,null);
assert.equal(flat.spearman,null);assert.equal(flat.kendall,null);
assert.equal(measure(Uint8Array.from({length:256},(_,i)=>i),new Uint8Array(256),new Uint8Array(256),256,1)['hist-cor'],null);
assert.ok(supportsPhase(620,450));assert.ok(!supportsPhase(1025,512));assert.ok(!supportsPhase(4097,2));
assert.ok(supportsPhase(5000,1));
console.log('PASS 9 fusion additions: independent numerical references, ties, independence, symmetry, degeneracies and native FFT limits.');
