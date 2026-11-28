const assert = require('node:assert/strict');
require('../assets/metrics-single-spatial.js');
const {measure} = require('../assets/metrics-fusion-supplement.js');
const definitions = require('../data/metrics-fusion-supplement.json');

function near(actual, expected) {
  assert.ok(Math.abs(actual-expected) < 1e-10, `${actual} != ${expected}`);
}
function fixture(w,h) {
  const a=Uint8Array.from({length:w*h},(_,i)=>(i*13+(i%7)**2+1)%256);
  const b=Uint8Array.from(a,(_,i)=>(i*5+(i%11)**2+23)%256);
  return [a,b,Uint8Array.from(a,(v,i)=>(v+b[i])>>1)];
}

// Direct patch-level definition independent of the production summed-area calculation.
// Count the pixels reached by a pair explicitly, including repeated and diagonal displacements.
function localQuality(a,b,f) {
  function moments(p) {
    const average=p.reduce((s,v)=>s+v,0)/64;
    return [average,p.reduce((s,v)=>s+(v-average)**2,0)/64];
  }
  const [ma,va]=moments(a), [mb,vb]=moments(b), [mf,vf]=moments(f);
  function sourceScore(source,mean,variance) {
    let highest=-Infinity, lowest=Infinity;
    for (let dy=0;dy<8;++dy) for (let dx=dy ? -7 : 1;dx<8;++dx) {
      const covered=new Set();
      let xx=0,xf=0,ff=0;
      for (let y=0;y+dy<8;++y) for (let x=0;x<8;++x) {
        if (x+dx<0 || x+dx>=8) continue;
        const i=8*y+x,j=8*(y+dy)+x+dx;
        covered.add(i);covered.add(j);
        const u=source[i]-source[j],v=f[i]-f[j];
        xx+=u*u;xf+=u*v;ff+=v*v;
      }
      if (covered.size<48) continue;
      const rho=xx && ff ? xf/Math.sqrt(xx*ff) : 1;
      highest=Math.max(highest,rho); lowest=Math.min(lowest,rho);
    }
    const luminance=mean || mf ? 2*mean*mf/(mean**2+mf**2) : 1;
    const contrast=variance || vf ? 2*Math.sqrt(variance*vf)/(variance+vf) : 1;
    return (Math.abs(lowest)>highest ? lowest : highest)*luminance*contrast;
  }
  const sa=sourceScore(a,ma,va), sb=sourceScore(b,mb,vb);
  return {score:va+vb ? (va*sa+vb*sb)/(va+vb) : (sa+sb)/2, weight:Math.max(va,vb)};
}
function directCQ(planes,w,h) {
  let weighted=0, weights=0, total=0;
  for (let y=0;y<h-7;++y) for (let x=0;x<w-7;++x) {
    const patches=planes.map(p=>Array.from({length:64},(_,i)=>p[(y+(i>>3))*w+x+(i%8)]));
    const {score,weight}=localQuality(...patches);
    weighted+=score*weight;weights+=weight;total+=score;
  }
  return weights ? weighted/weights : total/((w-7)*(h-7));
}

// Independent PyWavelets dwt2 Haar coefficients and a literal enumeration of all adjacent
// pixel pairs in the Yim–Bovik definition, for both even and incomplete image boundaries.
for (const [w,h,qm,psnr] of [[16,12,.053642163759287036,13.86612114361288],
                               [19,23,.09306980379474603,13.46313684431756]]) {
  const planes=fixture(w,h), result=measure(...planes,w,h);
  near(result['q-m'],qm);near(result['psnr-b'],psnr);
  near(result['cq-m'],directCQ(planes,w,h));
  assert.deepEqual(Object.keys(result).sort(),definitions.map(r=>r.id.toLowerCase()).sort());
  const [a,b,f]=planes, swapped=measure(b,a,f,w,h);
  for(const key of Object.keys(result)) near(result[key],swapped[key]);
}

const [texture]=fixture(16,16), same=measure(texture,texture,texture,16,16);
near(same['q-m'],3); near(same['cq-m'],1);
const flat=new Uint8Array(256).fill(80), bright=new Uint8Array(256).fill(90);
const constant=measure(flat,flat,bright,16,16);
assert.equal(constant['q-m'],null);
near(constant['cq-m'],2*80*90/(80**2+90**2));near(constant['psnr-b'],20*Math.log10(255/10));
assert.equal(measure(flat,flat,flat,16,16)['psnr-b'],Infinity);
const ramp=Uint8Array.from({length:64},(_,i)=>i*4+1);
near(measure(ramp,ramp,ramp.map(x=>254-x),8,8)['cq-m'],-1);
near(measure(flat,texture,texture,16,16)['cq-m'],1);
near(measure(texture,flat,texture,16,16)['cq-m'],1);

// Both directions of the 8x8 grid have 100 levels of contrast. Even an identical
// reference carries the nonzero output blocking penalty 100^2*log2(8)/log2(16).
const grid=Uint8Array.from({length:256},(_,i)=>100*(((i%16>>3)+(i>>7))%2));
near(measure(grid,grid,grid,16,16)['psnr-b'],10*Math.log10(255**2/7500));
const tiny=new Uint8Array(9);
assert.ok(Object.values(measure(tiny,tiny,tiny,3,3)).every(v=>v===null));
assert.throws(()=>measure(texture,texture,tiny,16,16));

console.log('PASS three supplemental fusion metrics, wavelet reference, direct directional windows, blocking penalty, source symmetry and degenerate cases.');
