'use strict';
// 维护入口是 index.source.html。只精简 JS 的注释和 token 间空白。
// 不执行源码，不改名、不折叠常量，不碰 CSS、DOM、属性、模板原文和事件顺序。
const fs = require('node:fs');
const path = require('node:path');
const {parse} = require('acorn');
const assert = require('node:assert/strict');
const {gzipSync} = require('node:zlib');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'index.source.html');
const target = path.join(root, 'index.html');
const options = {ecmaVersion: 'latest', sourceType: 'script'};

// 比较完整语法树，仅排除由排版决定的字符偏移。保留字面量 raw、正则、指令和换行语义。
function tree(ast) {
  return JSON.stringify(ast, (key, value) => {
    if (key === 'start' || key === 'end') return undefined;
    if (typeof value === 'bigint') return String(value);
    return value;
  });
}

function compact(js, label) {
  const tokens = [], comments = [];
  const before = parse(js, {...options, onToken: tokens, onComment: comments});
  if (comments.some(c => /^!|copyright|@license|@preserve|sourceMappingURL|sourceURL/i.test(c.value))) {
    throw Error(label + ' 含许可或调试指令，请先人工核对，禁止静默丢弃');
  }
  let end = 0, output = '';
  for (const token of tokens) {
    const gap = js.slice(end, token.start);
    if (gap) output += /[\r\n\u2028\u2029]/.test(gap) ? '\n' : ' ';
    output += js.slice(token.start, token.end);
    end = token.end;
  }
  assert(tree(before) === tree(parse(output, options)), label + ' 语法树变化');
  assert(!/<\/script|<video/i.test(output), label + ' 含可能被浏览器或艾可秀错误改写的片段');
  return output;
}

// 按现有加载器实际读取的字符串逐个处理懒加载模块。原始模板不允许动态插值。
function packModules(literal) {
  const program = parse(literal, options);
  assert.equal(program.body.length, 1);
  const expr = program.body[0].expression;
  assert.equal(expr.type, 'TemplateLiteral');
  assert.equal(expr.expressions.length, 0);
  const chunks = JSON.parse(expr.quasis[0].value.cooked);
  const names = fs.readdirSync(path.join(root, 'src/chunks')).filter(f => f.endsWith('.js')).sort();
  assert.deepEqual(Object.keys(chunks).map(k => k + '.js').sort(), names, '模块清单不一致');
  for (const name of Object.keys(chunks)) {
    assert(chunks[name] === fs.readFileSync(path.join(root, 'src/chunks', name + '.js'), 'utf8'),
      name + ' 未同步，请先运行 node tools/build-inline-chunks.js');
    chunks[name] = compact(chunks[name], name);
  }
  const packed = JSON.stringify(JSON.stringify(chunks)).replaceAll('<', '\\u003c');
  assert.deepEqual(JSON.parse(JSON.parse(packed)), chunks);
  return packed;
}

function build(html) {
  let scripts = 0, tables = 0;
  const result = html.replace(/<script>([\s\S]*?)<\/script>/g, (_, js) => {
    const label = '内联脚本 ' + (++scripts);
    const prepared = js.replace(/window\.__INLINE_CHUNKS_RAW__ = (`.*`);/g, (_, literal) => {
      tables++;
      return 'window.__INLINE_CHUNKS_RAW__ = ' + packModules(literal) + ';';
    });
    return '<script>' + compact(prepared, label) + '</script>';
  });
  assert.equal(scripts, 4, '内联脚本结构有变，需核对打包范围');
  assert.equal(tables, 1, '懒加载模块表数量异常');
  assert.equal((result.match(/<video\b/gi) || []).length, 1, '核对艾可秀视频标签注入风险');
  const versions = [...result.matchAll(/const APP_VERSION = '([^']+)'/g)];
  assert.equal(versions.length, 1);
  assert(result.includes('<title>码单器' + versions[0][1] + '</title>'), '页面版本不一致');
  assert(Buffer.byteLength(result) < Buffer.byteLength(html) && gzipSync(result).length < gzipSync(html).length,
    '未获得文件及 gzip 双重体积收益，停止生成');
  return result;
}

function main() {
  const args = process.argv.slice(2);
  assert(args.length === 0 || (args.length === 1 && args[0] === '--check'), '仅支持 --check 或无参数');
  const html = fs.readFileSync(source, 'utf8');
  const result = build(html);
  assert.equal(require('../package.json').version, result.match(/const APP_VERSION = '([^']+)'/)[1]);
  if (args.length) {
    assert(fs.readFileSync(target, 'utf8') === result, '用户版与可读源码不一致，请运行 npm run build');
  } else {
    const tmp = target + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, result, {flag:'wx'});
    try { fs.renameSync(tmp, target); } finally { fs.rmSync(tmp, {force:true}); }
  }
  console.log('可读源码 → 用户版', Buffer.byteLength(html), '→', Buffer.byteLength(result),
    '字节，gzip', gzipSync(html).length, '→', gzipSync(result).length, '字节');
}

module.exports = {build, compact};
if (require.main === module) main();
