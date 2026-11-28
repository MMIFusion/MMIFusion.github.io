// Published IBSI digital phantom, four 2-D slices. Tables contain level, column, count;
// for NGTDM columns are the accumulated absolute deviation and number of centers.
// https://ibsi.readthedocs.io/en/latest/06_Digital_phantom_texture_matrices.html
const assert=require('node:assert/strict');
const {measure,describe,tone}=require('../assets/metrics-single-matrix.js');
const tables={"glszm":[[[1,3,1],[1,6,1],[4,2,1],[4,6,1],[6,3,1]],[[1,4,1],[1,8,1],[3,1,1],[4,2,2],[6,1,2]],[[1,14,1],[4,2,1],[6,1,1]],[[1,15,1],[4,2,1],[6,1,1]]],"gldzm":[[[1,1,2],[4,1,2],[6,1,1]],[[1,1,2],[3,2,1],[4,1,2],[6,1,1],[6,2,1]],[[1,1,1],[4,1,1],[6,1,1]],[[1,1,1],[4,1,1],[6,1,1]]],"ngldm":[[[1,2,3],[1,3,1],[1,4,3],[1,5,2],[4,2,2],[4,3,4],[4,4,2],[6,2,2],[6,3,1]],[[1,3,2],[1,4,6],[1,6,4],[3,1,1],[4,2,4],[6,1,2]],[[1,3,1],[1,4,5],[1,5,3],[1,6,3],[1,7,2],[4,2,2],[6,1,1]],[[1,3,1],[1,4,3],[1,5,3],[1,6,4],[1,7,1],[1,8,3],[4,2,2],[6,1,1]]],"ngtdm":[[[1,14.575,9],[4,5.775,8],[6,7.325,3]],[[1,11.928571,12],[3,0.375,1],[4,4.8,4],[6,8,2]],[[1,7.985714,14],[4,4.65,2],[6,5,1]],[[1,7.582143,15],[4,4.65,2],[6,5,1]]]};
const gold={"glszm-small": "0.363", "glszm-large": "43.9", "glszm-small-low": "0.0259", "glszm-small-high": "10.3", "glszm-large-low": "40.4", "glszm-large-high": "113", "glszm-nu": "1.49", "glszm-nun": "0.333", "glszm-var": "21", "glszm-en": "1.93", "glszm-low": "0.371", "glszm-high": "16.4", "glszm-glnu": "1.41", "glszm-glnun": "0.323", "glszm-glv": "3.97", "glszm-zp": "0.24", "gldzm-small": "0.946", "gldzm-large": "1.21", "gldzm-small-low": "0.367", "gldzm-small-high": "15.2", "gldzm-large-low": "0.386", "gldzm-large-high": "21.3", "gldzm-nu": "3.79", "gldzm-nun": "0.898", "gldzm-var": "0.051", "gldzm-en": "1.73", "ngldm-small": "0.158", "ngldm-large": "19.2", "ngldm-small-low": "0.0473", "ngldm-small-high": "3.06", "ngldm-large-low": "17.6", "ngldm-large-high": "49.5", "ngldm-nu": "3.96", "ngldm-nun": "0.212", "ngldm-var": "2.73", "ngldm-en": "2.71", "ngldm-low": "0.702", "ngldm-high": "7.49", "ngldm-glnu": "10.2", "ngldm-glnun": "0.562", "ngldm-glv": "2.7", "ngldm-energy": "0.17", "ngtdm-coarse": "0.121", "ngtdm-con": "0.925", "ngtdm-busy": "2.99", "ngtdm-cmplx": "10.4", "ngtdm-str": "2.88"};
const scores=[];
for(let slice=0;slice<4;slice++){
  const partial={};
  const counts=new Uint32Array(16),diffs=new Float64Array(16);
  for(const [i,delta,count] of tables.ngtdm[slice]){counts[i-1]=count;diffs[i-1]=delta;}
  for(const family of ['glszm','gldzm','ngldm']){
    const rows=Array.from({length:16},()=>new Map());
    for(const [i,j,n] of tables[family][slice])rows[i-1].set(j,n);
    Object.assign(partial,describe(rows,family,counts.reduce((sum,c)=>sum+c,0)));
  }
  scores.push({...partial,...tone(counts,diffs)});
}
// IBSI publishes the mean over slices to three significant digits.
for(const [id,label] of Object.entries(gold)){
  const value=scores.reduce((s,v)=>s+v[id],0)/4;
  const ref=Number(label), tolerance=ref ? 0.51*10**(Math.floor(Math.log10(Math.abs(ref)))-2) : 1e-12;
  assert.ok(Math.abs(value-ref)<=tolerance,id+' '+value+' vs '+label);
}
const singleton=measure(Uint8Array.of(0),1,1);
assert.equal(singleton['ngtdm-coarse'],null);
assert.equal(singleton['ngldm-small'],1);
assert.equal(singleton['glszm-zp'],1);
// Four equal-valued corner neighbors join diagonally. The light center region
// of a second image is one pixel at distance 3 from the rectangular ROI edge.
const board=Uint8Array.from({length:9},(_,i)=>i%2?0:255);
const pair=measure(board,3,3);
assert.equal(pair['glszm-zp'],2/9);
assert.equal(pair['glszm-large'],(16+25)/2);
assert.equal(pair['ngldm-large'],(4*4+4*9+25)/9);
const inset=new Uint8Array(25);inset[12]=255;
const raw=measure(inset,5,5);
assert.equal(raw['gldzm-large'],5);
assert.equal(raw['glszm-large'],(24**2+1)/2);
assert.equal(raw['gldzm-var'],1);
console.log('PASS: 47 published IBSI 2-D references, diagonal connectedness, boundary depth, dependence and 1px cases.');
