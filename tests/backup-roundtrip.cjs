'use strict';
const assert = require('node:assert/strict');
const {start,close,copy,errors}=require('./name-harness.cjs');
async function run(){
 const app=await start(process.argv[2]||'index.html');
 const dp=app.dataPortabilityFeature, store=app.priceLibraryStore;
 app.showConfirm=async()=>true;
 app.el.dpImportOverwrite.checked=true;
 const input=app.inputFlowFeature;
 const values=()=>['boss','paiDan','peiPei'].map(k=>app.el.inputs[k].value);
 const set=(key,value)=>input.setInputValue(key,value,{source:'manual'});
 const importLocks=async()=>{
   dp.lastImport=dp.parseBackupText(JSON.stringify({modules:{lockedFields:{
     lockedBoss:'导入老板',lockedPaiDan:'导入派单',lockedPeiPei:'小澈 弯月'
   }}}));
   dp.renderPreview(dp.lastImport);
   await dp.applyImport();
   assert.deepEqual(values(),['导入老板','导入派单','小澈 弯月']);
 };
 set('boss','老板草稿');set('paiDan','派单草稿');set('peiPei','下雪');
 await importLocks();
 set('paiDan','新派单');
 assert.equal(await dp.undoImport(),true);
 assert.deepEqual(values(),['老板草稿','新派单','下雪']);
 assert.equal(app.lockedBoss,null);
 assert.equal(app.lockedPeiPei,null);
 assert.equal(app.lockedPaiDan,null);
 await importLocks();
 dp.undoSnapshot.createdAt-=31*60*1000;
 await dp.undoImport();
 assert.equal(dp.undoSnapshot,null);
 assert.equal(app.lockedBoss,'导入老板');
 const ids=['A','B','C'];
 const libs=ids.map((id,i)=>({id,name:id+'库',items:[{serviceType:'服务'+i,unitPrice:i+12,settleType:'round'}]}));
 app.priceLibraries=store.normalizeData({activeLibraryId:'A',mergedLibraryIds:['A','C'],libraries:libs});
 dp.renderExportModules();
 const backup=dp.buildBackup(['priceLibraries']);
 const restored=dp.parseBackupText(JSON.stringify(backup)).modules.priceLibraries;
 const overwrite=selected=>dp.buildOverwrittenPriceLibraries(restored,restored.libraries.filter(l=>selected.includes(l.id)));
 assert.deepEqual(copy(overwrite(ids).mergedLibraryIds),['A','C']);
 assert.deepEqual(copy(overwrite(['B','C']).mergedLibraryIds),['C']);
 assert.deepEqual(copy(overwrite(['B']).mergedLibraryIds),['B']);
 assert.deepEqual(copy(dp.buildPriceLibrariesExport(['A','B']).mergedLibraryIds),['A']);
 const legacy=copy(restored);delete legacy.mergedLibraryIds;
 assert.deepEqual(copy(dp.buildOverwrittenPriceLibraries(legacy,legacy.libraries).mergedLibraryIds),['A']);
 app.priceLibraries=store.normalizeData({...app.priceLibraries,mergedLibraryIds:['B']});
 assert.deepEqual(copy(dp.buildMergedPriceLibraries(restored,restored.libraries).mergedLibraryIds),['B']);
 assert.deepEqual(errors,[]);
 console.log('PASS 撤销恢复锁定前的草稿、保护后续输入、过期失效、全选与部分价格库覆盖、兼容旧备份、保留合并查价范围');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(close);
