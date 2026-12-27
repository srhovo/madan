'use strict';
// 人为将另一页的写入安排在 storage 事件到达之前，并分别模拟返回失败和抛错。
const assert = require('node:assert/strict');
const {start, close, copy, errors} = require('./name-harness.cjs');

async function run() {
 const app = await start(process.argv[2] || 'index.html');
 const feature = app.historyFeature, store = feature.store, disk = store.storage;
 const original = disk.set.bind(disk);
 const saved = () => copy(disk.get('history', []));
 const names = rows => Array.from(rows, row => row.boss);
 const [old, other, next] = ['原单','另一页','本页'].map((boss,i)=>({boss, mode:1, totalPrice:10+i, timestamp:1000+i}));
 let undo, notices = [];
 feature.showUndoToast = (text, action) => {undo = action; notices.push(text)};
 feature.showSuccess = text => notices.push(text);
 const assertUnchanged = before => {
   assert.deepEqual(saved(),before);
   assert.deepEqual(copy(app.history),before);
   assert.deepEqual(notices,[]);
 };
 for (const failure of ['false','throw','quota']) {
   const adapter = disk.storages.find(s=>s.type==='localStorage');
   const write = adapter.set;
   const fail = () => {
     if (failure==='quota') {
       adapter.set=(key,value)=>{if (key===disk.prefix+'history') throw Error('quota');return write(key,value)};
     } else {
       disk.set=(key,value)=>{
         if (key!=='history') return original(key,value);
         if (failure==='throw') throw Error('拒写');
         return false;
       };
     }
     notices=[];
   };
   const recover = () => {disk.set=original;adapter.set=write};
   assert.equal(feature.save([old]),true);
   const before=saved();
   fail();
   assert.equal(feature.deleteHistoryItem(0),false,'删除拒写 '+failure);
   assert.equal(await feature.clearHistory(),false,'清空拒写 '+failure);
   assert.equal(feature.saveToHistory(next),false,'新增拒写 '+failure);
   assertUnchanged(before);
   recover();
   assert.equal(feature.deleteHistoryItem(0),true);
   fail();
   assert.equal(undo(),false,'撤销拒写 '+failure);
   assertUnchanged([]);
   recover();
   assert.equal(undo(),true);
   assert.deepEqual(saved(),before);
 }
 for (const action of ['delete','clear','edit','append','undo']) {
   assert.ok(feature.save([old]));
   if(action==='undo') assert.ok(feature.deleteHistoryItem(0));
   if(action==='edit') feature.startEditing(app.history[0],0);
   assert.ok(original('history',[other,old]));
   const before=saved();
   notices=[];
   if(action==='append'){
     assert.ok(feature.saveToHistory(next));
     assert.deepEqual(names(saved()),['本页','另一页','原单']);
     assert.deepEqual(copy(app.history),saved());
   }else{
     const result=await ({delete:()=>feature.deleteHistoryItem(0),clear:()=>feature.clearHistory(),
       edit:()=>feature.saveToHistory(next),undo:()=>undo()})[action]();
     assert.equal(result,false,action);
     assert.deepEqual(saved(),before);
     assert.deepEqual(notices,[]);
   }
   feature.resetEditing();
 }
 const damaged={unexpected:true};
 original('history',damaged);
 assert.equal(feature.saveToHistory(next),false);
 assert.deepEqual(saved(),damaged);
 assert.deepEqual(errors,[]);
 console.log('PASS 删除、清空、新增、撤销拒写恢复，跨页删除、清空、编辑、新增和撤销，异常数据保护');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(close);
