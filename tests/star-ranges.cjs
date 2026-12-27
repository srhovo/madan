'use strict';
// 以独立的价表和时长换算核对三处结果：候选、对应项目和最终小计。
const { start, errors, close, copy } = require('./name-harness.cjs');
const assert = require('node:assert/strict');

async function run() {
  const app = await start(process.argv[2] || 'index.html');
  const expression = app.el.inputs.type.ownerDocument.defaultView.eval('ProjectExpressionEngine');
  const editor = app.serviceSuggestionFeature;
  const periods = [[0, 20], [21, 49], [50, 99], [100, 199], [200, 9999]];
  const rules = periods.map(([minStar, maxStar], i) => ({
    id: 'r' + i, kind: 'rankRange', rankType: 'star', minStar, maxStar,
    rangeLabel: minStar + '-' + maxStar + '星', alias: i === 0 ? '低星' : '',
    prices: {
      carry: { round: 18 + i, hour: 60 + i * 3 },
      normal: { round: 12 + i }, starGuarantee: { hour: 78 + i * 3 }
    }
  }));
  const data = app.priceLibraryStore.normalizeData({
    activeLibraryId: 'test', libraries: [{ id: 'test', name: '价表', rules }]
  });
  app.priceLibraries = data;
  const samples = [...Array.from({ length: 202 }, (_, i) => i), 999, 9999];
  const variants = [['包c', 'carry'], ['包星', 'starGuarantee'], ['普排', 'normal']];
  const quantities = [['1h+2局', 'round', 5], ['2把', 'round', 2], ['1小时', 'hour', 3]];
  let cases = 0;
  for (const stars of samples) {
    const rule = rules.find(r => stars >= r.minStar && stars <= r.maxStar);
    const base = stars + '星';
    const got = editor.getServiceRuleSuggestions(base).map(c => c.inputValue).sort();
    assert.deepEqual(copy(got), variants.map(([name]) => base + name).sort(), base);
    for (const [prefix, mode, rounds] of quantities) {
      for (const [label, key] of variants) {
        const name = base + label;
        const text = prefix + name;
        const prices = rule.prices[key];
        const unit = prices[mode] ? mode : prices.hour ? 'hour' : 'round';
        const price = prices[unit];
        const parsed = expression.parse(text);
        assert.equal(parsed.items.length, 1, text);
        editor._activeServiceFragment = editor.getSuggestionContext(text, text.length);
        const rows = editor.getServiceRuleSuggestions(editor._activeServiceFragment.query);
        assert.equal(rows.length, 1, text);
        const [row] = rows;
        assert.deepEqual([row.inputValue, row.settleType, row.unitPrice, row.ruleId], [name, unit, price, rule.id], text);
        const result = expression.resolve(data, text);
        assert.equal(result.ok, true, text);
        const [item] = result.projects;
        assert.deepEqual([item.serviceDisplay, item.quantityMode, item.baseUnitPrice, item.matchedRuleId], [name, unit, price, rule.id], text);
        const expected = price * rounds / (unit === 'hour' ? 3 : 1);
        assert.equal(item.subtotal, expected, text);
        assert.equal(result.aggregate.totalPrice, expected, text);
        cases++;
      }
    }
  }
  const invalid = ['10000星包c', '19星包错', '19星包', '19星', '-1星包c', '1.9星包c'];
  for (const name of invalid) assert.equal(expression.resolve(data, '2局' + name).ok, false, name);
  assert.deepEqual(errors, []);
  console.log('PASS', cases, '组星数计价，', samples.length, '组未定档候选，', invalid.length, '个非法或未完成输入');
}
run().catch(e => { console.error(e); process.exitCode = 1; }).finally(close);
