// node tests/dashboard.mjs。仅使用固定时钟、合成聚合和模拟 KV，禁止向线上写入。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const src = readFileSync(new URL('../functions/dashboard.js', import.meta.url));
const { onRequestGet } = await import('data:text/javascript;base64,' + src.toString('base64'));
const env = {
  DASHBOARD_KEY: 'fixture',
  COUNTERS: { get: async key => key.endsWith('launches') ? '700' : '67' }
};
const get = (key = 'fixture') => onRequestGet({
  request: new Request('https://example.invalid/dashboard?key=' + key), env
});
const day = '2026-01-01 00:00:00';
const channel = [
  { day, label: 'apk', c: '80' },
  { day: '2025-12-24 00:00:00', label: 'web-gh', c: '20' }
];
const system = [
  { day, label: 'Android 16', c: '42' },
  { day, label: 'Android 15', c: 30 },
  { day, label: 'Unknown', c: '8' },
  { day: '2025-12-24 00:00:00', label: '', c: 20 }
];
const calls = [];
const original = { fetch: globalThis.fetch, now: Date.now };
Date.now = () => Date.parse('2025-12-31T16:01:00Z');
let channels = channel;
globalThis.fetch = async (_, { body }) => {
  calls.push(body);
  if (body.includes('blob5') && channels === null) return new Response('upstream issue', { status: 503 });
  const data = body.includes('blob5') ? channels : body.includes('blob4') ? system :
    body.includes('AS day') ? [{ day, c: '12' }] : [{ c: '21' }];
  return Response.json({ data });
};

async function page() {
  const res = await get();
  assert.equal(res.status, 200);
  assert.match(res.headers.get('Cache-Control'), /no-store/);
  const html = await res.text();
  assert.doesNotMatch(html, /fixture|upstream issue|NaN|Infinity|<script src=/);
  return new JSDOM(html).window.document;
}

try {
  assert.equal((await get('')).status, 401);
  assert.equal(calls.length, 0);
  const doc = await page();
  assert.equal(calls.length, 5);
  assert.ok(calls.every(q => q.includes("blob1='launch'") && q.includes("timestamp < toDateTime('2025-12-31 16:01:00')")));
  assert.ok(calls.some(q => q.includes("timestamp >= toDateTime('2025-12-02 16:00:00')")));
  assert.ok(calls.some(q => q.includes("timestamp >= toDateTime('2025-12-25 16:00:00')")));
  assert.deepEqual([...doc.querySelectorAll('.primary strong')].map(e => e.textContent), ['80','12','0','0']);
  const shares = selector => [...doc.querySelectorAll(selector + ' .share b')].map(e => e.textContent);
  assert.deepEqual(shares('#p30 .split > :first-child'), ['80%', '20%']);
  assert.deepEqual(shares('#p7 .split > :first-child'), ['100%']);
  assert.deepEqual(shares('#p30 .os > ul'), ['72%', '28%']);
  assert.deepEqual(shares('#p30 .os details'), ['42%', '30%', '28%']);
  const series = JSON.parse(doc.querySelector('#p30 script').textContent);
  assert.equal(series.dates.length, 30);
  assert.equal(series.launches.reduce((a,b) => a+b), 100);
  assert.equal(series.dates.at(-1), '2026-01-01');
  channels = [{day,label:'apk',c:'9999'}, {day,label:'other',c:'1'}];
  const tiny = await page();
  assert.equal(tiny.querySelector('#p30 .share b').textContent, '>99.9%');
  assert.equal(tiny.querySelector('#p30 .split li:nth-child(2) b').textContent, '<0.1%');
  channels = [];
  assert.match((await page()).querySelector('#p30 .empty').textContent, /暂无启动/);
  for (channels of [null, [{day,label:'apk',c:'bad'}]]) {
    const partial = await page();
    assert.ok(partial.querySelector('[role=status]'));
    assert.match(partial.querySelector('#p30 .empty').textContent, /暂时无法读取/);
    assert.equal(partial.querySelector('.primary strong').textContent, '80');
    assert.equal(partial.querySelector('#p30 .os b').textContent, '72%');
    assert.equal(partial.querySelector('.secondary .metric:last-child strong').textContent, '67');
  }
  console.log('统计面板通过：鉴权、跨年日期、次数、占比、分组、缺失日期、空数据与部分失败');
} finally {
  Date.now = original.now;
  globalThis.fetch = original.fetch;
}
