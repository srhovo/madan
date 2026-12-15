// 价格库快照缓存与候选索引的等价性验证。
// 对比旧版/候选在相同数据、相同操作序列下的规范化、查价、候选、来源标注与失效行为。
// node tests/price-index-diff.cjs [候选 HTML] [可选旧版 HTML]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { start, errors, copy, close } = require('./name-harness.cjs');
const candidate = process.argv[2] || path.join(__dirname, '../index.html');
const baseline = process.argv[3] || candidate;
const club = JSON.parse(fs.readFileSync(path.join(__dirname, '../memex/下次见club.json'), 'utf8'));

function syntheticLibraries() {
  const now = 1760000000000;
  const lib = (id, name, items, rules, surcharges) => ({ id, name, createdAt: now, updatedAt: now, items, rules, surcharges, giftMemories: [] });
  const item = (serviceType, unitPrice, settleType, extra = {}) => ({
    serviceType, unitPrice, settleType, createdAt: now, updatedAt: now, lastUsed: now, usageCount: 1, ...extra
  });
  const exact = (serviceName, prices, extra = {}) => ({
    kind: 'exact', serviceName, prices, createdAt: now, updatedAt: now, ...extra
  });
  const libA = lib('lib_a', '主库', [
    item('鹅鸭杀', 30, 'round', { aliases: ['大鹅'] }),
    item('树洞', 50, 'hour'),
    item('一起看', 40, 'round'),
    item('GAME', 20, 'round')
  ], [
    exact('鹅鸭杀', { round: 30 }, { id: 'r_a_1', aliases: ['大鹅'] }),
    exact('陪聊', { round: 35, hour: 45 }, { id: 'r_a_2' }),
    { kind: 'rankRange', id: 'r_a_rank', rangeLabel: '星耀', rankType: 'namedTier', namedRanks: ['星耀1', '星耀2'], prices: { normal: { round: 15 }, carry: { round: 18 }, starGuarantee: { round: 20 } }, createdAt: now, updatedAt: now }
  ], [
    { id: 's_a_1', name: '加急', keywords: ['急', '加急'], prices: { round: 10, hour: 15 }, enabled: true, updatedAt: now }
  ]);
  const libB = lib('lib_b', '副库', [
    item('鹅鸭杀', 45, 'round', { aliases: ['鹅鸭'] }),
    item('树洞', 60, 'hour'),
    item('挂麦', 25, 'hour')
  ], [
    exact('鹅鸭杀', { round: 45 }, { id: 'r_b_1', aliases: ['鹅鸭'] }),
    exact('哄睡', { round: 55 }, { id: 'r_b_2' }),
    { kind: 'rankRange', id: 'r_b_rank', rangeLabel: '王者', rankType: 'star', minStar: 1, maxStar: 50, prices: { normal: { round: 25, hour: 35 }, carry: { round: 35, hour: 45 } }, createdAt: now, updatedAt: now }
  ], [
    { id: 's_b_1', name: '加急', keywords: ['急', '加急'], prices: { round: 20, hour: 25 }, enabled: true, updatedAt: now }
  ]);
  return {
    schemaVersion: 3, activeLibraryId: 'lib_a', mergedLibraryIds: ['lib_a', 'lib_b'],
    libraries: [libA, libB], createdAt: now, updatedAt: now
  };
}

const datasets = [
  ['真实俱乐部库', club.modules.priceLibraries],
  ['多库同名冲突夹具', syntheticLibraries()]
];

const queries = [
  '鹅鸭杀', '鹅鸭', '大鹅', '树洞', '一起看', '挂麦', '哄睡', '陪聊', 'GAME', 'game',
  '星耀1普排', '星耀2包c', '星耀1包星', '王者20星普排', '王者20星包c', '20星包星',
  '不存在项目', '', ' 鹅鸭杀 '
];

function snapshotApp(app) {
  return {
    priceLibraries: copy(app.priceLibraries),
    priceMemory: copy(app.priceMemory)
  };
}

function seed(app, data) {
  // 先清空可能由默认数据引起的差异，再同一份数据写进两边。
  const store = app.priceLibraryStore;
  const raw = copy(data);
  const result = store.persist(raw, {});
  assert.ok(result && result.ok, '写入价格库失败');
  app.priceLibraries = result.data;
  app.priceMemory = result.activeItems || [];
  return raw;
}

function compareQueryOutputs(a, b, label, extra = '') {
  const storeA = a.priceLibraryStore, storeB = b.priceLibraryStore;
  for (const query of queries) {
    for (const settle of ['round', 'hour']) {
      const matchA = a.priceMemoryFeature.getLookupPriceLibraries();
      const matchB = b.priceMemoryFeature.getLookupPriceLibraries();
      const rA = copy(matchFor(a, matchA, query, settle));
      const rB = copy(matchFor(b, matchB, query, settle));
      assert.deepEqual(rA, rB, `${label}${extra} 查价不一致：${query}/${settle}`);
    }
    const sA = copy(a.serviceSuggestionFeature.getServiceRuleSuggestions(query, 8));
    const sB = copy(b.serviceSuggestionFeature.getServiceRuleSuggestions(query, 8));
    assert.equal(JSON.stringify(sA), JSON.stringify(sB), `${label}${extra} 候选清单不一致：${query}`);
  }
  // 来源标注接口逐一对照
  const names = ['鹅鸭杀', '树洞', '一起看', '挂麦', '哄睡', '陪聊', 'GAME', '不存在项目', '星耀', '王者'];
  for (const name of names) {
    assert.equal(
      storeA.countServiceNameAcrossLibraries(a.priceLibraries, name),
      storeB.countServiceNameAcrossLibraries(b.priceLibraries, name),
      `${label}${extra} 同名计数不一致：${name}`);
    assert.equal(
      storeA.shouldTagLibrarySource(a.priceLibraries, name),
      storeB.shouldTagLibrarySource(b.priceLibraries, name),
      `${label}${extra} 来源标注判定不一致：${name}`);
    for (const lib of (a.priceLibraries?.libraries || [])) {
      assert.equal(
        storeA.getSiblingDistinguishHint(a.priceLibraries, name, lib.id),
        storeB.getSiblingDistinguishHint(b.priceLibraries, name, lib.id),
        `${label}${extra} 区分提示不一致：${name}/${lib.id}`);
    }
  }
}

function winOf(app) {
  const input = app.el?.inputs?.totalPrice;
  return input?.ownerDocument?.defaultView;
}

function matchFor(app, lookup, query, settle) {
  // 直接调用脚本内顶层类，避免依赖界面输入状态。
  const w = winOf(app);
  return w.eval('PriceRuleMatcher').matchActiveLibrary(lookup, query, settle);
}

function comparePreview(a, b, label, inputs) {
  for (const app of [a, b]) {
    const win = winOf(app);
    const set = (id, value) => {
      const el = app.el.inputs[id];
      if (!el) throw new Error('缺少输入框 ' + id);
      el.value = value;
      el.dispatchEvent(new win.Event('input', { bubbles: true }));
    };
    set('totalPrice', inputs.totalPrice || '');
    set('discount', inputs.discount || '');
    set('discountOverlay', inputs.discountOverlay || '');
    set('peiPei', inputs.peiPei || '');
    set('type', inputs.type || '');
    set('duration', inputs.duration || '');
    set('surcharge', inputs.surcharge || '');
    set('note', inputs.note || '');
    app.orderFlow.syncGenerationReadiness();
  }
  const keys = ['orderOutput', 'discountedPrice', 'groupCommission', 'platformCommission', 'earnings'];
  for (const key of keys) {
    assert.equal(
      a.el[key]?.textContent ?? a.el.inputs[key]?.value,
      b.el[key]?.textContent ?? b.el.inputs[key]?.value,
      `${label} 预览输出不一致：${key} ${JSON.stringify(inputs)}`);
  }
  const totalA = winOf(a).document.getElementById('dockTotal')?.textContent;
  const totalB = winOf(b).document.getElementById('dockTotal')?.textContent;
  assert.equal(totalA, totalB, `${label} 底栏总价不一致：${JSON.stringify(inputs)}`);
}

async function main() {
  const a = await start(candidate); // 候选
  const b = await start(baseline); // 旧版（或自身，用于无需旧版的常规回归）
  const isDiff = candidate !== baseline;
  const wA = winOf(a);
  // 两侧用相同的随机序列，避免 createLibrary 生成的库 id 不可比。
  for (const app of [a, b]) {
    const win = winOf(app);
    win.Math.random = () => 0.123456789;
  }

  for (const [name, data] of datasets) {
    const raw = seed(a, data);
    seed(b, data);
    // 规范化结果逐项对照
    assert.equal(
      JSON.stringify(copy(a.priceLibraryStore.normalizeData(a.priceLibraries))),
      JSON.stringify(copy(b.priceLibraryStore.normalizeData(b.priceLibraries))),
      `${name} 规范化结果不一致`);
    const mergedA = copy(a.priceLibraryStore.getMergedLibraries(a.priceLibraries).map(x => x.id));
    const mergedB = copy(b.priceLibraryStore.getMergedLibraries(b.priceLibraries).map(x => x.id));
    assert.deepEqual(mergedA, mergedB, `${name} 查价库顺序不一致`);
    compareQueryOutputs(a, b, name);

    // 引用查找：按 id / 三要素签名
    const ids = (a.priceLibraries.libraries[0].items || []).map(x => x.id).slice(0, 5)
      .concat((a.priceLibraries.libraries[0].rules || []).map(x => x.id).slice(0, 5));
    for (const id of ids) {
      assert.equal(a.priceLibraryStore.findLibraryNameByRuleId(a.priceLibraries, id),
        b.priceLibraryStore.findLibraryNameByRuleId(b.priceLibraries, id), `${name} 规则反查不一致：${id}`);
    }
    const sampleItem = a.priceLibraries.libraries[0].items[0];
    if (sampleItem) {
      const la = a.priceLibraryStore.findLibraryByItemSignature(a.priceLibraries, sampleItem.serviceType, sampleItem.settleType, sampleItem.unitPrice);
      const lb = b.priceLibraryStore.findLibraryByItemSignature(b.priceLibraries, sampleItem.serviceType, sampleItem.settleType, sampleItem.unitPrice);
      assert.equal(la && la.id, lb && lb.id, `${name} 三要素归属不一致`);
    }

    // 预览输出与报单文字
    comparePreview(a, b, name, { totalPrice: '100', discount: '0.9', peiPei: '云歌 山谷 小风', type: '', surcharge: '', note: '备注' });
    comparePreview(a, b, name, { totalPrice: '100', discount: '', peiPei: '云歌 山谷', type: '鹅鸭杀', duration: '', surcharge: '加急', note: '' });
    comparePreview(a, b, name, { totalPrice: '100', discount: '', peiPei: '云歌', type: '1局鹅鸭杀 + 2局树洞', surcharge: '', note: '' });

    // 模拟界面输入后的缓存失效：保存当前库项目/规则/加价与库管理操作
    const storeA = a.priceLibraryStore, storeB = b.priceLibraryStore;
    const mutate = (label, fn) => {
      const rA = fn(a, storeA); const rB = fn(b, storeB);
      if (rA && rA.ok && rA.data) a.priceLibraries = rA.data;
      if (rB && rB.ok && rB.data) b.priceLibraries = rB.data;
      assert.equal(JSON.stringify(copy(rA)), JSON.stringify(copy(rB)), `${name} ${label} 返回值不一致`);
      assert.equal(
        JSON.stringify(copy(storeA.normalizeData(a.priceLibraries))),
        JSON.stringify(copy(storeB.normalizeData(b.priceLibraries))),
        `${name} ${label} 保存后规范化结果不一致`);
      compareQueryOutputs(a, b, name, '·' + label);
    };
    mutate('切换当前库', (app, store) => store.switchActiveLibrary(app.priceLibraries, app.priceLibraries.libraries[app.priceLibraries.libraries.length - 1].id));
    mutate('切换查价范围', (app, store) => store.setLibraryMerged(app.priceLibraries, app.priceLibraries.libraries[1].id, false));
    mutate('重命名当前库', (app, store) => store.renameActiveLibrary(app.priceLibraries, '改名库'));
    mutate('新建库', (app, store) => store.createLibrary(app.priceLibraries, '第三个库'));
    mutate('删除当前库', (app, store) => store.deleteActiveLibrary(app.priceLibraries));
    mutate('写入项目', (app, store) => store.saveActiveItems(app.priceLibraries, [
      ...(store.getActiveLibrary(app.priceLibraries)?.items || []),
      { serviceType: '测试服务', unitPrice: 88, settleType: 'round' }
    ]));
    mutate('写入规则', (app, store) => store.saveActiveRules(app.priceLibraries, [
      ...(store.getActiveLibrary(app.priceLibraries)?.rules || []),
      { kind: 'exact', serviceName: '测试规则', prices: { round: 66 } }
    ]));
    mutate('写入加价', (app, store) => store.saveActiveSurcharges(app.priceLibraries, [
      ...(store.getActiveLibrary(app.priceLibraries)?.surcharges || []),
      { name: '测试加价', keywords: ['测试'], prices: { round: 9 }, enabled: true }
    ]));

    // 直接原地修改库数据（多库专项里出现过的写法）：长度变化必须使缓存失效
    for (const app of [a, b]) {
      const libs = app.priceLibraries.libraries;
      const last = libs[libs.length - 1];
      last.items.push({ serviceType: '原地添加', unitPrice: 12, settleType: 'round' });
    }
    compareQueryOutputs(a, b, name, '·原地push');

    // 缓存隔离：调用方改动 normalizeData 返回值，不应污染下一次规范化
    const firstClone = a.priceLibraryStore.normalizeData(a.priceLibraries);
    if (firstClone && firstClone.libraries[0]) {
      firstClone.libraries[0].name = '被调用方改掉的库名';
      firstClone.libraries[0].items.push({ serviceType: '脏数据', unitPrice: 1 });
      const again = a.priceLibraryStore.normalizeData(a.priceLibraries);
      assert.notEqual(again.libraries[0].name, '被调用方改掉的库名', `${name} 返回值污染了规范化缓存`);
      assert.ok(!again.libraries[0].items.some(x => x.serviceType === '脏数据'), `${name} 数组容器污染了规范化缓存`);
    }
    void raw;
  }

  // ── 规范化幂等性 + 写入当前库项目（saveActiveItems / savePriceMemory）逐项等价 ──
  for (const [name, data] of datasets) {
    const fresh = cloneSafe(data);
    seed(a, fresh); seed(b, fresh);
    const storeA = a.priceLibraryStore, storeB = b.priceLibraryStore;
    const normalizedA = storeA.normalizeData(a.priceLibraries);
    normalizedA.libraries.forEach((lib, index) => {
      const again = storeA.normalizeLibrary(cloneSafe(lib), index);
      assert.equal(
        JSON.stringify(copy(again.library)),
        JSON.stringify(copy(lib)),
        `${name} 已规范化库再次规范化结果不一致（lib#${index} ${lib.name}）`);
    });
    const activeA = storeA.getActiveLibraryFromNormalized(normalizedA);
    assert.ok(activeA && Array.isArray(activeA.items), `${name} 缺少当前库项目`);
    const baseItems = cloneSafe(activeA.items);
    const itemCases = {
      '仅更新使用次数': cloneSafe(baseItems).map((x, i) => i === 0 ? { ...x, usageCount: (x.usageCount || 1) + 1, lastUsed: 1760000001234 } : x),
      '新增带别名项目': [...cloneSafe(baseItems), { serviceType: '新项目A', unitPrice: 77, settleType: 'round', aliases: ['别名A'], createdAt: 1760000000000 }],
      '新增礼物项目': [...cloneSafe(baseItems), { serviceType: '礼物A', unitPrice: 5.2, settleType: 'gift' }],
      '改价与删除': cloneSafe(baseItems).slice(1).map((x, i) => i === 0 ? { ...x, unitPrice: Number(x.unitPrice) + 1 } : x),
      '空项目列表': [],
      '重复且倒序': [...cloneSafe(baseItems), ...cloneSafe(baseItems)].reverse()
    };
    for (const [label, items] of Object.entries(itemCases)) {
      const input = cloneSafe(data);
      seed(a, input); seed(b, input);
      storeA.normalizeData(a.priceLibraries); storeB.normalizeData(b.priceLibraries);
      let libCalls = 0;
      const origNormalizeLibrary = storeA.normalizeLibrary;
      storeA.normalizeLibrary = function (...args) { libCalls += 1; return origNormalizeLibrary.apply(this, args); };
      const rA = storeA.saveActiveItems(a.priceLibraries, cloneSafe(items));
      storeA.normalizeLibrary = origNormalizeLibrary;
      const rB = storeB.saveActiveItems(b.priceLibraries, cloneSafe(items));
      assert.ok(libCalls > 0, `${name} ${label} 保存必须经过规范化防线`);
      assert.ok(rA && rA.ok && rB && rB.ok, `${name} ${label} 保存失败`);
      a.priceLibraries = rA.data; b.priceLibraries = rB.data;
      a.priceMemory = rA.activeItems; b.priceMemory = rB.activeItems;
      assert.equal(JSON.stringify(copy(rA)), JSON.stringify(copy(rB)), `${name} ${label} saveActiveItems 返回值不一致`);
      assert.equal(
        JSON.stringify(copy(storeA.normalizeData(a.priceLibraries))),
        JSON.stringify(copy(storeB.normalizeData(b.priceLibraries))),
        `${name} ${label} 保存后规范化结果不一致`);
      assert.equal(JSON.stringify(copy(a.priceMemory)), JSON.stringify(copy(b.priceMemory)), `${name} ${label} activeItems 不一致`);
      compareQueryOutputs(a, b, name, '·' + label);
    }
    // savePriceMemory（生成订单自动写价格记忆的落库入口）：两库数据、priceMemory 与后续查询一致
    const input2 = cloneSafe(data);
    seed(a, input2); seed(b, input2);
    const nextMemoryA = cloneSafe(a.priceMemory);
    if (nextMemoryA[0]) nextMemoryA[0].usageCount = (nextMemoryA[0].usageCount || 1) + 2;
    const nextMemoryB = cloneSafe(b.priceMemory);
    if (nextMemoryB[0]) nextMemoryB[0].usageCount = (nextMemoryB[0].usageCount || 1) + 2;
    const okA = a.savePriceMemory(cloneSafe(nextMemoryA));
    const okB = b.savePriceMemory(cloneSafe(nextMemoryB));
    assert.equal(okA, okB, `${name} savePriceMemory 返回值不一致`);
    assert.equal(JSON.stringify(copy(a.priceLibraries)), JSON.stringify(copy(b.priceLibraries)), `${name} savePriceMemory 后价格库不一致`);
    assert.equal(JSON.stringify(copy(a.priceMemory)), JSON.stringify(copy(b.priceMemory)), `${name} savePriceMemory 后价格记忆不一致`);
    assert.equal(
      JSON.stringify(copy(storeA.normalizeData(a.priceLibraries))),
      JSON.stringify(copy(storeB.normalizeData(b.priceLibraries))),
      `${name} savePriceMemory 后规范化结果不一致`);
    compareQueryOutputs(a, b, name, '·savePriceMemory');
  }

  // 工作量回归：每次查询允许建立一次独立同步快照；不得跨调用复用可变价格数据。
  const libs = cloneSafe(club.modules.priceLibraries);
  seed(a, libs); seed(b, libs);
  a.serviceSuggestionFeature.getServiceRuleSuggestions('鹅鸭杀');
  b.serviceSuggestionFeature.getServiceRuleSuggestions('鹅鸭杀');
  const countCalls = app => {
    const store = app.priceLibraryStore;
    const original = store.normalizeLibrary;
    let calls = 0;
    store.normalizeLibrary = function (...args) { calls += 1; return original.apply(this, args); };
    for (const q of queries.slice(0, 10)) app.serviceSuggestionFeature.getServiceRuleSuggestions(q, 8);
    store.normalizeLibrary = original;
    return calls;
  };
  const callsA = countCalls(a), callsB = countCalls(b);
  assert.equal(callsA, queries.slice(0, 10).length * libs.libraries.length, '每次查询应只规范化一次当前数据集：' + callsA);
  if (isDiff) assert.ok(callsB > 0, '旧版基线在查询时应当有全量规范化，对照失效');
  void wA;

  // 独立验收新增：七项曾失败的回归 + 有界缓存与索引隔离。
  {
    const sa = a.priceLibraryStore, sb = b.priceLibraryStore;
    const fresh = () => cloneSafe(club.modules.priceLibraries);
    const same = (x, y, label) => assert.equal(JSON.stringify(copy(x)), JSON.stringify(copy(y)), label);
    let x = fresh(), y = fresh();
    sa.normalizeData(x); sb.normalizeData(y);
    x.libraries[0].items[0].unitPrice = y.libraries[0].items[0].unitPrice = 777;
    same(sa.normalizeData(x), sb.normalizeData(y), 'BUG-01 同引用同长度改价');
    x = fresh(); y = fresh();
    sa.normalizeData(x).libraries[0].items[0].unitPrice = 777;
    sb.normalizeData(y).libraries[0].items[0].unitPrice = 777;
    same(sa.normalizeData(x), sb.normalizeData(y), 'BUG-02 返回值叶子污染');
    sa.normalizeData(x).mergedLibraryIds.push('bad');
    sb.normalizeData(y).mergedLibraryIds.push('bad');
    same(sa.normalizeData(x), sb.normalizeData(y), 'BUG-03 联查数组污染');
    x.activeLibraryId = x.libraries[0].id; y.activeLibraryId = y.libraries[0].id;
    same(sa.normalizeData(x), sb.normalizeData(y), 'BUG-04 当前库变更');
    x = fresh(); y = fresh();
    for (const d of [x, y]) {
      d.activeLibraryId = d.libraries[0].id; d.libraries[0].items = []; d.libraries[0].rules = [];
    }
    const rule = {kind:'rankRange',rangeLabel:'王者测试',rankType:'star',minStar:1,maxStar:10,prices:{normal:{round:33}},createdAt:1760000000000,updatedAt:1760000000000};
    const ra = sa.saveActiveRules(x, [cloneSafe(rule)]), rb = sb.saveActiveRules(y, [cloneSafe(rule)]);
    assert.ok(ra.ok && rb.ok, 'BUG-05 空库写入失败');
    same(ra, rb, 'BUG-05 空库保存与基线一致');
    assert.equal(ra.data.libraries[0].rules[0].scope, ra.data.libraries[0].id, 'BUG-05 首条规则 scope');
    x = fresh(); y = fresh();
    for (const d of [x, y]) d.libraries[0].items.push(cloneSafe(d.libraries[0].items[0]));
    const ca = sa.switchActiveLibrary(x, x.libraries[0].id), cb = sb.switchActiveLibrary(y, y.libraries[0].id);
    assert.ok(ca.ok && cb.ok, 'BUG-06 切库失败');
    same(sa.normalizeData(ca.data), sb.normalizeData(cb.data), 'BUG-06 重复计数');
    same(sa.normalizeData(ca.data), sa.normalizeData(cloneSafe(ca.data)), 'BUG-06 重新加载一致');
    x = fresh(); sa.normalizeData(x); x.schemaVersion = 999;
    assert.equal(sa.normalizeData(x), null, 'BUG-07 不支持的 schemaVersion');
    x = fresh();
    const ix = sa.getLookupIndex(x); const cleanIx = sa.getLookupIndex(x);
    ix.merged[0].name = '污染'; ix.activeItemByKey.clear();
    same(sa.getLookupIndex(x).merged, cleanIx.merged, '索引不跨调用共享');
    assert.equal(sa.getLookupIndex(x).activeItemByKey.size, cleanIx.activeItemByKey.size, '索引 Map 不跨调用共享');
    const ss = a.serviceSuggestionFeature;
    ss.invalidateSuggestionCache();
    const keyA = ss.getCachedServiceSuggestionSearch('collision', ['abc','def']);
    const keyB = ss.getCachedServiceSuggestionSearch('collision', ['abc|def']);
    same(keyB, ss.buildServiceSuggestionSearch(['abc|def']), '缓存分隔符碰撞');
    assert.notEqual(JSON.stringify(keyA), JSON.stringify(keyB), '碰撞夹具有效');
    keyB.push('poison');
    assert.ok(!ss.getCachedServiceSuggestionSearch('collision',['abc|def']).includes('poison'), '返回搜索数组隔离');
    for (let i=0; i<4200; i++) ss.getCachedServiceSuggestionSearch('evict'+i, ['test'+i]);
    assert.ok(ss._serviceSearchCache.size <= 4000, '搜索缓存容量与淘汰');
    assert.ok(ss._normalizeSuggestCache.size <= 2000, '查询规范化缓存容量');
    same(ss.getCachedServiceSuggestionSearch('evict0',['test0']), ss.buildServiceSuggestionSearch(['test0']), '淘汰后重算一致');
  }

  assert.deepEqual(errors, []);
  console.log(`PASS 价格库快照与候选索引等价（${datasets.length} 组数据 × ${queries.length} 个查询 × 双结算方式，含失效与隔离检查）`);
}

function cloneSafe(value) { return JSON.parse(JSON.stringify(value)); }

main().catch(e => { console.error(e); process.exitCode = 1; }).finally(close);
