/* 8-bit grayscale fusion diagnostics. Formula editions and input conventions are in the catalogue. */
(function(root){
  'use strict';
  const levels=256;
  const supportsPhase=(w,h)=>Math.min(w,h)<2 || (w*h<=524288 && Math.max(w,h)<=4096);
  function histogram(x){
    const counts=new Uint32Array(levels);
    for(const value of x) counts[value]++;
    return counts;
  }
  function ranks(hist,n){
    let prefix=0;
    return Float64Array.from(hist,count=>{
      const rank=(2*prefix+count-n)/n;
      prefix+=count;
      return rank;
    });
  }
  function entropy(hist,n,order){
    let value=0;
    for(const count of hist) if(count){
      const p=count/n;
      value+=order===1?-p*Math.log2(p):p*Math.expm1((order-1)*Math.log(p))/(1-order);
    }
    return value;
  }
  const q=.1;
  // Generalized KL generator, retaining near-independent signals without
  // subtracting two sums which both round to one. Empty observed cells count.
  function tsallisCell(observed,expected){
    if(!observed) return expected;
    const d=(observed-expected)/expected;
    if(Math.abs(d)<.0001) return expected*q*d*d*(.5+(q-2)*d/6+(q-2)*(q-3)*d*d/24);
    return expected*(q*d-Math.expm1(q*Math.log1p(d)))/(1-q);
  }
  function pair(a,b,ha,hb,onlyDivergence=false){
    const n=a.length,joint=new Uint32Array(65536);
    if(onlyDivergence){
      for(let i=0;i<n;i++) joint[256*a[i]+b[i]]++;
      let divergence=0;
      for(let x=0;x<256;x++) if(ha[x]) for(let y=0;y<256;y++) if(hb[y]){
        divergence+=tsallisCell(joint[x*256+y],ha[x]*hb[y]/n)/n;
      }
      return {divergence};
    }
    const difference=new Uint32Array(511);
    for(let k=0;k<n;k++){
      joint[a[k]*256+b[k]]++;
      difference[a[k]-b[k]+255]++;
    }
    const ra=ranks(ha,n),rb=ranks(hb,n),previous=new Uint32Array(256);
    let xy=0,xx=0,yy=0,kendall=0,seen=0,untiedA=0,untiedB=0;
    let ks=0,cumulative=0,chi=0,hxy=0,hxx=0,hyy=0;
    let arimotoExcess=0,navaDivergence=0;
    for(let i=0;i<256;i++){
      const x=ha[i],y=hb[i],dx=x-n/256,dy=y-n/256;
      xx+=x*ra[i]**2; yy+=y*rb[i]**2;
      untiedA+=x*(n-x)/2; untiedB+=y*(n-y)/2;
      cumulative+=x-y;ks=Math.max(ks,Math.abs(cumulative)/n);
      if(x+y) chi+=2*(x-y)**2/((x+y)*n);
      hxy+=dx*dy;hxx+=dx*dx;hyy+=dy*dy;
      if(!x) continue;
      let less=0;
      for(let j=0;j<256;j++){
        const c=joint[256*i+j],expected=x*hb[j]/n;
        if(expected){
          // For alpha=3/2, r^alpha-1-alpha*(r-1)=(sqrt(r)-1)^2*(sqrt(r)+1/2).
          const ratio=c/expected,rootRatio=Math.sqrt(ratio);
          arimotoExcess+=expected/n*((ratio-1)/(rootRatio+1))**2*(rootRatio+.5);
        }
        if(expected) navaDivergence+=tsallisCell(c,expected)/n;
        if(c){
          xy+=c*ra[i]*rb[j];kendall+=c*(2*less+previous[j]-seen);
        }
        less+=previous[j];
      }
      for(let j=0;j<256;j++) previous[j]+=joint[256*i+j];
      seen+=x;
    }
    return {spearman:xx&&yy?xy/Math.sqrt(xx*yy):null,
      kendall:untiedA&&untiedB?kendall/Math.sqrt(untiedA*untiedB):null,
      'hist-ks':ks,'hist-chi2':chi,'hist-cor':hxx&&hyy?hxy/Math.sqrt(hxx*hyy):null,
      'diff-en':entropy(difference,n,1),
      arimoto:3*Math.expm1((2/3)*Math.log1p(arimotoExcess)),
      divergence:navaDivergence};
  }
  // Count a three-way histogram one F level at a time. Storage remains bounded
  // (256² counters plus pixel indices), including for megapixel random inputs.
  function tripleDivergence(a,b,f,ha,hb,hf){
    const n=f.length,offset=new Uint32Array(257);
    for(let i=0;i<256;i++) offset[i+1]=offset[i]+hf[i];
    const next=offset.slice(),order=new Uint32Array(n),counts=new Uint32Array(65536);
    const occupied=new Uint16Array(65536);
    for(let i=0;i<n;i++) order[next[f[i]]++]=i;
    let sum=0;
    for(let k=0;k<256;k++){
      let used=0;
      for(let idx=offset[k];idx<offset[k+1];idx++){
        const i=order[idx],cell=256*a[i]+b[i];
        if(counts[cell]++===0) occupied[used++]=cell;
      }
      let missingPairMass=n*n;
      for(let j=0;j<used;j++){
        const cell=occupied[j],mass=ha[cell>>>8]*hb[cell&255];
        missingPairMass-=mass;
        sum+=tsallisCell(counts[cell],(mass/n)*(hf[k]/n))/n;
        counts[cell]=0;
      }
      sum+=(missingPairMass/n)*(hf[k]/n)/n;
    }
    return sum;
  }

  // Zhao et al.'s three phase features, with the window, noise compensation
  // and moment convention used in the Liu et al. benchmark implementation.
  function accumulate(state,filters,fft2,angle){
    const n=state.real.length,responses=[],even=new Float64Array(n),odd=new Float64Array(n);
    const amp=new Float64Array(n),peak=new Float64Array(n),fine=new Float64Array(n);
    for(let s=0;s<4;s++){
      const re=new Float64Array(n),im=new Float64Array(n),filter=filters.filters[s];
      for(let i=0;i<n;i++){re[i]=state.real[i]*filter[i];im[i]=state.imag[i]*filter[i];}
      fft2(re,im,true);
      responses.push({re,im});
      for(let i=0;i<n;i++){
        const power=re[i]*re[i]+im[i]*im[i],magnitude=Math.sqrt(power);
        if(!s) fine[i]=power;
        even[i]+=re[i];odd[i]+=im[i];amp[i]+=magnitude;
        peak[i]=Math.max(peak[i],magnitude);
      }
    }
    fine.sort();
    const threshold=filters.noiseGain*Math.sqrt((fine[n>>1]+fine[(n-1)>>1])/2);
    const cosine=Math.cos(angle),sine=Math.sin(angle);
    for(let i=0;i<n;i++){
      const e=even[i],o=odd[i];
      let deviation=0;
      for(const r of responses) deviation+=Math.abs(r.re[i]*o-r.im[i]*e);
      const energy=Math.max(0,(e*e+o*o-deviation)/(Math.sqrt(e*e+o*o)+.0001)-threshold);
      const width=amp[i]/(peak[i]+.0001)/4;
      const weighted=energy/(1+Math.exp((.5-width)*10));
      const pc=amp[i]?weighted/amp[i]:0;
      state.pc[i]+=weighted;state.total[i]+=amp[i];
      state.xx[i]+=(pc*cosine)**2;state.yy[i]+=(pc*sine)**2;state.xy[i]+=pc*pc*cosine*sine;
    }
  }
  const gaussian=Float64Array.from({length:11},(_,i)=>Math.exp(-.5*((i-5)/1.5)**2));
  const norm=gaussian.reduce((a,b)=>a+b);
  for(let i=0;i<11;i++) gaussian[i]/=norm;
  function blur(data,w,h){
    const n=w*h,temp=new Float64Array(n),result=new Float64Array(n);
    for(let d=-5;d<=5;d++){
      const coefficient=gaussian[d+5],lo=Math.max(0,-d),hi=Math.min(w,w-d);
      for(let y=0;y<h;y++) for(let i=y*w+lo,end=y*w+hi;i<end;i++) temp[i]+=coefficient*data[i+d];
    }
    for(let d=-5;d<=5;d++){
      const coefficient=gaussian[d+5],offset=d*w;
      for(let i=w*Math.max(0,-d),end=w*Math.min(h,h-d);i<end;i++) result[i]+=coefficient*temp[i+offset];
    }
    return result;
  }
  function featureCorrelation(a,b,f,masks,choose,w,h,count){
    const n=f.length,mean=blur(f,w,h);
    const variance=blur(f.map(v=>v*v),w,h);
    for(let i=0;i<n;i++) variance[i]-=mean[i]*mean[i];
    const best=new Float64Array(n).fill(-Infinity);
    for(let j=0;j<3;j++){
      const mask=masks[j],source=new Float64Array(n);
      for(let i=0;i<n;i++) if(mask[i]) source[i]=j===0?a[i]:j===1?b[i]:choose[i]?a[i]:b[i];
      const m=blur(source,w,h),square=blur(source.map(v=>v*v),w,h);
      const cross=blur(source.map((v,i)=>v*f[i]),w,h);
      for(let i=0;i<n;i++){
        const covariance=cross[i]-m[i]*mean[i],v=square[i]-m[i]*m[i];
        const value=mask[i]?(covariance+.0001)/(Math.sqrt(Math.abs(v*variance[i]))+.0001):0;
        best[i]=Math.max(best[i],value);
      }
    }
    return best.reduce((sum,value)=>sum+value,0)/count;
  }
  function phaseScore(a,b,f,w,h){
    const n=w*h;
    if(Math.min(w,h)<2 || !supportsPhase(w,h)) return null;
    const states=new Map(),active=[];
    for(const pixels of new Set([a,b,f])){
      const state={pc:new Float64Array(n),xx:new Float64Array(n),yy:new Float64Array(n),xy:new Float64Array(n)};
      states.set(pixels,state);
      if(!pixels.every(v=>v===pixels[0])){
        state.real=Float64Array.from(pixels);state.imag=new Float64Array(n);state.total=new Float64Array(n);
        active.push(state);
      }
    }
    if(!states.get(a).real && !states.get(b).real) return null;
    const {fft2}=root.MMIFusionPerceptual.transforms(w,h);
    for(const state of active) fft2(state.real,state.imag);
    const bank=root.MMIFusionVisual.constructBank(w,h,true);
    for(let k=0;k<6;k++){
      const angle=k*Math.PI/6,filters=root.MMIFusionVisual.directedFilters(bank,w,h,angle,6);
      for(const state of active) accumulate(state,filters,fft2,angle);
    }
    for(const state of states.values()){
      for(let i=0;i<n;i++){
        state.pc[i]/=(state.total?state.total[i]:0)+.0001;
        const x=state.xx[i]/3,y=state.yy[i]/3,z=state.xy[i]/6;
        const gap=Math.hypot(x-y,z)+.0001;
        state.xx[i]=(x+y+gap)/2;state.yy[i]=(x+y-gap)/2;
      }
      // Correlation windows only need the three resulting feature maps.
      state.real=null;state.imag=null;state.total=null;state.xy=null;
    }
    const A=states.get(a),B=states.get(b),F=states.get(f);
    const choose=new Uint8Array(n),masks=Array.from({length:3},()=>new Uint8Array(n));
    let count=0;
    for(let i=0;i<n;i++){
      choose[i]=A.pc[i]>B.pc[i];masks[0][i]=A.pc[i]>.1;masks[1][i]=B.pc[i]>.1;
      count+=masks[2][i]=masks[0][i]||masks[1][i];
    }
    if(!count) return null;
    return ['pc','xx','yy'].reduce((score,key)=>
      score*featureCorrelation(A[key],B[key],F[key],masks,choose,w,h,count),1);
  }
  function measure(a,b,f,w,h,includePhase=true){
    const ha=histogram(a),hb=histogram(b),hf=histogram(f),af=pair(a,f,ha,hf),bf=pair(b,f,hb,hf);
    const values={};
    for(const id of ['spearman','kendall','hist-ks','hist-chi2','hist-cor','diff-en']){
      values[id]=af[id]===null||bf[id]===null?null:(af[id]+bf[id])/2;
    }
    const numerator=af.divergence+bf.divergence;
    const denominator=[ha,hb,hf].reduce((total,hist)=>total+entropy(hist,f.length,q),0)-
      pair(a,b,ha,hb,true).divergence-numerator+2*tripleDivergence(a,b,f,ha,hb,hf);
    values['q-nava-2010']=denominator>1e-12?numerator/denominator:null;
    values['q-arimoto']=af.arimoto+bf.arimoto;
    if(includePhase) values.qp=phaseScore(a,b,f,w,h);
    return values;
  }
  root.MMIFusionFusionAudit={measure,phaseScore,supportsPhase};
  if(typeof module==='object' && module.exports) module.exports=root.MMIFusionFusionAudit;
})(globalThis);
