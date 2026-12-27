'use strict';
// 单子百分比与礼物卡费。走真实表单、提交、归档、备份和回填，剪贴板和外部跳转使用替身。
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'index.html'), 'utf8');

async function checkOrder(w) {
  const app = w.orderCalculator;
  assert.ok(app);
  const flow = app.orderFlow, fees = app.surchargeFeature;
  // 独立的整数参考计算。特别检查 2.135 × 150% = 3.2025 这一类半厘。
  const engine = w.eval('ProjectSettlementEngine'), order = w.eval('OrderEngine');
  for (const rate of [1, 125, 1500, 8750, 12500, 50000, 100000, 250000]) {
    for (let base = 1; base <= 12000; base++) {
      const expected = Math.floor((base * (100000 + rate) + 50000) / 100000) / 1000;
      assert.equal(engine.withPercent(base/1000,rate/1000),expected,'百分比舍入');
    }
  }
  for (const n of [0,1,2,3,7]) {
    for (const rate of [0.7,0.759,0.3333]) {
      for (let i=1;i<600;i++) {
        const ctx = {currentMode:2,totalPrice:i/100,appliedDiscount:1,peiPeiCount:n,
          rates:{group:0.1,platform:0.9-rate,earning:rate}};
        const before = order.computeCalculationResult(ctx);
        const fee = i % 104 + 1;
        const after = order.computeCalculationResult({...ctx,cardFee:fee/100});
        const net = Math.round(before.earnings * 100) - fee;
        assert.equal(!!after.cardFeeError, net < 0);
        if (net >= 0) assert.equal(after.earnings,net/100);
        for (const key of ['discountedPrice','groupCommission','platformCommission']) assert.equal(after[key],before[key]);
        assert.deepEqual(order.computeCalculationResult({...ctx, currentMode:1, cardFee:fee/100}),before);
      }
    }
  }
  const el = id => w.document.getElementById(id);
  const read = id => el(id).textContent;
  const set = async (id, value) => {
    el(id).value = String(value);
    el(id).dispatchEvent(new w.Event('input', {bubbles:true}));
    await wait(95);
  };
  const fee = v => set('surcharge',v);
  const note = () => el('note').value;
  const output = () => read('orderOutput');
  const clear = id => w.document.querySelector('.input-clear-btn[data-target="' + id + '"]').click();
  const mode = n => el('mode'+n+'Btn').click();
  const copies = [];
  let jumps = 0;
  flow.copyToClipboard = async t => { copies.push(t); return true; };
  flow.openWechatAfterCopy = () => jumps++;
  const check = (price, each) => {
    assert.equal(read('dockTotal'),String(price),output());
    assert.equal(read('dockEach'), String(each),output());
    assert.equal(read('earnings'), String(each));
    assert.ok(output().includes('\n总价：'+price+'\n'));
    assert.ok(output().includes('\n到手：'+each+'\n'));
  };
  const reject = async pattern => {
    const saved = JSON.stringify(app.history), current = copies.length, before = jumps;
    assert.match(read('surchargeStatus'),pattern);
    assert.equal(read('dockEach'),'—');
    await flow.copyOrderText();
    await flow.generateAndCopyOrder();
    assert.equal(copies.length,current);
    assert.equal(jumps,before);
    assert.equal(JSON.stringify(app.history),saved);
    assert.equal(flow.commitOrder(),false);
  };
  const backup = () => {
    const dp = app.dataPortabilityFeature;
    const data = dp.parseBackupText(JSON.stringify(dp.buildBackup(['history'])));
    assert.equal(data.modules.history[0].orderText, app.history[0].orderText);
    assert.equal(app.historyStore.normalize(JSON.parse(w.localStorage.getItem(app.historyStore.storage.prefix + 'history')))[0].orderText,app.history[0].orderText);
    return data.modules.history[0];
  };
  const load = row => app.historyFeature.populateOrderForm(row,{recalculate:true});
  const projects = [{serviceRaw:'甲',quantityMode:'round',quantityRaw:'2局',unitPrice:18},
    {serviceRaw:'乙',quantityMode:'hour',quantityRaw:'1h',unitPrice:40}];
  const scope = key => w.document.querySelector('[data-fee-key="'+key+'"]').click();
  const restore = list => app.autoPriceFeature.restoreProjects(list, {clearDraft:true});
  const label = () => w.document.querySelector('[for="surcharge"]').textContent;
  await set('totalPrice', 172);
  await fee('50%');
  check(258,193.5);
  assert.equal(el('totalPrice').value, '172');
  mode(2);
  assert.equal(label(),'扣卡费');
  assert.equal(el('surcharge').placeholder,'填写每人扣款金额');
  assert.equal(el('surcharge').value,'');
  check(172,120.4);
  await fee('15');
  check(172,105.4);
  assert.equal(note(),'卡费15');
  assert.match(output(),/团抽：17.2\n派抽：34.4\n到手：105.4\n备注：卡费15$/);
  await set('peiPei','下雪、小澈');
  await set('discount','0.8');
  await set('discountOverlay','0.9');
  check(344,105.4);
  assert.match(output(),/团抽：34.4\n派抽：68.8/);
  el('note').setSelectionRange(4,4);
  const back = new w.InputEvent('beforeinput',{inputType:'deleteContentBackward',cancelable:true});
  assert.equal(el('note').dispatchEvent(back),false,'退格不能删掉半个卡费');
  await set('note','卡费15 卡费15 谢谢支持');
  assert.equal(note(),'卡费15 谢谢支持');
  await set('note','谢谢支持');
  await fee('１５．５０');
  assert.equal(note(),'卡费15.5 谢谢支持');
  check(344,104.9);
  mode(2);
  check(344,104.9);
  await fee('15');
  await flow.generateAndCopyOrder();
  assert.equal(copies[0],output());
  assert.equal(jumps,1);
  const gift = backup();
  assert.equal(gift.cardFee,15);
  assert.equal(gift.noteRaw,'谢谢支持');
  assert.equal(gift.surchargeRaw,'');
  assert.equal(gift.earnings,105.4);
  app.clearAll();
  assert.equal(note(),'');
  assert.ok(el('feePanel').hidden);
  assert.ok(app.historyFeature.loadFromHistory(0));
  check(344,105.4);
  assert.equal(app.historyFeature.editingHistoryIndex,-1);
  assert.ok(app.historyFeature.editHistoryItem(0));
  check(344,105.4);
  assert.equal(note(),'卡费15 谢谢支持');
  await fee('120.41');
  await reject(/超出.*120.4/);
  assert.match(output(),/超出.*120.4/);
  await fee('120.40');
  check(344,0);
  await fee('12.01');
  await flow.generateAndCopyOrder();
  assert.equal(app.history.length,1);
  assert.equal(backup().cardFee,12.01);
  assert.equal(backup().earnings,108.39);
  app.clearAll();
  load(gift);
  for (const value of ['-1','5%','1.001','1e1','0x10','NaN','卡费15','99999999999999999999999']) {
    await fee(value);
    await reject(/卡费/);
    assert.equal(note(),'谢谢支持');
  }
  await fee('.5');
  check(344,119.9);
  await fee('0');
  check(344,120.4);
  assert.equal(note(),'谢谢支持');
  await fee('15');
  clear('note');
  assert.equal(note(),'卡费15');
  await set('note','手写');
  clear('surcharge');
  assert.equal(note(),'手写');
  assert.ok(el('feePanel').hidden);
  check(344,120.4);
  await fee('15');
  mode(1);
  assert.equal(note(),'手写');
  assert.equal(label(),'加价');
  assert.equal(el('surcharge').placeholder,'金额、百分比或关键词');
  assert.equal(el('surcharge').value,'');
  mode(2);
  assert.equal(el('surcharge').value,'');
  load({...gift,cardFee:undefined,noteRaw:'卡费15 手写',surchargeRaw:'15'});
  check(344,120.4);
  assert.equal(note(),'卡费15 手写');
  await fee('15');
  assert.equal(note(),'卡费15 手写');
  clear('surcharge');
  assert.equal(note(),'卡费15 手写');
  await fee('1');
  await set('totalPrice','');
  assert.equal(read('dockEach'),'—');
  assert.ok(el('feePanel').hidden);
  app.clearAll();
  mode(1);
  await set('totalPrice',100);
  await set('type','未入库');
  await set('duration','2局');
  await fee('5');
  check(110,82.5);
  await fee('陪练');
  await set('feeTemporary','10');
  check(120,90);
  await fee('１２．５％');
  check(112.5,84.37);
  assert.equal(el('totalPrice').value,'100');
  await flow.generateAndCopyOrder();
  const manual = backup();
  assert.equal(manual.surchargeApplications[0].manualBase,100);
  app.clearAll();
  load(manual);
  check(112.5,84.37);
  await set('totalPrice',200);
  check(225,168.75);
  await set('type','2局甲+1h乙');
  await set('totalPrice',100);
  await fee('50%');
  check(150,112.5);
  scope('p0');
  await reject(/补全各项单价/);
  scope('all');
  check(150,112.5);
  for (const value of ['0%','%','50%%','50%+2','-20%','1e1%','2.0001%','3%4','50%abc']) {
    await fee(value);
    await reject(/百分比/);
  }
  app.clearAll();
  restore(projects);
  await fee('50%');
  check(114,85.5);
  assert.match(read('priceSubtotalNote'),/54 \+ 60/);
  scope('p1');
  check(96,72);
  scope('p0');
  check(94,70.5);
  assert.match(output(),/甲加价50%$/);
  assert.match(read('priceSubtotalNote'),/54 \+ 40/);
  await set('peiPei','甲 乙');
  await set('discount','0.8');
  check(150.4,56.4);
  const expected = output();
  for (let i=0;i<5;i++) {
    app.autoPriceFeature.syncUI();
    assert.ok(flow.runLiveCalculation());
    assert.equal(output(),expected);
  }
  await flow.generateAndCopyOrder();
  const structured = backup();
  assert.equal(structured.projects[0].unitPrice,18);
  assert.equal(structured.projects[1].subtotal,40);
  assert.equal(structured.totalPrice,94);
  app.clearAll();
  load(structured);
  assert.equal(output(),expected);
  assert.equal(fees._surchargeTargetKey,'p0');
  await fee('25%');
  check(136,51);
  clear('surcharge');
  check(121.6,45.6);
  load(structured);
  mode(2);
  assert.equal(el('totalPrice').value,'76');
  check(152,53.2);
  mode(1);
  check(121.6,45.6);
  app.clearAll();
  restore([projects[0],{...projects[1],serviceRaw:'甲'}]);
  await fee('50%');
  scope('p1');
  assert.match(output(),/第2项甲加价50%$/);
  restore(projects);
  await wait(150);
  await reject(/项目已变化/);
  scope('all');
  check(114,85.5);
  app.clearAll();
  restore([{...projects[0],unitPrice:0.111,quantityRaw:'100局'}]);
  await fee('50%');
  check(16.65,12.49);
  await flow.generateAndCopyOrder();
  load(backup());
  check(16.65,12.49);
  app.clearAll();
  await wait(240);
  assert.ok(el('feePanel').hidden);
  assert.equal(read('surchargeStatus'),'');
  assert.equal(note(),'');
  // 同库与跨库触发、连点、失败重试、同一输入框的两种业务、转新单。
  const store = app.priceLibraryStore;
  app.priceLibraries = store.normalizeData({schemaVersion:store.schemaVersion,activeLibraryId:'A',mergedLibraryIds:['A','B'],
    libraries:['A','B'].map((id,i)=>({id,name:id,items:i?[]:[
      {serviceType:'排位',unitPrice:18,settleType:'round'},{serviceType:'教学',unitPrice:40,settleType:'hour'}],
      surcharges:[{id:'rush'+id,name:'加急',keywords:['急'],prices:{round:i?20:10},enabled:true}]}))});
  await set('type','无价');
  await set('duration','2局');
  await set('totalPrice','100');
  await fee('急');
  check(160,120);
  await fee('50%');
  check(150,112.5);
  app.clearAll();
  await set('type','2局排位+1h教学');
  await wait(280);
  await fee('50%');
  check(114,85.5);
  scope('p1');
  check(96,72);
  let attempts = 0;
  flow.copyToClipboard = async t => {copies.push(t);return ++attempts > 1;};
  const prior = app.history.length;
  await Promise.all([flow.generateAndCopyOrder(),flow.generateAndCopyOrder()]);
  assert.equal(attempts,1);
  assert.equal(app.history.length,prior+1);
  assert.ok(flow.retryCopy);
  await flow.generateAndCopyOrder();
  assert.equal(app.history.length,prior+1);
  assert.equal(attempts,2);
  assert.equal(copies.at(-1),copies.at(-2));
  assert.equal(app.priceLibraries.libraries[0].items.find(i=>i.serviceType==='教学').unitPrice,40);
  assert.equal(backup().projects[1].subtotal,60);
  app.clearAll();
  assert.ok(app.historyFeature.editHistoryItem(0));
  check(96,72);
  el('editAsNew').click();
  await flow.generateAndCopyOrder();
  assert.equal(app.history.length,prior+2);
  app.clearAll();
  mode(2);
  await set('autoUnitPrice','86');
  await set('giftQuantity','2');
  await fee('15');
  check(172,105.4);
  await flow.generateAndCopyOrder();
  load(backup());
  check(172,105.4);
  app.clearAll();
  await set('totalPrice','100');
  check(100,70);
  assert.equal(note(),'');
  console.log('PASS 96000 次百分比舍入、8985 次扣款边界、项目范围、分成、超额拦截、历史备份、连点重试、跨单与多库');
}

(async () => {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));
  vc.on('error', (...args) => {
    // 长历史会超过旧 Cookie 的备用容量，仍需验证主存储确实写入。
    if (!args.some(e => String(e).includes('Cookie 备份失败 [history]'))) errors.push(args.map(String).join(' '));
  });
  const dom = new JSDOM(html, {
    url: 'https://madan.test/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
      w.fetch = async () => ({ ok: true, json: async () => ({}) });
      w.HTMLCanvasElement.prototype.getContext = () => ({ measureText: () => ({ width: 0 }) });
      w.Element.prototype.scrollIntoView = () => {};
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    }
  });
  try {
    await wait(450);
    await checkOrder(dom.window);
    assert.deepEqual(errors, []);
  } finally { dom.window.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
