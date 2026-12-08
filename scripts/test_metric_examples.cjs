/* Fidelity of supplied scene files and every synthetic fusion input/output. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {realSamples, syntheticSamples, analyticPixel, fusionOperator, resultValue} = require('../assets/metric-lab.js');
assert.deepEqual(Object.values(realSamples).map(x=>x.name), ['TNO · 农场','TNO · 行人']);
assert.deepEqual(Object.values(syntheticSamples).map(x=>x.name), ['渐变','棋盘','纯黑','纯白','纯灰','黑白']);

const original = {
  vis:'8ccc75de2a5e0b36092ac2755b3ae77b94fc30cce7fbc245824fa48beeb49917',
  ir:'d2d1681f06a58968148303bb272309c4d5402d9cee87f7b4d712588e7d8ee248',
  fused:'c40176876a07fd88804f34717d5eca2dd366877730bb9e90bc3965b779c7f9d9'
};
for (const [role, hash] of Object.entries(original)) {
  const image = fs.readFileSync(require.resolve('../assets/metric-samples/entrance-'+role+'.png'));
  assert.equal(createHash('sha256').update(image).digest('hex'),hash,role);
  assert.deepEqual([image.readUInt32BE(16),image.readUInt32BE(20)],[620,450]);
}

for (const sample of Object.values(syntheticSamples)) {
  const mean = analyticPixel(sample,'fused','mean');
  const max = analyticPixel(sample,'fused','max');
  for (let y=0;y<192;y++) for (let x=0;x<256;x++) {
    const a=sample.ir(x,y), b=sample.vis(x,y);
    assert.equal(mean(x,y),Math.floor((a+b+1)/2));
    assert.equal(max(x,y),Math.max(a,b));
  }
}
assert.equal(analyticPixel(syntheticSamples.black,'single')(42,72),0);
assert.equal(analyticPixel(syntheticSamples.white,'single')(42,72),255);
assert.equal(analyticPixel(syntheticSamples['black-white'],'fused','mean')(100,50),128);
assert.equal(analyticPixel(syntheticSamples['black-white'],'fused','max')(100,50),255);
assert.equal(analyticPixel(syntheticSamples.gradient,'single')(17,191),17);
assert.equal(analyticPixel(syntheticSamples.gradient,'vis')(17,191),255);
assert.equal(analyticPixel(syntheticSamples.checker,'ir')(16,0),255);
assert.equal(analyticPixel(syntheticSamples.checker,'vis')(16,0),0);
assert.throws(()=>fusionOperator('supplied'));
console.log('PASS entrance originals and sizes, all six synthetic pairs, per-pixel mean/max and single-image ramps.');

for(const [value,limited,text,csv,numeric] of [
  [null,false,'无定义','NA',false],[null,true,'尺寸超限','size-limit',false],
  ['model-unavailable',false,'模型未加载','model-unavailable',false],
  [Infinity,false,'+∞','Infinity',true],[-Infinity,false,'−∞','-Infinity',true],
  [0,false,'0.0000','0',true],[1/3,false,'0.3333',String(1/3),true]
]) assert.deepEqual(resultValue(value,limited),{text,csv,numeric});
