#!/usr/bin/env node
// 构建时按原位置拼回同一段脚本，保留类作用域及脚本执行顺序。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const target = path.join(root, 'index.source.html');
const source = path.join(root, 'src/engines/ProjectSettlementEngine.js');

function uniqueOffset(html, marker) {
  const index = html.indexOf(marker);
  if (index < 0 || html.lastIndexOf(marker) !== index) {
    throw new Error('结算引擎边界缺失或重复，已终止同步。');
  }
  return index;
}

function generate(html, engine) {
  const start = uniqueOffset(html, '\nclass ProjectSettlementEngine {') + 1;
  const end = uniqueOffset(html, '\n\n// 拼音键引擎（PinyinKeyEngine）');
  const previous = html.slice(start, end);
  for (const block of [previous, engine]) {
    if (!block.startsWith('class ProjectSettlementEngine {') ||
        !block.endsWith('\n}\n') || /<\/script\b/i.test(block) ||
        (block.match(/^class /gm) || []).length !== 1) {
      throw new Error('结算引擎片段不完整或跨越了其他模块。');
    }
    new vm.Script('(' + block + ')', { filename: 'ProjectSettlementEngine.js' });
  }
  return html.slice(0, start) + engine + html.slice(end);
}

if (require.main === module) {
  const mode = process.argv[2] || '--check';
  if (!['--check', '--write'].includes(mode)) throw new Error('仅支持 --check 或 --write');
  const html = fs.readFileSync(target, 'utf8');
  const next = generate(html, fs.readFileSync(source, 'utf8'));
  if (html === next) {
    console.log('结算引擎与内联副本逐字节一致');
  } else if (mode === '--check') {
    console.error('结算引擎不同步，请核实源码后运行 node tools/sync-settlement.js --write');
    process.exitCode = 1;
  } else {
    fs.writeFileSync(target, next);
    console.log('已同步结算引擎');
  }
}
module.exports = { generate };
