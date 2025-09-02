(async function(){
  const { uid, parseTags, fmtDate, daysBetween, debounce, saveTheme, loadTheme } = window.utils;
  const { getState, setState } = window.db;

  // ---------- estado ----------
  const DEFAULT_STATE = {
    version: 1,
    columns: [
      { id: uid(), title: 'A Fazer', order: 1 },
      { id: uid(), title: 'Fazendo', order: 2 },
      { id: uid(), title: 'Feito',   order: 3 },
    ],
    cards: [], // {id, columnId, title, desc, tags[], priority, dueISO, createdAtISO, order}
  };

  let state = await getState() || DEFAULT_STATE;

  // filtros UI
  const board = document.getElementById('board');
  const stats = document.getElementById('stats');
  const search = document.getElementById('search');
  const priorityFilter = document.getElementById('priorityFilter');
  const dueFilter = document.getElementById('dueFilter');

  const addColumnBtn = document.getElementById('addColumnBtn');
  const newCardBtn = document.getElementById('newCardBtn');
  const exportBtn = document.getElementById('exportBtn');
  const importInput = document.getElementById('importInput');
  const themeToggle = document.getElementById('themeToggle');

  // dialog refs
  const dlg = document.getElementById('cardDialog');
  const form = document.getElementById('cardForm');
  const f_id = document.getElementById('f_id');
  const f_title = document.getElementById('f_title');
  const f_desc = document.getElementById('f_desc');
  const f_tags = document.getElementById('f_tags');
  const f_priority = document.getElementById('f_priority');
  const f_due = document.getElementById('f_due');
  const f_column = document.getElementById('f_column');
  const dialogTitle = document.getElementById('dialogTitle');

  // filtros atuais
  let q = ''; let prio = 'all'; let due = 'all';

  // ----- tema -----
  loadTheme();
  themeToggle.addEventListener('click', ()=>{
    const now = document.body.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    saveTheme(now);
  });

  // ---------- persistência ----------
  async function persist(){ await setState(state); }

  // ---------- util ----------
  function sortedColumns(){
    return [...state.columns].sort((a,b)=> a.order - b.order);
  }
  function cardsIn(colId){
    return state.cards.filter(c=>c.columnId===colId).sort((a,b)=> a.order - b.order);
  }
  function nextOrder(items){ return (items.at(-1)?.order || 0) + 1; }

  function computeBadges(card){
    const bs = [];
    bs.push(`<span class="badge prio ${card.priority}">${card.priority==='high'?'Alta':card.priority==='low'?'Baixa':'Média'}</span>`);
    if(card.tags?.length){
      for(const t of card.tags) bs.push(`<span class="badge">#${t}</span>`);
    }
    if(card.dueISO){
      const d = daysBetween(card.dueISO);
      if(d!=null){
        const cls = d < 0 ? 'overdue' : (d <= 3 ? 'soon' : '');
        bs.push(`<span class="badge due ${cls}">${fmtDate(card.dueISO)}</span>`);
      }
    }
    return bs.join('');
  }

  // ---------- render ----------
  function renderColumn(col){
    const colEl = document.createElement('section');
    colEl.className = 'column'; colEl.dataset.id = col.id;

    const header = document.createElement('div');
    header.className = 'col-header';
    header.innerHTML = `
      <span class="col-title" contenteditable="true" spellcheck="false">${col.title}</span>
      <div class="col-actions">
        <button class="btn" data-action="add-card">+ Cartão</button>
        <button class="btn" data-action="del-col">✕</button>
      </div>
    `;
    colEl.appendChild(header);

    const body = document.createElement('div');
    body.className = 'col-body';
    body.dataset.dropzone = 'true';
    colEl.appendChild(body);

    // título editável
    const titleEl = header.querySelector('.col-title');
    titleEl.addEventListener('blur', ()=>{
      const t = titleEl.textContent.trim();
      const cidx = state.columns.findIndex(c=>c.id===col.id);
      state.columns[cidx].title = t || 'Sem título';
      persist();
    });

    // ações header
    header.addEventListener('click', (e)=>{
      const btn = e.target.closest('button'); if(!btn) return;
      const act = btn.dataset.action;
      if(act==='add-card'){ openDialog({ columnId: col.id }); }
      if(act==='del-col'){
        if(!confirm('Excluir coluna e cartões dentro dela?')) return;
        state.cards = state.cards.filter(c=>c.columnId!==col.id);
        state.columns = state.columns.filter(c=>c.id!==col.id);
        persist().then(render);
      }
    });

    return colEl;
  }

  function renderCard(card){
    // filtros
    if(q){
      const hay = `${card.title} ${card.desc||''} ${(card.tags||[]).join(' ')}`.toLowerCase();
      if(!hay.includes(q)) return null;
    }
    if(prio!=='all' && card.priority!==prio) return null;
    if(due!=='all' && card.dueISO){
      const d = daysBetween(card.dueISO);
      if(due==='overdue' && !(d<0)) return null;
      if(due==='soon' && !(d>=0 && d<=3)) return null;
    } else if(due!=='all' && !card.dueISO){
      return null;
    }

    const el = document.createElement('article');
    el.className = 'card';
    el.draggable = true;
    el.dataset.id = card.id;
    el.innerHTML = `
      <div class="card-title">${card.title}</div>
      <div class="card-desc">${card.desc ? card.desc.replace(/\n/g,'<br>') : ''}</div>
      <div class="badges">${computeBadges(card)}</div>
      <div class="card-actions">
        <button class="btn" data-act="edit">Editar</button>
        <button class="btn" data-act="move-left">←</button>
        <button class="btn" data-act="move-right">→</button>
        <button class="btn" data-act="del">Excluir</button>
      </div>
    `;

    // drag events
    el.addEventListener('dragstart', (e)=>{
      el.classList.add('dragging');
      e.dataTransfer.setData('text/plain', card.id);
      e.dataTransfer.effectAllowed = 'move';
    });
    el.addEventListener('dragend', ()=> el.classList.remove('dragging'));

    // ações
    el.addEventListener('click', (e)=>{
      const b = e.target.closest('button'); if(!b) return;
      const act = b.dataset.act;
      if(act==='edit') openDialog(card);
      if(act==='del'){
        if(!confirm('Excluir cartão?')) return;
        state.cards = state.cards.filter(c=>c.id!==card.id);
        persist().then(render);
      }
      if(act==='move-left' || act==='move-right'){
        const cols = sortedColumns();
        const idx = cols.findIndex(c=>c.id===card.columnId);
        const next = act==='move-left' ? Math.max(0, idx-1) : Math.min(cols.length-1, idx+1);
        const targetCol = cols[next];
        if(targetCol && targetCol.id!==card.columnId){
          const arr = cardsIn(targetCol.id);
          card.columnId = targetCol.id;
          card.order = nextOrder(arr);
          persist().then(render);
        }
      }
    });

    return el;
  }

  function render(){
    board.innerHTML = '';
    const cols = sortedColumns();
    for(const col of cols){
      const colEl = renderColumn(col);
      board.appendChild(colEl);
      const body = colEl.querySelector('.col-body');

      // dropzone
      body.addEventListener('dragover', (e)=>{ e.preventDefault(); body.classList.add('dragover'); });
      body.addEventListener('dragleave', ()=> body.classList.remove('dragover'));
      body.addEventListener('drop', (e)=>{
        e.preventDefault(); body.classList.remove('dragover');
        const id = e.dataTransfer.getData('text/plain');
        const card = state.cards.find(c=>c.id===id);
        if(!card) return;
        if(card.columnId !== col.id){
          const arr = cardsIn(col.id);
          card.columnId = col.id;
          card.order = nextOrder(arr);
          persist().then(render);
        }
      });

      // cartões
      for(const c of cardsIn(col.id)){
        const cardEl = renderCard(c);
        if(cardEl) body.appendChild(cardEl);
      }
    }

    // stats
    const total = state.cards.length;
    const atrasadas = state.cards.filter(c=> (daysBetween(c.dueISO)||0) < 0).length;
    stats.textContent = `${total} cartões • ${state.columns.length} colunas • ${atrasadas} atrasadas`;
  }

  // ---------- diálogo ----------
  function fillColumnSelect(selectedId){
    f_column.innerHTML = '';
    for(const c of sortedColumns()){
      const opt = document.createElement('option');
      opt.value = c.id; opt.textContent = c.title;
      if(c.id===selectedId) opt.selected = true;
      f_column.appendChild(opt);
    }
  }

  function openDialog(cardOrDefaults){
    const isEdit = !!(cardOrDefaults && cardOrDefaults.id);
    dialogTitle.textContent = isEdit ? 'Editar cartão' : 'Novo cartão';
    f_id.value = isEdit ? cardOrDefaults.id : '';
    f_title.value = cardOrDefaults?.title || '';
    f_desc.value = cardOrDefaults?.desc || '';
    f_tags.value = (cardOrDefaults?.tags||[]).map(t=>`#${t}`).join(' ');
    f_priority.value = cardOrDefaults?.priority || 'med';
    f_due.value = cardOrDefaults?.dueISO ? cardOrDefaults.dueISO.slice(0,10) : '';
    fillColumnSelect(cardOrDefaults?.columnId || state.columns[0].id);
    dlg.showModal();
    setTimeout(()=> f_title.focus(), 50);
  }

  form.addEventListener('submit', (e)=>{
    e.preventDefault();
    const id = f_id.value || uid();
    const existing = state.cards.find(c=>c.id===id);
    const colId = f_column.value;
    const payload = {
      id, columnId: colId,
      title: f_title.value.trim() || 'Sem título',
      desc: f_desc.value.trim(),
      tags: parseTags(f_tags.value),
      priority: f_priority.value,
      dueISO: f_due.value ? new Date(f_due.value).toISOString() : null,
    };

    if(existing){
      Object.assign(existing, payload);
    } else {
      payload.createdAtISO = new Date().toISOString();
      payload.order = nextOrder(cardsIn(colId));
      state.cards.push(payload);
    }
    dlg.close();
    persist().then(render);
  });

  // atalhos
  form.addEventListener('keydown', (e)=>{
    if(e.ctrlKey && e.key.toLowerCase()==='enter'){ e.preventDefault(); form.requestSubmit(); }
  });

  // ---------- ações globais ----------
  newCardBtn.addEventListener('click', ()=> openDialog({ columnId: state.columns[0].id, priority:'med' }));
  addColumnBtn.addEventListener('click', ()=>{
    const name = prompt('Nome da coluna:', 'Nova coluna');
    if(!name) return;
    state.columns.push({ id: uid(), title: name.trim(), order: nextOrder(state.columns) });
    persist().then(render);
  });

  exportBtn.addEventListener('click', ()=>{
    const data = JSON.stringify(state, null, 2);
    const blob = new Blob([data], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kanban-export-${new Date().toISOString().slice(0,10)}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  });

  importInput.addEventListener('change', async ()=>{
    const file = importInput.files[0]; if(!file) return;
    try{
      const text = await file.text();
      const parsed = JSON.parse(text);
      if(!parsed?.columns || !Array.isArray(parsed.columns)) throw new Error('Arquivo inválido');
      state = parsed;
      await persist(); render();
      alert('Importado com sucesso!');
    } catch(err){ alert('Falha ao importar: ' + err.message); }
    finally { importInput.value=''; }
  });

  // filtros
  search.addEventListener('input', debounce(()=>{
    q = (search.value||'').toLowerCase().trim();
    render();
  }, 200));
  priorityFilter.addEventListener('change', ()=>{ prio = priorityFilter.value; render(); });
  dueFilter.addEventListener('change', ()=>{ due = dueFilter.value; render(); });

  // atalho global para novo cartão
  window.addEventListener('keydown', (e)=>{
    if(e.target.matches('input,textarea,[contenteditable="true"]')) return;
    if(e.key.toLowerCase()==='n'){ openDialog({ columnId: state.columns[0].id }); }
  });

  // primeira renderização
  render();
})();
