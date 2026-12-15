const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
function load(path){let html=fs.readFileSync(path,'utf8'),src=html.slice(html.indexOf(' class NameTextUtils {'),html.indexOf(' class OrderEngine {'));const saved=new Map(),errors=[];const context=vm.createContext({storage:{get:k=>saved.get(k),set:(k,v)=>(saved.set(k,JSON.parse(JSON.stringify(v))),true)},appLogSilent:e=>errors.push(String(e)),appLogError:(k,e)=>errors.push(String(e)),console});vm.runInContext(src+'\n globalThis.api={EnhancedNameExtractor,ExtractorService,NameTextUtils};',context);const ex=new context.api.EnhancedNameExtractor();return {ex,service:new context.api.ExtractorService(ex),errors,api:context.api};}
const copy=x=>JSON.parse(JSON.stringify(x));
(async()=>{const a=load(process.argv[2] || 'index.html'),b=load(process.argv[3] || 'baseline.html'); const x=a.ex,y=b.ex;
let count=0; const eq=(a,b,label)=>{assert.deepEqual(copy(a),copy(b),label);count++};
let r=await a.service.extract('@𝑺𝒆𝒆.云歌（歌） @𝑺𝒆𝒆.山谷（歌牌） 这是一句正文','at',{review:true});eq(r.names,['云歌','山谷'],'AT');eq(r.review.map(v=>v.reason),['',''],'AT review');
r=await a.service.extract('1. 云北 20:00\n2. 小风 蓝色\n3. 1阿南\n4. 928H','chain',{review:true});eq(r.names,['云北','小风蓝色','1阿南','928H'],'chain');eq(r.review.filter(v=>v.reason).map(v=>v.suggestion),['小风','阿南'],'chain review');
for(let n of [0,1,169,1200]){const names=Array.from({length:n},(_,i)=>({name:'昵称'+i,timestamp:2000-i}));for(const e of [x,y]){e.data.confirmedNames=copy(names);e.markLearningCollectionsDirty();}
for(const t of ['昵称0','昵称1','昵称168','昵称1199','新名字','团昵称11呀','A.B','小雪','928H','云朵🌸','See-月光','小风 蓝色','1阿南']){eq(x.decidePlayableName(t,'chain'),y.decidePlayableName(t,'chain'),`${n} ${t}`);}
for(let j=0;j<60;j++){const t=`1. 昵称${j}\n2. 新人${j}\n3. 昵称${n-j-1} 20:00`;eq(x.extractNamesModel(t,'chain'),y.extractNamesModel(t,'chain'),`model ${n} ${j}`);}
}
for(const e of [x,y]){e.data.confirmedNames=['See-月光','月光','小雪','团小雪','云朵'].map(name=>({name}));e.invalidateLearningIndexes();}for(const t of ['月光','小雪','不存在','月光','团小雪呀','云朵'])eq(x.decidePlayableName(t,'chain'),y.decidePlayableName(t,'chain'),'collision');eq(x.decidePlayableName('月光','chain').name,'See-月光','first');eq(a.errors,[],'candidate errors');eq(b.errors,[],'baseline errors');console.log('PASS',count,'纯逻辑断言（新增规则、疑点提示、模型差分、同键优先）');})().catch(e=>{console.error(e);process.exitCode=1});
