// 时长弹窗的确定性检查。可选第二个路径用于跨版本逐分钟差分。
'use strict';
const assert = require('node:assert/strict');
const { start, copy, errors, close } = require('./name-harness.cjs');

async function load(path) {
  const app = await start(path);
  const feature = await app.ensureLazyFeature('durationCalculatorFeature');
  assert.ok(feature);
  return feature;
}

async function main() {
  const current = await load(process.argv[2] || 'index.html');
  const el = id => current.getElement('dc' + id);
  const input = (id, value) => {
    const field = el(id);
    field.value = value;
    field.dispatchEvent(new field.ownerDocument.defaultView.Event('input', { bubbles:true }));
  };
  const opt = key => el('FillOptions').querySelector('[data-format="' + key + '"]');
  const selected = (key, val) => {
    const pressed = el('FillOptions').querySelectorAll('[aria-pressed="true"]');
    assert.equal(pressed.length, key ? 1 : 0);
    if (key) assert.equal(pressed[0], opt(key));
    assert.equal(current.selectedFill, val);
    assert.equal(el('FillTypeBtn').disabled, !val);
    if (val) assert.equal(el('FillTypeBtn').textContent, '填入订单 · ' + val);
  };
  const none = () => selected(null, null);
  current.openModal();
  none();
  input('StartH','23'); input('StartM','30');
  none();
  assert.ok(el('NextDayHint').hidden);
  input('EndH','00'); input('EndM','42');
  assert.ok(!el('NextDayHint').hidden);
  assert.equal(current.calculate().duration, 72);
  selected('standard','1h+1局');
  assert.equal(el('Minutes').textContent,'72');
  assert.equal(el('MaxGames').textContent,'4 局');
  opt('time').click();
  selected('time','1h12min');
  input('EndM', '30');
  selected('time','1h');
  assert.equal(el('Standard').textContent,'1h');
  input('EndM', '42');
  selected('time','1h12min');
  opt('games').click();
  selected('games','4局');
  input('TotalGames','5');
  none();
  input('SettleGames','2');
  selected('games','2局');
  input('SettleGames','6');
  none();
  assert.ok(!current.applySelectedFill());
  assert.match(el('Status').textContent, /不能超过/);
  el('AllWinBtn').click();
  assert.equal(el('SettleGames').value,'5');
  selected('games','4局');
  input('TotalGames','');
  none();
  assert.match(el('Status').textContent,/补充总/);
  for (const value of ['1e4','-3','3.5',' ','9007199254740992']) {
    input('TotalGames',value);
    none();
    assert.ok(el('AllWinBtn').disabled);
  }
  input('TotalGames','4');
  for (const value of ['-1','2.1','一','3e0']) {input('SettleGames',value); none();}
  el('ResetBtn').click();
  none();
  for (const field of [...current.boxOrder, ...current.numberInputIds]) assert.equal(current.getElement(field).value,'');
  input('StartH','07'); input('EndH','07');
  none();
  input('EndM','24');
  none();
  assert.equal(opt('time').disabled,false);
  assert.ok(opt('standard').disabled && opt('games').disabled);
  opt('time').click();
  selected('time','24min');
  current.reset();
  input('StartH','00'); input('EndH','00'); input('EndM','25');
  selected('standard','1局');
  input('EndM','50'); selected('standard','2局');
  input('EndM','51'); selected('standard','1h');
  input('EndH','01'); input('EndM','10'); selected('standard','1h');
  input('EndM','11'); selected('standard','1h+1局');
  input('EndM','27'); selected('standard','1.5h');
  input('EndM','34'); selected('standard','1h+2局');
  input('EndM','51'); selected('standard','2h');
  input('EndH','23'); input('EndM','59'); selected('standard','24h');
  current.closeModal();
  current.openModal();
  selected('standard','24h');
  current.getElement('type').value = '练习';
  assert.ok(current.applyFillAndClose());
  assert.equal(current.getElement('type').value,'练习 + 24h');
  assert.equal(current.getElement('duration').value,'24h');
  if (process.argv[3]) {
    const old = await load(process.argv[3]);
    let cases = 0;
    for (let minute=0; minute<1440; minute++) {
      const max = old.engine.getMaxGames(minute);
      assert.equal(current.engine.getMaxGames(minute), max);
      for (const count of [null, 0, Math.max(max-1,0), max, max+1]) {
        const evaluate = engine => {
          const result = engine.analyze(minute,count === null,count || 0);
          return copy([result, engine.formatOptions(result.st,minute)]);
        };
        assert.deepEqual(evaluate(current.engine), evaluate(old.engine), '分钟 ' + minute + ' 局数 ' + count);
        cases++;
      }
    }
    console.log('新旧引擎的档位、说明和三种格式一致，共 ' + cases + ' 组');
  }
  assert.deepEqual(errors,[]);
  console.log('通过  时长输入、跨日、档位、格式单选、异常拦截、重置、关闭重开及双字段回填');
}
main().catch(e => {console.error(e);process.exitCode=1;}).finally(close);
