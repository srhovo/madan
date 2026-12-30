// 对照维护源逐字验证内联表。提供旧页面时，同一批输入也走旧实现。
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const {generate} = require('../tools/sync-pinyin');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const html = read('index.source.html');
const source = read('src/pinyin.txt');
assert.equal(generate(html, source), html, '请同步内联拼音表');
assert.throws(() => generate(html + html, source), /重复/);
assert.throws(() => generate(html, 'a 字\nb 字'), /重复收字/);
assert.throws(() => generate(html, 'a 一\na 二'), /重复/);
assert.throws(() => generate(html, 'a 😀'), /格式/);

function engine(text) {
  const start = text.indexOf('// 拼音键引擎（PinyinKeyEngine）');
  const end = text.indexOf('// 终极存储系统', start);
  assert.ok(start >= 0 && end > start);
  return vm.runInNewContext(text.slice(start, end) + '\nPinyinKeyEngine');
}
const current = engine(html);
const baseline = process.argv[2] ? engine(fs.readFileSync(process.argv[2], 'utf8')) : null;
const table = new Map();
for (const line of source.trim().split(/\r?\n/)) {
  const [spelling, chars] = line.split(' ');
  for (const char of chars) table.set(char, spelling);
}
assert.equal(table.size, 26676, '字表数量有变，请核实');
function check(input, full, initials) {
  for (const [initial, expected] of [[false, full], [true, initials]]) {
    assert.equal(current.convert(input, initial), expected, input);
    if (baseline) assert.equal(baseline.convert(input, initial), expected, input);
  }
}
for (let i = 0x3400; i <= 0x9fff; i++) {
  const char = String.fromCharCode(i);
  const full = table.get(char) || '';
  check(char, full, full[0] || '');
}
check('  下雪 A-09_🐳！', 'xiaxuea09', 'xxa09');
check('\u33ff\ua000𠀀', '', '');
check(null, '', '');
assert.ok(current._cache.size <= 1000);
console.log('PASS 26676 个读音、区间空位、全拼和首字母、混合输入与缓存上限' + (baseline ? '，与基线一致' : ''));
