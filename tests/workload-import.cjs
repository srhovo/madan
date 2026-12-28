// 隔离的内存、localStorage 和页面，拒写一次后允许正常恢复。
'use strict';
const assert=require('node:assert/strict');
const {start,close,copy,errors}=require('./name-harness.cjs');
async function main(){
 const a=await start(process.argv[2]||'index.html'), dp=a.dataPortabilityFeature;
 const disk=a.el.inputs.boss.ownerDocument.defaultView.__madanStorage;
 a.showConfirm=async()=>true;
 a.el.dpImportOverwrite.checked=true;
 const failures=[];
 a.handleError=(where,error)=>failures.push([where,error.message]);
 const legacy=dp.parseBackupText(JSON.stringify({modules:{priceMemory:[{serviceType:'测试',unitPrice:20,settleType:'round'}]}}));
 assert.equal(legacy.modules.priceLibraries.libraries[0].items[0].unitPrice,20);
 assert.throws(()=>dp.parseBackupText('{}'),/modules/);
 const original=disk.set.bind(disk);
 const state=()=>copy([a.bossMemory,a.history,disk.get('bossMemory',null),disk.get('history',null)]);
 a.bossMemory=[{name:'导入前',paiDan:'甲',discount:0.8}];a.history=[];
 assert.ok(a.bossMemoryFeature.save());assert.ok(a.historyFeature.save());
 const before=state();
 const incoming=dp.buildBackup(['bossMemory','history']);
 incoming.modules.bossMemory[0].name='导入后';
 incoming.modules.history=[{totalPrice:50,mode:1,peiPei:'甲',boss:'导入后',timestamp:1000}];
 incoming.integrity=dp.createIntegrity(incoming);
 dp.lastImport=dp.parseBackupText(JSON.stringify(incoming));
 dp.renderPreview(dp.lastImport);
 for(const badKey of ['bossMemory','history']){
  let fail=true;
  disk.set=(key,value)=>{
   if(fail&&key===badKey){fail=false;return false}
   return original(key,value);
  };
  await dp.applyImport();
  assert.equal(fail,false);assert.deepEqual(state(),before);
  assert.match(failures.pop()[1],/已自动恢复/);
  assert.equal(a.el.dpApplyImportBtn.disabled,false);
  assert.equal(a.el.dpApplyImportBtn.textContent,'确认导入');
  assert.equal(a.el.dpPreview.querySelector('.dp-receipt'),null);
  await dp.applyImport();
  assert.equal(a.bossMemory[0].name,'导入后');
  assert.equal(disk.get('history',[]).length,1);
  assert.equal(await dp.undoImport(),true);
  assert.deepEqual(state(),before);
 }
 // 一个模块只有内存副本，随后另一个模块写入正常，不能用最后一次写入宣布全部成功。
 disk.set=original;
 for(const store of disk.storages){
  if(store.type==='memory')continue;
  const set=store.set.bind(store);
  store.set=(key,value)=>key.endsWith('_bossMemory')?false:set(key,value);
 }
 await dp.applyImport();
 assert.equal(disk.hasDegradedWrite(['bossMemory']),true);
 assert.equal(disk.hasDegradedWrite(['history']),false);
 assert.equal(a.el.dpApplyImportBtn.textContent,'保存受限');
 assert.equal(a.el.dpApplyImportBtn.querySelector('svg'),null);
 assert.match(a.el.dpPreview.textContent,/刷新后可能丢失/);
 assert.ok(a.el.dpPreview.querySelector('.dp-go-export'));
 assert.deepEqual(failures,[]);assert.deepEqual(errors,[]);
 console.log('PASS 旧备份转换、缺字段、拒写恢复与重试、撤销、部分临时保存不报成功');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(close);
