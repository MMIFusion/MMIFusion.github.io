const assert = require('node:assert/strict');
const api = require('../assets/metrics-single-spatial.js');
const catalog = require('../data/metrics-single-spatial.json');
function frame(w,h,value) {
  return Uint8Array.from({length:w*h},(_,i)=>value(i%w,Math.floor(i/w)));
}
function near(v,w,tol=1e-9) {
  assert.ok(typeof v==='number'&&Math.abs(v-w)<=tol,`${v} != ${w}`);
}
const flat=frame(16,16,()=>127), a=api.measure(flat,16,16);
assert.deepEqual(Object.keys(a).sort(),catalog.map(x=>x.id.toLowerCase()).sort());
for (const k of ['blur-9','coher','ori-en','dct-en','dct-hf','haar-fine']) assert.equal(a[k],null);
for (const k of ['bef-8','en-8','rms-8','hh-mad']) near(a[k],0);
const tile=api.measure(frame(16,16,(x,y)=>255*((Math.floor(x/8)+Math.floor(y/8))%2)),16,16);
near(tile['bef-8'],3*255**2/4); near(tile['en-8'],0); near(tile['rms-8'],0); assert.equal(tile['dct-hf'],null);
const checker=api.measure(frame(16,16,(x,y)=>255*((x+y)%2)),16,16);
near(checker['hh-mad'],255/0.6744897501960817);near(checker['haar-fine'],1);near(checker['en-8'],1);near(checker['rms-8'],127.5);
near(checker['blur-9'],1/9); assert.equal(checker.coher,null); // Central differences cancel a pixel-period-two checkerboard.
const axis=api.measure(frame(16,16,x=>x),16,16);
near(axis['blur-9'],1);near(axis['coher'],1);near(axis['ori-en'],0);near(axis['dct-hf'],0);
near(axis['rms-8'],Math.sqrt(63/12));near(axis['en-8'],3);
const wave=api.measure(frame(16,16,(x,y)=>255*((Math.floor(x/2)+Math.floor(y/2))%2)),16,16);
near(wave['haar-fine'],0);near(wave['hh-mad'],0);
const two=api.measure(Uint8Array.of(0,0,0,0),2,2);
// 6 runs of length 2 and 4 singleton runs across all four directions.
near(two['glrlm-sre'],(6/4+4)/10);near(two['glrlm-lre'],(6*4+4)/10);
const sparse=api.measure(Uint8Array.of(9),1,1);
assert.ok(Object.values(sparse).every(v=>v===null));
assert.throws(()=>api.measure(flat,2,2));
// The IBSI first digital-phantom slice has 42, 14, 2, 1 runs of lengths 1..4.
const phantom=Uint8Array.from([1,4,4,1,1, 1,4,6,1,1, 4,1,6,4,1, 4,4,6,4,1], n=>16*(n-1));
const r=api.measure(phantom,5,4);
near(r['glrlm-rp'],59/80); near(r['glrlm-sre'],0.776012241054614); near(r['glrlm-lre'],2.23728813559322);
near(two['glrlm-rp'],10/16);
// All 16 GLRLM features use the same four-direction, merged matrix from IBSI.
for(const [suffix,expected] of Object.entries({
  lgre:.45386064030131823,hgre:13.033898305084747,srlge:.3301488282067378,srhge:10.912547080979284,
  lrlge:1.1461864406779663,lrhge:25.6271186440678,glnu:22.050847457627125,glnun:.3737431772479174,
  rlnu:33.30508474576273,rlnun:.5644929617925886,glv:3.6225222637173227,rlv:.39873599540361965,re:2.4669486710811035
})) near(r['glrlm-'+suffix],expected);
near(two['glrlm-glv'],0); near(two['glrlm-glnun'],1);
near(two['glrlm-glnu'],10);
console.log('PASS '+catalog.length+' spatial statistics, IBSI run-length matrix, analytical windows and tiny/constant cases.');
