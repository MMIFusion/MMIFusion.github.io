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
    let overlap=0, hellSq=0, js=0, w1=0, cdfDiff=0;
    for (let j=0; j<256; j++) {
      const p=x[j]/n, q=f[j]/n, m=(p+q)/2;
      overlap+=Math.min(p,q);
      hellSq+=(Math.sqrt(p)-Math.sqrt(q))**2;
      if (p) js+=p*Math.log2(p/m)/2;
      if (q) js+=q*Math.log2(q/m)/2;
      cdfDiff+=x[j]-f[j];
      w1+=Math.abs(cdfDiff)/n;
    }
    return {'hist-i':overlap, hell:Math.sqrt(hellSq/2), 'js-d':Math.sqrt(Math.max(0,js)), w1};
  }

  function tsallis(joint, x, f, n) {
    let value=0;
    const q=1.85;
    for(let i=0;i<joint.length;i++) if(joint[i]) {
      const p=joint[i]/n, ratio=joint[i]*n/(x[i>>>8]*f[i&255]);
      value+=p*ratio**(q-1);
    }
    return Math.max(0,(value-1)/(q-1));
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

  function pixelMetrics(a,b,f,n) {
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
    const ia=Math.max(0,A+F-entropy(jaf,n)),ib=Math.max(0,B+F-entropy(jbf,n)),iab=Math.max(0,A+B-entropy(jab,n));
    const distances=distribution(ha,hf,n), second=distribution(hb,hf,n);
    for(const k of Object.keys(distances)) distances[k]=(distances[k]+second[k])/2;
    function concordance(s,ss,sfProduct) {
      const cov=sfProduct-s*(sf/n),den=ss+ff-2*s*(sf/n);
      return den ? clamp(2*cov/den,-1,1) : null;
    }
    const ca=concordance(sa,aa,af), cb=concordance(sb,bb,bf);
    return {qmi:A+F && B+F ? 2*(ia/(A+F)+ib/(B+F)) : null,
      qte:tsallis(jaf,ha,hf,n)+tsallis(jbf,hb,hf,n),qncie:nonlinearEntropy(iab/8,ia/8,ib/8),
      vi:Math.max(0,(A+B+2*F-2*(ia+ib))/2),fs:ia+ib>1e-12 ? 2-Math.abs(ia/(ia+ib)-.5) : null,
      ccc:ca===null||cb===null ? null : (ca+cb)/2,
      bias:(sf-(sa+sb)/2)/n,maxae,medae:quantile(errors,2*n,.5),p95ae:quantile(errors,2*n,.95),
      nrmse:aa&&bb ? (Math.sqrt((aa+ff-2*af)/aa)+Math.sqrt((bb+ff-2*bf)/bb))/2 : null,
      ...distances};
  }

  // Valid 8×8 uniform windows. A rolling ring of rows also serves Sobel images.
  function structuralWindows(width) {
    const size=8,area=64,cols=Array.from({length:9},()=>new Float64Array(width));
    const ring=Array.from({length:size},()=>Array.from({length:3},()=>new Float64Array(width)));
    const sums=new Float64Array(9);
    let count=0,rowCount=0,sumQS=0,sumQC=0,sumQY=0,weighted=0,totalWeight=0;
    function add(i,u,v,z,sign) {
      cols[0][i]+=sign*u;cols[1][i]+=sign*v;cols[2][i]+=sign*z;
      cols[3][i]+=sign*u*u;cols[4][i]+=sign*v*v;cols[5][i]+=sign*z*z;
      cols[6][i]+=sign*u*z;cols[7][i]+=sign*v*z;cols[8][i]+=sign*u*v;
    }
    function uqi(x,y,vx,vy,cxy) {
      const l=x*x+y*y,v=vx+vy;
      return (l?2*x*y/l:1)*(v>1e-8?2*cxy/v:1);
    }
    function ssim(x,y,vx,vy,cov) {
      return (2*x*y+6.5025)*(2*cov+58.5225)/((x*x+y*y+6.5025)*(vx+vy+58.5225));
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
        for(let j=0;j<9;j++) sums[j]+=cols[j][x]-(x>=size?cols[j][x-size]:0);
        if(x<size-1) continue;
        const u=sums[0]/area,v=sums[1]/area,z=sums[2]/area;
        const va=Math.max(0,sums[3]/area-u*u),vb=Math.max(0,sums[4]/area-v*v),vf=Math.max(0,sums[5]/area-z*z);
        const af=sums[6]/area-u*z,bf=sums[7]/area-v*z,ab=sums[8]/area-u*v;
        const lambda=va+vb>1e-8 ? va/(va+vb) : .5, ca=uqi(u,z,va,vf,af), cb=uqi(v,z,vb,vf,bf);
        const qs=lambda*ca+(1-lambda)*cb, weight=Math.max(va,vb), mix=Math.abs(af+bf)>1e-8 ? clamp(af/(af+bf),0,1) : .5;
        const sa=ssim(u,z,va,vf,af),sb=ssim(v,z,vb,vf,bf);
        sumQS+=qs;sumQC+=mix*ca+(1-mix)*cb;
        sumQY+=ssim(u,v,va,vb,ab)>=.75 ? lambda*sa+(1-lambda)*sb : Math.max(sa,sb);
        if(weight>1e-8) {weighted+=weight*qs;totalWeight+=weight;}
        count++;
      }
    }
    return {push, finish:()=>({qs:count?sumQS/count:null,qc:count?sumQC/count:null,
      qy:count?sumQY/count:null,qw:totalWeight?weighted/totalWeight:null})};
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
    const edgeRows=edges && planes.map(()=>new Float64Array(w-2)), grad=planes.map(()=>({mag:0,angle:0}));
    let loss=0,artifact=0,total=0;
    for(let y=0;y<h;y++) {
      if(original) original.push(...planes.map(p=>p.subarray(y*w,(y+1)*w)));
      if(!valid||!y||y+1===h) continue;
      for(let x=1;x+1<w;x++) {
        const i=y*w+x;
        for(let k=0;k<3;k++) {
          gradient(planes[k],i,w,2,1,grad[k]);
          if(edges) edgeRows[k][x-1]=grad[k].mag;
        }
        const [ga,gb,gf]=grad, wa=ga.mag>=2?ga.mag**1.5:.001, wb=gb.mag>=2?gb.mag**1.5:.001;
        const deficit=wa*(1-retained(ga,gf))+wb*(1-retained(gb,gf));
        if(gf.mag>Math.max(ga.mag,gb.mag)) artifact+=deficit; else loss+=deficit;
        total+=wa+wb;
      }
      if(edges) edges.push(...edgeRows);
    }
    const s=original?.finish(),e=edges?.finish();
    return {qs:s?.qs??null,qy:s?.qy??null,qc:s?.qc??null,qe:s?.qw!=null&&e?.qw!=null ? s.qw*e.qw : null,
      labf:total?loss/total:null,nabf:total?artifact/total:null};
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

  function gmsd(a,b,f,w,h) {
    const width=Math.floor(w/2),height=Math.floor(h/2),n=(width-2)*(height-2);
    if(width<3||height<3||n<2) return null;
    const [aa,bb,ff]=[a,b,f].map(image=>{
      const p=new Float64Array(width*height);
      for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
        const i=2*y*w+2*x;
        p[y*width+x]=(image[i]+image[i+1]+image[i+w]+image[i+w+1])/4;
      }
      return p;
    });
    const ga={},gb={},gf={};
    const mean=[0,0], m2=[0,0];
    let k=0;
    for(let y=1;y<height-1;y++) for(let x=1;x<width-1;x++) {
      const i=y*width+x;
      gradient(aa,i,width,1,1/3,ga);gradient(bb,i,width,1,1/3,gb);gradient(ff,i,width,1,1/3,gf);
      k++;
      for(let j=0;j<2;j++) {
        const g=j?gb.mag:ga.mag, score=(2*g*gf.mag+170)/(g*g+gf.mag*gf.mag+170);
        const delta=score-mean[j];mean[j]+=delta/k;m2[j]+=delta*(score-mean[j]);
      }
    }
    return (Math.sqrt(Math.max(0,m2[0])/(n-1))+Math.sqrt(Math.max(0,m2[1])/(n-1)))/2;
  }

  function measure(a,b,f,w,h) {
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||[a,b,f].some(x=>x.length!==w*h)) throw Error('三张图像必须具有相同尺寸');
    return {...pixelMetrics(a,b,f,w*h),...spatial(a,b,f,w,h),qsf:relativeFrequency(a,b,f,w,h),gmsd:gmsd(a,b,f,w,h)};
  }
  root.MMIFusionFusionExtra={measure};
  if(typeof module==='object'&&module.exports) module.exports=root.MMIFusionFusionExtra;
})(globalThis);
