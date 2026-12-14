'use strict';
// 用真实应用对象检查同步读取范围，数据为内存中的两个合成库。
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'index.html'), 'utf8');

function freezeTree(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    Object.values(obj).forEach(freezeTree);
  }
  return obj;
}

function seed(store, active = 'B') {
  return store.normalizeData({
    schemaVersion: store.schemaVersion, activeLibraryId: active, mergedLibraryIds: [active],
    libraries: ['A', 'B'].map((id, i) => ({
      id, name: id, items: [{ serviceType: '排位', unitPrice: 20 + i, lastUsed: 100, createdAt: 100, updatedAt: 100 }],
      surcharges: [{ id: 'fee' + id, name: '加急', updatedAt: 100, createdAt: 100, keywords: ['急'], prices: { round: i ? 10 : 20 }, enabled: true }]
    }))
  });
}

function checkStorage(store) {
  // 不碰页面的实际存储。模拟主库拒写、兼容副本拒写及重试。
  const initial = seed(store);
  const oldItems = store.toLegacyItems(store.getActiveLibrary(initial).items);
  for (const badKey of [store.key, store.legacyKey]) {
    const disk = new Map([[store.key, initial], [store.legacyKey, oldItems]]);
    const before = JSON.stringify([...disk]);
    let fail = true;
    const fake = {
      getPersistent: key => disk.get(key),
      setPersistent(key, value) {
        if (fail && key === badKey) { fail = false; return false; }
        disk.set(key, structuredClone(value));
        return true;
      }
    };
    const isolated = new store.constructor(fake, store.priceMemoryStore);
    const next = seed(store, 'A');
    assert.equal(isolated.persist(next).ok, false);
    assert.equal(fail, false);
    assert.equal(JSON.stringify([...disk]), before, '拒写后保留原双份数据');
    assert.equal(isolated.persist(next).ok, true);
    assert.equal(disk.get(store.key).activeLibraryId, 'A');
    assert.equal(disk.get(store.legacyKey)[0].unitPrice, 20);
  }
  console.log('PASS 主库与兼容副本分别注入一次拒写，核对恢复和重试');
}

async function checkOrder(w) {
  const app = w.orderCalculator;
  assert.ok(app, '启动失败');
  const store = app.priceLibraryStore;
  const el = id => w.document.getElementById(id);
  const flow = app.orderFlow;
  checkStorage(store);
  const a = freezeTree(seed(store, 'A'));
  const b = freezeTree(seed(store));
  app.priceLibraries = b;
  const history = JSON.stringify(app.history);
  const disk = () => [store.key, store.legacyKey].map(key => store.storage.getPersistent(key, null));
  const saved = JSON.stringify(disk());
  const normalize = store.normalizeData;
  let count = 0;
  store.normalizeData = function(raw) {
    if (raw === app.priceLibraries && this._normSnapshot?.raw !== raw) count++;
    return freezeTree(normalize.call(this, raw));
  };
  assert.throws(() => store.runWithNormalizedSnapshot(b, () => {
    const first = store.normalizeData(b);
    store.runWithNormalizedSnapshot(b, () => assert.equal(store.normalizeData(b), first));
    assert.equal(store.normalizeData(a).activeLibraryId, 'A');
    throw new Error('测试异常释放');
  }), /测试异常释放/);
  assert.ok(!store._normSnapshot);
  const input = async (id, value) => {
    el(id).value = value;
    el(id).dispatchEvent(new w.Event('input', { bubbles: true }));
    await wait(240);
    assert.ok(!store._normSnapshot);
  };
  count = 0;
  assert.equal(flow.runLiveCalculation(), false);
  assert.equal(count, 0, '无效预览不应读取价格库');
  await input('type', '未入库');
  await input('duration', '2局');
  await input('totalPrice', '100');
  await input('surcharge', '急');
  assert.equal(el('dockTotal').textContent, '120');
  const force = () => app.autoPriceFeature.invalidateDraftSnapshot('test');
  for (const run of [() => flow.runLiveCalculation(), () => app.autoPriceFeature.syncUI()]) {
    force();
    count = 0;
    assert.equal(run(), true);
    assert.equal(count, 1, '同步预览只应完整整理一次价格库');
    assert.ok(!store._normSnapshot);
  }
  const text = el('orderOutput').firstChild;
  assert.ok(text);
  assert.equal(flow.runLiveCalculation(), true);
  assert.equal(el('orderOutput').firstChild, text, '相同文本不应重复替换');
  const status = () => el('surchargeStatus').textContent;
  const usage = app.autoPriceFeature.draftSnapshots.getStats().builds;
  await input('peiPei', '甲、乙');
  assert.match(status(), /每人折前 120 元$/);
  assert.equal(app.autoPriceFeature.draftSnapshots.getStats().builds, usage, '人数变化无需重建报价');
  assert.equal(el('dockTotal').textContent, '240');
  assert.equal(el('dockEach').textContent, '90');
  await input('peiPei', '甲');
  assert.match(status(), /＝ 折前 120 元$/);
  assert.equal(el('dockTotal').textContent, '120');
  app.priceLibraries = a;
  assert.equal(flow.runLiveCalculation(), true);
  assert.equal(el('dockTotal').textContent, '140', '换库必须立即使用新价格');
  // 兼容性记录。两库同名同触发词、不同 id 时，现行算法会同时计费。
  // 这条断言只记录已确认保留的行为，将来单独修改计费口径时一并更新。
  app.priceLibraries = freezeTree({ ...b, mergedLibraryIds: ['A'] });
  force();
  assert.equal(flow.runLiveCalculation(), true);
  assert.equal(el('dockTotal').textContent, '160');
  assert.match(status(), /加价 60/);
  assert.equal(JSON.stringify(app.history), history);
  assert.equal(JSON.stringify(disk()), saved);
  assert.ok(!store._normSnapshot);
  console.log('PASS 只读、嵌套、异常、换库、调用预算、人数提示、相同文本、无历史及写库副作用');
}

(async () => {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));
  vc.on('error', e => errors.push(String(e)));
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
