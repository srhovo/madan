// 与浏览器基准共用的确定性输入。只在隔离实例使用。
function workload(app, size, count) {
 const store=app.priceLibraryStore, dp=app.dataPortabilityFeature;
 const libraries=Array.from({length:count},(_,j)=>({
   id:'L'+j,name:'库'+j,createdAt:1,updatedAt:10,
   items:Array.from({length:size},(_,i)=>({
     serviceType:'排位'+(i<10?'':j+'号')+i, aliases:['组'+j+'档'+i],
     unitPrice:10+i+10*j,settleType:i%3?'round':'hour',usageCount:i%8+1,
     lastUsed:50000-i,createdAt:1,updatedAt:10
   })),
   surcharges:[{id:'fee'+j,keywords:['急'],name:'加急',prices:{round:10+j*10},enabled:true,updatedAt:1,createdAt:1}]
 }));
 app.priceLibraries=store.normalizeData({schemaVersion:store.schemaVersion,libraries,activeLibraryId:'L0',mergedLibraryIds:libraries.map(l=>l.id),createdAt:1,updatedAt:10});
 app.bossMemory=Array.from({length:Math.max(size*count,1)},(_,i)=>({name:'测试'+i,paiDan:'接待'+i%7,discount:i%5+5,timestamp:100+i}));
 app.history=Array.from({length:80},(_,i)=>app.historyStore.normalizeOrder({mode:1, timestamp:1000+i,boss:'测试'+i,peiPei:'甲 乙',type:'排位',totalPrice:100,discountedPrice:100,note:'示例'+i}));
 const backup={modules:{priceLibraries:JSON.parse(JSON.stringify(app.priceLibraries))},exportedAt:'2026-01-01T00:00:00Z'};
 dp.initializeImportPriceSelection(backup);
 const doc=app.el.inputs.boss.ownerDocument, input=(id,value)=>{doc.getElementById(id).value=value};
 input('duration','2局');input('type','未入库');input('totalPrice','100');input('surcharge','急');input('peiPei','甲 乙');
 app.autoPriceFeature.invalidateDraftSnapshot('sample');
 const suggest=app.serviceSuggestionFeature;
 return {
   query:(text='排位')=>suggest.getServiceRuleSuggestions(text),
   boss:(text='测')=>app.bossDirectory.findSuggestionsFromSources(app.bossMemory,text),
   preview:()=>app.orderFlow.runLiveCalculation(),
   history:()=>app.historyFeature.updateUI(),
   backup:()=>dp.renderPreview(backup,'merge'),
   layout:()=>suggest.relaxTruncatedServiceMeta()
 };
}
module.exports=workload;
