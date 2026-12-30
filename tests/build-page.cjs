'use strict';
const assert = require('node:assert/strict');
const {compact, build} = require('../tools/build-page.cjs');
const fs = require('node:fs');

const original = fs.readFileSync('index.source.html','utf8');
const shipped = fs.readFileSync('index.html','utf8');
const markup = html => html.replace(/<script>[\s\S]*?<\/script>/g, '<script></script>');
assert(markup(original) === markup(shipped), '布局、样式和脚本以外内容必须逐字节相同');
assert.equal(compact('returnValue /* why */ +   2', '空白'), 'returnValue + 2');
assert.equal(compact('function f(){return/*\n*/1}', 'ASI'), 'function f(){return\n1}');
assert.equal(compact('const a = `a   b\nc`', '模板'), 'const a = `a   b\nc`');
assert.throws(() => compact('/*! keep */1','许可'), /许可/);
assert.throws(() => compact('resume<video.duration','艾可秀'), /艾可秀/);
assert.throws(() => compact('const s="</script>"','脚本边界'), /浏览器/);
assert.throws(() => build(original.replace('window.__INLINE_CHUNKS_RAW__ = `', 'window.__INLINE_CHUNKS_RAW__ = `${x}')), /0|interpolat/);
assert.throws(() => build(original.replace('<script>', '<script>let probe = resume<video.duration;')), /艾可秀/);
console.log('通过 HTML/CSS 完整性、换行、模板、许可、脚本边界和平台注入防线');
