'use strict';
// 从已有 APK 读取网页并执行其原版更新脚本。模拟原生桥，不安装 APK，不发真实订单。
// 默认使用本地待发包。--live 只读固定正式域的清单与对应版本 ZIP，必须与本地一致。
const {chromium} = require('playwright');
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const root = path.resolve(__dirname, '..');
const origin = 'https://localhost/';
const endpoint = 'https://madan.pages.dev/version.json';
const local = require('../version.json');
const live = process.argv.includes('--live');
const inputs = process.argv.slice(2).filter(x => x !== '--live');
const read = (zip, entry) => execFileSync('unzip', ['-p', path.resolve(zip), entry], {maxBuffer:8*1024*1024});
const get = url => execFileSync('curl', ['--fail','--silent','--show-error','--max-time','60','--compressed', url],
  {maxBuffer:8*1024*1024});
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

async function run(browser, apk, temp) {
  const config = JSON.parse(read(apk,'assets/capacitor.config.json'));
  const plugins = JSON.parse(read(apk,'assets/capacitor.plugins.json'));
  assert.equal(config.appId,'com.srhovo.madan');
  assert(plugins.some(p => p.classpath?.endsWith('CapacitorUpdaterPlugin')), '未注册更新插件');
  const old = read(apk,'assets/public/index.html');
  const previous = old.toString().match(/const APP_VERSION = '([^']+)'/)[1];
  const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const page = await context.newPage();
  let active = old, next, ready = 0, checks = 0, downloads = 0, switches = 0, offline = false;
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // 旧壳 8.3.6 通过外链脚本提示点击，8.4.58 已改为内联静默触发。
  await page.route('**/*', async r => {
    const url = r.request().url();
    if (url === origin) return r.fulfill({body:active, contentType:'text/html;charset=utf-8'});
    if (offline) return r.abort('internetdisconnected');
    if (active === old && url === origin + 'update-checker.js')
      return r.fulfill({body:read(apk,'assets/public/update-checker.js'),contentType:'text/javascript'});
    if (url.startsWith(endpoint + '?t=')) {
      checks++;
      const manifest = live ? JSON.parse(get(url)) : local;
      assert.deepEqual(manifest, local);
      return r.fulfill({json:manifest,headers:{'access-control-allow-origin':'*'}});
    }
    return r.abort();
  });
  await page.exposeFunction('reportReady', () => {ready++});
  await page.exposeFunction('downloadBundle', opts => {
    downloads++;
    assert.equal(opts.version,local.version);
    assert.equal(opts.url,'https://madan.pages.dev/madan-' + local.version + '.zip');
    const bytes = live ? get(opts.url) : fs.readFileSync(path.join(root,'madan-' + local.version + '.zip'));
    // 由测试程序独立校验线上字节。并非断言原生插件开启了相同的校验。
    assert.equal(hash(bytes),local.checksum);
    if (opts.checksum) assert.equal(opts.checksum, local.checksum);
    const zip = path.join(temp,'download.zip');
    fs.writeFileSync(zip, bytes);
    next = read(zip,'index.html');
    assert(next.equals(fs.readFileSync(path.join(root,'index.html'))));
    return {id:'simulated-bundle',version:opts.version};
  });
  await page.exposeFunction('activateBundle', info => {
    assert.equal(info.id,'simulated-bundle');
    assert(next);
    switches++;
    active = next;
  });
  await page.addInitScript(() => {
    window.Capacitor = {isNativePlatform:()=>true, getPlatform:()=> 'android',
      Plugins:{CapacitorUpdater:{
        notifyAppReady:()=>window.reportReady(),
        download:opts=>window.downloadBundle(opts),
        set:async info=>{await window.activateBundle(info);window.switched = true}
      }}};
  });
  const loaded = () => page.waitForFunction(()=>window.orderCalculator?.orderFlow && document.getElementById('boss'),null,{timeout:10000});
  try {
    await page.goto(origin);
    await loaded();
    await page.evaluate(() => {
      const a = window.orderCalculator;
      a.lockedPaiDan='升级测试';a.saveLockedData();
      for (const [key,value] of Object.entries({boss:'虚构老板',paiDan:'升级测试',peiPei:'模拟陪陪',totalPrice:'125',discount:'8',note:'跨版本测试'})) {
        const input=document.getElementById(key);
        input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));
      }
      a.orderFlow.commitOrder({showSuccess:false,recordBoss:false});
    });
    const saved = await page.evaluate(()=>orderCalculator.history[0]);
    assert.equal(saved.boss,'虚构老板');
    assert.equal(saved.discountedPrice,100);
    if (previous === '8.3.6') {
      await page.locator('#madanUpdateToast button').first().click({timeout:15000});
    }
    await page.waitForFunction(()=>window.switched,null,{timeout:90000});
    assert.equal(ready,1);
    await page.reload();
    await loaded();
    await page.waitForTimeout(3100);
    assert.equal(checks,2);
    assert.equal(downloads,1);
    assert.equal(switches,1);
    assert.equal(ready,2);
    assert.equal(await page.locator('#deskVersion').textContent(),local.version);
    offline = true;
    await context.setOffline(true);
    await page.reload();await loaded();
    await page.waitForTimeout(2800);
    assert.equal(ready,3);
    assert.equal(checks,2);
    assert.equal(downloads,1);
    assert.equal(await page.locator('#paiDan').inputValue(),'升级测试');
    const restored=await page.evaluate(()=>orderCalculator.history);
    assert.equal(restored.length,1);
    assert.equal(restored[0].boss,saved.boss);
    assert.equal(restored[0].discountedPrice,saved.discountedPrice);
    assert.equal(restored[0].note,saved.note);
    await page.locator('#historyBtn').click();
    await page.locator('.history-item-edit').click();
    await page.waitForFunction(()=>document.getElementById('boss').value==='虚构老板',null,{timeout:5000});
    assert.equal(await page.locator('#note').inputValue(),'跨版本测试');
    assert.equal(await page.locator('#dockTotal').textContent(),'100');
    assert.deepEqual(errors,[]);
    console.log('PASS',previous,'→',local.version,live?'实网清单和 ZIP':'待发清单和 ZIP','APK 原脚本、模拟原生桥、单次下载切换、启动回执、离线回填和锁定');
  } finally {await context.close()}
}
(async()=>{
  assert(inputs.length,'请提供 APK 路径，可加 --live 核对实网');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'madan-check-'));
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
  try {for (const apk of inputs) await run(browser,apk,dir)}
  finally {await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
