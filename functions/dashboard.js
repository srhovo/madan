/**
 * 私人统计页。沿用 DASHBOARD_KEY、CF_ACCOUNT_ID、CF_API_TOKEN 和 COUNTERS。
 * 只读匿名 launch 聚合。统计自然日为 UTC+8，查询使用同一个秒级截止时间。
 */
const DAY = 86400000;
const ZONE = 8 * 3600000;
const localDay = ms => new Date(ms + ZONE).toISOString().slice(0, 10);
const sqlTime = ms => "toDateTime('" + new Date(ms).toISOString().slice(0, 19).replace('T', ' ') + "')";

function count(value) {
  // Analytics Engine JSON 中 COUNT() 和 SUM() 可能为 UInt64 十进制字符串。
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid count');
  return n;
}

function queries(now) {
  const midnight = Math.floor((now + ZONE) / DAY) * DAY - ZONE;
  const from = days => `FROM madan_events WHERE blob1='launch'
    AND timestamp >= ${sqlTime(midnight - (days - 1) * DAY)} AND timestamp < ${sqlTime(now)}`;
  const day = "toStartOfDay(timestamp + INTERVAL '8' HOUR) AS day";
  const devices = days => `SELECT COUNT() AS c FROM (SELECT index1 ${from(days)} GROUP BY index1)`;
  const distribution = field => `SELECT ${day}, ${field} AS label, SUM(_sample_interval) AS c
    ${from(30)} GROUP BY day, ${field} LIMIT 10000`;
  return {
    channels: distribution('blob5'),
    systems: distribution('blob4'),
    active: `SELECT day, COUNT() AS c FROM (SELECT ${day}, index1 ${from(30)}
      GROUP BY day, index1) GROUP BY day`,
    week: devices(7),
    month: devices(30)
  };
}

async function query(env, sql) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const url = `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`;
    const response = await fetch(url, {
      method: 'POST', body: sql, signal: controller.signal,
      headers: { Authorization: 'Bearer ' + env.CF_API_TOKEN, 'Content-Type': 'text/plain' }
    });
    if (!response.ok) throw new Error('SQL ' + response.status);
    const { data } = await response.json();
    // 不把截断的分布当作完整分母。
    if (!Array.isArray(data) || data.length >= 10000) throw new Error('Incomplete data');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function readStats(env, now) {
  const dates = Array.from({ length: 30 }, (_, i) => localDay(now - (29 - i) * DAY));
  const tasks = { ...queries(now), total: 'counter:total_launches', devices: 'counter:total_unique_devices' };
  const stats = { dates, now };
  await Promise.all(Object.entries(tasks).map(async ([name, source]) => {
    try {
      if (source.startsWith('counter:')) {
        stats[name] = count(await env.COUNTERS.get(source));
      } else {
        const rows = await query(env, source);
        if (name === 'week' || name === 'month') {
          stats[name] = count(rows[0]?.c);
        } else {
          stats[name] = rows.map(row => {
            const day = row.day.slice(0, 10);
            if (!dates.includes(day) || (row.label != null && typeof row.label !== 'string')) throw new Error('Invalid row');
            return { day, label: row.label || '', n: count(row.c) };
          });
        }
      }
    } catch {
      // 保留其余独立数据，不向页面回显上游响应体、密钥或请求地址。
      console.warn('[dashboard] unavailable', name);
      stats[name] = null;
    }
  }));
  return stats;
}

export async function onRequestGet({ request, env }) {
  const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' };
  if (!env.DASHBOARD_KEY || new URL(request.url).searchParams.get('key') !== env.DASHBOARD_KEY) {
    return new Response('未授权，请使用正确的统计面板链接。', { status: 401, headers });
  }
  const stats = await readStats(env, Date.now());
  return new Response(renderPage(stats), { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}

const CHANNELS = new Map([
  ['apk', 'Android 安装包'], ['apk-pwa', 'Android 安装包 · 独立模式'],
  ['web-cf', 'Cloudflare 网页'], ['web-cf-pwa', 'Cloudflare 主屏幕'],
  ['web-gh', 'GitHub 网页'], ['web-gh-pwa', 'GitHub 主屏幕'],
  ['other', '其他渠道'], ['', '早期未记录']
]);
const channelName = label => CHANNELS.get(label) || '其他渠道';
const versionName = label => !label || label === 'Unknown' ? '未识别' : label;
const systemName = label => versionName(label).split(' ')[0];
const fmt = n => n == null ? '—' : n.toLocaleString('en-US');
const shortDate = day => day.slice(5).replace('-', '/');
const escapeText = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function group(rows, key) {
  const result = new Map();
  for (const row of rows) {
    const label = key(row.label);
    result.set(label, count((result.get(label) || 0) + row.n));
  }
  return Array.from(result, ([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

function daily(rows, dates) {
  if (rows == null) return dates.map(() => null);
  const byDay = new Map();
  for (const { day, n } of rows) byDay.set(day, count((byDay.get(day) || 0) + n));
  return dates.map(day => byDay.get(day) || 0);
}

function percent(n, total) {
  if (!total) return '—';
  if (!n || n === total) return n ? '100%' : '0%';
  const rounded = (100 * n / total).toFixed(1);
  if (rounded === '0.0') return '&lt;0.1%';
  if (rounded === '100.0') return '&gt;99.9%';
  return rounded.replace(/\.0$/, '') + '%';
}

function bars(rows, key, days) {
  if (rows == null) return '<p class="empty">暂时无法读取，请稍后刷新</p>';
  const items = group(rows, key);
  const total = count(items.reduce((sum, item) => sum + item.n, 0));
  if (!total) return '<p class="empty">这段时间暂无启动记录</p>';
  return `<div class="denom">近 ${days} 天 · 共 ${fmt(total)} 次启动</div><ul>${items.map(({ label, n }) =>
    `<li><div class="row"><span>${escapeText(label)}</span><span class="share">${fmt(n)} 次<b>${percent(n, total)}</b></span></div>
    <div class="rail" aria-hidden="true"><i style="width:${100 * n / total}%"></i></div></li>`).join('')}</ul>`;
}

function metric(title, value) {
  return `<div class="metric"><span>${title}</span><strong>${fmt(value)}</strong></div>`;
}

function period(stats, days, launches, active) {
  const dates = stats.dates.slice(-days);
  const select = rows => rows?.filter(r => r.day >= dates[0]);
  const systems = select(stats.systems);
  const series = { dates, launches: launches.slice(-days), active: active.slice(-days) };
  return `<section id="p${days}" class="period" ${days === 30 ? '' : 'hidden'}>
    <div class="box trend">
      <div class="row"><h2>使用趋势</h2><span class="range">${shortDate(dates[0])} – ${shortDate(dates.at(-1))}</span></div>
      <div class="readout" aria-live="polite"><b></b><span>启动 <strong></strong></span><span>活跃设备 <strong></strong></span></div>
      <div class="plot" role="slider" tabindex="0" aria-label="按日查看启动次数和活跃设备数" aria-valuemin="1" aria-valuemax="${days}"></div>
      <script type="application/json">${JSON.stringify(series)}</script>
    </div>
    <div class="split">
      <div class="box"><h2>启动渠道</h2>${bars(select(stats.channels), channelName, days)}</div>
      <div class="box os"><h2>操作系统</h2>${bars(systems, systemName, days)}
        ${systems?.length ? `<details><summary>查看系统版本占比</summary>${bars(systems, versionName, days)}</details>` : ''}
      </div>
    </div>
  </section>`;
}

function renderPage(stats, preview = false) {
  const launches = daily(stats.channels ?? stats.systems, stats.dates);
  const active = daily(stats.active, stats.dates);
  const time = new Date(stats.now + ZONE).toISOString().slice(5, 16).replace('T', ' ').replace('-', '/');
  const failed = Object.values(stats).includes(null);
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark">
<title>码单器使用统计</title>
<style>
:root{
  color-scheme:dark; --bg:#09111e; --panel:#101e30; --line:#25364b;
  --text:#f0f6ff; --muted:#a1b4cc; --blue:#70c4ff; --mint:#64e2c5;
  --gap:16px; --pad:22px; --accent:var(--blue)
}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(ellipse 80% 380px at 30% 0,#132742,transparent),var(--bg);
  color:var(--text);font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
  font-variant-numeric:tabular-nums;-webkit-text-size-adjust:100%}
main{max-width:1064px;margin:auto;padding:32px max(24px,env(safe-area-inset-right)) max(32px,env(safe-area-inset-bottom)) max(24px,env(safe-area-inset-left))}
header,.brand,.row,button,.tabs,.readout,.share,summary{display:flex;align-items:center}
header,.row,summary{justify-content:space-between;gap:10px}
header{margin-bottom:24px}
.brand{gap:12px}
.brand svg{color:#9edcff;background:#1e3956;border:1px solid #325577;border-radius:13px}
h1,h2,p,ul{margin:0}
h1{font-size:21px;letter-spacing:.02em}
h2{font-size:16px;font-weight:620}
small,.range,.denom,.empty,.metric span,.readout,.share,.info{color:var(--muted)}
small,.range,.denom{font-size:13px}
button,summary{font:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
button{justify-content:center;min-height:44px;gap:7px;padding:0 15px;color:var(--text);background:#16283c;border:1px solid #31465d;border-radius:12px}
button:active,summary:active{opacity:.78}
:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.box{padding:var(--pad);background:var(--panel);border:1px solid var(--line);border-radius:19px;min-width:0}
.summary{overflow:hidden;background:radial-gradient(ellipse 50% 120% at 0 0,#1c4166,transparent),linear-gradient(106deg,#112740,#101e30 76%);border-color:#294461}
.primary,.secondary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
.metric{display:grid;align-content:start;gap:4px;min-width:0;overflow-wrap:anywhere}
.metric span{font-size:13px}
.metric strong{font-size:23px;font-weight:620;line-height:1.2;letter-spacing:-.02em}
.primary strong{font-size:32px}
.primary .metric:first-child strong{color:var(--blue)}
.primary .metric:nth-child(2) strong{color:var(--mint)}
.primary span{color:#cadbef}
.secondary{margin-top:19px;border-top:1px solid #ffffff1a;padding-top:18px}
.toolbar{margin:24px 0 12px}
.toolbar h2{font-size:18px}
.tabs{border-radius:14px;background:#0e192a;box-shadow:inset 0 0 0 1px var(--line);padding:3px}
.tabs button{border:none;min-width:78px;background:transparent;color:var(--muted);border-radius:11px}
.tabs [aria-pressed=true]{background:#244668;color:#dcf2ff;font-weight:600}
.trend{margin-bottom:var(--gap);padding-bottom:16px}
.readout{gap:22px;margin:14px 0 10px;font-size:13px;flex-wrap:wrap;row-gap:3px}
.readout b,.readout strong{color:var(--text);font-weight:590;font-size:14px}
.readout span{display:flex;align-items:center;gap:6px}
.readout span:before{content:"";width:9px;height:9px;border-radius:50%;background:var(--blue)}
.readout span:last-child:before{background:var(--mint);border-radius:2px}
.plot{height:232px;position:relative;touch-action:pan-y;cursor:crosshair;user-select:none;-webkit-user-select:none}
.plot svg{display:block;overflow:visible}
.plot text{fill:var(--muted);font-size:12px}
.plot .empty{position:absolute;inset:30% 0 auto}
.split{display:grid;gap:var(--gap);grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
.os{--accent:var(--mint)}
.denom{margin:3px 0 18px}
ul{list-style:none;padding:0;display:grid;gap:17px}
li{min-width:0}
.row>span:first-child{overflow-wrap:anywhere}
.share{gap:10px;flex-shrink:0;font-size:13px}
.share b{min-width:53px;text-align:right;color:var(--accent);font-weight:620;font-size:15px}
.rail{background:#24364b;height:7px;border-radius:9px;margin-top:7px}
.rail i{display:block;height:100%;background:var(--accent);border-radius:inherit}
summary{min-height:46px;color:#b8d2ee;list-style:none}
summary::-webkit-details-marker{display:none}
summary:after{content:"";width:7px;height:7px;transform:rotate(45deg);border:solid currentColor;border-width:0 1.5px 1.5px 0;margin:0 5px 4px 0}
details[open] summary:after{transform:rotate(225deg);margin-bottom:-4px}
.os details{border-top:1px solid var(--line);margin-top:20px;padding-top:3px}
.os details:not([open]){margin-bottom:-10px}
.info{margin:14px 2px 0;font-size:13px}
.info p{line-height:1.8;margin-bottom:8px}
.empty{text-align:center;padding:24px 0}
[role=status]{background:#362c21;color:#ffdda4;border-radius:12px;padding:12px;margin-bottom:12px}
@media(max-width:700px){
  :root{--pad:16px;--gap:12px}
  main{padding:18px max(14px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left))}
  header{margin-bottom:16px}
  .brand{gap:9px}
  h1{font-size:18px}
  small,.range,.denom{font-size:12px}
  .box{border-radius:16px}
  .primary,.secondary{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 12px}
  .primary strong{font-size:30px}
  .primary .metric:nth-child(n+3) strong,.secondary strong{font-size:20px}
  .secondary{margin-top:15px;padding-top:15px}
  .toolbar{margin:17px 0 10px}
  .toolbar h2{font-size:16px}
  .tabs button{min-width:73px;padding:0 10px}
  .plot{height:176px}
  .readout{gap:12px;font-size:12px;row-gap:5px}
  .readout span{gap:4px}
  .readout b,.readout strong{font-size:13px}
  .split{grid-template-columns:1fr}
  .trend{padding-bottom:11px}
  .share{gap:6px}
}
@media(max-width:365px){
  :root{--pad:13px}
  .brand svg{width:34px;height:34px}
  h1{font-size:16px}
  button{padding:0 11px}
  .metric span{font-size:12px}
  .readout{gap:8px}
  .tabs button{min-width:67px}
  .row{gap:5px}
}
</style>
</head>
<body>
<main>
<header>
  <div class="brand"><svg width="40" height="40" viewBox="-24 -24 48 48" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true">
    <path id="arm" d="M0 0V-17M-5 -13L0 -8L5 -13"/>${[60,120,180,240,300].map(a => `<use href="#arm" transform="rotate(${a})"/>`).join('')}
  </svg><div><h1>码单器使用统计</h1><small>${preview ? '模拟数据 · 离线预览' : '更新于 ' + time + ' · UTC+8'}</small></div></div>
  ${preview ? '' : '<button id="refresh"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M21 4v6h-6M21 10a9 9 0 1 0 0 5"/></svg>刷新</button>'}
</header>
${failed ? '<p role="status">部分统计暂时无法读取，缺失数据以「—」标记。请稍后刷新。</p>' : ''}
<section class="box summary" aria-label="使用概览">
  <div class="primary">
    ${metric('今日启动', launches.at(-1))}${metric('今日活跃设备', active.at(-1))}
    ${metric('昨日启动', launches.at(-2))}${metric('昨日活跃设备', active.at(-2))}
  </div>
  <div class="secondary">
    ${metric('近 7 天活跃设备', stats.week)}${metric('近 30 天活跃设备', stats.month)}
    ${metric('累计启动', stats.total)}${metric('累计设备', stats.devices)}
  </div>
</section>
<div class="toolbar row"><h2>趋势与分布</h2><div class="tabs" role="group" aria-label="趋势与分布时间范围">
  <button aria-controls="p7" aria-pressed="false">近 7 天</button>
  <button aria-controls="p30" aria-pressed="true">近 30 天</button>
</div></div>
${period(stats, 7, launches, active)}
${period(stats, 30, launches, active)}
<details class="info"><summary>统计口径与数据说明</summary>
  <p>每天按北京时间（UTC+8）零点划分。近 7 天和近 30 天都包含今天，今天的数据截至页面更新时间。</p>
  <p>占比 = 该项启动次数 ÷ 同期全部启动次数。包含未识别项，保留一位小数，各行相加可能略有舍入差异。系统版本占比也按全部启动计算。</p>
  <p>活跃设备按对应时段内出现过的匿名设备标识去重。同一人使用多个浏览器、清理数据或重新安装，都可能产生新标识。累计值来自独立计数器，离线、采样或写入延迟可能带来误差。</p>
</details>
</main>
<script>
// 不依赖 CDN。使用同一套坐标转换绘图和处理触摸、键盘输入。
const formatCount = n => n == null ? '—' : n.toLocaleString('en-US');
function chart(section) {
  const plot = section.querySelector('.plot');
  const [dateText, launchText, deviceText] = section.querySelectorAll('.readout b, .readout strong');
  const { dates, launches, active } = JSON.parse(section.querySelector('script').textContent);
  const last = dates.length - 1;
  let selected = last;
  let left, step, cursor;
  const svgNS = 'http://www.w3.org/2000/svg';
  const label = i => dates[i].slice(5).replace('-', '/');
  function element(parent, name, attrs, text) {
    const node = document.createElementNS(svgNS, name);
    for (const [attr, value] of Object.entries(attrs)) node.setAttribute(attr, value);
    if (text != null) node.textContent = text;
    parent.append(node);
    return node;
  }
  function select(i) {
    selected = Math.max(0, Math.min(last, i));
    const d = selected === last ? '今天' : label(selected);
    dateText.textContent = d;
    launchText.textContent = formatCount(launches[selected]);
    deviceText.textContent = formatCount(active[selected]);
    plot.setAttribute('aria-valuenow', selected + 1);
    plot.setAttribute('aria-valuetext', d + '，启动 ' + launchText.textContent + '，活跃设备 ' + deviceText.textContent);
    if (cursor) cursor(selected);
  }
  function draw() {
    const w = plot.clientWidth, h = plot.clientHeight;
    if (!w) return;
    const max = Math.max(...launches, ...active);
    plot.replaceChildren();
    cursor = null;
    if (!max) {
      plot.classList.add('empty');
      plot.textContent = launches[0] == null && active[0] == null ? '趋势暂时无法读取' : '这段时间暂无可显示的记录';
      plot.removeAttribute('role');
      plot.removeAttribute('tabindex');
      select(last);
      return;
    }
    const svg = element(plot, 'svg', {width:w, height:h, 'aria-hidden':true});
    const unit = 10 ** Math.floor(Math.log10(max / 4));
    const interval = Math.ceil([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(x => x * unit >= max / 4) * unit);
    const bottom = h - 29, top = 15;
    left = 13 + 7 * formatCount(interval * 4).length;
    step = (w - 18 - left) / last;
    const x = i => left + i * step;
    const y = n => bottom - (bottom - top) * n / (4 * interval);
    for (let i = 0; i <= 4; i++) {
      const yy = y(i * interval);
      element(svg, 'line', {x1:left, x2:x(last), y1:yy, y2:yy, stroke:'#28394c'});
      element(svg, 'text', {x:left - 10, y:yy + 4, 'text-anchor':'end'}, formatCount(i * interval));
    }
    const ticks = Math.min(last, Math.max(2, Math.floor((w - left - 18) / 62)));
    for (let j = 0; j <= ticks; j++) {
      const i = Math.round(j * last / ticks);
      element(svg, 'text', {x:x(i), y:h - 6, 'text-anchor':'middle'}, label(i));
    }
    const id = section.id + 'fade';
    const fade = element(element(svg, 'defs', {}), 'linearGradient', {id, x1:0, y1:0, x2:0, y2:1});
    element(fade,'stop',{offset:0,'stop-color':'#70c4ff','stop-opacity':.22});
    element(fade,'stop',{offset:1,'stop-color':'#70c4ff','stop-opacity':0});
    const guide = element(svg, 'line', {y1:top, y2:bottom, stroke:'#8ca9c6','stroke-dasharray':'3 4'});
    const marks = [];
    for (const [data, color] of [[launches,'#70c4ff'],[active,'#64e2c5']]) {
      if (data[0] == null) continue;
      const path = 'M' + data.map((v,i) => x(i) + ',' + y(v)).join(' L');
      if (data === launches) element(svg, 'path', {d:path + ' L' + x(last) + ',' + bottom + ' L' + left + ',' + bottom + ' Z',fill:'url(#' + id + ')'});
      element(svg, 'path', {d:path,fill:'none',stroke:color,'stroke-width':2.3,'stroke-linejoin':'round','stroke-linecap':'round'});
      const mark = element(svg, data === launches ? 'circle' : 'rect', data === launches
        ? {r:5,fill:color,stroke:'#101e30','stroke-width':2}
        : {x:-4,y:-4,width:8,height:8,rx:1,fill:color,stroke:'#101e30','stroke-width':1.5});
      marks.push(i => mark.setAttribute('transform','translate(' + x(i) + ' ' + y(data[i]) + ')'));
    }
    cursor = i => {
      guide.setAttribute('x1', x(i));
      guide.setAttribute('x2', x(i));
      marks.forEach(move => move(i));
    };
    select(selected);
  }
  function point(event) {
    if (cursor) select(Math.round((event.clientX - plot.getBoundingClientRect().left - left) / step));
  }
  plot.addEventListener('pointerdown', event => {
    plot.setPointerCapture(event.pointerId);
    point(event);
  });
  plot.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' || event.buttons) point(event);
  });
  plot.addEventListener('keydown', event => {
    const moves = { ArrowLeft:selected-1, ArrowRight:selected+1, Home:0, End:last };
    if (Object.prototype.hasOwnProperty.call(moves,event.key)) {
      event.preventDefault();
      select(moves[event.key]);
    }
  });
  draw();
  if (window.ResizeObserver) new ResizeObserver(draw).observe(plot);
  else window.addEventListener('resize',draw);
  return draw;
}
const charts = new Map(Array.from(document.querySelectorAll('.period'), s => [s.id,chart(s)]));
const tabs = document.querySelectorAll('.tabs button');
for (const tab of tabs) tab.addEventListener('click', () => {
  for (const button of tabs) {
    const id = button.getAttribute('aria-controls');
    button.setAttribute('aria-pressed',button === tab);
    document.getElementById(id).hidden = button !== tab;
    if (button === tab) charts.get(id)();
  }
});
// 在本条浏览历史中保留所选范围。刷新不需要修改带口令的地址。
if (history.state?.days === 7) tabs[0].click();
document.getElementById('refresh')?.addEventListener('click', () => {
  try { history.replaceState({days:tabs[0].getAttribute('aria-pressed') === 'true' ? 7 : 30},''); } catch {}
  location.reload();
});
</script>
</body>
</html>`;
}
