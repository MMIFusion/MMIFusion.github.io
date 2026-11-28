/* Grayscale FSIM, Zhang et al. (2011); phase congruency after Kovesi (1999).
   Based on the published model. Links and range conventions are in the catalogue. */
(function (root) {
  'use strict';
  const downsampleFactor=(w,h)=>Math.max(1,Math.round(Math.min(w,h)/256));
  function supportsTransform(w,h) {
    if(Math.min(w,h)<2) return true; // A one-pixel-wide plane is undefined before any FFT.
    const factor=downsampleFactor(w,h);
    const width=Math.ceil(w/factor),height=Math.ceil(h/factor);
    return width*height<=262144 && Math.max(width,height)<=4096;
  }

  // Sample the original authors' zero-extended box convolution at its MATLAB
  // 'same' centres. For even widths the centres lie half a pixel to the right.
  function reduce(input,w,h,factor) {
    if(factor===1) return input;
    const width=Math.ceil(w/factor),height=Math.ceil(h/factor);
    const out=new Float64Array(width*height),left=Math.floor((factor-1)/2);
    for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
      const x0=x*factor-left,y0=y*factor-left;
      let sum=0;
      for(let row=Math.max(0,y0);row<Math.min(h,y0+factor);row++) {
        for(let col=Math.max(0,x0);col<Math.min(w,x0+factor);col++) sum+=input[row*w+col];
      }
      out[y*width+x]=sum/(factor*factor);
    }
    return out;
  }
  function scharr(input,w,h) {
    const g=new Float64Array(input.length);
    function pixel(x,y) { return x<0||x>=w||y<0||y>=h ? 0 : input[y*w+x]; }
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const nw=pixel(x-1,y-1),ne=pixel(x+1,y-1),sw=pixel(x-1,y+1),se=pixel(x+1,y+1);
      const gx=3*(ne+se-nw-sw)+10*(pixel(x+1,y)-pixel(x-1,y));
      const gy=3*(sw+se-nw-ne)+10*(pixel(x,y+1)-pixel(x,y-1));
      g[y*w+x]=Math.sqrt(gx*gx+gy*gy)/16;
    }
    return g;
  }
  function frequency(i,n) {return (i<Math.ceil(n/2)?i:i-n)/(n-n%2);}

  // The original Zhao toolbox uses fftshift and divides by the full axis
  // length for its Butterworth window, including odd dimensions.
  function zhaoLowCoordinate(i,n) {
    const k=(i+n%2)%n;
    return (k<Math.ceil(n/2)?k:k-n)/n;
  }
  function constructBank(w,h,zhao=false) {
    const n=w*h;
    const theta=new Float64Array(n);
    const radial=Array.from({length:4},()=>new Float64Array(n));
    const radialDen=2*Math.log(.55)**2;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const i=y*w+x,u=frequency(x,w),v=frequency(y,h),r=Math.sqrt(u*u+v*v);
      theta[i]=Math.atan2(-v,u);
      if(!r) continue;
      const lowRadius=zhao?Math.hypot(zhaoLowCoordinate(x,w),zhaoLowCoordinate(y,h)):r;
      const low=1/(1+(lowRadius/.45)**30);
      for(let s=0;s<4;s++) radial[s][i]=low*Math.exp(-(Math.log(r*(zhao?3*2.1**s:6*2**s))**2)/radialDen);
    }
    return {theta,radial};
  }
  function directedFilters(bank,w,h,angle,orientations=4) {
    const n=w*h, den=2*(Math.PI/orientations/1.2)**2;
    const filters=bank.radial.map(()=>new Float64Array(n)), total=new Float64Array(n);
    let firstPower=0;
    for(let i=0;i<n;i++) {
      const d=Math.abs(bank.theta[i]-angle),distance=Math.min(d,2*Math.PI-d);
      const gain=Math.exp(-(distance*distance)/den);
      for(let s=0;s<4;s++) {
        const value=bank.radial[s][i]*gain;
        filters[s][i]=value;total[i]+=value;
      }
      firstPower+=filters[0][i]**2;
    }
    // Parseval: the energy of the sum of the real spatial kernels is the
    // sum of squared Hermitian-even frequency responses (unitary scaling).
    let filterEnergy=0;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const mirror=(y===0?0:h-y)*w+(x===0?0:w-x);
      filterEnergy+=((total[y*w+x]+total[mirror])/2)**2;
    }
    return {filters,noiseGain:firstPower ? Math.sqrt(filterEnergy/firstPower/Math.LN2)*
      (Math.sqrt(Math.PI/2)+2*Math.sqrt(2-Math.PI/2))/1.7 : 0};
  }
  function accumulateDirection(state,bank,fft2,n) {
    const responses=[],sumE=new Float64Array(n),sumO=new Float64Array(n),finePower=new Float64Array(n);
    for(let s=0;s<4;s++) {
      const re=new Float64Array(n),im=new Float64Array(n),filter=bank.filters[s];
      for(let i=0;i<n;i++) {re[i]=state.real[i]*filter[i];im[i]=state.imag[i]*filter[i];}
      fft2(re,im,true);
      responses.push({re,im});
      for(let i=0;i<n;i++) {
        const power=re[i]*re[i]+im[i]*im[i];
        if(s===0) finePower[i]=power;
        state.amplitude[i]+=Math.sqrt(power);sumE[i]+=re[i];sumO[i]+=im[i];
      }
    }
    finePower.sort();
    const middle=n>>1,median=(finePower[middle]+finePower[(n-1)>>1])/2;
    const threshold=Math.sqrt(median)*bank.noiseGain;
    for(let i=0;i<n;i++) {
      const e=sumE[i],o=sumO[i],norm=Math.sqrt(e*e+o*o)+.0001;
      let deviation=0;
      for(const response of responses) deviation+=Math.abs(response.re[i]*o-response.im[i]*e);
      state.energy[i]+=Math.max(0,(e*e+o*o-deviation)/norm-threshold);
    }
  }

  function fsimPair(a,b) {
    let mass=0,score=0;
    for(let i=0;i<a.phase.length;i++) {
      const p=a.phase[i],q=b.phase[i],g=a.grad[i],j=b.grad[i],weight=Math.max(p,q);
      score+=weight*(2*p*q+.85)/(p*p+q*q+.85)*(2*g*j+160)/(g*g+j*j+160);
      mass+=weight;
    }
    return mass ? score/mass : null;
  }
  function measure(a,b,f,w,h) {
    if(Math.min(w,h)<2 || !supportsTransform(w,h)) return {fsim:null};
    const factor=downsampleFactor(w,h),width=Math.ceil(w/factor),height=Math.ceil(h/factor),n=width*height;
    const unique=[...new Set([a,b,f])],records=new Map(),active=[];
    const {fft2}=root.MMIFusionPerceptual.transforms(width,height);
    for(const input of unique) {
      const pixels=reduce(input,w,h,factor);
      const record={grad:scharr(pixels,width,height),phase:new Float64Array(n)};
      records.set(input,record);
      if(pixels.every(value=>value===pixels[0])) continue;
      const state={real:Float64Array.from(pixels),imag:new Float64Array(n),
        amplitude:new Float64Array(n),energy:record.phase};
      fft2(state.real,state.imag);active.push(state);
    }
    if(active.length) {
      const bank=constructBank(width,height);
      for(let o=0;o<4;o++) {
        const direction=directedFilters(bank,width,height,o*Math.PI/4);
        for(const state of active) accumulateDirection(state,direction,fft2,n);
      }
      for(const state of active) for(let i=0;i<n;i++) {
        state.energy[i]=state.amplitude[i] ? state.energy[i]/state.amplitude[i] : 0;
      }
    }
    const af=fsimPair(records.get(a),records.get(f)),bf=fsimPair(records.get(b),records.get(f));
    return {fsim:af===null||bf===null ? null : (af+bf)/2};
  }
  root.MMIFusionVisual={measure,supportsTransform,constructBank,directedFilters};
  if(typeof module==='object' && module.exports) module.exports=root.MMIFusionVisual;
})(globalThis);
