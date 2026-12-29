// 名单测试独立环境。只加载传入 HTML，不读取浏览器档案。
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { JSDOM, VirtualConsole } = require('jsdom');
const errors = [];
const pages = [];
const copy = val => JSON.parse(JSON.stringify(val));
async function start(file, {beforeParse} = {}) {
  const consoleBridge = new VirtualConsole();
  consoleBridge.on('jsdomError', e => errors.push(e.message));
  const dom = new JSDOM(fs.readFileSync(file, 'utf8'), {
    url:'https://example.invalid/', pretendToBeVisual:true, runScripts:'dangerously', virtualConsole:consoleBridge,
    beforeParse(w) {
      w.fetch = async () => ({ok:true,json:async()=>({})});
      w.matchMedia = () => ({matches:false,addEventListener(){},removeEventListener(){}});
      w.HTMLCanvasElement.prototype.getContext = () => ({measureText:()=>({width:0})});
      w.scrollTo = () => {};
      w.Element.prototype.scrollIntoView = () => {};
      w.ResizeObserver = class { observe(){} unobserve(){} disconnect(){} };
      w.Date.now = () => 1760000000000;
      beforeParse?.(w);
    }
  });
  pages.push(dom);
  for (let i=0; i<100 && !dom.window.orderCalculator?.enhancedExtractor; i++) {
    await new Promise(r=>setTimeout(r,25));
  }
  const app = dom.window.orderCalculator;
  assert.ok(app?.enhancedExtractor);
  assert.ok(await app.ensureLazyFeature('dataPortabilityFeature'));
  return app;
}

module.exports = { start, errors, copy, close: () => pages.forEach(d => d.window.close()) };
