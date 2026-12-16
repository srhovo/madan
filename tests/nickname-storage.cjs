// 使用隔离页面。历史裸值来自 8.4.54 的序列化约定。
'use strict';
const assert = require('node:assert/strict');
const {start, close, errors} = require('./name-harness.cjs');

async function main() {
  const app = await start(process.argv[2] || 'index.html');
  const w = app.el.inputs.boss.ownerDocument.defaultView;
  const disk = w.__madanStorage;
  const keys = ['lockedBoss','lockedPaiDan','lockedPeiPei'];
  for (const key of keys) {
    const fullKey = disk.prefix + key;
    for (const value of ['', '0', '520', '003', 'true', '[前缀]下雪', '阿南 小澈']) {
      w.localStorage.setItem(fullKey,value);
      assert.equal(disk.get(key),value);
      assert.equal(disk.getPersistent(key),value);
    }
    for (const value of ['', '0', '928H', 'false','null','"下雪"', '小澈 弯月',null]) {
      assert.ok(disk.set(key,value));
      assert.equal(disk.get(key),value);
      assert.equal(disk.getPersistent(key),value);
      w.localStorage.removeItem(fullKey);
      delete disk.memoryStorage[fullKey];
      assert.equal(disk.get(key),value,'Cookie 恢复失败');
    }
    assert.ok(disk.set(key,'前一单'));
    w.localStorage.setItem(fullKey,'null');
    assert.equal(disk.get(key),null,'解锁后不能被旧备份重新锁定');
    assert.ok(!disk._corruptWarnedKeys.has(key));
  }
  const dp = app.dataPortabilityFeature;
  const lockedFields = {lockedPeiPei:'甲 乙',lockedBoss:'',lockedPaiDan:'007'};
  Object.assign(app,lockedFields);
  const backup = dp.buildBackup(['lockedFields']);
  assert.deepEqual({...backup.modules.lockedFields},lockedFields);
  assert.ok(dp.verifyIntegrity(backup));
  assert.deepEqual(errors,[]);
  console.log('PASS 三组锁定字段、旧版裸值、空白、数字、引号、Cookie 兜底、解锁及导出');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(close);
