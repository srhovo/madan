class ProjectSettlementEngine {
 /** @param {unknown} value @param {number} digits @returns {number} */
 static roundTo(value, digits = 0) {
 const number = Number(value);
 if (!Number.isFinite(number)) return number;
 const digitsInt = Math.max(0, Number(digits) || 0);
 const factor = 10 ** digitsInt;
 // 先放大到整数域消除浮点误差（如 2.675*100=267.499...），再舍入
 const scaled = Math.round(Math.abs(number) * factor * 1e12) / 1e12;
 const sign = number < 0 ? -1 : 1;
 return sign * Math.round(scaled) / factor;
 }
 /** @param {unknown} value @returns {number} */
 static roundThree(value) { return this.roundTo(value, 3); }
 /** @param {unknown} value @returns {number} */
 static roundSix(value) { return this.roundTo(value, 6); }

 /** @param {unknown} value @returns {BillingMode} */
 static normalizeMode(value) { return String(value || '').toLowerCase() === 'hour' ? 'hour' : 'round'; }

 /** @param {unknown} value @returns {string} */
 static formatNumber(value) {
 const rounded = this.roundThree(value);
 if (!Number.isFinite(rounded)) return '0';
 const text = String(rounded);
 return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
 }

 /** @param {unknown} value @returns {string} */
 static normalizeQuantityText(value) {
 let text = String(value ?? '');
 try { if (typeof text.normalize === 'function') text = text.normalize('NFKC'); } catch (error) { appLogSilent(error); }
 return text.toLowerCase()
 .replace(/小时|时/g, 'h')
 .replace(/分钟|分/g, 'min')
 .replace(/把/g, '局')
 .replace(/＋/g, '+')
 .replace(/\s+/g, '');
 }

 /** @param {unknown} value @returns {string} */
 static normalizeServiceDisplay(value) { return PriceRuleEngine.normalizeServiceDisplay(value); }

 /** @param {unknown} raw @param {string} mode @param {string} error @returns {ParsedQuantity} */
 static invalidQuantity(raw, mode, error) {
 return { ok: false, raw: String(raw ?? '').trim(), normalized: this.normalizeQuantityText(raw), mode: this.normalizeMode(mode), billingQuantity: 0, calculationQuantity: 0, durationMinutes: 0, components: { hours: 0, minutes: 0, rounds: 0 }, error };
 }

 /** @param {unknown} raw @param {string} mode @returns {ParsedQuantity} */
 static parseQuantity(raw, mode = 'round') {
 const quantityMode = this.normalizeMode(mode);
 const original = String(raw ?? '').trim();
 let normalized = this.normalizeQuantityText(original);
 if (!normalized) return this.invalidQuantity(original, quantityMode, '数量不能为空');
 if (/[\-−]/.test(normalized)) return this.invalidQuantity(original, quantityMode, '数量不能包含减号');
 if (/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized)) {
 const value = Number(normalized);
 if (!Number.isFinite(value) || value <= 0) return this.invalidQuantity(original, quantityMode, '数量必须大于0');
 if (quantityMode === 'round' && !Number.isInteger(value)) return this.invalidQuantity(original, quantityMode, '局数必须为正整数');
 const hours = quantityMode === 'hour' ? value : 0;
 const rounds = quantityMode === 'round' ? value : 0;
 const calculationQuantity = value;
 return {
 ok: true,
 raw: original,
 normalized,
 mode: quantityMode,
 billingQuantity: this.roundSix(calculationQuantity),
 calculationQuantity,
 durationMinutes: this.roundSix(hours * 60 + rounds * 20),
 components: { hours: this.roundSix(hours), minutes: 0, rounds: this.roundSix(rounds) },
 error: ''
 };
 }
 normalized = normalized.replace(/(\d+(?:\.\d+)?)h(\d+(?:\.\d+)?)(?![\dhm局])/g, '$1h$2min');
 const compact = normalized.replace(/\+/g, '');
 const tokenPattern = /(\d+(?:\.\d+)?|\.\d+)(h|min|m|局)/g;
 const tokens = [...compact.matchAll(tokenPattern)];
 if (!tokens.length || tokens.map(match => match[0]).join('') !== compact) return this.invalidQuantity(original, quantityMode, '数量格式无法完整识别');
 let hours = 0;
 let minutes = 0;
 let rounds = 0;
 for (const match of tokens) {
 const value = Number(match[1]);
 if (match[2] === 'h') hours += value;
 else if (match[2] === '局') {
 if (!Number.isInteger(value) || value <= 0) return this.invalidQuantity(original, quantityMode, '局数必须为正整数');
 rounds += value;
 } else minutes += value;
 }
 const durationMinutes = hours * 60 + minutes + rounds * 20;
 const calculationQuantity = quantityMode === 'hour'
 ? hours + minutes / 60 + rounds / 3
 : hours * 3 + minutes / 20 + rounds;
 if (!Number.isFinite(calculationQuantity) || calculationQuantity <= 0) return this.invalidQuantity(original, quantityMode, '结算数量必须大于0');
 return {
 ok: true,
 raw: original,
 normalized,
 mode: quantityMode,
 billingQuantity: this.roundSix(calculationQuantity),
 calculationQuantity,
 durationMinutes: this.roundSix(durationMinutes),
 components: { hours: this.roundSix(hours), minutes: this.roundSix(minutes), rounds: this.roundSix(rounds) },
 error: ''
 };
 }

 /** @param {number} totalMinutes @returns {string} */
 static formatDuration(totalMinutes) {
 const minutes = Math.max(0, Math.round(Number(totalMinutes) || 0));
 const hours = Math.floor(minutes / 60);
 const remain = minutes % 60;
 if (hours && remain) return `${hours}h${remain}min`;
 if (hours) return `${hours}h`;
 return `${remain}min`;
 }

 /** @param {unknown} raw @returns {boolean} */
 static hasExplicitMinutes(raw) {
 const normalized = this.normalizeQuantityText(raw).replace(/\+/g, '');
 return /(\d+(?:\.\d+)?|\.\d+)(?:min|m)/.test(normalized);
 }

 /** @param {PricedProject} project @returns {DurationProfile} */
 static getDurationProfile(project) {
 const parsed = this.parseQuantity(project?.quantityRaw, project?.quantityMode);
 if (parsed.ok) {
 return {
 hours: Number(parsed.components.hours) || 0,
 minutes: Number(parsed.components.minutes) || 0,
 rounds: Number(parsed.components.rounds) || 0,
 hasExplicitMinutes: this.hasExplicitMinutes(project?.quantityRaw)
 };
 }
 return {
 hours: (Number(project?.durationMinutes) || 0) / 60,
 minutes: 0,
 rounds: 0,
 hasExplicitMinutes: true
 };
 }

 /** @param {DurationProfile[]} profiles @param {number} totalMinutes @returns {string} */
 static formatAggregateDuration(profiles, totalMinutes) {
 const list = Array.isArray(profiles) ? profiles : [];
 const hours = this.roundThree(list.reduce((sum, item) => sum + (Number(item?.hours) || 0), 0));
 const explicitMinutes = this.roundThree(list.reduce((sum, item) => sum + (Number(item?.minutes) || 0), 0));
 const rounds = this.roundThree(list.reduce((sum, item) => sum + (Number(item?.rounds) || 0), 0));
 const hasExplicitMinutes = list.some(item => item?.hasExplicitMinutes);
 if (hasExplicitMinutes) return this.formatDuration(totalMinutes);
 if (rounds > 0) {
 const wholeRounds = Math.max(0, Math.round(rounds));
 const carriedHours = Math.floor(wholeRounds / 3);
 const remainingRounds = wholeRounds % 3;
 const totalHours = this.roundThree(hours + carriedHours);
 const parts = [];
 if (totalHours > 0) parts.push(`${this.formatNumber(totalHours)}h`);
 if (remainingRounds > 0) parts.push(`${remainingRounds}局`);
 return parts.join('+');
 }
 if (explicitMinutes > 0) return this.formatDuration(totalMinutes);
 if (hours > 0) return `${this.formatNumber(hours)}h`;
 return this.formatDuration(totalMinutes);
 }

 // 百分比只认完整的正数和一个百分号。保留千分位，与项目小计精度一致。
 /** @param {unknown} value @returns {number | null} */
 static parsePercent(value) {
 const match = /^(\d+(?:\.\d{1,3})?|\.\d{1,3})\s*%$/.exec(String(value ?? '').normalize('NFKC').trim());
 const rate = match ? Number(match[1]) : 0;
 return rate > 0 && Number.isSafeInteger(Math.round(rate * 1000)) ? rate : null;
 }

 /** @param {number} base @param {number} rate @returns {number} */
 static withPercent(base, rate) {
 // 原小计和百分数各有三位小数。整数域乘除避免 2.135 × 150% 的半厘被舍掉。
 const units = Math.round(base * 1000);
 const factor = 100000 + Math.round(rate * 1000);
 if (!Number.isSafeInteger(units) || !Number.isSafeInteger(factor)) return NaN;
 const product = units * factor;
 if (Number.isSafeInteger(product)) return Math.round(product / 100000) / 1000;
 // 极大金额才走精确乘法，超出安全范围的结果由本单校验拦截。
 const rounded = (BigInt(units) * BigInt(factor) + BigInt(50000)) / BigInt(100000);
 return Number(rounded) / 1000;
 }

 /** @param {ProjectInput} raw @param {number} index @returns {ProjectResult} */
 static createProject(raw = {}, index = 0) {
 const quantityMode = this.normalizeMode(raw.quantityMode);
 const quantity = this.parseQuantity(raw.quantityRaw, quantityMode);
 const serviceRaw = String(raw.serviceRaw ?? '').trim();
 const serviceDisplay = this.normalizeServiceDisplay(raw.serviceDisplay || serviceRaw);
 const baseUnitPrice = PriceRuleEngine.normalizePositivePrice(raw.baseUnitPrice ?? raw.unitPrice);
 if (!quantity.ok) return { ok: false, error: quantity.error, project: null };
 if (!serviceDisplay) return { ok: false, error: '服务项目不能为空', project: null };
 if (baseUnitPrice === null) return { ok: false, error: '单价必须大于0', project: null };
 const surchargeSeen = new Set();
 const surcharges = (Array.isArray(raw.surcharges) ? raw.surcharges : []).map((item, surchargeIndex) => {
 const ruleId = String(item?.ruleId || `history_surcharge_${surchargeIndex}`);
 const rate = ruleId === 'manual_percent' ? this.parsePercent(item?.keyword) : null;
 const unitPrice = rate === null ? PriceRuleEngine.normalizePositivePrice(item?.unitPrice)
 : this.roundThree(this.withPercent(baseUnitPrice, rate) - baseUnitPrice);
 if (unitPrice === null || surchargeSeen.has(ruleId)) return null;
 surchargeSeen.add(ruleId);
 return {
 ruleId,
 name: String(item?.name || '加价').trim().slice(0, 24),
 keyword: String(item?.keyword || '').trim().slice(0, 24),
 target: String(item?.target || serviceDisplay).trim().slice(0, 60),
 settleType: quantityMode,
 unitPrice
 };
 }).filter(item => item !== null);
 const surchargeUnitPrice = this.roundThree(surcharges.reduce((sum, item) => sum + item.unitPrice, 0));
 const effectiveUnitPrice = this.roundThree(baseUnitPrice + surchargeUnitPrice);
 const now = Number(raw.createdAt) || Date.now();
 const calculationQuantity = Number.isFinite(Number(quantity.calculationQuantity))
 ? Number(quantity.calculationQuantity)
 : Number(quantity.billingQuantity);
 // 百分比以项目原小计为基数。先把加成折成三位单价再乘时长会放大舍入误差。
 // 旧单、导入和实时计算共用该路径，绝不对已经加过价的 subtotal 再乘一次。
 const fee = surcharges.length === 1 ? surcharges[0] : null;
 const percent = fee?.ruleId === 'manual_percent' ? this.parsePercent(fee.keyword) : null;
 const subtotal = percent === null
 ? this.roundThree(effectiveUnitPrice * calculationQuantity)
 : this.withPercent(this.roundThree(baseUnitPrice * calculationQuantity), percent);
 return {
 ok: true,
 error: '',
 project: {
 schemaVersion: ORDER_PROJECT_SCHEMA_VERSION,
 id: String(raw.id || `order_project_${now}_${index}`),
 quantityRaw: quantity.raw,
 quantityMode,
 serviceRaw,
 serviceDisplay,
 matchedRuleId: String(raw.matchedRuleId || ''),
 matchedRuleLabel: String(raw.matchedRuleLabel || ''),
 matchedVariant: String(raw.matchedVariant || ''),
 ...(raw.matchedAlias ? { matchedAlias: String(raw.matchedAlias) } : {}),
 unitPrice: baseUnitPrice,
 baseUnitPrice,
 surchargeUnitPrice,
 effectiveUnitPrice,
 surcharges,
 priceSource: raw.priceSource === 'manualOverride' ? 'manualOverride' : 'library',
 billingQuantity: quantity.billingQuantity,
 durationMinutes: quantity.durationMinutes,
 subtotal,
 libraryId: String(raw.libraryId || ''),
 entrySource: raw.entrySource === 'combinedExpression' ? 'combinedExpression' : 'manual',
 sourceExpression: raw.entrySource === 'combinedExpression' ? String(raw.sourceExpression || '').trim() : '',
 createdAt: now
 }
 };
 }

 /** @param {PricedProject[]} projects @returns {Settlement} */
 static aggregateProjects(projects) {
 const list = Array.isArray(projects) ? projects.filter(project => project && typeof project === 'object') : [];
 const totalPrice = this.roundThree(list.reduce((sum, project) => sum + (Number(project.subtotal) || 0), 0));
 const totalDurationMinutes = this.roundSix(list.reduce((sum, project) => sum + (Number(project.durationMinutes) || 0), 0));
 const expressionSource = list.length && list.every(project => project.entrySource === 'combinedExpression')
 ? String(list[0]?.sourceExpression || '').trim()
 : '';
 const sameExpression = Boolean(expressionSource && list.every(project => String(project.sourceExpression || '').trim() === expressionSource));
 const durationProfiles = list.map(project => this.getDurationProfile(project));
 const exactDurationText = this.formatDuration(totalDurationMinutes);
 const durationText = list.length === 1
 ? String(list[0]?.quantityRaw || '').trim()
 : this.formatAggregateDuration(durationProfiles, totalDurationMinutes);
 const displayRewriteRequired = list.some(project => {
 const raw = this.normalizeServiceDisplay(project?.serviceRaw || '');
 const display = this.normalizeServiceDisplay(project?.serviceDisplay || project?.serviceRaw || '');
 return Boolean(raw && display && raw !== display);
 });
 return {
 projects: list,
 totalPrice,
 totalDurationMinutes,
 durationText,
 exactDurationText,
 durationEstimated: durationText !== exactDurationText && durationProfiles.some(item => Number(item.rounds) > 0),
 typeText: list.length === 1
 ? this.normalizeServiceDisplay(list[0]?.serviceDisplay || list[0]?.serviceRaw || '')
 : sameExpression && !displayRewriteRequired
 ? expressionSource
 : list.map(project => `${String(project.quantityRaw || '').trim()}${String(project.serviceDisplay || project.serviceRaw || '').trim()}`).filter(Boolean).join('+')
 };
 }
}
