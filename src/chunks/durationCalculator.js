// 时长计算弹窗。规则和格式转换由 DurationCalculatorEngine 统一提供。
// 修改本文件后运行 node tools/build-inline-chunks.js 同步单文件入口。
window.DurationCalculatorFeature = class {
 constructor(app) {
 this.app = app;
 this.engine = DurationCalculatorEngine;
 this.selectedFormat = 'standard';
 this.selectedFill = null;
 this.boxOrder = ['dcStartH', 'dcStartM', 'dcEndH', 'dcEndM'];
 this.numberInputIds = ['dcTotalGames', 'dcSettleGames'];
 this.boxMax = { dcStartH: 23, dcStartM: 59, dcEndH: 23, dcEndM: 59 };
 }

 get uiRender() { return this.app.uiRender; }
 get inputFlowFeature() { return this.app.inputFlowFeature; }
 get autoPriceFeature() { return this.app.autoPriceFeature; }
 get dialogManager() { return window.appDialogManager; }
 getElement(id) { return this.uiRender.getElement(id); }
 showSuccess(...args) { return this.app.showSuccess(...args); }
 scrollBossInputIntoView(...args) { return this.app.scrollBossInputIntoView(...args); }

 renderTime(prefix, label) {
 const box = (part, unit) => `<input type="tel" id="dc${prefix}${part}" aria-label="${label}（${unit}）" maxlength="2"
 inputmode="numeric" enterkeyhint="${prefix==='End' && part==='M' ? 'done' : 'next'}" placeholder="00" autocomplete="off">`;
 return `<div>
 <div class="dc-label"><label for="dc${prefix}H">${label}</label>${prefix==='End' ? '<span id="dcNextDayHint" hidden>次日</span>' : ''}</div>
 <div class="dc-field dc-time">${box('H', '时')}<span aria-hidden="true">:</span>${box('M', '分')}</div>
 </div>`;
 }

 renderLayout() {
 return this.uiRender.setRenderedHtml('durationCalcContent', `
 <header class="dc-head">
 <h3 class="dc-title" id="dcTitle">时长计算</h3>
 <button type="button" id="dcResetBtn">重置</button>
 <button type="button" id="durationCalcCloseBtn" class="modal-exit-btn" data-modal-close="durationCalcModal" aria-label="关闭时长计算">×</button>
 </header>
 <div class="duration-calc-body app-modal__body">
 <div class="dc-fields">
 ${this.renderTime('Start', '开始时间')}${this.renderTime('End', '结束时间')}
 <div>
 <label class="dc-label" for="dcTotalGames">总局数</label>
 <div class="dc-field"><input id="dcTotalGames" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="next" placeholder="留空自动计算"></div>
 </div>
 <div>
 <label class="dc-label" for="dcSettleGames">达标局数</label>
 <div class="dc-field"><input id="dcSettleGames" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" placeholder="选填">
 <button type="button" id="dcAllWinBtn" disabled>全达标</button></div>
 </div>
 </div>
 <div class="dc-output">
 <details class="dc-rules" id="dcResultBox">
 <summary>
 <span class="dc-overview" aria-live="polite" aria-atomic="true">
 <strong id="dcDuration"></strong>
 <span id="dcStatus"></span>
 </span>
 <span class="dc-more">结算依据</span>
 </summary>
 <div class="dc-rules-body">
 <div class="dc-stats">
 <span>合计 <b id="dcMinutes"></b> 分钟</span><span>余量 <b id="dcOvertime"></b></span>
 <span>达标 / 总局 <b id="dcGamesInfo"></b></span><span>最多计 <b id="dcMaxGames"></b></span>
 </div>
 <p id="dcLogic"></p>
 <p>不足 51 分钟，每满 25 分钟计 1 局。此后按时长匹配档位，整点前 9 分钟至整点后 10 分钟算整小时。达标局数不足时，每 3 局折算 1 小时。</p>
 </div>
 </details>
 <div id="dcFillSection">
 <div class="dc-label" id="dcFormatLabel">填入格式<span>追加到服务类型，同步时长</span></div>
 <div id="dcFillOptions" role="group" aria-labelledby="dcFormatLabel">
 <button type="button" data-format="standard" disabled>标准结算<strong id="dcStandard">—</strong></button>
 <button type="button" data-format="time" disabled>实际时长<strong>—</strong></button>
 <button type="button" data-format="games" disabled>折算局数<strong>—</strong></button>
 </div>
 </div>
 </div>
 </div>
 <footer class="dc-footer"><button type="button" id="dcFillTypeBtn" disabled>填入服务类型和时长</button></footer>`);
 }

 setText(id, text) {
 const el = this.getElement(id);
 if (el.textContent !== text) el.textContent = text;
 }

 getBoxTime(prefix) {
 const h = this.getElement(`dc${prefix}H`).value;
 const m = this.getElement(`dc${prefix}M`).value;
 // 保留只输入小时或分钟的快捷用法；整组空白不等于零点。
 if (!h && !m) return null;
 return Number(h) * 60 + Number(m);
 }

 calculate() {
 const start = this.getBoxTime('Start');
 const end = this.getBoxTime('End');
 const complete = start !== null && end !== null;
 const duration = complete ? (end - start + 1440) % 1440 : 0;
 this.getElement('dcNextDayHint').hidden = !complete || end >= start;
 this.getElement('dcResetBtn').disabled = ![...this.boxOrder, ...this.numberInputIds].some(id => this.getElement(id).value);
 const total = this.getElement('dcTotalGames');
 const settled = this.getElement('dcSettleGames');
 const totalGames = Number(total.value);
 const settledGames = Number(settled.value);
 const isAllWin = total.value === '' && settled.value === '';
 const validCount = el => /^\d*$/.test(el.value) && Number.isSafeInteger(Number(el.value));
 const validTotal = validCount(total), validSettled = validCount(settled);
 const invalidTotal = !validTotal || (!total.value && !!settled.value);
 const invalidSettled = !validSettled || (!invalidTotal && settledGames > totalGames);
 total.setAttribute('aria-invalid', String(invalidTotal));
 settled.setAttribute('aria-invalid', String(invalidSettled));
 this.getElement('dcAllWinBtn').disabled = invalidTotal || totalGames <= 0;
 settled.placeholder = totalGames > 0 ? '0' : '选填';
 let error = '';
 if (!validTotal || !validSettled) error = '局数请填非负整数';
 else if (invalidTotal) error = '请补充总局数';
 else if (invalidSettled) error = '达标局数不能超过总局数';
 else if (complete && !duration) error = '开始和结束时间相同';
 const maxGames = this.engine.getMaxGames(duration);
 const ready = duration > 0 && !error;
 const result = ready ? this.engine.analyze(duration, isAllWin, settledGames, maxGames) : null;
 const hours = Math.floor(duration / 60), minutes = duration % 60;
 const elapsed = (hours ? hours + ' 小时' : '') + (minutes ? (hours ? ' ' : '') + minutes + ' 分钟' : '');
 this.setText('dcDuration', elapsed || (complete ? '0 分钟' : '等待输入时间'));
 let status = isAllWin ? '自动结算' : '达标 ' + settledGames + ' / ' + totalGames + ' 局';
 if (!complete) status = '填写起止时间后自动计算';
 else if (ready && !isAllWin && totalGames && !settled.value) status = '请填达标局数或点全达标';
 else if (ready && !maxGames) status = '不足 1 局，可选实际时长';
 else if (ready && !isAllWin && !settledGames) status = '未达标，可选实际时长';
 else if (ready) status += ' · 上限 ' + maxGames + ' 局';
 this.setText('dcStatus', error || status);
 this.getElement('dcStatus').classList.toggle('dc-warning', !!error);
 this.setText('dcMinutes', complete ? String(duration) : '—');
 this.setText('dcOvertime', complete ? minutes + ' 分' : '—');
 this.setText('dcMaxGames', complete ? maxGames + ' 局' : '—');
 this.setText('dcGamesInfo', invalidTotal || invalidSettled ? '—' : isAllWin ? '自动' : settledGames + ' / ' + totalGames);
 // 档位与上限均来自引擎。只在用户展开依据时生成面向用户的说明。
 if (this.getElement('dcResultBox').open) {
 let explanation = '不填局数时自动匹配。填写局数后，按达标局数和时长上限结算。';
 if (result) {
 const [tier] = this.engine.getMatchedTiers(duration);
 if (!tier) explanation = '当前时长最多计 ' + maxGames + ' 局。';
 else if (isAllWin) explanation = '未指定局数，按时长匹配到 ' + result.st + ' 档。';
 else if (settledGames < tier.req) explanation = tier.name + ' 档需 ' + tier.req + ' 局，本次达标 ' + settledGames + ' 局，折算为 ' + result.st + '。';
 else explanation = '已满足 ' + tier.name + ' 档的 ' + tier.req + ' 局要求，按 ' + result.st + ' 结算。';
 }
 this.setText('dcLogic', explanation);
 }
 this.updateFormats(result && this.engine.formatOptions(result.st, duration));
 return { duration, totalGames, isAllWin, settledGames, maxGames, ...result };
 }

 // 按格式身份保留选择。整小时等情形下两项的文本相同，不能拿文本当键。
 updateFormats(options) {
 const [games, time, standard] = options || [];
 const billable = games && games.val !== '0局';
 const values = { standard: billable && standard.val, time: time?.val, games: billable && games.val };
 this.selectedFill = values[this.selectedFormat] || null;
 for (const button of this.getElement('dcFillOptions').children) {
 const key = button.dataset.format;
 const display = values[key] || '—';
 if (button.lastElementChild.textContent !== display) button.lastElementChild.textContent = display;
 button.disabled = !values[key];
 button.setAttribute('aria-pressed', String(!button.disabled && key === this.selectedFormat));
 }
 this.getElement('dcFillTypeBtn').disabled = !this.selectedFill;
 this.setText('dcFillTypeBtn', this.selectedFill ? '填入订单 · ' + this.selectedFill : '填入服务类型和时长');
 }
 setFillInput(id, value, append = false, { emitEvents = true, separator = ' ', source = 'durationCalculator' } = {}) {
 const input = this.getElement(id);
 if (!input) return false;
 const current = String(input.value ?? '');
 const incoming = String(value ?? '');
 const nextValue = append && current.trim() ? `${current.trimEnd()}${separator}${incoming}` : incoming;
 if (emitEvents) return this.inputFlowFeature.writeInputValue(id, incoming, { append, separator, emitChange: true, source });
 return this.inputFlowFeature.setInputValue(id, nextValue, { sync: true, source });
 }
 applySelectedFill() {
 this.calculate();
 if (!this.selectedFill) return false;
 const autoPrice = this.autoPriceFeature;
 const previousSyncing = Boolean(autoPrice?.syncing);
 autoPrice?.cancelExpressionSync?.();
 if (autoPrice) autoPrice.syncing = true;
 let filledType = false;
 let filledDuration = false;
 try {
 filledType = this.setFillInput('type', this.selectedFill, true, { emitEvents: false, separator: ' + ' });
 filledDuration = this.setFillInput('duration', this.selectedFill, false, { emitEvents: false });
 } finally {
 if (autoPrice) autoPrice.syncing = previousSyncing;
 }
 const filled = Boolean(filledType || filledDuration);
 if (!filled) return false;
 const finalInput = this.getElement('type');
 this.inputFlowFeature.emitFieldEvents(finalInput, { change: true, source: 'durationCalculator', meta: { filledDuration: this.selectedFill } });
 this.showSuccess(`已填入多项目服务类型 + 服务时长：${this.selectedFill}`);
 return true;
 }
 applyFillAndClose() {
 if (!this.applySelectedFill()) return false;
 this.closeModal();
 this.scrollBossInputIntoView({ defer: true });
 return true;
 }
 reset() {
 for (const id of [...this.boxOrder, ...this.numberInputIds]) this.getElement(id).value = '';
 this.selectedFormat = 'standard';
 this.collapseRules();
 return this.calculate();
 }

 collapseRules() {
 this.getElement('dcResultBox').open = false;
 this.getElement('durationCalcContent').querySelector('.duration-calc-body').scrollTop = 0;
 }

 openModal() {
 this.collapseRules();
 this.calculate();
 this.uiRender.openModal('durationCalcModal');
 this.watchViewport(true);
 return true;
 }

 closeModal() {
 this.watchViewport(false);
 return this.uiRender.closeModal('durationCalcModal');
 }

 // 只滚动正文。scrollIntoView 也会移动外层遮罩，矮屏展开依据时可能把标题推到屏幕外。
 revealInBody(target, alignTop = false) {
 const body = target.closest('.duration-calc-body');
 const box = body.getBoundingClientRect();
 const item = target.getBoundingClientRect();
 if (alignTop || item.top < box.top) body.scrollTop += item.top - box.top - 8;
 else if (item.bottom > box.bottom) body.scrollTop += item.bottom - box.bottom + 8;
 }

 // 部分 WebView 在键盘出现时不改变布局视口。只在弹窗打开时跟随可见区域。
 watchViewport(active) {
 const viewport = window.visualViewport;
 if (!viewport) return;
 const modal = this.getElement('durationCalcModal');
 if (!this._fitViewport) this._fitViewport = () => {
 if (viewport.scale > 1.05) {
 modal.style.removeProperty('--dc-top');
 modal.style.removeProperty('--dc-visible');
 return;
 }
 modal.style.setProperty('--dc-top', viewport.offsetTop + 'px');
 modal.style.setProperty('--dc-visible', viewport.height + 'px');
 const field = document.activeElement;
 if (modal.contains(field) && field.tagName === 'INPUT') this.revealInBody(field);
 };
 for (const type of ['scroll','resize']) {
 if (active) viewport.addEventListener(type, this._fitViewport, { passive:true });
 else viewport.removeEventListener(type, this._fitViewport);
 }
 if (active) this._fitViewport();
 }

 bindTimeBox(id, index) {
 const el = this.getElement(id);
 const next = () => {
 const target = this.boxOrder[index + 1];
 if (target) this.getElement(target).focus();
 else el.blur();
 };
 el.addEventListener('input', () => {
 el.value = el.value.replace(/\D/g, '');
 if (el.value.length >= 2) {
 el.value = String(Math.min(Number(el.value), this.boxMax[id])).padStart(2, '0');
 if (document.activeElement === el && index < this.boxOrder.length - 1) next();
 }
 this.calculate();
 });
 el.addEventListener('keydown', event => {
 if (event.key === 'Enter') { event.preventDefault(); next(); return; }
 if (event.key !== 'Backspace' || el.value !== '' || !index) return;
 event.preventDefault();
 const previous = this.getElement(this.boxOrder[index - 1]);
 previous.value = '';
 previous.focus();
 this.calculate();
 });
 el.addEventListener('blur', () => {
 if (el.value) el.value = el.value.padStart(2, '0');
 });
 el.addEventListener('focus', () => el.select());
 }

 bindEvents() {
 if (this._eventsBound) return false;
 this._eventsBound = true;
 this.dialogManager.register([{ el: this.getElement('durationCalcModal'), close: () => this.closeModal() }]);
 this.getElement('dcFillTypeBtn').addEventListener('click', () => this.applyFillAndClose());
 this.getElement('dcResetBtn').addEventListener('click', () => this.reset());
 this.getElement('dcAllWinBtn').addEventListener('click', () => {
 this.getElement('dcSettleGames').value = this.getElement('dcTotalGames').value;
 this.calculate();
 });
 this.getElement('dcFillOptions').addEventListener('click', event => {
 const button = event.target.closest('button[data-format]');
 if (!button || button.disabled) return;
 this.selectedFormat = button.dataset.format;
 this.calculate();
 });
 this.getElement('dcResultBox').addEventListener('toggle', event => {
 if (event.target.open) {
 this.calculate();
 this.revealInBody(event.target, true);
 }
 });
 this.boxOrder.forEach((id, index) => this.bindTimeBox(id, index));
 this.numberInputIds.forEach((id, i) => {
 const el = this.getElement(id);
 el.addEventListener('input', () => this.calculate());
 el.addEventListener('keydown', event => {
 if (event.key !== 'Enter') return;
 event.preventDefault();
 if (i === 0) this.getElement('dcSettleGames').focus();
 else el.blur();
 });
 });
 return true;
 }
}
