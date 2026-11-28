/* Grayscale two-exposure structural similarity after Ma, Zeng & Wang (2015). */
(function(root) {
  'use strict';
  const size=11, area=size*size, channels=9, boxChannels=[0,1,3,4,6];
  const kernel=Array.from({length:size},(_,i)=>Math.exp(-.5*((i-5)/1.5)**2));
  const mass=kernel.reduce((a,b)=>a+b,0);
  for(let i=0;i<size;i++)kernel[i]/=mass;
  const stabilizer=(.03*255)**2, weights=[.0448,.2856,.3001];

  function localScore(sum,g) {
    // Unweighted centered patch energies and scalar product determine the adaptive
    // ideal structure. The ideal is a linear combination of the two source patches.
    const aa=Math.max(0,sum[2]-sum[0]*sum[0]/area);
    const bb=Math.max(0,sum[3]-sum[1]*sum[1]/area);
    const ab=sum[4]-sum[0]*sum[1]/area;
    const la=Math.sqrt(aa), lb=Math.sqrt(bb);
    const rawR=(Math.sqrt(Math.max(0,aa+bb+2*ab))+Number.EPSILON)/(la+lb+Number.EPSILON);
    const p=Math.min(10,Math.tan(Math.min(1,rawR)*Math.PI/2));
    const ca=la+.001,cb=lb+.001;
    const wa=(ca/size)**p+Number.EPSILON, wb=(cb/size)**p+Number.EPSILON;
    let u=wa/((wa+wb)*ca), v=wb/((wa+wb)*cb);
    const energy=u*u*aa+v*v*bb+2*u*v*ab;
    // Opposing directions of exactly equal strength cancel; their ideal patch is flat.
    if(energy<=1e-14*(u*u*aa+v*v*bb)){u=0;v=0;}
    else{const scale=Math.max(ca,cb)/Math.sqrt(energy);u*=scale;v*=scale;}
    const va=Math.max(0,g[3]-g[0]*g[0]),vb=Math.max(0,g[4]-g[1]*g[1]);
    const vf=Math.max(0,g[5]-g[2]*g[2]);
    const vr=Math.max(0,u*u*va+v*v*vb+2*u*v*(g[6]-g[0]*g[1]));
    const cov=u*(g[7]-g[0]*g[2])+v*(g[8]-g[1]*g[2]);
    return (2*cov+stabilizer)/(vr+vf+stabilizer);
  }

  function scaleScore(a,b,f,w,h) {
    const cols=w-size+1;
    const rows=Array.from({length:size},()=>new Float64Array(cols*(channels+5)));
    const line=new Float64Array(w*channels), gauss=new Float64Array(channels);
    const boxes=new Float64Array(5), horizontal=new Float64Array(5);
    let result=0;
    for(let y=0;y<h;y++){
      horizontal.fill(0);
      const buf=rows[y%size];
      for(let x=0;x<w;x++){
        const i=y*w+x, j=x*channels, u=a[i],v=b[i],z=f[i];
        line[j]=u;line[j+1]=v;line[j+2]=z;
        line[j+3]=u*u;line[j+4]=v*v;line[j+5]=z*z;
        line[j+6]=u*v;line[j+7]=u*z;line[j+8]=v*z;
        for(let c=0;c<5;c++) horizontal[c]+=line[j+boxChannels[c]]-(x>=size?line[j-size*channels+boxChannels[c]]:0);
        if(x<size-1)continue;
        const left=x-size+1, off=left*(channels+5);
        buf.fill(0,off,off+channels);
        for(let dx=0;dx<size;dx++){
          const base=(left+dx)*channels,k=kernel[dx];
          for(let c=0;c<channels;c++) buf[off+c]+=k*line[base+c];
        }
        buf.set(horizontal,off+channels);
        if(y<size-1)continue;
        gauss.fill(0);boxes.fill(0);
        for(let dy=0;dy<size;dy++){
          const r=rows[(y-size+1+dy)%size],k=kernel[dy];
          for(let c=0;c<channels;c++)gauss[c]+=k*r[off+c];
          for(let c=0;c<5;c++)boxes[c]+=r[off+channels+c];
        }
        result+=localScore(boxes,gauss);
      }
    }
    return result/(cols*(h-size+1));
  }
  function reduce(image,w,h) {
    const nw=Math.ceil(w/2),out=new Float64Array(nw*Math.ceil(h/2));
    for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
      const i=y*w,j=Math.min(y+1,h-1)*w,k=Math.min(x+1,w-1);
      out[(y/2)*nw+x/2]=(image[i+x]+image[i+k]+image[j+x]+image[j+k])/4;
    }
    return out;
  }
  function measure(a,b,f,w,h){
    if(Math.min(w,h)<44)return {'mef-ssim':null};
    let score=1;
    const total=weights.reduce((s,v)=>s+v,0);
    for(let level=0;level<3;level++){
      const q=scaleScore(a,b,f,w,h);
      if(q<0)return {'mef-ssim':null};
      score*=q**(weights[level]/total);
      if(level<2){
        a=reduce(a,w,h);b=reduce(b,w,h);f=reduce(f,w,h);
        w=Math.ceil(w/2);h=Math.ceil(h/2);
      }
    }
    return {'mef-ssim':Math.min(1,score)};
  }
  root.MMIFusionExposure={measure};
  if(typeof module==='object' && module.exports) module.exports=root.MMIFusionExposure;
})(globalThis);
