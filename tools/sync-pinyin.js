#!/usr/bin/env node
// 单文件版用两个小写字母保存一个音节编号。aa（0）留给字典空位。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

function encode(source) {
  const syllables = [''];
  const codes = Array(0xA000 - 0x3400).fill('aa');
  for (const row of source.trim().split(/\r?\n/)) {
    const match = /^([a-z]+) ([\u3400-\u9fff]+)$/.exec(row);
    if (!match) throw Error('拼音源表格式错误，应为「拼音 空格 汉字串」');
    const [, sound, chars] = match;
    const id = syllables.length;
    if (id >= 26 * 26 || syllables.includes(sound)) throw Error('音节过多或重复：' + sound);
    syllables.push(sound);
    const code = String.fromCharCode(97 + Math.floor(id / 26), 97 + id % 26);
    for (const char of chars) {
      const index = char.charCodeAt(0) - 0x3400;
      if (codes[index] !== 'aa') throw Error('重复收字：' + char);
      codes[index] = code;
    }
  }
  return "const PINYIN_SOUNDS = '" + syllables.join(' ') + "'.split(' ');\n" +
         "const PINYIN_CODES = '" + codes.join('') + "';";
}

function generate(html, source) {
  const pattern = /^const PINYIN_SOUNDS = '[a-z ]*'\.split\(' '\);\r?\nconst PINYIN_CODES = '[a-z]*';$/gm;
  if (html.match(pattern)?.length !== 1) throw Error('内联拼音表缺失或重复');
  return html.replace(pattern, encode(source));
}

if (require.main === module) {
  const mode = process.argv[2] || '--check';
  if (!['--check', '--write'].includes(mode)) throw Error('仅支持 --check 或 --write');
  const target = path.join(root, 'index.source.html');
  const html = fs.readFileSync(target, 'utf8');
  const next = generate(html, fs.readFileSync(path.join(root, 'src/pinyin.txt'), 'utf8'));
  if (html === next) console.log('内联拼音表与源表一致');
  else if (mode === '--write') fs.writeFileSync(target, next);
  else throw Error('请核实源表并执行 node tools/sync-pinyin.js --write');
}
module.exports = { generate };
