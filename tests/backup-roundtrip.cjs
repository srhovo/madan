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

 // 用户只想导出 B 和历史，导入新库或撤销时不能偷偷勾选其他库或改回默认模块。
 const {dpExportModules:root,dpImportText:inputText,dpPreview:preview,dpApplyImportBtn:apply}=app.el;
 dp.renderExportModules();
 root.querySelector('[value="history"]').click();
 root.querySelector('[value="A"]').click();
 root.querySelector('[value="C"]').click();
 app.el.dpImportMerge.checked=true;
 const addition={priceLibraries:{libraries:[{...libs[0],id:'D',name:'冬日库'}]},bossMemory:[{name:'冬雪'}]};
 inputText.value=JSON.stringify({modules:addition});
 dp.parseImport({silent:true});
 await dp.applyImport();
 assert.equal(root.querySelectorAll('.dp-price-library-export').length,4);
 assert.ok(dp.buildBackup().modules.history);
 assert.deepEqual(copy(dp.getSelectedExportPriceLibraryIds()),['B']);
 assert.equal(await dp.undoImport(),true);
 assert.equal(root.querySelectorAll('.dp-price-library-export').length,3);
 assert.deepEqual(copy(dp.getSelectedExportPriceLibraryIds()),['B']);
 preview.querySelector('.dp-import-price-library').click();
 assert.equal(apply.disabled,false);
 await dp.applyImport();
 assert.match(preview.textContent,/已跳过价格库/);
 assert.equal(dp.undoSnapshot.keys.includes('priceLibraries'),false);
 assert.deepEqual(copy(app.priceLibraries.libraries.map(l=>l.id)),ids);
 assert.equal(await dp.undoImport(),true);
 assert.throws(()=>dp.parseBackupText('{"modules":{"other":[]}}'),/没有可导入/);
 assert.deepEqual(errors,[]);
 console.log('PASS 撤销恢复草稿、过期失效、部分覆盖、兼容旧备份、合并查价、保留导出勾选和跳过未选库');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(close);
