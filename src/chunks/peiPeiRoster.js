// 本单陪陪名单。点人数时才加载，搜索、编辑和还原均在本次草稿内完成。
window.PeiPeiRosterFeature = class {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('sheetRoster');
    this.input = app.el.inputs.peiPei;
  }

  renderLayout() {
    // 模板只含固定文案。所有用户输入均通过 value 或 textContent 写入。
    this.root.innerHTML = `
      <style>
      #md #deskSheet[data-view="roster"] #sheetBody{display:flex;flex-direction:column;padding:0;overflow:hidden}
      #md #sheetRoster:not([hidden]){display:flex;flex-direction:column;min-height:0}
      #md #sheetRoster [hidden]{display:none!important}
      #md #sheetTitle .roster-tip{font-weight:400;font-size:12px;color:var(--sub);margin-left:10px;white-space:nowrap}
      #md #sheetRoster button{margin:0;padding:0;background:none;border:0;box-shadow:none;min-height:44px;font-size:14px;font-weight:550;line-height:1.2;color:var(--blue);border-radius:10px;transform:none;cursor:pointer}
      #md #sheetRoster button:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
      #md #sheetRoster button:disabled{color:#8190a5;opacity:.65;cursor:default}
      #md #sheetRoster button:enabled:active{background:var(--tint)}
      #md #sheetRoster .roster-find{position:relative;flex:none;margin:12px var(--gutter) 6px}
      #md #rosterSearch{height:44px;padding:0 12px 0 37px;width:100%;font-size:16px;border:1px solid var(--line);border-radius:12px;box-shadow:none;background:var(--pale);color:var(--ink)}
      #md #rosterSearch::placeholder{font-size:14px;color:#687d98}
      #md #rosterSearch:focus{outline:2px solid var(--blue);outline-offset:-1px;background:white}
      #md #sheetRoster .roster-find svg{position:absolute;pointer-events:none;width:18px;height:18px;left:12px;top:13px;color:var(--sub)}
      #md #rosterRows{overflow:auto;overscroll-behavior:contain;min-height:0;scroll-padding-block:4px;scrollbar-width:thin;flex:0 1 auto;margin:0 calc(var(--gutter) - 6px);padding:3px 0}
      #md #rosterRows .roster-row{display:flex;gap:4px;align-items:center;padding:3px 4px;min-height:51px;border-bottom:1px solid var(--hair)}
      #md #rosterRows .roster-row:focus-within{background:var(--tint);border-color:transparent;border-radius:10px}
      #md #rosterRows .roster-row:last-child{border-color:transparent}
      #md #rosterRows .roster-index{display:grid;place-items:center;min-width:44px;flex:none;font:550 13px/1 system-ui;font-variant-numeric:tabular-nums}
      #md #rosterRows .roster-index span{padding:0 6px;min-width:29px;line-height:27px;border-radius:8px;background:#eaf0fc;color:#355893}
      #md #rosterRows .roster-row:focus-within .roster-index span{background:var(--blue);color:white}
      #md #rosterRows input{min-width:0;flex:1;width:1%;height:44px;font-size:16px;color:var(--ink);background:none;padding:0 5px;border:0;box-shadow:none;outline:0;line-height:1.5;margin:0}
      #md #rosterRows input::placeholder{font-size:14px;color:#a34c36}
      #md #rosterRows .roster-revert{min-width:48px;font-size:13px}
      #md #rosterRows p{color:var(--sub);font-size:14px;text-align:center;margin:18px 0}
      #md #sheetRoster .roster-actions{flex:none;display:grid;grid-template-columns:1fr 1fr minmax(104px,1.65fr);gap:8px;padding:10px var(--gutter);border-top:1px solid var(--hair);align-items:center}
      #md #sheetRoster .roster-actions button{background:var(--pale)}
      #md #rosterStatus{grid-column:1/3;font-size:13px;line-height:1.45;color:var(--sub)}
      #md #sheetRoster #rosterApply{font-size:15px;color:white;background:var(--blue)}
      #md #sheetRoster #rosterApply:active{background:#234aae}
      @media(max-height:420px){
        #md #sheetRoster .roster-find{margin-block:4px}
        #md #sheetRoster .roster-actions{padding-block:4px}
      }
      </style>
      <div class="roster-find" hidden>
        <svg class="di" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg>
        <input type="search" id="rosterSearch" aria-label="搜索昵称、拼音或序号" placeholder="搜昵称、拼音或 #序号" autocomplete="off" enterkeyhint="search">
      </div>
      <div id="rosterRows" role="group" aria-label="按原顺序编辑陪陪"></div>
      <div class="roster-actions">
        <span id="rosterStatus" role="status"></span>
        <button type="button" id="rosterPrev">上一位</button>
        <button type="button" id="rosterNext">下一位</button>
        <button type="button" id="rosterApply">完成</button>
      </div>`;
    this.search = document.getElementById('rosterSearch');
    this.list = document.getElementById('rosterRows');
    this.status = document.getElementById('rosterStatus');
    this.prev = document.getElementById('rosterPrev');
    this.next = document.getElementById('rosterNext');
    this.apply = document.getElementById('rosterApply');
  }

  bindEvents() {
    this.search.addEventListener('input', e => { if (!e.isComposing) this.filter(); });
    this.search.addEventListener('compositionend', () => this.filter());
    this.list.addEventListener('scroll', () => {
      if (this.rows && this.list.scrollTop + this.list.clientHeight >= this.list.scrollHeight - 180) this.more();
    }, {passive:true});
    this.list.addEventListener('focusin', e => {
      if (e.target.tagName !== 'INPUT') return;
      this.position = Number(e.target.dataset.pos);
      this.controls();
      if (this.position >= this.rendered - 2) this.more();
    });
    this.list.addEventListener('input', e => this.edit(e.target));
    this.list.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button) return;
      const field = button.parentElement.querySelector('input');
      if (button.classList.contains('roster-revert')) {
        field.value = this.matches[Number(field.dataset.pos)].original;
        this.edit(field);
      }
      this.select(Number(field.dataset.pos));
    });
    this.prev.addEventListener('click', () => this.select(this.position - 1));
    this.next.addEventListener('click', () => this.select(this.position + 1));
    this.apply.addEventListener('click', () => this.commit());
    this.root.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.target.tagName !== 'INPUT') return;
      e.preventDefault();
      if (e.target === this.search) this.select(0);
      else if (!this.select(this.position + (e.shiftKey ? -1 : 1))) e.target.blur();
    });
  }

  open() {
    if (this.rows) return;
    const raw = this.input.value;
    // 与结算使用相同分隔符。编号对应原始位置，保留重名、表情和旧分隔符。
    const rows = Array.from(raw.matchAll(/[^\s,，、]+/g), (m, i) => ({
      number: i + 1, start: m.index, original: m[0], value: m[0], count: 1
    }));
    if (!rows.length) return;
    this.raw = raw;
    this.rows = rows;
    this.count = rows.length;
    this.changed = new Set();
    this.search.parentElement.hidden = rows.length < 6;
    this.list.style.height = Math.min(8, rows.length) * 51 + 6 + 'px';
    this.filter();
    this.app.desk.open('roster');
    const tip = document.createElement('span');
    tip.className = 'roster-tip';
    tip.textContent = '点序号可全选昵称';
    document.getElementById('sheetTitle').append(tip);
  }

  reset() {
    this.list.replaceChildren();
    this.search.value = this.raw = '';
    this.rows = this.matches = this.changed = null;
  }

  get dirty() { return Boolean(this.changed?.size); }

  filter() {
    if (!this.rows) return;
    const q = this.search.value.trim().normalize('NFKC').toLowerCase();
    const byNumber = /^#\d+$/.test(q);
    const phonetic = /^[a-z][a-z0-9]*$/.test(q);
    this.matches = !q ? this.rows : this.rows.filter(row => {
      if (byNumber) return row.number === Number(q.slice(1));
      if (String(row.number) === q || row.value.normalize('NFKC').toLowerCase().includes(q)) return true;
      if (!phonetic) return false;
      row.spelling ??= PinyinKeyEngine.convert(row.value) + ' ' + PinyinKeyEngine.convert(row.value, true);
      return row.spelling.includes(q);
    });
    this.position = -1;
    this.rendered = 0;
    this.list.replaceChildren();
    this.list.scrollTop = 0;
    if (!this.matches.length) {
      const empty = document.createElement('p');
      empty.setAttribute('role','status');
      empty.textContent = '没有匹配的陪陪，试试其他昵称或序号';
      this.list.append(empty);
    }
    this.more();
    this.controls();
  }

  more() {
    const limit = Math.min(this.rendered + 48, this.matches.length);
    if (limit === this.rendered) return;
    const fragment = document.createDocumentFragment();
    while (this.rendered < limit) {
      const pos = this.rendered++, row = this.matches[pos];
      const line = document.createElement('div');
      line.className = 'roster-row';
      line.innerHTML = `<button type="button" class="roster-index" aria-label="选中第${row.number}位的昵称"><span>${row.number}</span></button>
        <input type="text" autocomplete="off" spellcheck="false" aria-label="第${row.number}位陪陪" placeholder="留空将移除" data-pos="${pos}">
        <button type="button" class="roster-revert" aria-label="还原第${row.number}位">还原</button>`;
      const field = line.querySelector('input');
      field.value = row.value;
      field.enterKeyHint = pos === this.matches.length - 1 ? 'done' : 'next';
      field.nextElementSibling.hidden = !this.changed.has(row);
      fragment.append(line);
    }
    this.list.append(fragment);
  }

  select(pos) {
    if (pos < 0 || pos >= this.matches.length) return false;
    if (pos >= this.rendered) this.more();
    const field = this.list.children[pos].querySelector('input');
    field.focus({preventScroll:true});
    field.select();
    field.scrollIntoView({block:'nearest',behavior:'instant'});
    return true;
  }

  edit(field) {
    // 编辑期间不重排搜索结果，也不重建输入框，避免打断中文输入法。
    const row = this.matches[Number(field.dataset.pos)];
    row.value = field.value.replace(/^[\s,，、]+|[\s,，、]+$/g,'');
    row.spelling = null;
    const count = row.value ? row.value.split(/[\s,，、]+/).length : 0;
    this.count += count - row.count;
    row.count = count;
    this.changed.delete(row);
    if (row.value !== row.original) this.changed.add(row);
    field.nextElementSibling.hidden = !this.changed.has(row);
    this.controls();
  }

  controls() {
    const navigate = this.position >= 0 && this.matches.length > 1;
    this.prev.hidden = this.next.hidden = !navigate;
    this.status.hidden = navigate;
    if (!navigate) {
      const label = this.search.value.trim() ? `匹配到 ${this.matches.length} 人` : '点昵称直接改字';
      if (this.status.textContent !== label) this.status.textContent = label;
    }
    this.prev.disabled = this.position <= 0;
    this.next.disabled = this.position + 1 >= this.matches.length;
    const label = `完成 · ${this.count} 人`;
    if (this.apply.textContent !== label) this.apply.textContent = label;
  }

  compose() {
    // 一次写回。删除时沿用下一位前的分隔符，其他位置保持原文。
    let value = this.raw.slice(0, this.rows[0].start), caret = value.length;
    let previousEnd = 0, first = true;
    const last = Array.from(this.changed).pop();
    for (const row of this.rows) {
      if (row.value) {
        if (!first) value += this.raw.slice(previousEnd, row.start);
        value += row.value;
        first = false;
      }
      if (row === last) caret = value.length;
      previousEnd = row.start + row.original.length;
    }
    return {value: first ? '' : value + this.raw.slice(previousEnd), caret};
  }

  async commit() {
    if (!this.rows || this.saving) return;
    const {app, rows} = this;
    if (!this.dirty) { app.desk.close(); return; }
    this.saving = true;
    try {
      if (this.count !== rows.length) {
        const proceed = await app.showConfirm(`本单将从 ${rows.length} 人改为 ${this.count} 人，金额会重新计算。确定应用？`);
        if (!proceed || rows !== this.rows || app.desk.current !== 'roster') return;
      }
      if (this.input.value !== this.raw) {
        app.showError('本单名单已变化，请关闭后重新打开核对');
        return;
      }
      const {value, caret} = this.compose();
      app.inputFlowFeature.setInputValue('peiPei', value, {source:'manual'});
      this.input.setSelectionRange(caret, caret);
      app.orderFlow.syncGenerationReadiness();
      app.desk.close();
      app.showSuccess(`已更新本单陪陪 · ${app.peiPeiCount} 人`);
    } finally {
      this.saving = false;
    }
  }
};
