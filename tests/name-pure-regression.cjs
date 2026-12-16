// 只验证提取引擎。默认对照顺序查找，提供第二个 HTML 时改为跨版本验证。
'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const linearReference = require('./name-linear.cjs');
const copy = value => JSON.parse(JSON.stringify(value));
function load(path) {
  const html = fs.readFileSync(path,'utf8');
  const start = html.indexOf(' class NameTextUtils {');
  const end = html.indexOf(' class OrderEngine {');
  assert.ok(start >= 0 && end > start);
  const saved = new Map(), errors = [];
  const context = vm.createContext({
    storage:{get:key=>saved.get(key), set:(key,value)=>{saved.set(key,copy(value));return true}},
    appLogSilent:error=>errors.push(String(error)),
    appLogError:(_,error)=>errors.push(String(error)), console
  });
  vm.runInContext(html.slice(start,end)+'\n globalThis.api={EnhancedNameExtractor,ExtractorService};',context);
  const ex = new context.api.EnhancedNameExtractor();
  return {ex,service:new context.api.ExtractorService(ex),errors};
}
async function main() {
  const file = process.argv[2] || 'index.html';
  const a = load(file), b = load(process.argv[3] || file);
  const x = a.ex, y = b.ex;
  if (!process.argv[3]) linearReference(y);
  let count = 0;
  function eq(actual,expected,label) {
    assert.deepEqual(copy(actual),copy(expected),label);
    count++;
  }
  const at = await a.service.extract('@𝑺𝒆𝒆.云歌（歌） @𝑺𝒆𝒆.山谷（歌牌） 这是一句正文','at',{review:true});
  eq(at.names,['云歌','山谷'],'AT');
  eq(at.review.map(v=>v.reason),['',''],'AT review');
  const chain = await a.service.extract('1. 云北 20:00\n2. 小风 蓝色\n3. 1阿南\n4. 928H','chain',{review:true});
  eq(chain.names,['云北','小风蓝色','1阿南','928H'],'chain');
  eq(chain.review.filter(v=>v.reason).map(v=>v.suggestion),['小风','阿南'],'chain review');
  for (const n of [0,1,169,1200]) {
    const names = Array.from({length:n},(_,i)=>({name:'昵称'+i,timestamp:2000-i}));
    for (const ex of [x,y]) {
      ex.data.confirmedNames = copy(names);
      ex.markLearningCollectionsDirty();
    }
    for (const text of ['昵称0','昵称1','昵称168','昵称1199','新名字','团昵称11呀','A.B','小雪','928H','云朵🌸','See-月光','小风 蓝色','1阿南']) {
      eq(x.decidePlayableName(text,'chain'),y.decidePlayableName(text,'chain'),n+' '+text);
    }
    for (let j=0;j<60;j++) {
      const text = `1. 昵称${j}\n2. 新人${j}\n3. 昵称${n-j-1} 20:00`;
      eq(x.extractNamesModel(text,'chain'),y.extractNamesModel(text,'chain'),'model '+n+' '+j);
    }
  }
  for (const ex of [x,y]) {
    ex.data.confirmedNames = ['See-月光','月光','小雪','团小雪','云朵'].map(name=>({name}));
    ex.invalidateLearningIndexes();
  }
  for (const text of ['月光','小雪','不存在','月光','团小雪呀','云朵']) {
    eq(x.decidePlayableName(text,'chain'),y.decidePlayableName(text,'chain'),'collision');
  }
  eq(x.decidePlayableName('月光','chain').name,'See-月光','first');
  eq(a.errors,[],'candidate errors');
  eq(b.errors,[],'baseline errors');
  console.log('PASS',count,'纯逻辑断言（新增规则、疑点提示、模型对照、同键优先）');
}
main().catch(e=>{console.error(e);process.exitCode=1});
