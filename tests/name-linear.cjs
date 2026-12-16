'use strict';
// 平常的 CI 不需要另一份 HTML。对照实例仍按旧代码遍历，避免共享同一套索引实现。
function linearReference(ex) {
  ex.findConfirmedByOutputKey = function(key) {
    for (const name of this.getLearningIndexes().confirmedSet) {
      if (this.normalizeOutputName(name).toLowerCase()===key) return name;
    }
    return null;
  };
  ex.findConfirmedNameHits = function(text) {
    const source = this.compactExtractName(text).toLowerCase();
    return this.uniqueExtractNames(this.getLearningIndexes().namesByLength.filter(name=>{
      const k=this.compactExtractName(name).toLowerCase();
      return k && source.includes(k);
    }));
  };
}
module.exports = linearReference;
