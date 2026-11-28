/* Published constants, local information, author pooling and size boundaries. */
const assert = require('node:assert/strict');
const {measure,supportsFullTransform} = require('../assets/metrics-fusion-perceptual.js');
const catalog = require('../data/metrics-fusion-perceptual.json');
const near=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),String(x)+' vs '+String(y));
const width=53,height=47,n=width*height;
const plane=fn=>Uint8Array.from({length:n},(_,i)=>fn(i%width,Math.floor(i/width)));
const a=plane((x,y)=>(x*19+y*37+x*y*7)%256), b=plane((x,y)=>(x*11+y*3+x*y*5+70)%256);
const f=Uint8Array.from(a,(v,i)=>(v+b[i]+1)>>1), black=new Uint8Array(n);

// Independently calculated with NumPy covariance/CDF arrays, complex FFTs,
// and Gaussian arrays; the Haar score also agrees with the authors' implementation.
const expected={'fmi-pixel':.3818167404387405,'fmi-grad':.41155411388319024,'fmi-dct':.3902978567435336,'fmi-wavelet':.4149206431852651,
  haarpsi:.5519828724264215,viff:.1298739442857406,qcb:.6001916251025582,qcv:1847.5808002927486};
const odd=measure(a,b,f,width,height);
assert.deepEqual(Object.keys(odd).sort(),catalog.map(row=>row.id.toLowerCase()).sort());
for(const [k,v] of Object.entries(expected)) near(odd[k],v);
const ident=measure(a,a,a,width,height);
for(const k of Object.keys(ident)) near(ident[k],k==='qcv'?0:1);
const swapped=measure(b,a,f,width,height);
for(const k of Object.keys(expected).filter(k=>k!=='viff')) near(odd[k],swapped[k]);

// The second source explicitly wins VIFF ties. Equal zero gain does not
// imply equal source variance and is distinguishable by a constant fusion.
const tie=measure(a,black,black,width,height),reversed=measure(black,a,black,width,height);
near(tie.viff,1); near(reversed.viff,2.3120198316447353e-6,1e-11);
assert.equal(reversed.qcb,0);assert.ok(reversed.qcv>0);
const zeros=measure(black,black,black,width,height);
for(const k of ['fmi-pixel','fmi-grad','fmi-dct','fmi-wavelet','viff'])near(zeros[k],1);
for(const k of ['haarpsi','qcb','qcv'])assert.equal(zeros[k],null);
const tiny=Uint8Array.of(0),one=measure(tiny,tiny,tiny,1,1);
assert.equal(one.viff,null);assert.equal(one['fmi-grad'],null);
assert.ok(supportsFullTransform(1920,1080));
assert.ok(!supportsFullTransform(1921,1080));assert.ok(!supportsFullTransform(8193,1));
const stripe=Uint8Array.from({length:8193},(_,i)=>i%256);
const long=measure(stripe,stripe,stripe,8193,1);
for(const k of ['fmi-dct','fmi-wavelet','qcv','qcb'])assert.equal(long[k],null);
near(long.haarpsi,1);
console.log('PASS 8 feature and perceptual fusion measures, numerical references, identity, black sources, VIFF ties and Fourier work limits.');
