/* Untrained grayscale image quality statistics. Calculations use native image resolution. */
(function (root) {
  'use strict';
  const sizes=[1,2,4,8,16,25,50,100,200];
  const linear=Float64Array.from({length:256},(_,k)=>(k/255)**2.2);
  const kernel=Float64Array.from({length:7},(_,k)=>Math.exp(-.5*((k-3)/(7/6))**2));
  const norm=kernel.reduce((a,b)=>a+b); for(let i=0;i<7;i++) kernel[i]/=norm;

  function globalContrast(f,w,h) {
    if(w*h<2) return null;
    let total=0;
    for(const [idx,size] of sizes.entries()){
      const cols=Math.ceil(w/size), rows=Math.ceil(h/size);
      if(cols*rows===1) break;
      const previous=new Float64Array(cols);
      let sum=0;
      for(let y=0;y<rows;y++){
        let left=0;
        for(let x=0;x<cols;x++){
          const x0=x*size,y0=y*size,x1=Math.min(w,x0+size),y1=Math.min(h,y0+size);
          let light=0;
          for(let yy=y0;yy<y1;yy++) for(let xx=x0;xx<x1;xx++) light+=linear[f[yy*w+xx]];
          light=100*Math.sqrt(light/((x1-x0)*(y1-y0)));
          const degree=(x>0)+(x+1<cols)+(y>0)+(y+1<rows);
          if(x){const neighbor=1+(x>1)+(y>0)+(y+1<rows);sum+=Math.abs(light-left)*(1/degree+1/neighbor);}
          if(y){const neighbor=(x>0)+(x+1<cols)+1+(y>1);sum+=Math.abs(light-previous[x])*(1/degree+1/neighbor);}
          previous[x]=light;left=light;
        }
      }
      // 首层相邻像素差全为零时，整图恒定。边界块像素数不同，继续求均值会带入舍入误差。
      if(idx===0 && sum===0) return 0;
      const k=(idx+1)/9;
      total+=((-.406385*k+.334573)*k+.0877526)*sum/(rows*cols);
    }
    return total;
  }

  function enhancement(f,w,h){
    let ame=0,emee=0,valid=0,blocks=0;
    for(let y0=0;y0+8<=h;y0+=8) for(let x0=0;x0+8<=w;x0+=8){
      let low=255,high=0;
      for(let y=y0;y<y0+8;y++) for(let x=x0;x<x0+8;x++){
        const v=f[y*w+x];low=Math.min(low,v);high=Math.max(high,v);
      }
      if(high>low){ame-=20*Math.log((high-low)/(high+low));valid++;}
      const ratio=(high+1)/(low+1);
      emee+=ratio*Math.log(ratio);blocks++;
    }
    return {ame:valid?ame/valid:null,emee:blocks?emee/blocks:null};
  }

  function spreadWidth(f,w,h){
    if(w<3||h<3) return null;
    const sobel=i=>f[i-w+1]+2*f[i+1]+f[i+w+1]-f[i-w-1]-2*f[i-1]-f[i+w-1];
    let energy=0;
    for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){const g=sobel(y*w+x);energy+=g*g;}
    if(!energy) return null;
    const cut=2*Math.sqrt(energy/((w-2)*(h-2))), response=new Float64Array(w);
    let pixels=0,edges=0;
    for(let y=1;y<h-1;y++){
      const start=y*w;
      for(let x=1;x<w-1;x++) response[x]=sobel(start+x);
      for(let x=1;x<w-1;x++){
        const g=response[x],a=Math.abs(g),sign=Math.sign(g);
        if(a<=cut||a<=Math.abs(response[x-1])||a<Math.abs(response[x+1])) continue;
        let lo=x,hi=x;
        while(lo>0&&(f[start+lo]-f[start+lo-1])*sign>0) lo--;
        while(hi+1<w&&(f[start+hi+1]-f[start+hi])*sign>0) hi++;
        if(hi>lo){pixels+=hi-lo;edges++;}
      }
    }
    return edges?pixels/edges:null;
  }

  function reflect(i,n){const t=i%(2*n);return t<n?t:2*n-1-t;}
  function variance(sum,squares,n){return Math.max(0,(squares-sum*sum/n)/(n-1));}

  function piqe(f,w,h){
    if(Math.min(w,h)<16) return null;
    let peak=0;for(const v of f) peak=Math.max(peak,v);
    if(!peak) return 100;
    const lut=Float64Array.from({length:256},(_,v)=>{
      const q=255*v/peak,k=Math.floor(q);return q-k===.5 ? k+(k%2) : Math.round(q);
    });
    const W=Math.ceil(w/16)*16,H=Math.ceil(h/16)*16,B=128;
    let active=0,distortion=0;
    for(let sy=0;sy<H;sy+=B) for(let sx=0;sx<W;sx+=B){
      const nx=Math.min(B,W-sx),ny=Math.min(B,H-sy);
      const means=new Float64Array((ny+6)*nx), squares=new Float64Array(means.length);
      const data=new Float64Array(ny*nx);
      const xs=Int32Array.from({length:nx+6},(_,i)=>reflect(Math.min(W-1,Math.max(0,sx+i-3)),w));
      for(let y=0;y<ny+6;y++){
        const off=reflect(Math.min(H-1,Math.max(0,sy+y-3)),h)*w;
        for(let x=0;x<nx;x++){
          let m=0,s=0;
          for(let k=0;k<7;k++){const v=lut[f[off+xs[x+k]]];m+=kernel[k]*v;s+=kernel[k]*v*v;}
          means[y*nx+x]=m;squares[y*nx+x]=s;
        }
      }
      for(let y=0;y<ny;y++) for(let x=0;x<nx;x++){
        let mu=0,ex2=0;
        for(let k=0;k<7;k++){const i=(y+k)*nx+x;mu+=kernel[k]*means[i];ex2+=kernel[k]*squares[i];}
        const v=lut[f[reflect(sy+y,h)*w+xs[x+3]]];
        data[y*nx+x]=(v-mu)/(1+Math.sqrt(Math.abs(ex2-mu*mu)));
      }
      for(let by=0;by<ny;by+=16) for(let bx=0;bx<nx;bx+=16){
        let sum=0,sq=0,sc=0,qc=0,ss=0,qs=0;
        const base=by*nx+bx;
        for(let y=0;y<16;y++) for(let x=0;x<16;x++){
          const v=data[base+y*nx+x];sum+=v;sq+=v*v;
          if(x===7||x===8){sc+=v;qc+=v*v;}
          else{ss+=v;qs+=v*v;}
        }
        const v=variance(sum,sq,256);
        if(v<.1) continue;
        active++;
        const surround=variance(ss,qs,224), center=variance(sc,qc,32);
        const ratio=surround ? Math.sqrt(center/surround) : center ? Infinity : 0;
        const sigma=Math.sqrt(v), beta=Number.isFinite(ratio) ? Math.abs(sigma-ratio)/Math.max(sigma,ratio) : 1;
        if(sigma>2*beta) distortion+=v;
        const flatSegment=(from,step)=>{
          for(let start=0;start<=10;start++){
            let s=0,q=0;
            for(let j=0;j<6;j++){const a=data[from+(start+j)*step];s+=a;q+=a*a;}
            if(variance(s,q,6)<.01) return true;
          }
          return false;
        };
        if(flatSegment(base,1)||flatSegment(base+15*nx,1)||flatSegment(base,nx)||flatSegment(base+15,nx)) distortion+=1-v;
      }
    }
    return 100*(1+distortion)/(1+active);
  }
  function measure(f,w,h){
    return {gcf:globalContrast(f,w,h),'edge-width':spreadWidth(f,w,h),...enhancement(f,w,h),piqe:piqe(f,w,h)};
  }
  root.MMIFusionNoRef={measure};
  if(typeof module==='object'&&module.exports)module.exports=root.MMIFusionNoRef;
})(globalThis);
