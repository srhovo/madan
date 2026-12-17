'use strict';
// node tests/fee-compare.cjs /path/to/old.html /path/to/new.html
const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM,VirtualConsole}=require('jsdom');
async function start(file) {
 const errors=[],vc=new VirtualConsole();
 vc.on('jsdomError',e=>errors.push(e.message));
 const dom=new JSDOM(fs.readFileSync(file,'utf8'),{
   url:'https://madan.test/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,
   beforeParse(w){
     w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
     w.fetch=async()=>({ok:true,json:async()=>({})});
     w.HTMLCanvasElement.prototype.getContext=()=>({measureText:()=>({width:0})});
     w.Element.prototype.scrollIntoView=()=>{};
     w.ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
   }
 });
 await new Promise(r=>setTimeout(r,450));
 const w=dom.window;
 assert.ok(w.orderCalculator);
 return {dom,errors,app:w.orderCalculator,order:w.eval('OrderEngine'),engine:w.eval('ProjectSettlementEngine'),fee:w.eval('SurchargeRuleEngine')};
}
function check(old,now){
 let n=0, pn=0, ui=0;
 const rates=[{group:0.05,platform:0.20,earning:0.75},{group:0.10,platform:0.2,earning:0.70},{group:0.073,platform:0.172,earning:0.755}];
 for(const mode of [1,2]) for(const r of rates) for(const count of [0,1,2,3,7,19]) for (const d of [1,0.88,0.72,0.505,0]) {
  for(let i=0;i<120;i++){
   const ctx={currentMode:mode,totalPrice:(i*13137%120001)/100,appliedDiscount:mode===2?1:d,peiPeiCount:count,rates:r,paiDan:'派',peiPei:'小澈',boss:'小雪',type:'教学',duration:mode===2?'':'2局'};
   const out=([order,c])=>{const result=order.computeCalculationResult(c);return JSON.stringify([result,order.buildOrderText(c,result,order.buildOrderNote('手写',d,null,mode))]);};
   assert.equal(out([old.order,ctx]),out([now.order,{...ctx,cardFee:0}]));
   n++;
  }
 }
 const pairs=[['round','2局'],['hour','1h30min'],['hour','45min'],['round','3']];
 for(let i=1;i<=180;i++){
  const rule=[{id:'r1',name:'加急',keywords:['急'],prices:{round:10,hour:14},enabled:true}];
  const build=(app)=>{
    const projects=pairs.map(([quantityMode,quantityRaw],j)=>{
      const project=app.engine.createProject({unitPrice:(17*i+j*37)/100,quantityMode,quantityRaw,id:'test'+j,createdAt:1,serviceRaw:'项目'+j},j);
      assert.ok(project.ok);return project.project;
    });
    let results=[];
    for (const s of ['','急','5','１２.５','未匹配']) for(const target of [-1,0,1,2,3]) {
      const result=app.fee.apply('',projects,rule,{surchargeText:s,targetIndex:target,targetAll:target===-1});
      results.push(result);
    }
    return JSON.stringify(results);
  };
  assert.equal(build(old),build(now));
  pn+=25;
 }
 for (const [mode,amount,raw,discount,people] of [[1,'100','10','0.8','下雪 小澈'],[1,'33.65','','0.85',''],[1,'134','夜班','','小澈'],[2,'172','','0.9','下雪'],[2,'88.25','','','下雪 小澈']]){
  const get=({app})=>{
    app.clearAll();app.modeFlowFeature.switchMode(mode);
    for (const [key,v] of Object.entries({totalPrice:amount,surcharge:raw,discount,peiPei:people,note:'手写 卡费15',type:'示例',duration:mode===2?'':'2局'}))app.inputFlowFeature.setInputValue(key,v,{source:'manual'});
    app.autoPriceFeature.syncUI();
    assert.ok(app.orderFlow.runLiveCalculation(),JSON.stringify([mode,amount,raw,discount,people,app.orderFlow.getGenerationReadiness(),app.orderFlow.buildCalculationContext({preview:true}).surchargeError]));
    const input=app.el.orderOutput.textContent;
    assert.ok(app.orderFlow.calculate({showSuccess:false}));assert.equal(input,app.el.orderOutput.textContent);return input;
  };
  assert.equal(get(old),get(now));ui++;
 }
 console.log('PASS',n,'组原结算与模板',pn,'组原固定/关键词/未匹配规则',ui,'组表单即时预览和正式结果，旧版与候选一致');
}
(async()=>{let old,now;try{old=await start(process.argv[2]);now=await start(process.argv[3]);check(old,now);assert.deepEqual(old.errors,[]);assert.deepEqual(now.errors,[])}
 finally{old?.dom.window.close();now?.dom.window.close()}})().catch(e=>{console.error(e.stack.slice(0,620));process.exitCode=1});
