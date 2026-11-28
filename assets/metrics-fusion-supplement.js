/* Two-source wavelet and directional fusion scores; PSNR-B uses the shared 8-pixel block grid. */
(function (root) {
  'use strict';

  function waveletPreservation(planes, width, height) {
    if (Math.min(width,height) < 4) return null;
    const levels = [];
    for (let level=0; level<2; ++level) {
      const w=Math.floor(width/2), h=Math.floor(height/2);
      const lows = level===0 ? planes.map(()=>new Float64Array(w*h)) : [];
      const horizontal=[0,0,0], vertical=[0,0,0], diagonal=[0,0,0];
      let quality=0, weight=0;
      for (let y=0; y<h; ++y) for (let x=0; x<w; ++x) {
        const i=2*y*width+2*x;
        for (let k=0;k<3;++k) {
          const p=planes[k], tl=p[i], tr=p[i+1], bl=p[i+width], br=p[i+width+1];
          horizontal[k]=(tl+tr-bl-br)/2;
          vertical[k]=(tl-tr+bl-br)/2;
          diagonal[k]=(tl-tr-bl+br)/2;
          if (level===0) lows[k][y*w+x]=(tl+tr+bl+br)/2;
        }
        for (let k=0; k<2; ++k) {
          const energy=horizontal[k]**2+vertical[k]**2+diagonal[k]**2;
          weight+=energy;
          quality+=energy*(Math.exp(-Math.abs(horizontal[k]-horizontal[2]))+
            Math.exp(-Math.abs(vertical[k]-vertical[2]))+Math.exp(-Math.abs(diagonal[k]-diagonal[2])));
        }
      }
      if (!weight) return null;
      levels.push(quality/weight);
      planes=lows; width=w; height=h;
    }
    return levels[0]**(2/3)*levels[1]**(1/3);
  }

  // Opposite displacements produce the same sum. The threshold counts distinct participating pixels.
  const directions=[];
  for (let dy=0;dy<8;++dy) for (let dx=dy ? -7 : 1;dx<8;++dx) {
    const ax=Math.abs(dx);
    const pixels=dy>4 || ax>4 ? 2*(8-dy)*(8-ax) : 64-2*dy*ax;
    if (pixels>=48) directions.push([dx,dy]);
  }

  function boxSum(table, top, right, bottom) {
    return table[top+bottom+right]-table[top+bottom]-table[top+right]+table[top];
  }

  function factors(sumX, sumF, varX, varF) {
    const lumDen=sumX**2+sumF**2, conDen=varX+varF;
    const luminance=lumDen ? 2*sumX*sumF/lumDen : 1;
    const contrast=conDen ? 2*Math.sqrt(varX*varF)/conDen : 1;
    return luminance*contrast;
  }

  function stronger(previous, candidate) {
    const old=Math.abs(previous), next=Math.abs(candidate);
    return next>old || (next===old && candidate>previous) ? candidate : previous;
  }

  function codispersion(a,b,f,width,height) {
    if (Math.min(width,height)<8) return null;
    let weighted=0, saliencySum=0, unweighted=0;
    // Tiles bound scratch space independently of input size. Each table is reused for every direction.
    for (let y0=0;y0<height-7;y0+=64) for (let x0=0;x0<width-7;x0+=192) {
      const nx=Math.min(192,width-7-x0), ny=Math.min(64,height-7-y0);
      const stride=nx+8, length=stride*(ny+8);
      const aa=new Float64Array(length), bb=new Float64Array(length), ff=new Float64Array(length);
      const af=new Float64Array(length), bf=new Float64Array(length);
      const bestA=new Float64Array(nx*ny), bestB=new Float64Array(nx*ny);
      for (const [dx,dy] of directions) {
        const wx=8-Math.abs(dx), wy=8-dy, offset=dy*width+dx;
        for (let y=0;y<ny+wy-1;++y) {
          let saa=0, sbb=0, sff=0, saf=0, sbf=0;
          let i=(y0+y)*width+x0+Math.max(0,-dx), t=(y+1)*stride+1;
          for (let x=0;x<nx+wx-1;++x,++i,++t) {
            const da=a[i+offset]-a[i], db=b[i+offset]-b[i], df=f[i+offset]-f[i];
            saa+=da*da; sbb+=db*db; sff+=df*df; saf+=da*df; sbf+=db*df;
            aa[t]=aa[t-stride]+saa; bb[t]=bb[t-stride]+sbb; ff[t]=ff[t-stride]+sff;
            af[t]=af[t-stride]+saf; bf[t]=bf[t-stride]+sbf;
          }
        }
        for (let y=0;y<ny;++y) for (let x=0;x<nx;++x) {
          const i=y*nx+x, t=y*stride+x, bottom=wy*stride;
          const ef=boxSum(ff,t,wx,bottom);
          const denA=ef*boxSum(aa,t,wx,bottom), denB=ef*boxSum(bb,t,wx,bottom);
          const qa=denA ? boxSum(af,t,wx,bottom)/Math.sqrt(denA) : 1;
          const qb=denB ? boxSum(bf,t,wx,bottom)/Math.sqrt(denB) : 1;
          bestA[i]=stronger(bestA[i],qa); bestB[i]=stronger(bestB[i],qb);
        }
      }
      // All integer sums below are exactly representable for the 8x8 window.
      for (let y=0;y<ny;++y) for (let x=0;x<nx;++x) {
        let sa=0,sb=0,sf=0,sa2=0,sb2=0,sf2=0;
        for (let v=0;v<8;++v) {
          let p=(y0+y+v)*width+x0+x;
          for (let u=0;u<8;++u,++p) {
            const av=a[p], bv=b[p], fv=f[p];
            sa+=av; sb+=bv; sf+=fv; sa2+=av*av; sb2+=bv*bv; sf2+=fv*fv;
          }
        }
        const va=64*sa2-sa*sa, vb=64*sb2-sb*sb, vf=64*sf2-sf*sf;
        const alpha=va+vb ? va/(va+vb) : .5, saliency=Math.max(va,vb), i=y*nx+x;
        const score=alpha*bestA[i]*factors(sa,sf,va,vf)+(1-alpha)*bestB[i]*factors(sb,sf,vb,vf);
        weighted+=saliency*score; saliencySum+=saliency; unweighted+=score;
      }
    }
    return saliencySum ? weighted/saliencySum : unweighted/((width-7)*(height-7));
  }

  function measure(a,b,f,w,h) {
    if (!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||![a,b,f].every(p=>p && p.length===w*h))
      throw Error('融合对照需要三张尺寸相同的灰度图。');
    const blocking=root.MMIFusionSpatial.blockingFactor(f,w,h);
    let psnrb=null;
    if (blocking!==null) {
      let squared=0;
      for (let i=0;i<f.length;++i) squared+=(a[i]-f[i])**2+(b[i]-f[i])**2;
      const error=blocking+squared/(2*f.length);
      psnrb=error ? 10*Math.log10(255**2/error) : Infinity;
    }
    return {'q-m':waveletPreservation([a,b,f],w,h),'cq-m':codispersion(a,b,f,w,h),'psnr-b':psnrb};
  }

  root.MMIFusionSupplement={measure};
  if (typeof module==='object' && module.exports) module.exports=root.MMIFusionSupplement;
})(globalThis);
