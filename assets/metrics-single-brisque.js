/* Gray BRISQUE with the OpenCV 4.11 LIVE regression model. See BRISQUE-NOTICE.txt. */
(function(root) {
  'use strict';
  const file='brisque-live-4.11.bin', weights=774;
  const gauss=Array.from({length:7},(_,i)=>Math.exp(-.5*((i-3)/(7/6))**2));
  const norm=gauss.reduce((a,b)=>a+b,0);
  const f32=Math.fround;
  for(let i=0;i<7;i++) gauss[i]=f32(gauss[i]/norm);
  let model, pending;
  function decode(bytes) {
    if(bytes.byteLength!==117952 || String.fromCharCode(...bytes.subarray(0,8))!=='BRQ411v1') throw Error('invalid BRISQUE model');
    const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    let at=8;
    function floats(n) {
      return Float32Array.from({length:n},()=>{const v=data.getFloat32(at,true);at+=4;return v;});
    }
    const lo=floats(36),hi=floats(36),vectors=floats(weights*36);
    const alpha=Float64Array.from({length:weights},()=>{const v=data.getFloat64(at,true);at+=8;return v;});
    return {lo,hi,vectors,alpha,rho:data.getFloat64(at,true)};
  }
  function loadLocal() {
    if(!model && typeof process==='object' && process.versions?.node && typeof require==='function') {
      try{model=decode(require('node:fs').readFileSync(require('node:path').join(__dirname,file)));}catch{return false;}
    }
    return Boolean(model);
  }
  function loadModel() {
    if(model || loadLocal()) return Promise.resolve(true);
    if(typeof process==='object' && process.versions?.node) return Promise.resolve(false);
    if(pending) return pending;
    if(typeof fetch!=='function' || typeof AbortController!=='function') return Promise.resolve(false);
    // This runs in the page or its worker; both resolve the identical on-site model.
    const url=root.document ? new URL('assets/'+file,root.document.baseURI) : new URL(file,root.location.href);
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
    pending=Promise.resolve().then(()=>fetch(url,{signal:controller.signal})).then(async res=>{
      if(!res.ok) return false;
      model=decode(new Uint8Array(await res.arrayBuffer()));
      return true;
    }).catch(()=>false).finally(()=>{clearTimeout(timer);pending=null;});
    return pending;
  }

  // OpenCV INTER_CUBIC uses Keys' cubic kernel with a=-0.75 and half-pixel centres.
  function taps(index,original,size,offset,indices,weights){
    const center=f32((index+.5)*(original/size)-.5),base=Math.floor(center);
    const x=f32(center-base),u=f32(x+1),v=f32(1-x);
    // Keys cubic coefficients at the half-pixel centre, rounded like float32.
    const w0=f32(f32(f32(-.75*u+3.75)*u-6)*u+3);
    const middle=t=>f32(f32(f32(1.25*t-2.25)*t)*t+1);
    const w1=middle(x),w2=middle(v),w3=f32(f32(f32(1-w0)-w1)-w2);
    weights.set([w0,w1,w2,w3],offset);
    for(let j=0;j<4;j++) indices[offset+j]=Math.min(original-1,Math.max(0,base-1+j));
  }
  function reduce(input,w,h) {
    const width=Math.floor(w/2),height=Math.floor(h/2),out=new Float32Array(width*height);
    const block=Math.min(width,4096),idx=new Int32Array(4*block),kernel=new Float32Array(4*block);
    const rows=new Int32Array(4),coeffs=new Float32Array(4);
    for(let start=0;start<width;start+=block){
      const size=Math.min(width-start,block);
      for(let i=0;i<size;i++) taps(start+i,w,width,4*i,idx,kernel);
      for(let y=0;y<height;y++){
        taps(y,h,height,0,rows,coeffs);
        for(let i=0;i<size;i++){
          let sum=0;
          const reverse=start+i<width-width%4;
          for(let t=0;t<4;t++){
            const j=reverse ? 3-t : t;
            let line=0;
            for(let k=4*i;k<4*i+4;k++) line=f32(line+kernel[k]*input[rows[j]*w+idx[k]]);
            sum=f32(sum+coeffs[j]*line);
          }
          out[y*width+start+i]=sum;
        }
      }
    }
    return out;
  }
  function coefficients(input,w,h) {
    const out=new Float32Array(w*h);
    // OpenCV 4.11 uses float32, ordered horizontal taps, then symmetric vertical
    // pairs. Tiny differences in flat regions can change an AGGD sign count.
    const block=Math.min(w,4096), rowIds=new Int32Array(7);
    const means=Array.from({length:7},()=>new Float32Array(block));
    const squares=means.map(()=>new Float32Array(block));
    for(let start=0;start<w;start+=block){
      const tags=new Int32Array(7).fill(-1),width=Math.min(w-start,block);
      for(let y=0;y<h;y++){
        for(let k=0;k<7;k++){
          const row=Math.max(0,Math.min(h-1,y+k-3)),slot=row%7;
          rowIds[k]=slot;
          if(tags[slot]===row) continue;
          tags[slot]=row;
          for(let i=0;i<width;i++){
            let sum=0,sq=0;
            for(let j=0;j<7;j++){
              const x=Math.max(0,Math.min(w-1,start+i+j-3)),v=input[row*w+x];
              sum=f32(sum+gauss[j]*v);sq=f32(sq+gauss[j]*f32(v*v));
            }
            means[slot][i]=sum;squares[slot][i]=sq;
          }
        }
        for(let i=0;i<width;i++){
          let mu=f32(gauss[3]*means[rowIds[3]][i]),sq=f32(gauss[3]*squares[rowIds[3]][i]);
          for(let k=1;k<=3;k++){
            const lo=rowIds[3-k],hi=rowIds[3+k];
            mu=f32(mu+gauss[3-k]*f32(means[lo][i]+means[hi][i]));
            sq=f32(sq+gauss[3-k]*f32(squares[lo][i]+squares[hi][i]));
          }
          const index=y*w+start+i, sigma=f32(Math.sqrt(f32(sq-f32(mu*mu))));
          out[index]=f32(f32(input[index]-mu)/f32(sigma+f32(1/255)));
        }
      }
    }
    return out;
  }
  function features(input,w,h,natural) {
    const plane=coefficients(input,w,h),features=[];
    const grid=natural.shapeGrid();
    for(const [dx,dy] of [[0,0],[1,0],[0,1],[1,1],[1,-1]]) {
      let pos=0,neg=0,posSq=0,negSq=0,abs=0;
      for(let y=0;y<h;y++) for(let x=0;x<w;x++){
        const i=y*w+x;
        const v=dx===0 && dy===0 ? plane[i] :
          x+dx<w && y+dy>=0 && y+dy<h ? f32(plane[i]*plane[(y+dy)*w+x+dx]) : 0;
        if(v>0){pos++;posSq+=v*v;abs+=v;}
        else if(v<0){neg++;negSq+=v*v;abs-=v;}
      }
      if(!pos || !neg) return null;
      const left=Math.sqrt(negSq/neg),right=Math.sqrt(posSq/pos),ratio=left/right;
      const target=abs**2/((posSq+negSq)*plane.length)*(1+ratio**3)*(1+ratio)/(1+ratio**2)**2;
      const index=natural.nearestShape(target,grid.ratio);
      features.push((200+index)/1000);
      if(!dx&&!dy) features.push((left*left+right*right)/2);
      else features.push((right-left)*grid.betaScale[index]*grid.meanScale[index],left*left,right*right);
    }
    return features;
  }
  function measure(input,w,h) {
    if(Math.min(w,h)<4) return {brisque:null};
    if(!model && !loadLocal()) return {brisque:'model-unavailable'};
    const natural=root.MMIFusionNatural;
    if(input.every(v=>v===input[0])) return {brisque:null};
    const gray=Float32Array.from(input,v=>v*f32(1/255));
    const first=features(gray,w,h,natural);
    if(!first) return {brisque:null};
    const second=features(reduce(gray,w,h),Math.floor(w/2),Math.floor(h/2),natural);
    if(!second) return {brisque:null};
    const scaled=first.concat(second).map((v,j)=>f32(2*(f32(v)-model.lo[j])/(model.hi[j]-model.lo[j])-1));
    let prediction=-model.rho;
    for(let k=0;k<weights;k++){
      let distance=0;
      for(let d=0;d<36;d++) distance+=(scaled[d]-model.vectors[36*k+d])**2;
      prediction+=model.alpha[k]*Math.exp(-.05*distance);
    }
    return {brisque:Math.min(100,Math.max(0,prediction))};
  }
  root.MMIFusionBrisque={measure,loadModel};
  if(typeof module==='object' && module.exports) module.exports=root.MMIFusionBrisque;
})(globalThis);
