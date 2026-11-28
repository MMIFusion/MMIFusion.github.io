// IBSI 2-D texture descriptors. The full rectangular image is the region of interest.
(function(root){
  'use strict';
  const matrix = () => Array.from({length:16},()=>new Map());

  // Rows encode the one-based grey level. Column labels are actual positive
  // sizes, distances or dependence counts; large flat zones need only one entry.
  function describe(rows,kind,pixels) {
    const columns=new Map(),levelCounts=new Float64Array(16);
    let count=0,levelSum=0,columnSum=0;
    for(let index=0;index<rows.length;index++){
      for(const [j,n] of rows[index]){
        columns.set(j,(columns.get(j)||0)+n);
        levelCounts[index]+=n;count+=n;levelSum+=(index+1)*n;columnSum+=j*n;
      }
    }
    const levelMean=levelSum/count,columnMean=columnSum/count;
    let small=0,large=0,low=0,high=0,smallLow=0,smallHigh=0,largeLow=0,largeHigh=0;
    let levelNu=0,columnNu=0,levelVar=0,columnVar=0,entropy=0,energy=0;
    for(let index=0;index<rows.length;index++){
      const i=index+1,ii=i*i;
      levelNu+=levelCounts[index]**2/count;
      levelVar+=levelCounts[index]/count*(i-levelMean)**2;
      for(const [j,n] of rows[index]){
        const jj=j*j,p=n/count;
        small+=p/jj;large+=p*jj;low+=p/ii;high+=p*ii;
        smallLow+=p/(ii*jj);smallHigh+=p*ii/jj;largeLow+=p*jj/ii;largeHigh+=p*ii*jj;
        entropy-=p*Math.log2(p);energy+=p*p;
      }
    }
    for(const [j,n] of columns){columnNu+=n*n/count;columnVar+=n/count*(j-columnMean)**2;}
    const values={small,large,'small-low':smallLow,'small-high':smallHigh,'large-low':largeLow,
      'large-high':largeHigh,nu:columnNu,nun:columnNu/count,var:columnVar,en:entropy};
    // GLDZM & GLSZM have exactly the same zone counts and grey-level marginal.
    if(kind!=='gldzm') Object.assign(values,{low,high,glnu:levelNu,glnun:levelNu/count,glv:levelVar});
    if(kind==='glszm')values.zp=count/pixels;
    if(kind==='ngldm')values.energy=energy;
    return Object.fromEntries(Object.entries(values).map(([id,v])=>[kind+'-'+id,v]));
  }

  function tone(counts,diffs){
    const n=counts.reduce((a,b)=>a+b,0);
    if(!n)return {'ngtdm-coarse':null,'ngtdm-con':null,'ngtdm-busy':null,'ngtdm-cmplx':null,'ngtdm-str':null};
    const levels=counts.map((count,i)=>count ? i+1 : 0).filter(Boolean);
    let weighted=0,spread=0,busyDen=0,complexity=0,strength=0;
    const sum=diffs.reduce((a,b)=>a+b,0);
    for(const i of levels){
      const ci=counts[i-1],p=ci/n,si=diffs[i-1];
      weighted+=p*si;
      for(const j of levels){
        const cj=counts[j-1],delta=Math.abs(i-j),q=cj/n;
        spread+=p*q*delta**2;
        busyDen+=Math.abs(ci*i-cj*j)/n;
        complexity+=delta*(ci*si+cj*diffs[j-1])/(ci+cj);
        strength+=(p+q)*delta**2;
      }
    }
    return {'ngtdm-coarse':weighted ? Math.min(1e6,1/weighted) : 1e6,
      'ngtdm-con':levels.length>1 ? spread*sum/(levels.length*(levels.length-1)*n) : 0,
      'ngtdm-busy':levels.length===1 ? 0 : busyDen ? weighted/busyDen : weighted ? Infinity : null,
      'ngtdm-cmplx':complexity/n,'ngtdm-str':sum ? strength/sum : 0};
  }

  function measure(image,w,h){
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||image.length!==w*h)throw Error('图像尺寸无效');
    const size=matrix(),distance=matrix(),dependence=Array.from({length:16},()=>new Uint32Array(10));
    const counts=new Uint32Array(16),diffs=new Float64Array(16),visited=new Uint8Array(image.length);
    let stack=new Uint32Array(Math.min(4096,image.length));
    for(let start=0;start<image.length;start++){
      if(visited[start])continue;
      const level=image[start]>>>4;
      let area=0,depth=Math.max(w,h),top=1;
      stack[0]=start;visited[start]=1;
      while(top){
        const pos=stack[--top],y=Math.floor(pos/w),x=pos-y*w;
        area++;depth=Math.min(depth,x+1,w-x,y+1,h-y);
        let neighbors=0,total=0,same=1;
        for(let row=Math.max(0,y-1);row<=Math.min(h-1,y+1);row++){
          for(let col=Math.max(0,x-1);col<=Math.min(w-1,x+1);col++){
            const neighbor=row*w+col;
            if(neighbor===pos)continue;
            const gray=image[neighbor]>>>4;
            neighbors++;total+=gray;
            if(gray!==level)continue;
            same++;
            if(visited[neighbor])continue;
            visited[neighbor]=1;
            if(top===stack.length){
              const larger=new Uint32Array(Math.min(image.length,2*top));
              larger.set(stack);stack=larger;
            }
            stack[top++]=neighbor;
          }
        }
        dependence[level][same]++;
        if(neighbors){counts[level]++;diffs[level]+=Math.abs(neighbors*level-total)/neighbors;}
      }
      size[level].set(area,(size[level].get(area)||0)+1);
      distance[level].set(depth,(distance[level].get(depth)||0)+1);
    }
    const entries=dependence.map(row=>Array.from(row.entries()).filter(([,n])=>n));
    return {...describe(size,'glszm',image.length),...describe(distance,'gldzm',image.length),
      ...describe(entries,'ngldm',image.length),...tone(counts,diffs)};
  }
  root.MMIFusionMatrix={measure};
  if(typeof module==='object'&&module.exports)module.exports={measure,describe,tone};
})(globalThis);
