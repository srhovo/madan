// 运行候选的工作量预算；传入第二个路径时额外与上一版逐步对照。
'use strict';
const assert=require('node:assert/strict');
const {start,errors,close,copy}=require('./name-harness.cjs');
const workload=require('./workload.cjs');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function counter(object,key) {
 const original=object[key];
 let count=0;
 object[key]=function(...args){count++;return original.apply(this,args)};
 return ()=>count;
}
async function run(file,check){
 const a=await start(file), s=a.priceLibraryStore, d=a.dataPortabilityFeature, h=a.historyFeature;
 const doc=a.el.inputs.boss.ownerDocument, el=id=>doc.getElementById(id);
 const data=workload(a,20,3), trace=[];
 const keep=(...values)=>trace.push(copy(values));
 const keys=counter(s,'buildServiceKey'),incoming=counter(d,'normalizeIncomingPriceLibraries');
 const pinyin=counter(a.bossDirectory,'getPinyinKey');
 const normalized=counter(s,'normalizeLibrary');
 const ruleReads=counter(s,'getRulesOfLibrary');
 const ruleNormalizations=counter(doc.defaultView.eval('PriceRuleEngine'),'normalizeRules');
 keep(data.query('x'));
 if(check)assert.equal(normalized(),0,'短查询应跳过整理');
 const rows=data.query('排位');
 assert.equal(rows.length,6);keep(rows);
 if(check){
  assert.ok(keys()<60*8,'候选来源不能逐行扫描全库');
  assert.equal(ruleReads(),3,'三个参与库各读取一份候选规则');
  assert.equal(ruleNormalizations(),6,'每库整理一次源数据并生成一份查询规则，按局和小时共用');
 }
 const libs=a.priceLibraries;
 for(const name of ['排位1','组2档2','排位2号13','组1','首字母','pw','']){
  keep(data.query(name));
 }
 for(const change of [
  ()=>{libs.activeLibraryId='L1'},
  ()=>{libs.mergedLibraryIds=['L1']},
  ()=>{libs.mergedLibraryIds=['L2','L0'];libs.libraries[1].items[1].unitPrice=88},
  ()=>{libs.libraries[1].items[1].aliases=['重名','新词'];libs.libraries[1].items[1].usageCount=99},
  ()=>{libs.libraries.reverse()}
 ]){
  change();keep(data.query('排位1'),data.query('新词'),data.query(''));
  assert.ok(!s._normSnapshot);
 }
 assert.throws(()=>s.runWithNormalizedSnapshot(libs,()=>{data.query('排位');throw Error('中止')}),/中止/);
 assert.ok(!s._normSnapshot);
 const backupBefore=incoming();
 data.backup();
 if(check)assert.equal(incoming()-backupBefore,1,'一次预览只校验一次导入库');
 keep(el('dpPreview').innerHTML,el('dpApplyImportBtn').disabled);
 el('dpPreview').querySelector('input').checked=false;
 data.backup();
 keep(el('dpPreview').innerHTML,el('dpApplyImportBtn').disabled);
 assert.throws(()=>d.renderPreview({modules:{priceLibraries:{schemaVersion:999,libraries:[{}]}}},'merge'),/版本/);
 const exportData=d.buildBackup(['bossMemory','history','modeRatios']);
 assert.ok(d.verifyIntegrity(exportData));
 const damaged=copy(exportData);damaged.modules.bossMemory.pop();
 assert.throws(()=>d.verifyIntegrity(damaged),/完整性/);
 keep(exportData.modules);
 keep(data.boss('测试'));const calls=pinyin();
 keep(data.boss('cs'),data.boss('接待'));
 if(check)assert.equal(pinyin(),calls,'改查询词不应重建拼音');
 Object.assign(a.bossMemory[0],{name:'小新',paiDan:'替换',discount:0.75,usageCount:3});
 keep(data.boss('xx'),data.boss('替换'));
 assert.equal(data.boss('小新')[0].name,'小新');
 a.bossMemory.reverse();keep(data.boss(''));
 a.bossMemoryFeature.showBossSuggestions('测试');keep(el('bossSuggestList').innerHTML);
 const list=el('historyList');
 data.history();const first=list.firstElementChild;
 data.history();if(check)assert.equal(list.firstElementChild,first);
 assert.equal(list.children.length,5);
 h.unbindEvents();h.bindEvents();h.bindEvents();
 list.nextElementSibling.click();assert.equal(list.children.length,10);
 if(check)assert.equal(list.firstElementChild,first);
 a.history[1].boss='改过名字';data.history();
 keep(list.innerHTML,list.nextElementSibling.textContent);
 a.history.splice(0,1);data.history();keep(list.innerHTML);
 const preview=()=>{
  assert.equal(data.preview(),true);
  keep(...['dockTotal','dockEach','orderOutput','surchargeStatus','feeScope'].map(id=>el(id).innerHTML));
 };
 preview();const detail=el('surchargeStatus').firstChild;
 el('peiPei').value='甲';preview();
 if(check)assert.equal(el('surchargeStatus').firstChild,detail);
 assert.equal(el('dockTotal').textContent,'220');
 libs.libraries[0].surcharges[0].prices.round=45;
 preview();assert.equal(el('dockTotal').textContent,'250');
 libs.mergedLibraryIds=['L1'];preview();assert.equal(el('dockTotal').textContent,'140');
 const disk=doc.defaultView.__madanStorage;
 const cookie=disk.setCookie.bind(disk);
 let encoded;
 disk.setCookie=(name,value,days)=>{if(name==='backup_history')encoded=disk.serializeValue(value);return cookie(name,value,days)};
 const saved=[{name:'样本',total:13}];
 assert.ok(disk.setPersistent('history',saved));assert.equal(encoded,JSON.stringify(saved));
 keep(disk.getPersistent('history',null));
 // 上一项验证过备份哨兵。开始独立的复制测试前，同步重置持久化列表和内存列表。
 assert.ok(a.historyFeature.save([]));
 const flow=a.orderFlow, clips=[];
 let jumps=0;
 flow.copyToClipboard=async text=>{clips.push(text);return clips.length>1};
 flow.openWechatAfterCopy=()=>{jumps++};
 await Promise.all([flow.generateAndCopyOrder(),flow.generateAndCopyOrder()]);
 assert.equal(clips.length,1);assert.equal(a.history.length,1);assert.equal(jumps,0);
 await flow.generateAndCopyOrder();
 assert.equal(clips.length,2);assert.equal(clips[0],clips[1]);assert.equal(a.history.length,1);assert.equal(jumps,1);
 keep(clips);
 a.clearAll();await wait(350);
 assert.equal(el('surcharge').value,'');assert.ok(el('feePanel').hidden);
 el('totalPrice').value='35';preview();assert.equal(el('dockTotal').textContent,'35');
 assert.ok(h.loadFromHistory(0));await wait(350);
 keep(el('orderOutput').textContent,el('dockTotal').textContent,el('surchargeStatus').textContent);
 assert.equal(el('surcharge').value,'急');
 return trace;
}
(async()=>{
 // 规则 ID 未变时，已显示的报价和点选参数仍必须一起刷新。
 const probe=await start(process.argv[2]||'index.html');
 const demo=workload(probe,10,1);
 const suggest=probe.serviceSuggestionFeature;
 const render=expressionContext=>{
  suggest.renderServiceRuleSuggestions('排位1',{query:'排位1',itemIndex:0,expressionContext});
  return probe.el.typeSuggestList.querySelector('.type-suggest-item');
 };
 const original=render(false);
 assert.equal(original.dataset.unitPrice,'11');
 assert.equal(render(false),original);
 probe.priceLibraries.libraries[0].items[1].unitPrice=67;
 assert.equal(demo.query('排位1')[0].unitPrice,67);
 assert.equal(render(false).dataset.unitPrice,'67');
 assert.match(render(false).textContent,/¥67/);
 assert.equal(render(true).dataset.expressionFragment,'true');
 assert.match(render(true).textContent,/第1项/);
 assert.equal(render(false).dataset.expressionFragment,'false');
 const fees=probe.surchargeFeature;
 probe.priceLibraryStore.runWithNormalizedSnapshot(probe.priceLibraries,()=>{
  const caller=fees.getLookupRules();
  caller[0].prices.round=123;caller.pop();
  assert.equal(fees.getLookupRules()[0].prices.round,10);
 });
 const after=await run(process.argv[2]||'index.html',true);
 if(process.argv[3]){
  const before=await run(process.argv[3],false);
  for(const [i,item] of before.entries())assert.deepEqual(after[i],item,'新旧结果不同，第 '+(i+1)+' 组');
  assert.equal(before.length,after.length);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS 工作量与状态边界，'+after.length+' 组'+(process.argv[3]?'已对照基线':'候选检查'));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(close);
