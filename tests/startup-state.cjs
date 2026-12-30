'use strict';
// 同步启动的正确性和工作量。这里手动放行空闲任务，时间指标另在浏览器测量。
const assert = require('node:assert/strict');
const {start, copy, errors, close} = require('./name-harness.cjs');
const html = process.argv[2] || 'index.html';
const item = (serviceType, price, settleType, aliases = []) => ({
  serviceType, unitPrice:price, settleType, aliases, createdAt:1, lastUsed:3, updatedAt:3
});

// 控制输入间隔和待执行的预览任务，不用机器快慢作断言。
function checkAmountPreview(app) {
  const field=app.el.inputs.totalPrice, w=field.ownerDocument.defaultView;
  const total=()=>w.document.getElementById('dockTotal').textContent;
  const ui=app.appInteractionFeature;
  const history=copy(app.history);
  const {setTimeout,clearTimeout}=w, now=w.performance.now;
  let time=0, nextId=0;
  const pending=new Map();
  w.performance.now=()=>time;
  w.setTimeout=(fn,delay)=>{pending.set(--nextId,{fn,delay});return nextId};
  w.clearTimeout=id=>{if(!pending.delete(id))clearTimeout.call(w,id)};
  const edit=(v,composing=false)=>{
    field.value=v;
    field.dispatchEvent(new w.InputEvent('input',{bubbles:true,isComposing:composing}));
    return ui._previewTimer;
  };
  const run=(delay,expected)=>{
    const id=ui._previewTimer, job=pending.get(id);
    assert.equal(job?.delay,delay,'总价预览的调度时机');
    pending.delete(id);
    time+=delay;
    job.fn();
    assert.equal(total(),expected);
  };
  try {
    edit('1');
    assert.equal(total(),'—','表单事件内不应同步计算');
    run(0,'1');
    time+=12;
    const previous=edit('12');
    time+=10;
    edit('120');
    assert.ok(!pending.has(previous),'快速连打须取消旧预览');
    run(55,'120');
    time+=80;
    const first=edit('121');
    edit('',true);
    assert.ok(!pending.has(first),'输入法组字时不应提交中间值');
    field.value='150';
    field.dispatchEvent(new w.CompositionEvent('compositionend',{bubbles:true}));
    run(0,'150');
    edit('');
    assert.equal(total(),'—','清空应立即去掉旧金额');
    edit('99');
    run(0,'99');
    const checkLinked=()=>{
      time+=100;
      assert.equal(pending.get(edit('100'))?.delay,55,'联动计价仍需等表单更新');
    };
    app.autoPriceFeature.syncing=true;
    checkLinked();
    app.autoPriceFeature.syncing=false;
    app.el.inputs.surcharge.value='10';
    checkLinked();
    app.el.inputs.surcharge.value='';
    app.currentMode=2;
    checkLinked();
    app.currentMode=1;
    const last=edit('999');
    ui.unbindEvents();
    assert.ok(!pending.has(last),'解绑不得遗留预览');
    assert.deepEqual(copy(app.history),history,'金额预览不得写入历史');
  } finally {
    Object.assign(w,{setTimeout,clearTimeout});
    w.performance.now=now;
  }
}

async function main() {
  const seed = await start(html);
  const store = seed.priceLibraryStore;
  // 空库首个输入应直接返回，不能记住「空库」而漏掉后续原地新增的项目。
  const library=seed.priceLibraries.libraries[0], initialNormalize=store.normalizeLibrary;
  const lookup=q=>seed.serviceSuggestionFeature.getServiceRuleSuggestions(q);
  let emptyCalls=0;
  store.normalizeLibrary=function(...args){emptyCalls++;return initialNormalize.apply(this,args)};
  assert.equal(lookup('排位').length,0);
  assert.equal(lookup('').length,0);
  assert.equal(emptyCalls,0,'空库不能构造整套报价快照');
  store.normalizeLibrary=initialNormalize;
  library.items.push(item('排位',20,'round',['上分']));
  assert.ok(lookup('上分').length && lookup('').length,'首条单价立即可用');
  library.items.length=0;
  library.rules.push({kind:'exact',serviceName:'聊天',prices:{hour:40},createdAt:1});
  assert.ok(lookup('聊天').length,'仅有规则的库也能查价');
  library.rules.length=0;
  assert.equal(lookup('聊天').length,0);
  const main = {id:'main', name:'常驻', items:[
    item('排位',20,'round',['双排','上分']), item('排位',42,'hour'),
    item('唱歌',55,'round',['书，星']), item('聊天',30,'round',['a'.repeat(23)+' AB'])
  ], rules:[{kind:'rankRange', rangeLabel:'王者', rankType:'star', minStar:1, maxStar:50,
    aliases:['荣耀'], prices:{normal:{round:11},carry:{round:13}},createdAt:1,updatedAt:1}]};
  const other = {id:'other', name:'赛季', items:[item('排位',45,'round',['陪练'])]};
  const saved = store.persist({schemaVersion:store.schemaVersion, libraries:[other,main],
    activeLibraryId:'main',mergedLibraryIds:['other','main']});
  assert.ok(saved.ok);
  // 覆盖旧数组内的分隔符及第 24 个字符恰好为空格的情况。
  const seedResult = store.loadOrMigrate();
  assert.ok(seedResult.ok);
  const aliasOf = name => copy(seedResult.data.libraries[1].rules.find(r=>r.serviceName===name).aliases);
  assert.deepEqual(aliasOf('唱歌'),['书,星','书','星']);
  assert.deepEqual(aliasOf('聊天'),['a'.repeat(23)]);
  const current = copy(seedResult.data);
  const legacy = [item('旧项目',9,'hour',['老名字'])];
  const idle = [];
  let reads = 0;
  const app = await start(html, {beforeParse(w) {
    w.requestIdleCallback = task => idle.push(task);
    const viewport = new w.EventTarget();
    Object.defineProperty(viewport,'height',{get(){reads++;return 700}});
    w.visualViewport = viewport;
    for (const [key, value] of Object.entries({
      priceLibraries:current, priceMemory:legacy, lockedBoss:'已锁定',
      hiddenModules:['autoPricePanel','durationSubtotalNote','priceSubtotalNote']
    })) w.localStorage.setItem('pw_ultimate_'+key, JSON.stringify(value));
  }});
  const w = app.el.inputs.boss.ownerDocument.defaultView;
  const el = id => w.document.getElementById(id);
  const db = app.priceLibraryStore, disk = db.storage;
  const suggest = app.serviceSuggestionFeature;
  assert.ok(app._initialized && el('autoUnitPrice'));
  assert.equal(reads,0,'没有编辑输入框时不应读取软键盘高度');
  assert.equal(app.priceLibraryMigrationStatus.state,'current');
  assert.deepEqual(copy(app.priceLibraries),current);
  assert.deepEqual(copy(app.priceMemory),copy(seedResult.activeItems));
  assert.equal(el('boss').value,'已锁定');
  for (const id of ['autoPricePanel','manualProjectStatus','durationSubtotalNote','priceSubtotalNote'])
    assert.ok(el(id).classList.contains('layout-hidden'),id+' 已恢复布局');
  assert.match(el('autoPriceQuickList').textContent,/排位/);
  assert.ok(idle.length);
  const queries = ['排位','sp','上分','陪练','荣耀普排','20星包c','无结果'];
  const query = () => queries.map(q=>copy(suggest.getServiceRuleSuggestions(q,10)));
  const first = query();
  assert.ok(first[0].length>=2 && first[1].length && first[3].length && first[4].length);
  assert.equal(first.at(-1).length,0);
  el('totalPrice').value='120';
  el('totalPrice').dispatchEvent(new w.Event('input',{bubbles:true}));
  app.orderFlow.runLiveCalculation();
  assert.equal(el('dockTotal').textContent,'120');
  while (idle.length) await idle.shift()();
  assert.equal(el('dockTotal').textContent,'120');
  assert.equal(el('totalPrice').value,'120');
  assert.deepEqual(query(),first);
  assert.deepEqual(copy(app.priceLibraries),current);
  disk.set('hiddenModules',[]);
  app.loadAllData({deferHeavyUi:false});
  assert.ok(!el('autoPricePanel').classList.contains('layout-hidden'),'重载需要读取新布局');
  assert.ok(!el('manualProjectStatus').classList.contains('layout-hidden'),'同一模块应同时恢复');

  // 固定每次只能处理一条，检查空闲预热不建立报价索引，不写数据，也不会处理已经被替换的库。
  const normalize = db.normalizeLibrary;
  let calls=0;
  db.normalizeLibrary=function(...args){calls++;return normalize.apply(this,args)};
  const time=w.performance.now;
  let tick=0;
  w.performance.now=()=>tick+=10;
  suggest.invalidateSuggestionCache();
  suggest.warmSuggestionCaches();
  assert.ok(idle.length && suggest._serviceSearchCache.size>0);
  const old=app.priceLibraries;
  app.priceLibraries=copy(old);
  suggest.invalidateSuggestionCache();
  while (idle.length) await idle.shift()();
  assert.equal(suggest._serviceSearchCache.size,0);
  suggest.warmSuggestionCaches();
  while (idle.length) await idle.shift()();
  w.performance.now=time;
  assert.equal(calls,0,'空闲预热不能重复整理整套库');
  assert.ok(suggest._serviceSearchCache.size>=5);
  assert.deepEqual(query(),first);
  assert.ok(!db._normSnapshot);
  assert.deepEqual(copy(app.priceLibraries),current);

  const read = key=>copy(disk.getPersistent(key,null));
  const reset = (data=current)=>{
    if(data===null) assert.ok(disk.removePersistent(db.key));
    else assert.ok(disk.setPersistent(db.key,data));
    assert.ok(disk.setPersistent(db.legacyKey,legacy));
    calls=0;
  };
  reset();
  assert.ok(db.loadOrMigrate().ok);
  assert.equal(calls,current.libraries.length,'当前库每个分库应只整理一次');
  assert.deepEqual(read(db.key),current);
  const adapter=disk.storages.find(a=>a.type==='localStorage');
  for(const failure of ['主库拒写','副本拒写','副本回读异常']) {
    reset();
    const key=disk.prefix+(failure==='主库拒写'?db.key:db.legacyKey);
    const {get,set}=adapter;
    let reject=true, verify=false;
    adapter.set=(k,value)=>{
      if(k===key && reject){
        reject=false;
        if(failure!=='副本回读异常')throw Error('模拟配额耗尽');
        verify=true;
      }
      return set(k,value);
    };
    adapter.get=k=>{if(k===key && verify){verify=false;return '读取不一致'}return get(k)};
    const result=db.loadOrMigrate();
    Object.assign(adapter,{get,set});
    assert.equal(result.status.state,'persist-error',failure);
    assert.equal(result.ok,false);
    assert.deepEqual(read(db.key),current);
    assert.deepEqual(read(db.legacyKey),legacy);
    assert.ok(db.loadOrMigrate().ok,'解除故障后重试');
    assert.deepEqual(read(db.legacyKey),copy(seedResult.activeItems));
  }
  const future={...current,schemaVersion:999};
  reset(future);
  app.loadAllData({deferHeavyUi:false});
  assert.equal(app.priceLibraryMigrationStatus.state,'invalid');
  assert.deepEqual(read(db.key),future);
  assert.equal(app.priceLibraries,null);
  assert.equal(app.priceMemory[0].alias,'老名字');
  reset(null);
  const migrated=db.loadOrMigrate();
  assert.equal(migrated.status.state,'migrated');
  assert.equal(migrated.activeItems[0].unitPrice,9);
  assert.equal(migrated.activeItems[0].alias,'老名字');
  const dirty=copy(current);
  dirty.libraries[1].items.push(copy(dirty.libraries[1].items[0]));
  reset(dirty);
  const repaired=db.loadOrMigrate();
  assert.ok(repaired.ok && repaired.status.duplicateCount>0);
  assert.equal(repaired.data.libraries[1].items.length,main.items.length);
  assert.deepEqual(copy(db.loadOrMigrate().data),copy(repaired.data));
  checkAmountPreview(seed);
  assert.deepEqual(errors,[]);
  console.log('PASS 首笔金额与连续输入、布局与锁定、空闲预热中断、主库/兼容副本失败回滚、旧版迁移与去重');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(close);
