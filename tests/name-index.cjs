// 仅校验索引与原顺序查找等价。识别准确性仍由全链路测试判断。
// node tests/name-index.cjs [候选 HTML] [可选旧版 HTML]
'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');
const { materials } = require('./_materials.json');
const candidate = process.argv[2] || path.join(__dirname, '../index.html');
const baseline = process.argv[3];
const { start, errors, copy, close } = require('./name-harness.cjs');

// 平常的 CI 不需要另一份 HTML。对照实例仍按旧代码遍历，避免共享同一套索引实现。
function linearReference(ex) {
  ex.findConfirmedByOutputKey = function(key) {
    for (const name of this.getLearningIndexes().confirmedSet) {
      if (this.normalizeOutputName(name).toLowerCase()===key) return name;
    }
    return null;
  };
  ex.findConfirmedNameHits = function(text) {
    const source = this.compactExtractName(text).toLowerCase();
    return this.uniqueExtractNames(this.getLearningIndexes().namesByLength.filter(name=>{
      const k=this.compactExtractName(name).toLowerCase();
      return k && source.includes(k);
    }));
  };
}
async function extract(app, raw, mode) {
  const ex = app.enhancedExtractor;
  const rows = ex.extractNamesModel(raw,mode);
  const {names} = await app.extractorService.extract(raw,mode,app.extractionConfig);
  const output = names.filter(n=>!ex.isNameIgnored(n));
  const modal = app.extractorService.getNamesToConfirm(output,{...app.extractionConfig,mode});
  return copy({rows,names,output,modal,learning:ex.snapshotData()});
}
async function main() {
  const a = await start(candidate), b = await start(baseline || candidate);
  assert.equal(typeof a.enhancedExtractor.findConfirmedByOutputKey,'function');
  if (!baseline) linearReference(b.enhancedExtractor);
  const both = fn => [a,b].forEach(app=>fn(app.enhancedExtractor,app));
  let runs=0;
  async function check(raw,mode,label) {
    const x=await extract(a,raw,mode), y=await extract(b,raw,mode);
    assert.ok(x.rows.length>0,label+' 无输出');
    // 不把原始聊天材料写进失败日志。
    assert.ok(JSON.stringify(x)===JSON.stringify(y),label+' 候选、顺序、分数、复核或学习状态有差异');
    runs++;
  }
  const records = JSON.parse(materials.memory_json).modules.playableNames;
  assert.ok(records.length);
  for (const list of [[],records]) {
    both((ex,app)=>app.dataPortabilityFeature.applyPlayableNames(copy(list),'overwrite'));
    for (const key of ['pat1','pat2','at','chain']) {
      await check(materials[key],key.replace(/\d$/,''),key);
    }
  }
  const text='1. 小雪\n2. 团小雪呀\n3. 阿星 蓝色\n4. 1阿青\n5. 928H\n6. 小雪 20:00\n7. Zz\n8. 云朵🌸';
  both((ex,app)=>app.dataPortabilityFeature.applyPlayableNames([{name:'小雪',timestamp:5},{name:'团小雪',timestamp:4},{name:'云朵',timestamp:1}],'overwrite'));
  await check(text,'chain','新名单');
  const snapshots=[a,b].map(app=>app.enhancedExtractor.snapshotData());
  both(ex=>ex.confirmName('阿青','1阿青'));
  await check(text,'chain','确认');
  both(ex=>ex.removeConfirmedName('团小雪'));
  await check(text,'chain','移除');
  both(ex=>ex.ignoreName('小雪'));
  await check(text,'chain','忽略');
  both(ex=>ex.learnFromCorrection('阿星蓝色','阿星'));
  await check(text,'chain','纠正');
  [a,b].forEach((app,i)=>app.enhancedExtractor.restoreData(snapshots[i]));
  await check(text,'chain','恢复');
  // 旧存储中可能出现不同名字清洗到同键。穿插命中、未命中与重复查询。
  both(ex=>{
    ex.data.confirmedNames=['See-月光','月光','小雪','团小雪','云朵'].map(name=>({name}));
    ex.invalidateLearningIndexes();
  });
  for(const raw of ['月光','小雪','不存在','月光','团小雪呀','云朵']){
    const left=copy(a.enhancedExtractor.decidePlayableName(raw,'chain'));
    const right=copy(b.enhancedExtractor.decidePlayableName(raw,'chain'));
    assert.deepEqual(left,right);
    if(raw==='月光')assert.equal(left.name,'See-月光');
  }
  // 查找过的键不应再次整库清洗。检查工作量，不依赖机器速度。
  const ex=a.enhancedExtractor, norm=ex.normalizeOutputName.bind(ex);
  let calls=0;
  ex.normalizeOutputName=s=>{calls++;return norm(s)};
  for(let i=0;i<25;i++)ex.decidePlayableName('云朵','chain');
  assert.equal(calls,25);
  assert.deepEqual(errors,[]);
  console.log('PASS 名字索引 '+runs+' 组，含空库和现有素材、变更恢复、同键顺序、重复查找');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(close);
