/* Local, full-resolution grayscale measurements. The same evaluator runs in a worker or on the page. */
(function (root) {
  'use strict';
  const mean2 = (a, b) => a === null || b === null ? null : (a + b) / 2;
  function grayscale(rgba, width, height) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || rgba.length !== width * height * 4) throw Error('图像尺寸无效');
    const gray = new Uint8Array(width * height);
    for (let i = 0; i < gray.length; i++) {
      const j = 4*i, alpha=rgba[j+3];
      const luminance=299*rgba[j]+587*rgba[j+1]+114*rgba[j+2];
      // Composite over white and round the exact rational result once, including half ties.
      gray[i]=Math.floor((alpha*luminance+(255-alpha)*255000+127500)/255000);
    }
    return gray;
  }
  function entropy(hist, n) {
    let result = 0;
    for (const count of hist) if (count) { const p = count/n; result -= p*Math.log2(p); }
    return result;
  }
  function sobel(a, i, w, out) {
    const gx = a[i-w+1]+2*a[i+1]+a[i+w+1] - a[i-w-1]-2*a[i-1]-a[i+w-1];
    const gy = a[i+w-1]+2*a[i+w]+a[i+w+1] - a[i-w-1]-2*a[i-w]-a[i-w+1];
    out[0] = Math.sqrt(gx*gx+gy*gy);
    out[1] = Math.atan2(gy,gx);
  }
  function single(f, w, h) {
    const n=f.length, hist=new Uint32Array(256), grad=[0,0];
    let sum=0, dx2=0, dy2=0, ag=0, edge=0, lo=255, hi=0;
    for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
      const i=y*w+x, v=f[i], dx=x ? v-f[i-1] : 0, dy=y ? v-f[i-w] : 0;
      hist[v]++; sum+=v; lo=Math.min(lo,v); hi=Math.max(hi,v);
      dx2+=dx*dx; dy2+=dy*dy;
      if(w>1 && h>1) {
        const gx=x===0 ? f[i+1]-v : x===w-1 ? dx : (f[i+1]-f[i-1])/2;
        const gy=y===0 ? f[i+w]-v : y===h-1 ? dy : (f[i+w]-f[i-w])/2;
        ag+=Math.sqrt((gx*gx+gy*gy)/2);
      }
      if(x && y && x+1<w && y+1<h) {sobel(f,i,w,grad);edge+=grad[0];}
    }
    const rf=w>1 ? dx2/(h*(w-1)) : 0, cf=h>1 ? dy2/(w*(h-1)) : 0;
    const mean=sum/n;
    let centeredSquares=0;
    for(let v=lo;v<=hi;v++) centeredSquares+=hist[v]*(v-mean)**2;
    return {en:entropy(hist,n),sd:Math.sqrt(centeredSquares/n),sf:Math.sqrt(rf+cf),
      ag:w>1&&h>1 ? ag/n : null,ei:w>2&&h>2 ? edge/((w-2)*(h-2)) : null,
      mean,dr:hi-lo,clip:100*(hist[0]+hist[255])/n};
  }
  function correlation(sx, sy, xx, yy, xy, n) {
    const centered=root.MMIFusionFusionExtra.centeredProduct;
    const vx=centered(sx,sx,xx,n), vy=centered(sy,sy,yy,n);
    return vx>0 && vy>0 ? Math.max(-1,Math.min(1,centered(sx,sy,xy,n)/Math.sqrt(vx*vy))) : null;
  }
  function edgeRetention(source, fused) {
    const mag=source[0], mf=fused[0];
    if (!mag) return 0;
    const strength=Math.min(mag,mf)/Math.max(mag,mf);
    const diff=Math.abs(source[1]-fused[1])%Math.PI;
    const angle=1-2*Math.min(diff,Math.PI-diff)/Math.PI;
    const qg=.9994/(1+Math.exp(-15*(strength-.5)));
    const qa=.9879/(1+Math.exp(-22*(angle-.8)));
    return mag*qg*qa;
  }
  // Sliding 8×8 uniform windows. Column sums provide all local moments in one pass.
  function structures(a,b,f,w,h) {
    const size=8, area=size*size;
    if(w<size || h<size) return {uiqi:null,qw:null};
    const columns=Array.from({length:8},()=>new Float64Array(w)), sums=new Float64Array(8);
    let uiqi=0, weighted=0, weights=0;
    function accumulate(y,sign) {
      for(let x=0;x<w;x++){
        const i=y*w+x, p=a[i],q=b[i],r=f[i];
        columns[0][x]+=sign*p; columns[1][x]+=sign*q; columns[2][x]+=sign*r;
        columns[3][x]+=sign*p*p; columns[4][x]+=sign*q*q; columns[5][x]+=sign*r*r;
        columns[6][x]+=sign*p*r; columns[7][x]+=sign*q*r;
      }
    }
    function quality(mx,my,vx,vy,cov) {
      const m=mx*mx+my*my, v=vx+vy;
      return (m ? 2*mx*my/m : 1)*(v ? 2*cov/v : 1);
    }
    for(let y=0;y<h;y++) {
      if(y>=size) accumulate(y-size,-1);
      accumulate(y,1);
      if(y<size-1) continue;
      sums.fill(0);
      for(let x=0;x<w;x++){
        for(let k=0;k<8;k++) sums[k]+=columns[k][x]-(x>=size ? columns[k][x-size] : 0);
        if(x<size-1) continue;
        const ma=sums[0]/area, mb=sums[1]/area, mf=sums[2]/area;
        const va=sums[3]/area-ma*ma, vb=sums[4]/area-mb*mb, vf=sums[5]/area-mf*mf;
        const af=sums[6]/area-ma*mf, bf=sums[7]/area-mb*mf;
        const qa=quality(ma,mf,va,vf,af), qb=quality(mb,mf,vb,vf,bf);
        uiqi+=qa+qb;
        const saliency=Math.max(va,vb);
        if(saliency) {weights+=saliency;weighted+=saliency*(va*qa+vb*qb)/(va+vb);}
      }
    }
    const pairs=2*(w-size+1)*(h-size+1);
    return {uiqi:uiqi/pairs,qw:weights ? weighted/weights : null};
  }
  function kernel(n,sigma=n/5) {
    const g=Array.from({length:n},(_,i)=>Math.exp(-.5*((i-(n-1)/2)/sigma)**2));
    const total=g.reduce((s,v)=>s+v);return g.map(v=>v/total);
  }
  // Separable valid Gaussian windows; keep at most k rows of intermediate moments.
  function gaussianRows(a,b,w,h,g,moments,visit) {
    const k=g.length, cols=w-k+1, step=moments ? 1 : 2, channels=moments ? 5 : 2;
    const rows=Array.from({length:k},()=>new Float64Array(Math.ceil(cols/step)*channels));
    const sums=new Float64Array(channels);
    for(let y=0;y<h;y++){
      const row=rows[y%k];row.fill(0);
      for(let x=0;x<cols;x+=step){
        const j=(x/step)*channels;
        for(let t=0;t<k;t++){
          const i=y*w+x+t, av=a[i],bv=b[i],z=g[t];
          row[j]+=z*av;row[j+1]+=z*bv;
          if(moments){row[j+2]+=z*av*av;row[j+3]+=z*bv*bv;row[j+4]+=z*av*bv;}
        }
      }
      const top=y-k+1;
      if(top<0 || top%step) continue;
      for(let x=0;x<cols;x+=step){
        sums.fill(0);const j=(x/step)*channels;
        for(let t=0;t<k;t++){
          const r=rows[(top+t)%k], z=g[t];
          for(let c=0;c<channels;c++) sums[c]+=z*r[j+c];
        }
        visit(x/step,top/step,sums);
      }
    }
  }
  function vifp(a,b,w,h) {
    if(Math.min(w,h)<41) return null;
    let numerator=0,denominator=0;
    for(const k of [17,9,5,3]){
      const g=kernel(k);
      if(k!==17) {
        const nw=Math.ceil((w-k+1)/2),nh=Math.ceil((h-k+1)/2);
        const nextA=new Float64Array(nw*nh),nextB=new Float64Array(nw*nh);
        gaussianRows(a,b,w,h,g,false,(x,y,m)=>{nextA[y*nw+x]=m[0];nextB[y*nw+x]=m[1];});
        a=nextA;b=nextB;w=nw;h=nh;
      }
      gaussianRows(a,b,w,h,g,true,(x,y,m)=>{
        let av=m[2]-m[0]*m[0],cov=m[4]-m[0]*m[1];
        const bv=Math.max(0,m[3]-m[1]*m[1]);
        // 降采样后平坦亮区的极小方差会放大相消误差。仅在这一小部分窗口直接求中心矩。
        if(k<17 && av>1e-11 && av<1e-3) {
          av=0;cov=0;
          for(let j=0;j<k;j++) for(let i=0;i<k;i++) {
            const t=(y+j)*w+x+i,da=a[t]-m[0],term=da*g[i]*g[j];
            av+=term*da;cov+=term*(b[t]-m[1]);
          }
        }
        if(av<1e-10) return;
        denominator+=Math.log1p(av/2);
        if(bv<1e-10 || cov<=0) return;
        const gain=cov/(av+1e-10), residual=Math.max(1e-10,bv-gain*cov);
        numerator+=Math.log1p(gain*gain*av/(residual+2));
      });
    }
    return denominator ? numerator/denominator : null;
  }
  function halfResolution(image,w,h) {
    // Replicate the last row/column for odd dimensions before 2×2 mean pooling.
    const width=Math.ceil(w/2), out=new Float64Array(width*Math.ceil(h/2));
    for(let y=0;y<h;y+=2) {
      const top=y*w, bottom=Math.min(y+1,h-1)*w;
      for(let x=0;x<w;x+=2) {
        const right=Math.min(x+1,w-1);
        out[(y/2)*width+x/2]=(image[top+x]+image[top+right]+image[bottom+x]+image[bottom+right])/4;
      }
    }
    return out;
  }
  function gaussianSSIM(a,b,w,h) {
    if(Math.min(w,h)<11) return {single:null,multi:null};
    const levels=Math.min(w,h)>=161 ? 5 : 1;
    const weights=[.0448,.2856,.3001,.2363,.1333], g=kernel(11,1.5);
    const c1=(.01*255)**2,c2=(.03*255)**2;
    let score=1,single;
    for(let level=0;level<levels;level++) {
      const last=level===weights.length-1;
      let total=0, singleSum=0;
      gaussianRows(a,b,w,h,g,true,(_x,_y,m)=>{
        const [mx,my,xx,yy,xy]=m;
        const contrast=(2*(xy-mx*my)+c2)/(Math.max(0,xx-mx*mx)+Math.max(0,yy-my*my)+c2);
        const local=level===0 || last ? contrast*(2*mx*my+c1)/(mx*mx+my*my+c1) : contrast;
        if(level===0) singleSum+=local;
        total+=last ? local : contrast;
      });
      const windows=(w-10)*(h-10);
      if(level===0) single=singleSum/windows;
      const avg=total/windows;
      score*=Math.min(1,Math.max(0,avg))**weights[level];
      if(level+1<levels) {
        a=halfResolution(a,w,h); b=halfResolution(b,w,h);
        w=Math.ceil(w/2); h=Math.ceil(h/2);
      }
    }
    return {single,multi:levels===5 ? score : null};
  }
  function jointSourceInformation(a,b,f) {
    // Five-bit bins keep the empirical three-way histogram compact and reproducible.
    const counts = length => new Uint32Array(length);
    const ha=counts(32), hb=counts(32), hf=counts(32);
    const hab=counts(1024), haf=counts(1024), hbf=counts(1024), habf=counts(32768);
    const n=f.length;
    for(let i=0;i<n;i++) {
      const x=a[i]>>>3, y=b[i]>>>3, z=f[i]>>>3;
      ha[x]++; hb[y]++; hf[z]++;
      hab[x*32+y]++; haf[x*32+z]++; hbf[y*32+z]++; habf[(x*32+y)*32+z]++;
    }
    const kl=root.MMIFusionFusionExtra.klMass;
    let pair=0, ir=0, vis=0;
    for(let x=0;x<32;x++) for(let y=0;y<32;y++){
      const xy=x*32+y, count=hab[xy];
      if(!count) continue;
      for(let z=0;z<32;z++){
        if(!hf[z]) continue;
        const joint=habf[32*xy+z];
        pair+=kl(joint*n,count*hf[z]);
        ir+=kl(joint*hb[y],count*hbf[y*32+z])/hb[y];
        vis+=kl(joint*ha[x],count*haf[x*32+z])/ha[x];
      }
    }
    return {'joint-mi':pair/(n*n*Math.LN2), 'cmi-ir':ir/(n*Math.LN2), 'cmi-vis':vis/(n*Math.LN2)};
  }
  function fusion(a,b,f,w,h,bySource) {
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||[a,b,f].some(p=>p.length!==w*h)) throw Error('三张图必须具有相同尺寸');
    const n=w*h;
    let sa=0,sb=0,sf=0,aa=0,bb=0,ff=0,ab=0,af=0,bf=0,edge=0,totalEdge=0;
    let absA=0,absB=0,sqA=0,sqB=0,edgeA=0,edgeB=0,weightA=0,weightB=0;
    const ga=[0,0],gb=[0,0],gf=[0,0];
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const i=y*w+x,p=a[i],q=b[i],r=f[i];
      sa+=p;sb+=q;sf+=r;aa+=p*p;bb+=q*q;ff+=r*r;ab+=p*q;af+=p*r;bf+=q*r;
      absA+=Math.abs(p-r);absB+=Math.abs(q-r);
      sqA+=(p-r)**2;sqB+=(q-r)**2;
      if(x&&y&&x+1<w&&y+1<h){
        sobel(a,i,w,ga);sobel(b,i,w,gb);sobel(f,i,w,gf);
        const qa=edgeRetention(ga,gf),qb=edgeRetention(gb,gf);
        edge+=qa+qb;totalEdge+=ga[0]+gb[0];
        edgeA+=qa;edgeB+=qb;weightA+=ga[0];weightB+=gb[0];
      }
    }
    const mse=(sqA+sqB)/(2*n),corrA=correlation(sa,sf,aa,ff,af,n),corrB=correlation(sb,sf,bb,ff,bf,n);
    const s1=correlation(sa,sf-sb,aa,ff+bb-2*bf,af-ab,n),s2=correlation(sb,sf-sa,bb,ff+aa-2*af,bf-ab,n);
    const aSSIM=gaussianSSIM(a,f,w,h), bSSIM=gaussianSSIM(b,f,w,h);
    const viA=vifp(a,f,w,h),viB=vifp(b,f,w,h),vifMean=mean2(viA,viB);
    const psnr=error=>error ? 10*Math.log10(255**2/error) : Infinity;
    // 保留两路原始分量。总 PSNR 与 RMSE 均由合并的 MSE 换算。
    if(bySource) Object.assign(bySource,{
      cc:[corrA,corrB],ssim:[aSSIM.single,bSSIM.single],'ms-ssim':[aSSIM.multi,bSSIM.multi],
      vif:[viA,viB],qabf:[weightA ? edgeA/weightA : null,weightB ? edgeB/weightB : null],
      mae:[absA/n,absB/n],mse:[sqA/n,sqB/n],rmse:[Math.sqrt(sqA/n),Math.sqrt(sqB/n)],
      psnr:[psnr(sqA/n),psnr(sqB/n)]
    });
    return {cc:mean2(corrA,corrB),scd:s1===null||s2===null ? null : s1+s2,qabf:totalEdge ? edge/totalEdge : null,
      ...jointSourceInformation(a,b,f),...structures(a,b,f,w,h),vif:vifMean===null ? null : 2*vifMean,vifp:vifMean,
      ssim:mean2(aSSIM.single,bSSIM.single),'ms-ssim':mean2(aSSIM.multi,bSSIM.multi),
      mse,rmse:Math.sqrt(mse),mae:(absA+absB)/(2*n),psnr:psnr(mse)};
  }
  function readGray(canvas,image) {
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0);
    return grayscale(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
  }
  function measureBase(planes,width,height,bySource) {
    if(!Array.isArray(planes) || ![1,3].includes(planes.length) ||
       !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width<1 || height<1 ||
       !planes.every(p=>p && p.length===width*height)) throw Error('请选择一张图或三张相同尺寸的图像');
    if(planes.length===1) {
      const f=planes[0];
      return {...single(f,width,height),...root.MMIFusionSingleExtra.measure(f,width,height)};
    }
    return {...fusion(...planes,width,height,bySource),...root.MMIFusionFusionExtra.measure(...planes,width,height,true,bySource)};
  }
  function measureExtended(planes,width,height,includeFinal=true) {
    if(planes.length===1) {
      return {...root.MMIFusionSpatial.measure(planes[0],width,height),
        ...root.MMIFusionNoRef.measure(planes[0],width,height), ...root.MMIFusionSingleSupplement.measure(planes[0],width,height),
        ...root.MMIFusionMatrix.measure(planes[0],width,height), ...root.MMIFusionNatural.measure(planes[0],width,height),
        ...(includeFinal ? root.MMIFusionBrisque.measure(planes[0],width,height) : {})};
    }
    return {...root.MMIFusionPerceptual.measure(...planes,width,height),
      ...root.MMIFusionQuality.measure(...planes,width,height), ...root.MMIFusionExposure.measure(...planes,width,height),
      ...root.MMIFusionSupplement.measure(...planes,width,height), ...root.MMIFusionVisual.measure(...planes,width,height),
      ...root.MMIFusionFusionAudit.measure(...planes,width,height,includeFinal)};
  }
  // Give the UI a chance to paint the other results before the final transform or model.
  async function finishPage(planes,width,height,basic,onPartial,signal) {
    const values={...basic,...measureExtended(planes,width,height,false)};
    if(onPartial) onPartial(values);
    if(root.document) await new Promise(resolve=>setTimeout(resolve,0));
    if(signal?.aborted) throw Error('已切换图像');
    if(planes.length===3) return {...values,qp:root.MMIFusionFusionAudit.phaseScore(...planes,width,height)};
    if(Math.min(width,height)<4 || basic.sd===0) return {...values,brisque:null};
    const available=await root.MMIFusionBrisque.loadModel();
    if(signal?.aborted) throw Error('已切换图像');
    return {...values,...(available ? root.MMIFusionBrisque.measure(planes[0],width,height) : {brisque:'model-unavailable'})};
  }
  function measure(planes,width,height,bySource) {
    return {...measureBase(planes,width,height,bySource),...measureExtended(planes,width,height)};
  }
  // Three-value API retained for existing consumers.
  function evaluate(rgba,w,h) {
    const {en,sd,sf}=single(grayscale(rgba,w,h),w,h);
    return {en,sd,sf};
  }
  function evaluateImage(canvas,image) {
    const {en,sd,sf}=single(readGray(canvas,image),canvas.width,canvas.height);return {en,sd,sf};
  }
  function fusedStatistics(plane,width,height) {
    const {en,sd,sf,ag}=single(plane,width,height);
    return {en,sd,sf,ag};
  }
  const api={evaluate,evaluateImage,grayscale,readGray,measure,measureBase,measureExtended,finishPage,fusedStatistics};
  root.FusionMetrics=api;
  if(typeof DedicatedWorkerGlobalScope!=='undefined' && root instanceof DedicatedWorkerGlobalScope){
    root.onmessage=async ({data})=>{
      if (!Array.isArray(data) && !data.images && !data.planes) {
        try {root.postMessage(evaluateImage(new OffscreenCanvas(data.width,data.height),data));}
        finally {data.close();}
        return;
      }
      const images=Array.isArray(data)?data:data.images || [];
      try {
        const {width,height}=images[0] || data;
        const planes=data.planes || images.map(image=>{
          if(image.width!==width || image.height!==height) throw Error('三张图的尺寸不同');
          return readGray(new OffscreenCanvas(width,height),image);
        });
        const bySource=data.reportFusedStats && planes.length===3 ? {} : null;
        const basic=measureBase(planes,width,height,bySource);
        if(bySource) Object.assign(basic,fusedStatistics(planes[2],width,height));
        if(data.progress) root.postMessage({partial:basic});
        const values=await finishPage(planes,width,height,basic,data.progress ? partial=>root.postMessage({partial}) : null);
        root.postMessage(bySource ? {values,bySource} : {values});
      }catch(error){root.postMessage({error:error.message});}
      finally{images.forEach(image=>image.close());}
    };
  }
  if(typeof module==='object'&&module.exports) module.exports=api;
})(typeof window==='object' ? window : globalThis);
