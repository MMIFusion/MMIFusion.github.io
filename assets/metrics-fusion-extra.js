/* Eight-bit source-aware metrics. All large spatial filters scan in rows. */
(function (root) {
  'use strict';
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const counts = size => new Uint32Array(size);
  function entropy(hist, n) {
    let h = 0;
    for (const c of hist) if (c) h -= c/n * Math.log2(c/n);
    return h;
  }

  function distribution(x, f, n) {
    let overlap=0, hellSq=0, js=0, w1=0, cdfDiff=0, relativeEntropy=0;
    let sharedKL=0, sharedDelta=0;
    for (let j=0; j<256; j++) {
      const u=x[j], v=f[j], d=u-v;
      overlap+=Math.min(u,v);
      if (d) {
        // Rationalize sqrt(u)-sqrt(v) and evaluate both KL terms in count
        // space. For almost identical histograms their leading orders cancel.
        const m=(u+v)/2;
        hellSq+=(d/(Math.sqrt(u)+Math.sqrt(v)))**2;
        js+=klMass(u,m)+klMass(v,m);
        const term=klMass(u,v);
        relativeEntropy+=u && !v ? Infinity : term;
        if (u && v) {sharedKL+=term;sharedDelta+=d;}
      }
      cdfDiff+=d; w1+=Math.abs(cdfDiff);
    }
    const scale=n*Math.LN2;
    // VIFB drops nonshared bins: retain the signed linear contribution there.
    return {'hist-i':overlap/n, hell:Math.sqrt(hellSq/(2*n)), 'js-d':Math.min(1,Math.sqrt(js/(2*scale))),
      w1:w1/n, ce:(sharedKL+sharedDelta)/scale, oce:relativeEntropy/scale};
  }

  // One term of generalized KL. The masses have a common scale and can be
  // integer count products, so exact independence stays exactly zero.
  function klMass(observed, expected) {
    if (!expected || observed===expected) return 0;
    if (!observed) return expected;
    const d=(observed-expected)/expected;
    if (Math.abs(d)<0.001) return expected*d*d*(0.5+d*(-1/6+d*(1/12-d/20)));
    return expected*((1+d)*Math.log1p(d)-d);
  }

  // For 8-bit integer signals, remove the nearest integer means before the
  // fractional correction. Sparse changes on a bright background retain their precision.
  function centeredProduct(sx,sy,xy,n) {
    const x=Math.round(sx/n), y=Math.round(sy/n);
    const dx=sx-n*x, dy=sy-n*y;
    return (xy-x*sy-y*dx)-dx*(dy/n);
  }

  function pairInformation(joint, left, right, n, withDetails=true) {
    const q=1.85;
    let kl=0, tsallis=0, variation=0, jointEntropy=0;
    for (let i=0; i<left.length; i++) {
      if (!left[i]) continue;
      for (let j=0; j<right.length; j++) {
        const expected=left[i]*right[j];
        if (!expected) continue;
        const count=joint[i*right.length+j], observed=count*n;
        kl+=klMass(observed,expected);
        if (!withDetails) continue;
        if (count) {
          jointEntropy+=count*Math.log2(n/count);
          variation+=count*(Math.log2(left[i]/count)+Math.log2(right[j]/count));
        }
        if (!observed) {tsallis+=expected; continue;}
        if (observed===expected) continue;
        const d=(observed-expected)/expected;
        // Tsallis divergence: subtract the linear term whose sum is zero.
        const term=Math.abs(d)<0.001
          ? q*d*d*(0.5+(q-2)*d*(1/6+(q-3)*d/24))
          : (Math.expm1(q*Math.log1p(d))-q*d)/(q-1);
        tsallis+=expected*term;
      }
    }
    return {mi:kl/(n*n*Math.LN2), qte:tsallis/(n*n), vi:variation/n, jointEntropy:jointEntropy/n};
  }

  // Symmetric 3×3 matrix with unit diagonal. Its eigenvalues sum to three.
  function nonlinearEntropy(ab, af, bf) {
    const scale=Math.sqrt((ab*ab+af*af+bf*bf)/3);
    const phi=scale ? Math.acos(clamp(ab*af*bf/scale**3,-1,1))/3 : 0;
    let q=1;
    for (let i=0;i<3;i++) {
      const p=(1+2*scale*Math.cos(phi+i*2*Math.PI/3))/3;
      if (p < -1e-12) return null;
      if (p>0) q+=p*Math.log2(p)/8;
    }
    return q;
  }

  function quantile(hist, n, p) {
    const pos=(n-1)*p, lo=Math.floor(pos), hi=Math.ceil(pos);
    let total=0, low;
    for(let i=0;i<hist.length;i++) {
      total+=hist[i];
      if(low===undefined && total>lo) low=i;
      if(total>hi) return low+(i-low)*(pos-lo);
    }
  }

  function pixelMetrics(a,b,f,n,includeBase,bySource) {
    const [ha,hb,hf,errors]=Array.from({length:4},()=>counts(256));
    const [jab,jaf,jbf]=Array.from({length:3},()=>counts(65536));
    let sa=0,sb=0,sf=0,aa=0,bb=0,ff=0,af=0,bf=0,maxae=0;
    for(let i=0;i<n;i++) {
      const u=a[i],v=b[i],z=f[i], ea=Math.abs(u-z), eb=Math.abs(v-z);
      ha[u]++;hb[v]++;hf[z]++;errors[ea]++;errors[eb]++;
      jab[256*u+v]++;jaf[256*u+z]++;jbf[256*v+z]++;
      sa+=u;sb+=v;sf+=z;aa+=u*u;bb+=v*v;ff+=z*z;af+=u*z;bf+=v*z;
      maxae=Math.max(maxae,ea,eb);
    }
    const A=entropy(ha,n),B=entropy(hb,n),F=entropy(hf,n);
    const pairA=pairInformation(jaf,ha,hf,n), pairB=pairInformation(jbf,hb,hf,n);
    const ia=pairA.mi, ib=pairB.mi, iab=pairInformation(jab,ha,hb,n,false).mi;
    // 两个方向的条件熵都为零时，非恒定图的灰度一一对应，归一化比值精确为 1。
    const fraction=(pair,denominator)=>pair.vi===0 ? 1 : Math.min(1,pair.mi/denominator);
    if(bySource) {
      bySource.mi=[ia,ib];
      bySource.nmi=[pairA,pairB].map(pair=>pair.jointEntropy ? 1+fraction(pair,pair.jointEntropy) : null);
    }
    const base=includeBase ? {mi:ia+ib,nmi:pairA.jointEntropy && pairB.jointEntropy
      ? 1+(fraction(pairA,pairA.jointEntropy)+fraction(pairB,pairB.jointEntropy))/2 : null} : {};
    const distances=distribution(ha,hf,n), second=distribution(hb,hf,n);
    for(const k of Object.keys(distances)) distances[k]=(distances[k]+second[k])/2;
    const fusedVariance=centeredProduct(sf,sf,ff,n);
    function concordance(s,ss,sfProduct) {
      const cov=centeredProduct(s,sf,sfProduct,n), delta=s-sf;
      const den=centeredProduct(s,s,ss,n)+fusedVariance+delta*(delta/n);
      return den ? clamp(2*cov/den,-1,1) : null;
    }
    const ca=concordance(sa,aa,af), cb=concordance(sb,bb,bf);
    return {...base,qmi:A+F && B+F ? fraction(pairA,(A+F)/2)+fraction(pairB,(B+F)/2) : null,
      qte:pairA.qte+pairB.qte,qncie:nonlinearEntropy(iab/8,ia/8,ib/8),
      vi:(pairA.vi+pairB.vi)/2,fs:ia+ib>0 ? 2-Math.abs(ia/(ia+ib)-.5) : null,
      ccc:ca===null||cb===null ? null : (ca+cb)/2,
      bias:(sf-(sa+sb)/2)/n,maxae,medae:quantile(errors,2*n,.5),p95ae:quantile(errors,2*n,.95),
      nrmse:aa&&bb ? (Math.sqrt((aa+ff-2*af)/aa)+Math.sqrt((bb+ff-2*bf)/bb))/2 : null,
      ...distances};
  }

  // Valid 8×8 uniform windows. A rolling ring of rows also serves Sobel images.
  function structuralWindows(width) {
    const size=8,area=64,cols=Array.from({length:8},()=>new Float64Array(width));
    const ring=Array.from({length:size},()=>Array.from({length:3},()=>new Float64Array(width)));
    const sums=new Float64Array(8);
    let count=0,rowCount=0,sumQS=0,sumQC=0,weighted=0,totalWeight=0;
    function add(i,u,v,z,sign) {
      cols[0][i]+=sign*u;cols[1][i]+=sign*v;cols[2][i]+=sign*z;
      cols[3][i]+=sign*u*u;cols[4][i]+=sign*v*v;cols[5][i]+=sign*z*z;
      cols[6][i]+=sign*u*z;cols[7][i]+=sign*v*z;
    }
    function uqi(x,y,vx,vy,cxy) {
      const l=x*x+y*y,v=vx+vy;
      return (l?2*x*y/l:1)*(v>1e-8?2*cxy/v:1);
    }
    function push(a,b,f) {
      const old=ring[rowCount%size];
      for(let x=0;x<width;x++) {
        if(rowCount>=size) add(x,old[0][x],old[1][x],old[2][x],-1);
        add(x,a[x],b[x],f[x],1);
      }
      old[0].set(a);old[1].set(b);old[2].set(f);rowCount++;
      if(rowCount<size) return;
      sums.fill(0);
      for(let x=0;x<width;x++) {
        for(let j=0;j<8;j++) sums[j]+=cols[j][x]-(x>=size?cols[j][x-size]:0);
        if(x<size-1) continue;
        const u=sums[0]/area,v=sums[1]/area,z=sums[2]/area;
        const va=Math.max(0,sums[3]/area-u*u),vb=Math.max(0,sums[4]/area-v*v),vf=Math.max(0,sums[5]/area-z*z);
        const af=sums[6]/area-u*z,bf=sums[7]/area-v*z;
        const lambda=va+vb>1e-8 ? va/(va+vb) : .5, ca=uqi(u,z,va,vf,af), cb=uqi(v,z,vb,vf,bf);
        const qs=lambda*ca+(1-lambda)*cb, weight=Math.max(va,vb), mix=Math.abs(af+bf)>1e-8 ? clamp(af/(af+bf),0,1) : .5;
        sumQS+=qs;sumQC+=mix*ca+(1-mix)*cb;
        if(weight>1e-8) {weighted+=weight*qs;totalWeight+=weight;}
        count++;
      }
    }
    return {push, finish:()=>({qs:count?sumQS/count:null,qc:count?sumQC/count:null,
      qw:totalWeight?weighted/totalWeight:null})};
  }

  function gradient(img,i,w,mid,scale,out) {
    const gx=img[i-w+1]+mid*img[i+1]+img[i+w+1]-img[i-w-1]-mid*img[i-1]-img[i+w-1];
    const gy=img[i+w-1]+mid*img[i+w]+img[i+w+1]-img[i-w-1]-mid*img[i-w]-img[i-w+1];
    out.mag=Math.sqrt(gx*gx+gy*gy)*scale;
    out.angle=mid===2 ? Math.atan2(gy,gx) : 0;
  }
  function retained(s,f) {
    const ratio=s.mag&&f.mag ? Math.min(s.mag,f.mag)/Math.max(s.mag,f.mag) : 0;
    const diff=Math.abs(s.angle-f.angle)%Math.PI, match=1-2*Math.min(diff,Math.PI-diff)/Math.PI;
    return Math.sqrt((.9999/(1+Math.exp(-19*(ratio-.5))))*(.9995/(1+Math.exp(-22*(match-.5)))));
  }
  function spatial(a,b,f,w,h) {
    const planes=[a,b,f], valid=w>=3&&h>=3, original=w>=8&&h>=8 ? structuralWindows(w) : null;
    const edges=w>=10&&h>=10 ? structuralWindows(w-2) : null;
    const edgeRows=edges && planes.map(()=>new Float64Array(w-2));
    const grad=planes.map(()=>({mag:0,angle:0})), lap=new Float64Array(3);
    const sums=new Float64Array(3), squares=new Float64Array(3), products=new Float64Array(2);
    let loss=0,artifact=0,gain=0,total=0;
    for(let y=0;y<h;y++) {
      const center=y*w, top=(y===0 ? 1 : y-1)*w, bottom=(y===h-1 ? h-2 : y+1)*w;
      if(original) original.push(...planes.map(p=>p.subarray(center,center+w)));
      if(!valid) continue;
      for(let x=0;x<w;x++) {
        const left=x===0 ? 1 : x-1, right=x===w-1 ? w-2 : x+1;
        const inner=x>0 && y>0 && x+1<w && y+1<h;
        for(let k=0;k<3;k++) {
          const p=planes[k];
          const gx=p[top+right]+2*p[center+right]+p[bottom+right]-p[top+left]-2*p[center+left]-p[bottom+left];
          const gy=p[bottom+left]+2*p[bottom+x]+p[bottom+right]-p[top+left]-2*p[top+x]-p[top+right];
          const magnitude=Math.sqrt(gx*gx+gy*gy);
          grad[k].mag=magnitude/8;
          // Kumar's angle is measured from the row derivative; flat pixels use zero.
          grad[k].angle=Math.atan2(gx,gy);
          if(inner) {
            if(edges) edgeRows[k][x-1]=magnitude;
            lap[k]=p[top+x]+p[bottom+x]+p[center+left]+p[center+right]-4*p[center+x];
            sums[k]+=lap[k]; squares[k]+=lap[k]*lap[k];
          }
        }
        if(inner) {products[0]+=lap[0]*lap[2];products[1]+=lap[1]*lap[2];}
        const [ga,gb,gf]=grad, wa=ga.mag>=2?ga.mag**1.5:.001, wb=gb.mag>=2?gb.mag**1.5:.001;
        const qa=retained(ga,gf), qb=retained(gb,gf);
        const deficit=wa*(1-qa)+wb*(1-qb);
        if(gf.mag>Math.max(ga.mag,gb.mag)) artifact+=deficit; else loss+=deficit;
        gain+=qa>=qb ? wa*(qa-qb) : wb*(qb-qa);
        total+=wa+wb;
      }
      if(edges && y>0 && y+1<h) edges.push(...edgeRows);
    }
    const n=valid ? (w-2)*(h-2) : 0;
    const centered=squares.map((value,k)=>n ? centeredProduct(sums[k],sums[k],value,n) : 0);
    let epi=null;
    if(centered.every(v=>v>0)) {
      const corr=k=>clamp(centeredProduct(sums[k],sums[2],products[k],n)/Math.sqrt(centered[k]*centered[2]),-1,1);
      epi=(corr(0)+corr(1))/2;
    }
    const s=original?.finish(),e=edges?.finish();
    return {qs:s?.qs??null,qc:s?.qc??null,qe:s?.qw!=null&&e?.qw!=null ? s.qw*e.qw : null,
      labf:total?loss/total:null,nabf:total?artifact/total:null,'q-delta':total?gain/total:null,epi};
  }

  function relativeFrequency(a,b,f,w,h) {
    let fusedEnergy=0,refEnergy=0;
    for(const [dx,dy,weight] of [[1,0,1],[0,1,1],[1,1,Math.SQRT1_2],[-1,1,Math.SQRT1_2]]) {
      const offset=dy*w+dx;
      let fs=0,rs=0;
      for(let y=0;y<h-dy;y++) for(let x=Math.max(0,-dx);x<w-Math.max(0,dx);x++) {
        const i=y*w+x,j=i+offset;
        fs+=(f[i]-f[j])**2;rs+=Math.max((a[i]-a[j])**2,(b[i]-b[j])**2);
      }
      fusedEnergy+=weight*fs;refEnergy+=weight*rs;
    }
    return refEnergy ? Math.sqrt(fusedEnergy/refEnergy)-1 : null;
  }

  // A separable 7×7 Gaussian window produces the nine local moments for QY.
  function yangQuality(a,b,f,w,h) {
    const size=7, channels=9, columns=w-size+1;
    if(columns<1 || h<size) return null;
    const g=Array.from({length:size},(_,i)=>Math.exp(-((i-3)**2)/4.5));
    const mass=g.reduce((x,y)=>x+y,0);
    for(let t=0;t<size;t++) g[t]/=mass;
    const ring=Array.from({length:size},()=>new Float64Array(channels*columns));
    const values=new Float64Array(channels*w), moment=new Float64Array(channels);
    const c=2e-16;
    // An exactly constant 8-bit patch can leave about 1e-11 roundoff in E[x²]−E[x]².
    const variance=(xx,m)=>xx-m*m<1e-9 ? 0 : xx-m*m;
    function similarity(x,y,vx,vy,cov) {
      if(vx===0 || vy===0) cov=0;
      return (2*x*y+c)*(2*cov+c)/((x*x+y*y+c)*(vx+vy+c));
    }
    let total=0;
    for(let y=0;y<h;y++) {
      const row=ring[y%size];
      for(let x=0;x<w;x++){
        const i=y*w+x, j=x*channels, u=a[i], v=b[i], z=f[i];
        values[j]=u;values[j+1]=v;values[j+2]=z;
        values[j+3]=u*u;values[j+4]=v*v;values[j+5]=z*z;
        values[j+6]=u*v;values[j+7]=u*z;values[j+8]=v*z;
      }
      row.fill(0);
      for(let t=0;t<size;t++) {
        const start=t*channels, weight=g[t];
        for(let j=0;j<row.length;j++) row[j]+=weight*values[start+j];
      }
      if(y+1<size) continue;
      for(let x=0;x<columns;x++) {
        moment.fill(0);
        for(let t=0;t<size;t++) {
          const r=ring[(y+1-size+t)%size], start=x*channels;
          for(let j=0;j<channels;j++) moment[j]+=g[t]*r[start+j];
        }
        const [u,v,z,uu,vv,zz,uv,uz,vz]=moment;
        const va=variance(uu,u), vb=variance(vv,v), vf=variance(zz,z);
        const sa=similarity(u,z,va,vf,uz-u*z), sb=similarity(v,z,vb,vf,vz-v*z);
        const lambda=va+vb ? va/(va+vb) : 0.5;
        total+=similarity(u,v,va,vb,uv-u*v)>=0.75 ? lambda*sa+(1-lambda)*sb : Math.max(sa,sb);
      }
    }
    return total/(columns*(h-size+1));
  }

  function gmsd(a,b,f,w,h) {
    const width=Math.ceil(w/2), height=Math.ceil(h/2), n=width*height;
    if(n===1) return 0;
    const stride=width+2;
    const pooled=[a,b,f].map(image=>{
      const padded=new Float64Array(stride*(height+2));
      for(let y=0;y<h;y+=2) for(let x=0;x<w;x+=2) {
        const i=y*w+x;
        const sum=image[i]+(x+1<w?image[i+1]:0)+(y+1<h?image[i+w]:0)+(x+1<w&&y+1<h?image[i+w+1]:0);
        padded[(1+y/2)*stride+1+x/2]=sum/4;
      }
      return padded;
    });
    const grad=[{},{},{}], mean=[0,0], m2=[0,0];
    let k=0;
    for(let y=1;y<=height;y++) for(let x=1;x<=width;x++) {
      const i=y*stride+x;
      for(let j=0;j<3;j++) gradient(pooled[j],i,stride,1,1/3,grad[j]);
      const gf=grad[2].mag;
      k++;
      for(let j=0;j<2;j++) {
        const gs=grad[j].mag, score=(2*gs*gf+170)/(gs*gs+gf*gf+170);
        const delta=score-mean[j];mean[j]+=delta/k;m2[j]+=delta*(score-mean[j]);
      }
    }
    return (Math.sqrt(Math.max(0,m2[0])/(n-1))+Math.sqrt(Math.max(0,m2[1])/(n-1)))/2;
  }

  function measure(a,b,f,w,h,includeBase=false,bySource) {
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||[a,b,f].some(x=>x.length!==w*h)) throw Error('三张图像必须具有相同尺寸');
    return {...pixelMetrics(a,b,f,w*h,includeBase,bySource),...spatial(a,b,f,w,h),qy:yangQuality(a,b,f,w,h),qsf:relativeFrequency(a,b,f,w,h),gmsd:gmsd(a,b,f,w,h)};
  }
  root.MMIFusionFusionExtra={measure,klMass,centeredProduct};
  if(typeof module==='object'&&module.exports) module.exports=root.MMIFusionFusionExtra;
})(globalThis);
