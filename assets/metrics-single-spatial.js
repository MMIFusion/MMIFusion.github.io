/* Single-image spatial and transform-domain measures. All buffers exclude unnecessary image copies. */
(function (root) {
  'use strict';
  const logEnergy = histogram => {
    const total = histogram.reduce((sum,v)=>sum+v,0);
    if (!total) return null;
    let entropy = 0;
    for (const v of histogram) if (v>0) { const p=v/total; entropy-=p*Math.log2(p); }
    return entropy;
  };

  function blockingFactor(f,w,h) {
    if (Math.min(w,h)<8) return null;
    let boundary=0, interior=0, boundaryCount=0, interiorCount=0;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const i=y*w+x;
      if (x) {
        const squared=(f[i]-f[i-1])**2;
        if (x%8===0) {boundary+=squared;boundaryCount++;} else {interior+=squared;interiorCount++;}
      }
      if (y) {
        const squared=(f[i]-f[i-w])**2;
        if (y%8===0) {boundary+=squared;boundaryCount++;} else {interior+=squared;interiorCount++;}
      }
    }
    if (!boundaryCount || !interiorCount) return null;
    return 3*Math.max(0,boundary/boundaryCount-interior/interiorCount)/Math.log2(Math.min(w,h));
  }

  function localGradients(f,w,h) {
    const angles=new Float64Array(18), slope=[0,0], remaining=[0,0];
    let xx=0,xy=0,yy=0;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const i=y*w+x;
      if (x) {
        const d=f[i]-f[i-1];
        if (x>=5 && x+4<w) {
          const after=Math.abs(f[i+4]-f[i-5])/9;
          slope[0]+=Math.abs(d); remaining[0]+=Math.min(Math.abs(d),after);
        }
      }
      if (y) {
        const d=f[i]-f[i-w];
        if (y>=5 && y+4<h) {
          const after=Math.abs(f[i+4*w]-f[i-5*w])/9;
          slope[1]+=Math.abs(d); remaining[1]+=Math.min(Math.abs(d),after);
        }
      }
      if (!x || !y || x+1===w || y+1===h) continue;
      const dx=f[i+1]-f[i-1],dy=f[i+w]-f[i-w];
      xx+=dx*dx;xy+=dx*dy;yy+=dy*dy;
      if (dx || dy) {
        let angle=Math.atan2(dy,dx);
        if (angle<0) angle+=Math.PI;
        const bin=Math.floor(angle*18/Math.PI)%18;
        angles[bin]+=Math.sqrt(dx*dx+dy*dy);
      }
    }
    const blur = slope.flatMap((v,j)=>v ? [remaining[j]/v] : []);
    return {'blur-9':blur.length ? Math.max(...blur) : null,
      'bef-8':blockingFactor(f,w,h),
      'coher':xx+yy ? Math.min(1,Math.sqrt((xx-yy)**2+4*xy*xy)/(xx+yy)) : null,
      'ori-en':logEnergy(angles)};
  }

  function runLengths(f,w,h) {
    if (Math.min(w,h)<2) return {'glrlm-sre':null,'glrlm-lre':null,'glrlm-rp':null};
    let count=0,long=0,short=0;
    // Pool maximal runs in the four IBSI 2-D directions; a run of length 1 still counts.
    function line(i,stride,n) {
      let last=f[i]>>>4,length=1;
      for (let k=1;k<n;k++) {
        i+=stride;
        const level=f[i]>>>4;
        if (level===last) { length++; continue; }
        count++;long+=length*length;short+=1/(length*length);
        last=level;length=1;
      }
      count++;long+=length*length;short+=1/(length*length);
    }
    for (let y=0;y<h;y++) line(y*w,1,w);
    for (let x=0;x<w;x++) {
      line(x,w,h);
      line(x,w+1,Math.min(w-x,h));
      line(x,w-1,Math.min(x+1,h));
    }
    for (let y=1;y<h;y++) {
      const length=Math.min(w,h-y);
      line(y*w,w+1,length);line(y*w+w-1,w-1,length);
    }
    return {'glrlm-sre':short/count,'glrlm-lre':long/count,'glrlm-rp':count/(4*w*h)};
  }

  function wavelets(f,w,h) {
    // For a 2×2 square, sum/2 is the orthonormal Haar approximation coefficient.
    const hhCounts=new Uint32Array(511);
    let count=0, fine=0,coarse=0;
    const sums=new Float64Array(4), detail=new Float64Array(4);
    for(let y=0;y+1<h;y+=4) for(let x=0;x+1<w;x+=4) {
      for(let j=0;j<2;j++) for(let k=0;k<2;k++) {
        const row=y+2*j,col=x+2*k;
        if(row+1>=h || col+1>=w) continue;
        const i=row*w+col, a=f[i],b=f[i+1],c=f[i+w],d=f[i+w+1];
        const diag=a-b-c+d, horizontal=a+b-c-d, vertical=a-b+c-d;
        hhCounts[Math.abs(diag)]++;count++;
        sums[2*j+k]=(a+b+c+d)/2;
        detail[2*j+k]=(horizontal**2+vertical**2+diag**2)/4;
      }
      if(y+3<h && x+3<w) {
        const [a,b,c,d]=sums;
        coarse+=((a+b-c-d)**2+(a-b+c-d)**2+(a-b-c+d)**2)/4;
        fine+=detail[0]+detail[1]+detail[2]+detail[3];
      }
    }
    function at(rank) {
      let n=0;
      for(let k=0;k<hhCounts.length;k++) {n+=hhCounts[k];if(n>rank) return k;}
    }
    const sigma=count ? (at(Math.floor((count-1)/2))+at(Math.floor(count/2)))/(4*0.6744897501960817) : null;
    return {'haar-fine':fine+coarse ? fine/(fine+coarse) : null,'hh-mad':sigma};
  }

  // Sparse use of row/column symmetries evaluates an orthonormal 8-point DCT-II.
  const basis=Array.from({length:8},(_,k)=>Float64Array.from({length:4},(_,i)=>
    (k ? .5 : 1/Math.sqrt(8))*Math.cos(Math.PI*(2*i+1)*k/16)));
  function dctLine(values,start,step,out,dest,outStep) {
    for(let k=0;k<8;k++) {
      const sign=k%2 ? -1 : 1, c=basis[k];
      let value=0;
      for(let i=0;i<4;i++) value+=c[i]*(values[start+i*step]+sign*values[start+(7-i)*step]);
      out[dest+k*outStep]=value;
    }
  }
  function blocks(f,w,h) {
    const blockCount=Math.floor(w/8)*Math.floor(h/8);
    const result={'dct-en':null,'dct-hf':null,'rms-8':null,'en-8':null};
    if (!blockCount) return result;
    let rms=0,localEntropy=0;
    const spectrum=new Float64Array(64),rowDct=new Float64Array(64),dct=new Float64Array(64);
    const pixel=new Float64Array(64),freq=new Uint8Array(256);
    const entropyTerms=Float64Array.from({length:65},(_,i)=>i ? -(i/64)*Math.log2(i/64) : 0);
    for(let y=0;y+7<h;y+=8) for(let x=0;x+7<w;x+=8) {
      let sum=0,sum2=0;
      const offset=f[y*w+x];
      for(let j=0;j<8;j++) for(let i=0;i<8;i++) {
        const raw=f[(y+j)*w+x+i],p=raw-offset;
        freq[raw]++;pixel[j*8+i]=p;sum+=p;sum2+=p*p;
      }
      rms+=Math.sqrt(Math.max(0,sum2/64-(sum/64)**2));
      for(let i=0;i<64;i++) {
        const bin=pixel[i]+offset;
        if(freq[bin]) {localEntropy+=entropyTerms[freq[bin]];freq[bin]=0;}
      }
      for(let j=0;j<8;j++) dctLine(pixel,j*8,1,rowDct,j*8,1);
      for(let i=0;i<8;i++) dctLine(rowDct,i,8,dct,i,8);
      for(let i=1;i<64;i++) spectrum[i]+=dct[i]*dct[i];
    }
    const total=spectrum.reduce((a,b)=>a+b,0);
    if(total) {
      let high=0;
      for(let j=0;j<8;j++) for(let i=8-j;i<8;i++) high+=spectrum[8*j+i];
      result['dct-en']=logEnergy(spectrum);result['dct-hf']=high/total;
    }
    result['en-8']=localEntropy/blockCount;result['rms-8']=rms/blockCount;
    return result;
  }

  function measure(f,w,h) {
    if (!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||!f||f.length!==w*h)
      throw Error('单图空间统计需要完整的 8 位灰度图。');
    return {...localGradients(f,w,h),...runLengths(f,w,h),...wavelets(f,w,h),...blocks(f,w,h)};
  }
  root.MMIFusionSpatial={measure,blockingFactor};
  if(typeof module==='object'&&module.exports) module.exports=root.MMIFusionSpatial;
})(globalThis);
