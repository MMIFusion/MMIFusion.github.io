/* Local, source-aware information and perceptual measures for registered grayscale images. */
(function(root) {
  'use strict';
  const pairMean=(x,y)=>x===null||y===null ? null : (x+y)/2;
  const doubles=n=>new Float64Array(n);
  const indices=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));

  // Radix-two FFT with a chirp convolution for arbitrary image dimensions.
  function radixPlan(n) {
    const cos=doubles(n/2),sin=doubles(n/2),reverse=new Uint32Array(n);
    for(let i=1;i<n;i++) reverse[i]=(reverse[i>>1]>>1)|((i&1)*(n>>1));
    for(let i=0;i<cos.length;i++){cos[i]=Math.cos(2*Math.PI*i/n);sin[i]=Math.sin(2*Math.PI*i/n);}
    return (re,im,inverse=false)=>{
      for(let i=0;i<n;i++) if(reverse[i]>i){const j=reverse[i];[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}
      for(let length=2;length<=n;length*=2){
        const half=length/2,step=n/length;
        for(let i=0;i<n;i+=length) for(let j=0;j<half;j++){
          const k=i+j,l=k+half,c=cos[j*step],s=(inverse?1:-1)*sin[j*step];
          const real=re[l]*c-im[l]*s,imaginary=re[l]*s+im[l]*c;
          re[l]=re[k]-real;im[l]=im[k]-imaginary;re[k]+=real;im[k]+=imaginary;
        }
      }
      if(inverse) for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}
    };
  }
  function fftPlan(n){
    if((n&(n-1))===0) return radixPlan(n);
    let size=1;while(size<2*n-1)size*=2;
    const fft=radixPlan(size),c=doubles(n),s=doubles(n),br=doubles(size),bi=doubles(size),ar=doubles(size),ai=doubles(size);
    for(let i=0;i<n;i++){
      const phase=Math.PI*((i*i)%(2*n))/n;
      br[i]=c[i]=Math.cos(phase);bi[i]=s[i]=Math.sin(phase);
      if(i){br[size-i]=br[i];bi[size-i]=bi[i];}
    }
    fft(br,bi);
    return (re,im,inverse=false)=>{
      ar.fill(0);ai.fill(0);
      for(let i=0;i<n;i++){
        const x=re[i],y=inverse?-im[i]:im[i];
        ar[i]=x*c[i]+y*s[i];ai[i]=y*c[i]-x*s[i];
      }
      fft(ar,ai);
      for(let i=0;i<size;i++){
        const x=ar[i],y=ai[i];ar[i]=x*br[i]-y*bi[i];ai[i]=x*bi[i]+y*br[i];
      }
      fft(ar,ai,true);
      for(let i=0;i<n;i++){
        re[i]=(ar[i]*c[i]+ai[i]*s[i])/(inverse?n:1);
        im[i]=(ai[i]*c[i]-ar[i]*s[i])/(inverse?-n:1);
      }
    };
  }
  function transforms(w,h){
    const xfft=fftPlan(w),yfft=w===h?xfft:fftPlan(h);
    const xr=doubles(w),xi=doubles(w),yr=doubles(h),yi=doubles(h);
    function fft2(r,i,inverse=false){
      for(let y=0;y<h;y++)xfft(r.subarray(y*w,(y+1)*w),i.subarray(y*w,(y+1)*w),inverse);
      for(let x=0;x<w;x++){
        for(let y=0;y<h;y++){yr[y]=r[y*w+x];yi[y]=i[y*w+x];}
        yfft(yr,yi,inverse);
        for(let y=0;y<h;y++){r[y*w+x]=yr[y];i[y*w+x]=yi[y];}
      }
    }
    // DCT-II via an even/odd permutation, a length-n DFT, and an orthonormal scale.
    function dctAxis(n,fft,re,im){
      const order=indices(n,k=>k<Math.ceil(n/2)?2*k:2*(n-k)-1);
      const c=indices(n,k=>Math.cos(Math.PI*k/(2*n))*Math.sqrt((k?2:1)/n));
      const s=indices(n,k=>Math.sin(Math.PI*k/(2*n))*Math.sqrt((k?2:1)/n));
      return (input,start,stride)=>{
        for(let k=0;k<n;k++){re[k]=input[start+order[k]*stride];im[k]=0;}
        fft(re,im);
        for(let k=0;k<n;k++)input[start+k*stride]=c[k]*re[k]+s[k]*im[k];
      };
    }
    const dx=dctAxis(w,xfft,xr,xi),dy=dctAxis(h,yfft,yr,yi);
    function dct2(input){
      const out=Float64Array.from(input);
      for(let y=0;y<h;y++)dx(out,y*w,1);
      for(let x=0;x<w;x++)dy(out,x,w);
      // Remove floating-point residues in constant and separable patterns.
      for(let k=0;k<out.length;k++)out[k]=Math.round(out[k]*1e8)/1e8;
      return out;
    }
    return {fft2,dct2};
  }

  // Local Fast-FMI. The extremal Fréchet coupling only has up to 2×9−1 nonzero cells.
  const entTerm=x=>x===0?0:-x*Math.log2(Math.abs(x));
  function patch(){return {v:doubles(9),p:doubles(9),cdf:doubles(9)};}
  function readPatch(m,image,i,w){
    let k=0,lo=Infinity,hi=-Infinity,total=0;
    for(let x=0;x<3;x++)for(let y=0;y<3;y++){const v=image[i+x+y*w];m.v[k++]=v;lo=Math.min(lo,v);hi=Math.max(hi,v);}
    for(let j=0;j<9;j++)total+=(m.p[j]=hi===lo?1:m.v[j]-lo);
    let c=0,mu=0,ss=0,spread=0,entropy=0;
    for(let j=0;j<9;j++){
      const p=m.p[j]/=total;c+=p;m.cdf[j]=c;mu+=j*p;ss+=j*j*p;spread+=(p-1/9)**2;entropy+=entTerm(p);
    }
    m.cdf[8]=1;m.mu=mu;m.sd=Math.sqrt(Math.max(0,ss-mu*mu));m.spread=spread;m.entropy=entropy;
  }
  // (1+d) log(1+d) − d, with its nonnegative Taylor form near independence.
  function relativeEntropyTerm(d){
    if(Math.abs(d)<.0001) return d*d*(.5+d*(-1/6+d*(1/12-d/20)));
    return d<=-1 ? 1 : (1+d)*Math.log1p(d)-d;
  }
  function localFmi(a,b,masses,xs,ys){
    let same=true,inner=0;
    for(let i=0;i<9;i++){if(a.v[i]!==b.v[i])same=false;inner+=(a.p[i]-1/9)*(b.p[i]-1/9);}
    if(same)return 1;
    if(!inner||!a.spread||!b.spread||!a.sd||!b.sd)return 0;
    const corr=inner/Math.sqrt(a.spread*b.spread);
    const step=corr>=0?1:-1;
    let i=0,j=step===1?0:8,lower=0,cells=0,exy=0;
    while(i<9&&j>=0&&j<9){
      const u=a.cdf[i],v=step===1?b.cdf[j]:(j?1-b.cdf[j-1]:1);
      const upper=Math.min(u,v),mass=upper-lower;
      if(mass>0){masses[cells]=mass;xs[cells]=i;ys[cells]=j;cells++;exy+=mass*i*j;}
      lower=upper;if(u<=v)i++;if(v<=u)j+=step;
    }
    const bound=exy-a.mu*b.mu;
    if(Math.abs(bound)<1e-14)return 0;
    const mix=corr*a.sd*b.sd/bound,t=1-mix;
    const marginal=a.entropy+b.entropy;
    let joint=entTerm(t)+t*marginal;
    for(let k=0;k<cells;k++){
      const base=t*a.p[xs[k]]*b.p[ys[k]];
      joint+=entTerm(base+mix*masses[k])-entTerm(base);
    }
    if(!marginal)return 0;
    let score=2*(marginal-joint)/marginal;
    if(score<1e-8 && mix>=0 && mix<=1){
      // D(J || P×Q) is stable when H(P)+H(Q) is almost equal to H(J).
      let outside=1, divergence=0;
      for(let k=0;k<cells;k++){
        const independent=a.p[xs[k]]*b.p[ys[k]];
        if(independent<=0) continue;
        outside-=independent;
        divergence+=independent*relativeEntropyTerm(mix*(masses[k]/independent-1));
      }
      divergence+=Math.max(0,outside)*relativeEntropyTerm(-mix);
      score=2*divergence/(marginal*Math.LN2);
    }
    // Fast-FMI can extrapolate beyond a probability mixture. Preserve its published
    // real-entropy values there, including scores materially above one.
    if(score<0 && score>=-32*Number.EPSILON)return 0;
    return mix>=0 && mix<=1 ? Math.min(1,score) : score;
  }
  function fmi(planes,w,h){
    if(w<3||h<3)return null;
    const m=planes.map(patch),mass=doubles(17),xs=new Uint8Array(17),ys=new Uint8Array(17);
    let sum=0;
    for(let y=0;y<h-2;y++)for(let x=0;x<w-2;x++){
      const i=y*w+x;
      for(let k=0;k<3;k++)readPatch(m[k],planes[k],i,w);
      sum+=localFmi(m[0],m[2],mass,xs,ys)+localFmi(m[1],m[2],mass,xs,ys);
    }
    return sum/(2*(w-2)*(h-2));
  }

  function sobelEdges(image,w,h){
    const energy=new Float32Array(image.length),axis=new Uint8Array(image.length);
    let total=0;
    for(let y=0;y<h;y++){
      const top=Math.max(0,y-1)*w,mid=y*w,bottom=Math.min(h-1,y+1)*w;
      for(let x=0;x<w;x++){
        const l=Math.max(0,x-1),r=Math.min(w-1,x+1),i=mid+x;
        const dx=image[top+r]-image[top+l]+2*(image[mid+r]-image[mid+l])+image[bottom+r]-image[bottom+l];
        const dy=image[bottom+l]-image[top+l]+2*(image[bottom+x]-image[top+x])+image[bottom+r]-image[top+r];
        energy[i]=dx*dx+dy*dy;
        total+=energy[i];
        axis[i]=(Math.abs(dx)>=Math.abs(dy)?1:0)|(Math.abs(dy)>=Math.abs(dx)?2:0);
      }
    }
    const cutoff=4*total/image.length;
    const edges=new Uint8Array(image.length);
    for(let i=0;i<energy.length;i++){
      const e=energy[i];
      if(e<=cutoff)continue;
      const x=i%w;
      // Replicate the border and keep the right/lower sample on equal peaks.
      if(((axis[i]&1) && e>=energy[x>0?i-1:i] && e>energy[x<w-1?i+1:i]) ||
         ((axis[i]&2) && e>=energy[i>=w?i-w:i] && e>energy[i+w<energy.length?i+w:i])) edges[i]=1;
    }
    return edges;
  }

  function edgeFmi(planes,w,h){
    const [a,b,f]=planes.map(image=>sobelEdges(image,w,h));
    const marginals=new Array(512),scores=new Map();
    const mass=doubles(17),xs=new Uint8Array(17),ys=new Uint8Array(17);
    function row(image,i){return image[i]|(image[i+1]<<1)|(image[i+2]<<2);}
    function code(image,i){return row(image,i)|(row(image,i+w)<<3)|(row(image,i+2*w)<<6);}
    function marginal(mask){
      if(!marginals[mask]){
        const plane=Uint8Array.from({length:9},(_,j)=>(mask>>j)&1);
        const m=patch();readPatch(m,plane,0,3);marginals[mask]=m;
      }
      return marginals[mask];
    }
    function score(left,right){
      if(left===right)return 1;
      if(!left||!right)return 0;
      const key=left*512+right;
      if(!scores.has(key))scores.set(key,localFmi(marginal(left),marginal(right),mass,xs,ys));
      return scores.get(key);
    }
    let total=0;
    for(let y=0;y<h-2;y++)for(let x=0;x<w-2;x++){
      const i=y*w+x,fc=code(f,i);
      total+=score(code(a,i),fc)+score(code(b,i),fc);
    }
    return total/(2*(w-2)*(h-2));
  }

  // Discrete Meyer analysis taps (PyWavelets dmey). Highpass follows the quadrature mirror.
  const meyerHalf=[-1.009999956941423e-12, 8.519459636796214e-09, -1.111944952595278e-08, -1.0798819539621958e-08, 6.066975741351135e-08, -1.0866516536735883e-07, 8.200680650386481e-08, 1.1783004497663934e-07, -5.506340565252278e-07, 1.1307947017916706e-06, -1.489549216497156e-06, 7.367572885903746e-07, 3.20544191334478e-06, -1.6312699734552807e-05, 6.554305930575149e-05, -0.0006011502343516092, -0.002704672124643725, 0.002202534100911002, 0.006045814097323304, -0.006387718318497156, -0.011061496392513451, 0.015270015130934803, 0.017423434103729693, -0.03213079399021176, -0.024348745906078023, 0.0637390243228016, 0.030655091960824263, -0.13284520043622938, -0.035087555656258346, 0.44459300275757724, 0.7445855923188063];
  const meyerLow=[0,...meyerHalf,...meyerHalf.slice(0,-1).reverse()];
  const meyerHigh=meyerLow.map((_,j)=>(j%2?1:-1)*meyerLow[61-j]);
  function waveletTiles(image,w,h){
    const W=Math.floor((w+61)/2),H=Math.floor((h+61)/2),stride=2*W;
    const tiles=doubles(4*W*H),lowRows=doubles(W*h),highRows=doubles(W*h);
    function mirror(k,n){const m=((k%(2*n))+2*n)%(2*n);return m<n?m:2*n-1-m;}
    // Cache symmetric extension indices in the filter footprint, independent of line number.
    const xIndex=Int32Array.from({length:2*W+61},(_,i)=>mirror(i-60,w));
    const yIndex=Int32Array.from({length:2*H+61},(_,i)=>mirror(i-60,h)*W);
    for(let y=0;y<h;y++)for(let x=0;x<W;x++){
      let low=0,high=0;
      for(let j=0;j<62;j++){
        const v=image[y*w+xIndex[2*x+61-j]];low+=v*meyerLow[j];high+=v*meyerHigh[j];
      }
      lowRows[y*W+x]=low;highRows[y*W+x]=high;
    }
    let lo=Infinity,hi=-Infinity;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      let ll=0,hl=0,lh=0,hh=0;
      for(let j=0;j<62;j++){
        const i=yIndex[2*y+61-j]+x,l=lowRows[i],t=highRows[i];
        ll+=l*meyerLow[j];hl+=l*meyerHigh[j];lh+=t*meyerLow[j];hh+=t*meyerHigh[j];
      }
      // MATLAB [cA,cH;cV,cD]: cH is high-pass on rows, low-pass on columns.
      const k=y*stride+x;tiles[k]=ll;tiles[k+W]=hl;tiles[k+H*stride]=lh;tiles[k+H*stride+W]=hh;
      lo=Math.min(lo,ll,hl,lh,hh);hi=Math.max(hi,ll,hl,lh,hh);
    }
    for(let k=0;k<tiles.length;k++)tiles[k]=hi===lo?1:Math.round(((tiles[k]-lo)/(hi-lo))*1e12)/1e12;
    return tiles;
  }
  function gradientX(image,w,h){
    const out=doubles(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,left=x>0?1:0,right=x+1<w?1:0;
      out[i]=(image[i+right]-image[i-left])/(left+right||1);
    }
    return out;
  }

  function subsampledIntegral(image,w,h){
    const W=Math.ceil(w/2),H=Math.ceil(h/2),stride=W+1,out=doubles(stride*(H+1));
    for(let y=0;y<H;y++){
      let row=0;
      for(let x=0;x<W;x++){
        const i=2*y*w+2*x,rx=2*x+1<w,ry=2*y+1<h;
        row+=(image[i]+(rx?image[i+1]:0)+(ry?image[i+w]:0)+(rx&&ry?image[i+w+1]:0))/4;
        out[(y+1)*stride+x+1]=row+out[y*stride+x+1];
      }
    }
    return out;
  }
  function haarPSI(planes,w,h){
    const integral=planes.map(p=>subsampledIntegral(p,w,h)),W=Math.ceil(w/2),H=Math.ceil(h/2),s=W+1;
    const coeff=doubles(9),totals=[0,0],weights=[0,0];
    const clip=(v,n)=>Math.max(0,Math.min(n,v));
    const rect=(p,x1,y1,x2,y2)=>p[y2*s+x2]-p[y1*s+x2]-p[y2*s+x1]+p[y1*s+x1];
    for(let y=0;y<H;y++)for(let x=0;x<W;x++)for(let direction=0;direction<2;direction++){
      for(let j=0;j<3;j++){
        const side=2<<j,half=side/2,x0=clip(x-half+1,W),y0=clip(y-half+1,H),x1=clip(x+half+1,W),y1=clip(y+half+1,H);
        for(let k=0;k<3;k++){
          const p=integral[k],box=rect(p,x0,y0,x1,y1);
          const small=direction?rect(p,x0,y0,x+1,y1):rect(p,x0,y0,x1,y+1);
          coeff[3*k+j]=Math.abs(2*small-box)/side;
        }
      }
      for(let k=0;k<2;k++){
        let local=0;
        for(let j=0;j<2;j++){
          const a=coeff[3*k+j],b=coeff[6+j];
          local+=(2*a*b+30)/(a*a+b*b+30);
        }
        const weight=Math.max(coeff[3*k+2],coeff[8]);weights[k]+=weight;totals[k]+=weight/(1+Math.exp(-2.1*local));
      }
    }
    const score=k=>{if(!weights[k])return null;const t=totals[k]/weights[k];return (Math.log(t/(1-t))/4.2)**2;};
    return pairMean(score(0),score(1));
  }

  function gaussianKernel(size,sigma,normalize){
    const g=indices(size,i=>Math.exp(-.5*((i-(size-1)/2)/sigma)**2));
    const z=normalize?g.reduce((x,y)=>x+y,0):sigma*Math.sqrt(2*Math.PI);
    return g.map(x=>x/z);
  }
  // Retain only the rows needed to filter the current output row.
  function validGaussian(planes,w,h,kernel,moments,visit){
    const k=kernel.length,n=w-k+1,step=moments?1:2,ch=moments?8:3;
    const ring=indices(k,()=>doubles(ch*Math.ceil(n/step))),out=doubles(ch);
    for(let y=0;y<h;y++){
      const row=ring[y%k];row.fill(0);
      for(let x=0;x<n;x+=step){
        const p=(x/step)*ch;
        for(let j=0;j<k;j++){
          const i=y*w+x+j,z=kernel[j],a=planes[0][i],b=planes[1][i],f=planes[2][i];
          row[p]+=z*a;row[p+1]+=z*b;row[p+2]+=z*f;
          if(moments){row[p+3]+=z*a*a;row[p+4]+=z*b*b;row[p+5]+=z*f*f;row[p+6]+=z*a*f;row[p+7]+=z*b*f;}
        }
      }
      const top=y-k+1;
      if(top<0||top%step)continue;
      for(let x=0;x<n;x+=step){
        out.fill(0);const p=(x/step)*ch;
        for(let j=0;j<k;j++){
          const row=ring[(top+j)%k],z=kernel[j];
          for(let t=0;t<ch;t++)out[t]+=z*row[p+t];
        }
        visit(out,x/step,top/step);
      }
    }
  }
  function viff(planes,w,h){
    if(Math.min(w,h)<41)return null;
    if(w>8192&&w>h){
      planes=planes.map(p=>{
        const rotated=new Uint8Array(w*h);
        for(let y=0;y<h;y++)for(let x=0;x<w;x++)rotated[x*h+y]=p[y*w+x];
        return rotated;
      });
      [w,h]=[h,w];
    }
    const weights=[1,0,.15,1],noise=.005*255*255,v=[0,0],gain=[0,0],cov=[0,0];let score=0;
    for(let level=0;level<4;level++){
      const size=(16>>level)+1,g=gaussianKernel(size,size/5,true);
      if(level){
        const W=Math.ceil((w-size+1)/2),H=Math.ceil((h-size+1)/2),next=planes.map(()=>doubles(W*H));
        validGaussian(planes,w,h,g,false,(m,x,y)=>{for(let k=0;k<3;k++)next[k][y*W+x]=m[k];});
        planes=next;w=W;h=H;
      }
      if(!weights[level])continue;
      let numerator=0,denominator=0;
      validGaussian(planes,w,h,g,true,m=>{
        const vf=Math.max(0,m[5]-m[2]*m[2]);
        for(let i=0;i<2;i++){
          const variance=Math.max(0,m[i+3]-m[i]*m[i]);v[i]=variance<1e-10?0:variance;
          cov[i]=m[6+i]-m[i]*m[2];
          gain[i]=!v[i]||vf<1e-10?0:Math.max(0,cov[i]/(v[i]+1e-10));
        }
        // Han selects the second source on equal gains (A=IR, B=VIS).
        const i=gain[0]<gain[1]-1e-10?0:1;
        const gain2=gain[i]*gain[i],residual=Math.max(1e-10,vf-gain[i]*cov[i]);
        numerator+=Math.log1p(gain2*v[i]/(residual+noise))/Math.LN10+1e-7;
        denominator+=Math.log1p(v[i]/noise)/Math.LN10+1e-7;
      });
      score+=weights[level]*numerator/denominator;
    }
    return score/2.15;
  }
  function range255(p){
    let lo=255,hi=0;for(const v of p){if(v<lo)lo=v;if(v>hi)hi=v;}
    if(lo===hi)return hi===0?p:null;
    return Uint8Array.from(p,v=>Math.floor((v-lo)*255/(hi-lo)+.5));
  }
  function gaussianSame(p,w,h,kernel){
    const mid=kernel.length>>1,tmp=doubles(w*h),out=doubles(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      let s=0;const row=y*w;
      for(let k=Math.max(-mid,-x);k<=Math.min(mid,w-1-x);k++)s+=kernel[k+mid]*p[row+x+k];
      tmp[row+x]=s;
    }
    for(let y=0;y<h;y++)for(let k=Math.max(-mid,-y);k<=Math.min(mid,h-1-y);k++){
      const src=(y+k)*w,dst=y*w,z=kernel[k+mid];
      for(let x=0;x<w;x++)out[dst+x]+=z*tmp[src+x];
    }
    return out;
  }
  function csfMetrics(planes,w,h,tf){
    // Independently normalize all three images, as in the Liu benchmark protocol.
    const scaled=planes.map(range255);
    if(scaled.includes(null))return {qcb:null,qcv:null};
    const n=w*h,cb=doubles(n),cv=doubles(n),bw=Math.ceil(w/16),blocks=bw*Math.ceil(h/16);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const r=Math.hypot(Math.min(y,h-y),Math.min(x,w-x)),r1=r/15,r2=r/4;
      cb[y*w+x]=Math.exp(-((r1/15.387)**2))-.7622*Math.exp(-((r1/1.3456)**2));
      cv[y*w+x]=2.6*(.0192+.144*r2)*Math.exp(-((.144*r2)**1.1));
    }
    const g2=gaussianKernel(31,2,false),g4=gaussianKernel(31,4,false);
    function contrast(plane){
      const p=Float64Array.from(plane),im=doubles(n);tf.fft2(p,im);
      for(let i=0;i<n;i++){p[i]*=cb[i];im[i]*=cb[i];}
      tf.fft2(p,im,true);
      const small=gaussianSame(p,w,h,g2),large=gaussianSame(p,w,h,g4);
      for(let i=0;i<n;i++){
        const c=Math.abs(small[i]/large[i]-1);
        small[i]=Number.isFinite(c)&&c>1e-12 ? c/(1+.0001/(c*c)) : 0;
      }
      return small;
    }
    const contrasts=scaled.map(contrast),[a,b,f]=contrasts;
    let sum=0,used=0;
    for(let i=0;i<n;i++){
      const aa=a[i]*a[i],bb=b[i]*b[i],s=aa+bb;
      if(s<=1e-24)continue;
      const match=(x,y)=>Math.max(x,y)?Math.min(x,y)/Math.max(x,y):1;
      sum+=(aa*match(a[i],f[i])+bb*match(b[i],f[i]))/s;used++;
    }
    let total=0,weight=0;
    for(let source=0;source<2;source++){
      const p=scaled[source],error=Float64Array.from(p,(v,i)=>v-scaled[2][i]),im=doubles(n);
      tf.fft2(error,im);
      for(let i=0;i<n;i++){error[i]*=cv[i];im[i]*=cv[i];}
      tf.fft2(error,im,true);
      const activity=doubles(blocks),energy=doubles(blocks);
      const sample=(x,y)=>x<0||x>=w||y<0||y>=h?0:p[y*w+x];
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const block=(y>>4)*bw+(x>>4),i=y*w+x;
        const dx=sample(x+1,y-1)+2*sample(x+1,y)+sample(x+1,y+1)-sample(x-1,y-1)-2*sample(x-1,y)-sample(x-1,y+1);
        const dy=sample(x-1,y+1)+2*sample(x,y+1)+sample(x+1,y+1)-sample(x-1,y-1)-2*sample(x,y-1)-sample(x+1,y-1);
        activity[block]+=(dx*dx+dy*dy)**2.5;energy[block]+=error[i]*error[i];
      }
      for(let j=0;j<blocks;j++){weight+=activity[j];total+=activity[j]*(energy[j]/256);}
    }
    return {qcb:used?sum/used:null,qcv:weight?total/weight:null};
  }
  const supportsFullTransform=(w,h)=>w*h<=2073600 && Math.max(w,h)<=8192;
  function measure(a,b,f,w,h){
    const planes=[a,b,f];
    // The FFT workspace and double-precision saliency maps dominate memory on phones.
    // Preserve full-resolution measurements in the other families when this limit is reached.
    const fftFits=supportsFullTransform(w,h);
    const tf=fftFits ? transforms(w,h) : null;
    const patches=w>=3&&h>=3;
    return {'fmi-pixel':fmi(planes,w,h),'fmi-grad':patches?fmi(planes.map(p=>gradientX(p,w,h)),w,h):null,
      'fmi-edge':patches?edgeFmi(planes,w,h):null,
      'fmi-dct':tf&&patches?fmi(planes.map(p=>tf.dct2(p)),w,h):null,
      'fmi-wavelet':tf&&patches?fmi(planes.map(p=>waveletTiles(p,w,h)),2*Math.floor((w+61)/2),2*Math.floor((h+61)/2)):null,
      haarpsi:haarPSI(planes,w,h),viff:viff(planes,w,h),
      ...(tf?csfMetrics(planes,w,h,tf):{qcb:null,qcv:null})};
  }
  root.MMIFusionPerceptual={measure,supportsFullTransform,transforms};
  if(typeof module==='object'&&module.exports)module.exports=root.MMIFusionPerceptual;
})(globalThis);
