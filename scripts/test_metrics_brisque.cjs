const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {inflateSync} = require('node:zlib');
const {createHash} = require('node:crypto');
const natural = require('../assets/metrics-single-natural.js');
const brisque = require('../assets/metrics-single-brisque.js');
const model = fs.readFileSync(require.resolve('../assets/brisque-live-4.11.bin'));
const source = fs.readFileSync(require.resolve('../assets/metrics-single-brisque.js'),'utf8');
assert.equal(createHash('sha256').update(model).digest('hex'),'7e22e93b61ce482dcdc3dbef0186639b86bd99080a1fd7ab98902638ff089907');

// Read the repository's existing 8-bit gray, noninterlaced TNO fixtures without
// downloading test assets or adding an image library to the site's CI.
function tno(role) {
  const png=fs.readFileSync(require.resolve('../assets/metric-samples/tno-'+role+'.png'));
  const w=png.readUInt32BE(16),h=png.readUInt32BE(20);
  assert.deepEqual([...png.subarray(24,29)],[8,0,0,0,0]);
  const chunks=[];
  for(let i=8;i<png.length;){
    const len=png.readUInt32BE(i);
    if(png.toString('ascii',i+4,i+8)==='IDAT') chunks.push(png.subarray(i+8,i+8+len));
    i+=len+12;
  }
  const raw=inflateSync(Buffer.concat(chunks)),pixels=new Uint8Array(w*h);
  function paeth(a,b,c){
    const p=a+b-c,da=Math.abs(p-a),db=Math.abs(p-b),dc=Math.abs(p-c);
    if(da<=db && da<=dc) return a;
    return db<=dc ? b : c;
  }
  for(let y=0;y<h;y++){
    const offset=y*(w+1),filter=raw[offset];
    for(let x=0;x<w;x++){
      const i=y*w+x,left=x?pixels[i-1]:0,up=y?pixels[i-w]:0,corner=x&&y?pixels[i-w-1]:0;
      let predictor=0;
      switch(filter){
        case 0: break;
        case 1: predictor=left;break;
        case 2: predictor=up;break;
        case 3: predictor=Math.floor((left+up)/2);break;
        case 4: predictor=paeth(left,up,corner);break;
        default: throw new Error('unsupported PNG filter');
      }
      pixels[i]=raw[offset+1+x]+predictor;
    }
  }
  return [pixels,w,h];
}

// cv2.quality.QualityBRISQUE_compute, opencv-contrib-python 4.11.0.86,
// with the upstream brisque_model_live.yml and brisque_range_live.yml.
const expected={ir:16.829179763793945,vis:37.18670654296875,fused:21.688961029052734};
for(const [role,gold] of Object.entries(expected)){
  const {brisque:value}=brisque.measure(...tno(role));
  assert.ok(Number.isFinite(value)&&Math.abs(value-gold)<.003,role+' vs OpenCV: '+value);
}
for(const v of [0,127,255]) assert.equal(brisque.measure(new Uint8Array(40*40).fill(v),40,40).brisque,null);
assert.equal(brisque.measure(new Uint8Array(16),2,8).brisque,null);
const ramp=Uint8Array.from({length:192*256},(_,i)=>i%256);
assert.equal(brisque.measure(ramp,256,192).brisque,null,'reference has four nonfinite features');

async function exerciseLoader(worker){
  const fakeOrigin='https://unit.invalid/project/',requests=[];
  let mode='missing';
  const globals={
    URL,AbortController,MMIFusionNatural:natural,
    document:worker?undefined:{baseURI:fakeOrigin+'metrics.html'},
    location:{href:fakeOrigin+'assets/metrics-core.js?v=10'},
    setTimeout:(fn,ms)=>{assert.equal(ms,8000);return setTimeout(fn,25);},clearTimeout,
    fetch:(url,{signal})=>{
      requests.push(url.href);
      if(mode==='cancel') return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('timeout'))));
      if(mode==='corrupt') return Promise.resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(77)});
      if(mode==='ok') return Promise.resolve({ok:true,arrayBuffer:async()=>model.buffer.slice(model.byteOffset,model.byteOffset+model.length)});
      return Promise.resolve({ok:false});
    }
  };
  const ctx=vm.createContext(globals);
  vm.runInContext(source,ctx);
  const instance=ctx.MMIFusionBrisque;
  assert.equal(requests.length,0,'no network access at module load');
  assert.equal(instance.measure(ramp,256,192).brisque,'model-unavailable');
  const first=instance.loadModel(),duplicate=instance.loadModel();
  assert.equal(first,duplicate,'one in-flight request shared by concurrent calls');
  assert.equal(await first,false);
  mode='cancel';assert.equal(await instance.loadModel(),false);
  mode='corrupt';assert.equal(await instance.loadModel(),false);
  mode='ok';assert.equal(await instance.loadModel(),true);
  assert.equal(await instance.loadModel(),true,'successful model reused');
  assert.equal(requests.length,4);
  assert.ok(requests.every(url=>url===fakeOrigin+'assets/brisque-live-4.11.bin'));
  const patterned=Uint8Array.from({length:73*65},(_,i)=>{const x=i%73,y=Math.floor(i/73);return 9*x+13*y+3*x*y+x*x;});
  assert.equal(instance.measure(patterned,73,65).brisque,100);
}
Promise.all([exerciseLoader(false),exerciseLoader(true),brisque.loadModel()]).then(results=>{
  assert.equal(results[2],true,'offline model');
  console.log('PASS BRISQUE: three real OpenCV golden values, flat/ramp cases, model integrity, page and worker loading, timeout and retry.');
}).catch(error=>{console.error(error);process.exitCode=1;});
