import {
  CATEGORIAS, LEMBRETE_PADRAO, RECUR_NOMES, DIAS, DIAS_CURTO, MESES,
  agoraLocal, addDays, dayNum, weekday, parseYmd, ymd, daysInMonth, toMin, localParaMs,
  ocorrencias, ocorreEm, participa, fmtData, fmtHora, fmtAntes, fmtFalta, nomeQuem,
  interpretar, mensagemLembrete,
} from './shared.js';
import { ic } from './icones.js';

// ---------------- Estado ----------------
const LS = {
  get(k, d) { try { const v = localStorage.getItem('agenda:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('agenda:' + k, JSON.stringify(v)); } catch {} },
};
const S = {
  modo: null,            // 'api' | 'demo'
  pin: LS.get('pin', ''),
  eu: LS.get('eu', null), // 'a' | 'b'
  settings: { nome_a: 'Nathan', nome_b: 'Lorrana', resumo_hora: '07:00', resumo_noite: '21:30', avisar_novo: '1' },
  eventos: [],
  vapid: null,
  aba: 'hoje',
  filtro: LS.get('filtro', 'todos'),
  semanaRef: null, mesRef: null, diaSel: null,
};
const nomes = () => ({ a: S.settings.nome_a || 'Nathan', b: S.settings.nome_b || 'Lorrana' });
const agora = () => agoraLocal();
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const remList = (ev) => (Array.isArray(ev.reminders) ? ev.reminders : String(ev.reminders || '').split(',').filter((x) => x !== '').map(Number));

// ---------------- Armazenamento (servidor ou demonstração local) ----------------
async function chamar(metodo, caminho, corpo) {
  const r = await fetch('/api' + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', 'X-Agenda-Pin': S.pin, 'X-Agenda-Pessoa': S.eu || 'a' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(dados.erro || 'Falha na conexão'); e.status = r.status; throw e; }
  return dados;
}
const Dados = {
  async carregar() {
    if (S.modo === 'demo') {
      S.eventos = LS.get('demo-eventos', null) ?? exemplos();
      S.settings = { ...S.settings, ...LS.get('demo-settings', {}) };
      LS.set('demo-eventos', S.eventos);
      return;
    }
    const d = await chamar('GET', '/bootstrap');
    S.eventos = d.events; S.settings = { ...S.settings, ...d.settings }; S.vapid = d.vapidPublicKey;
    LS.set('cache', { eventos: S.eventos, settings: S.settings });
  },
  async criar(ev) {
    if (S.modo === 'demo') { const novo = { ...ev, id: Math.random().toString(36).slice(2, 10), reminders: remList(ev).join(',') }; S.eventos.push(novo); LS.set('demo-eventos', S.eventos); return novo; }
    const novo = await chamar('POST', '/events', ev); S.eventos.push(novo); return novo;
  },
  async atualizar(id, campos) {
    const i = S.eventos.findIndex((e) => e.id === id);
    if (S.modo === 'demo') { S.eventos[i] = { ...S.eventos[i], ...campos, reminders: campos.reminders !== undefined ? remList(campos).join(',') : S.eventos[i].reminders }; LS.set('demo-eventos', S.eventos); return S.eventos[i]; }
    const novo = await chamar('PUT', '/events/' + id, campos); S.eventos[i] = novo; return novo;
  },
  async excluir(id) {
    S.eventos = S.eventos.filter((e) => e.id !== id);
    if (S.modo === 'demo') { LS.set('demo-eventos', S.eventos); return; }
    await chamar('DELETE', '/events/' + id);
  },
  async salvarAjustes(obj) {
    S.settings = { ...S.settings, ...obj };
    if (S.modo === 'demo') { LS.set('demo-settings', { ...LS.get('demo-settings', {}), ...obj }); return; }
    S.settings = { ...S.settings, ...(await chamar('PUT', '/settings', obj)) };
  },
};

function exemplos() {
  const h = agora().data, w = weekday(h);
  const prox = (alvo) => addDays(h, (alvo - w + 7) % 7);
  return [
    { id: 'e1', title: 'Culto da Família', date: prox(0), time: '18:00', who: 'ambos', category: 'culto', location: 'Templo sede', recur: 'weekly', reminders: '120,30' },
    { id: 'e2', title: 'Culto de Ensino', date: prox(4), time: '19:30', who: 'ambos', category: 'culto', location: 'Templo sede', recur: 'weekly', reminders: '120,30' },
    { id: 'e3', title: 'Célula Vida Nova', date: prox(2), time: '20:00', who: 'b', category: 'celula', location: 'Casa da irmã Carla', recur: 'weekly', reminders: '60' },
    { id: 'e4', title: 'Reunião de obreiros', date: addDays(h, 1), time: '20:00', who: 'a', category: 'reuniao', recur: 'none', reminders: '60' },
    { id: 'e5', title: 'Aconselhamento – casal', date: h, time: fmtHoraFutura(90), who: 'ambos', category: 'aconselhamento', location: 'Gabinete', recur: 'none', reminders: '30' },
    { id: 'e6', title: 'Dentista', date: addDays(h, 3), time: '14:00', who: 'a', category: 'pessoal', recur: 'none', reminders: '60' },
    { id: 'e7', title: 'Consagração de oração', date: prox(6), time: '07:00', who: 'b', category: 'culto', recur: 'weekly', reminders: '30' },
  ];
}
function fmtHoraFutura(min) { const t = Math.min(agora().min + min, 23 * 60); const r = t - (t % 15); return `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`; }

// ---------------- Início ----------------
async function iniciar() {
  try { const r = await fetch('/api/health', { cache: 'no-store' }); const h = r.ok ? await r.json() : {}; S.modo = h.ok ? 'api' : 'demo'; S.temCodigo = !!h.temCodigo; }
  catch { S.modo = 'demo'; }
  if ('serviceWorker' in navigator && S.modo === 'api') {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.tipo === 'push' && e.data.popup) mostrarPopupDePush(e.data); });
  }
  if (!S.eu || (S.modo === 'api' && !S.pin)) return telaEntrada();
  await entrar();
}

async function entrar() {
  try { await Dados.carregar(); }
  catch (e) {
    if (e.status === 401) { S.pin = ''; LS.set('pin', ''); return telaEntrada('O código de acesso mudou. Digite o novo código.'); }
    const c = LS.get('cache', null);
    if (c) { S.eventos = c.eventos; S.settings = { ...S.settings, ...c.settings }; aviso('Sem internet: mostrando a última versão salva'); }
  }
  $('#rapido').classList.remove('oculto'); $('#abas').classList.remove('oculto');
  const p = new URLSearchParams(location.search);
  if (p.get('q')) setTimeout(() => abrirNovo({ texto: p.get('q'), semFoco: true }), 200);
  if (p.get('aba')) S.aba = p.get('aba');
  render();
  if (p.get('ev')) { const ev = S.eventos.find((e) => e.id === p.get('ev')); if (ev) abrirDetalhe(ev, p.get('d') || ev.date); }
  if (p.toString()) history.replaceState(null, '', '/');
  setInterval(verificarLembretesLocais, 20000); verificarLembretesLocais();
  setInterval(() => { if (document.visibilityState === 'visible') sincronizar(); }, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { escondidoEm = Date.now(); return; }
    if (escondidoEm && Date.now() - escondidoEm > 15 * 60000) tocarAbertura = true;
    sincronizar(); verificarLembretesLocais();
  });
}
async function sincronizar() { if (S.modo !== 'api') return render(); try { await Dados.carregar(); render(); } catch {} }

function telaEntrada(erro = '') {
  const n = nomes();
  let escolhido = S.eu;
  $('#app').innerHTML = `
    <section class="entrada">
      <h1>Agenda Pastoral</h1>
      <p>Os compromissos da igreja e da família, dos dois, num só lugar.</p>
      <div class="campo"><span>Quem está usando este celular?</span></div>
      <div class="quem">
        <button class="a" data-p="a" aria-pressed="${escolhido === 'a'}">${esc(n.a)}</button>
        <button class="b" data-p="b" aria-pressed="${escolhido === 'b'}">${esc(n.b)}</button>
      </div>
      ${S.modo === 'api' && !S.temCodigo ? `<label class="campo"><span>Crie o código de acesso da família</span><input id="pin" type="password" autocomplete="new-password" placeholder="Pelo menos 4 caracteres"></label><p class="dica" style="margin:-6px 0 12px">Vocês dois vão usar este mesmo código para entrar.</p>` : S.modo === 'api' ? `<label class="campo"><span>Código de acesso da família</span><input id="pin" type="password" inputmode="text" autocomplete="current-password" value="${esc(S.pin)}"></label>` : `<p class="dica">Modo demonstração: os dados ficam só neste aparelho.</p>`}
      <p class="erro" id="erro">${esc(erro)}</p>
      <button class="btn prim" id="entrar" style="width:100%">Entrar</button>
    </section>`;
  $('#app').querySelectorAll('.quem button').forEach((b) => b.onclick = () => { escolhido = b.dataset.p; $('#app').querySelectorAll('.quem button').forEach((x) => x.setAttribute('aria-pressed', x === b)); });
  $('#entrar').onclick = async () => {
    if (!escolhido) return ($('#erro').textContent = 'Escolha quem está usando este celular.');
    S.eu = escolhido; LS.set('eu', escolhido);
    if (S.modo === 'api') {
      S.pin = $('#pin').value.trim();
      if (!S.temCodigo) {
        try { await chamar('POST', '/setup', { pin: S.pin }); S.temCodigo = true; }
        catch (e) { return ($('#erro').textContent = e.message); }
      }
      try { await chamar('GET', '/bootstrap'); LS.set('pin', S.pin); }
      catch (e) { return ($('#erro').textContent = e.status === 401 ? 'Código de acesso incorreto.' : 'Sem conexão com o servidor. Tente de novo.'); }
    }
    await entrar();
  };
}

// ---------------- Renderização ----------------
// Abertura: toca só ao abrir o app (ou ao voltar depois de 15 min), nunca a cada troca de aba
let tocarAbertura = true, escondidoEm = 0, fimAbertura;
function render() {
  document.querySelectorAll('.abas button').forEach((b) => b.setAttribute('aria-current', b.dataset.aba === S.aba ? 'page' : 'false'));
  const v = { hoje: vistaHoje, semana: vistaSemana, mes: vistaMes, ajustes: vistaAjustes }[S.aba] || vistaHoje;
  const app = $('#app');
  app.classList.remove('abrindo');
  app.innerHTML = v();
  if (tocarAbertura && S.aba === 'hoje') {
    tocarAbertura = false;
    app.querySelectorAll('.fio .item').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 7)));
    app.querySelectorAll('.faixa-dia').forEach((el, i) => el.style.setProperty('--i', i));
    void app.offsetWidth; // garante que a animação comece do zero
    app.classList.add('abrindo');
    clearTimeout(fimAbertura);
    fimAbertura = setTimeout(() => app.classList.remove('abrindo'), 1600);
  }
  ligarEventosVista();
}

function eventosFiltrados() {
  const f = S.filtro;
  if (f === 'todos') return S.eventos;
  if (f === 'ambos') return S.eventos.filter((e) => e.who === 'ambos');
  return S.eventos.filter((e) => participa(e, f));
}

function filtroHTML() {
  const n = nomes();
  const ops = [['todos', 'Todos', ''], ['a', n.a, 'a'], ['b', n.b, 'b'], ['ambos', 'Juntos', 'ambos']];
  return `<div class="filtro" role="group" aria-label="Mostrar compromissos de">${ops.map(([k, t, c]) => `<button data-filtro="${k}" aria-pressed="${S.filtro === k}">${c ? `<i class="ponto ${c}"></i>` : ''}${esc(t)}</button>`).join('')}</div>`;
}

function saudacao() {
  const m = agora().min;
  return m < 12 * 60 ? 'Bom dia' : m < 18 * 60 ? 'Boa tarde' : 'Boa noite';
}

// Iniciais de quem vai (N, L, ou as duas sobrepostas)
function avatares(who) {
  const n = nomes();
  const um = (p) => `<span class="av av-${p}" title="${esc(n[p])}">${esc((n[p] || '?').charAt(0).toUpperCase())}</span>`;
  return `<span class="avs">${who === 'ambos' ? um('a') + um('b') : um(who)}</span>`;
}
const hhmm = (t) => (t ? t.replace(/^0/, '') : '');
function contagem(min) {
  if (min <= 0) return { num: 'agora', rot: 'acontecendo' };
  if (min < 60) return { num: `${min}`, rot: 'minutos' };
  if (min < 1440) { const h = Math.floor(min / 60), r = min % 60; return { num: r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`, rot: h === 1 && !r ? 'hora' : 'para começar' }; }
  const d = Math.round(min / 1440); return { num: `${d}`, rot: d === 1 ? 'dia' : 'dias' };
}

function vistaHoje() {
  const { data: hoje } = agora();
  const n = nomes();
  const { d, m } = parseYmd(hoje);
  const evs = S.eventos;
  const doDia = ocorrencias(evs, hoje, hoje);
  const pendentes = doDia.filter((o) => !o.ev.time || localParaMs(o.data, o.ev.end_time || o.ev.time) + (o.ev.end_time ? 0 : 3600000) > Date.now());
  const prox = ocorrencias(evs, hoje, addDays(hoje, 30)).find((o) => o.ev.time && localParaMs(o.data, o.ev.time) + (o.ev.end_time ? 0 : 3600000) > Date.now() && (o.ev.end_time ? localParaMs(o.data, o.ev.end_time) : localParaMs(o.data, o.ev.time) + 3600000) > Date.now());

  // Frase-resumo do dia
  let resumo;
  if (!doDia.length) resumo = 'Nenhum compromisso hoje. Um dia para descansar no Senhor.';
  else if (!pendentes.length) resumo = `Os ${doDia.length > 1 ? doDia.length + ' compromissos' : 'compromissos'} de hoje já passaram. Bom descanso.`;
  else {
    const juntos = pendentes.filter((o) => o.ev.who === 'ambos').length;
    resumo = `Hoje ${pendentes.length === 1 ? 'falta 1 compromisso' : `faltam ${pendentes.length} compromissos`}${juntos ? `, ${juntos === pendentes.length ? (juntos === 1 ? 'com vocês dois' : 'todos com vocês dois') : `${juntos} com vocês dois`}` : ''}.`;
  }

  let html = `
    ${S.modo === 'demo' ? '<div class="modo-demo">Modo demonstração: os dados ficam só neste aparelho e as notificações só aparecem com o app aberto.</div>' : ''}
    <header class="abertura">
      <p class="abertura-data">${DIAS[weekday(hoje)]}, ${d} de ${MESES[m - 1]}</p>
      <h1 class="saudacao">${saudacao()}, ${esc(n[S.eu])}</h1>
      <p class="abertura-resumo">${esc(resumo)}</p>
    </header>`;

  if (prox) {
    const cat = CATEGORIAS[prox.ev.category] || CATEGORIAS.outro;
    const falta = Math.round((localParaMs(prox.data, prox.ev.time) - Date.now()) / 60000);
    const difDias = dayNum(prox.data) - dayNum(hoje);
    const c = difDias >= 1 ? { num: `${difDias}`, rot: difDias === 1 ? 'dia' : 'dias' } : contagem(falta);
    const quando = `${fmtData(prox.data, hoje)}, ${hhmm(prox.ev.time)}${prox.ev.end_time ? '–' + hhmm(prox.ev.end_time) : ''}`;
    html += `<button class="ingresso ev-abrir" data-id="${prox.ev.id}" data-d="${prox.data}" aria-label="Próximo: ${esc(prox.ev.title)}, ${esc(quando)}">
      <span class="ingresso-canhoto"><span class="ingresso-rot">${falta <= 0 ? '' : c.num === '1' || c.num === '1h' ? 'falta' : 'faltam'}</span><span class="ingresso-num">${c.num}</span><span class="ingresso-rot">${c.rot}</span></span>
      <span class="ingresso-corpo">
        <span class="ingresso-tipo">${ic(prox.ev.category)} ${cat.nome}</span>
        <span class="ingresso-tit">${esc(prox.ev.title)}</span>
        <span class="ingresso-meta">${esc(quando)}${prox.ev.location ? `<br>${ic('local', 'mini')} ${esc(prox.ev.location)}` : ''}</span>
        ${avatares(prox.ev.who)}
      </span>
    </button>`;
  }

  if (!S.eventos.length) {
    const ex = ['Culto domingo 18h toda semana', `Célula quarta 20h pra ${n.b}`, 'Reunião de obreiros amanhã 20h', `Jantar com ${S.eu === 'a' ? n.b : n.a} sábado 20h`];
    html += `<section class="convite">
      <h2>Vamos montar a agenda de vocês</h2>
      <p>Toque em <strong>Marcar na agenda</strong>, lá embaixo, ou comece por um destes:</p>
      <div class="exemplos">${ex.map((t) => `<button data-exemplo="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    </section>`;
  }

  if (doDia.length) html += secaoDia(hoje, 'Hoje', doDia, prox);
  const amanha = addDays(hoje, 1), listaAm = ocorrencias(evs, amanha, amanha);
  if (listaAm.length) html += secaoDia(amanha, 'Amanhã', listaAm, prox);

  // Faixa da semana
  html += `<section class="secao"><div class="secao-cab"><h2>Próximos dias</h2></div><div class="faixa">`;
  for (let i = 0; i < 7; i++) {
    const dt = addDays(hoje, i), l = ocorrencias(evs, dt, dt), p = parseYmd(dt);
    html += `<button class="faixa-dia ${i === 0 ? 'hoje' : ''} ${l.length ? 'tem' : ''}" data-ir-dia="${dt}" aria-label="${DIAS[weekday(dt)]} ${p.d}: ${l.length} compromissos">
      <span class="faixa-sem">${i === 0 ? 'hoje' : DIAS_CURTO[weekday(dt)]}</span><span class="faixa-num">${p.d}</span>
      ${marcasDia(l)}
    </button>`;
  }
  return html + '</div></section>';
}

// Marca visual de um dia com agenda: uma barrinha por compromisso, na cor de quem vai
function marcasDia(l) {
  if (!l.length) return '';
  return `<span class="marcas">${l.slice(0, 4).map((o) => `<i class="m ${o.ev.who}"></i>`).join('')}</span><span class="qtd">${l.length}</span>`;
}

function secaoDia(data, titulo, lista, prox) {
  const { d, m } = parseYmd(data);
  return `<section class="secao"><div class="secao-cab"><h2>${esc(titulo)}</h2><span>${DIAS_CURTO[weekday(data)]}, ${d}/${String(m).padStart(2, '0')}</span></div>
    <div class="fio">${lista.map((o) => linhaEvento(o, prox)).join('')}</div></section>`;
}

function diaHTML(data, titulo, evs, mostrarVazio) {
  const lista = ocorrencias(evs, data, data);
  const { d, m } = parseYmd(data);
  const tit = titulo || `${DIAS[weekday(data)].replace(/^./, (c) => c.toUpperCase())}`;
  let html = `<section class="secao"><div class="secao-cab"><h2>${esc(tit)}</h2><span>${DIAS_CURTO[weekday(data)]}, ${d}/${String(m).padStart(2, '0')}<button class="mais-dia" data-novo="${data}" aria-label="Marcar em ${d}/${m}">${ic('mais')}</button></span></div>`;
  if (!lista.length) return html + (mostrarVazio ? `<button class="dia-livre" data-novo="${data}">Dia livre</button>` : '') + '</section>';
  return html + `<div class="fio">${lista.map((o) => linhaEvento(o, null)).join('')}</div></section>`;
}

function linhaEvento({ ev, data }, prox) {
  const fim = ev.time ? localParaMs(data, ev.end_time || ev.time) + (ev.end_time ? 0 : 3600000) : null;
  const passou = fim && fim < Date.now();
  const destaque = prox && prox.ev.id === ev.id && prox.data === data;
  const meta = [ev.location ? esc(ev.location) : '', ev.recur && ev.recur !== 'none' ? `${ic('repete', 'mini')} ${{ weekly: 'semanal', biweekly: 'quinzenal', monthly: 'mensal', yearly: 'anual' }[ev.recur] || ''}` : ''].filter(Boolean).join(' · ');
  return `<button class="item q-${ev.who} ev-abrir ${passou ? 'passado' : ''} ${destaque ? 'destaque' : ''}" data-id="${ev.id}" data-d="${data}">
    <span class="item-hora">${ev.time ? `<b>${hhmm(ev.time)}</b>${ev.end_time ? `<small>até ${hhmm(ev.end_time)}</small>` : ''}` : '<small>dia todo</small>'}</span>
    <span class="item-no">${ic(ev.category)}</span>
    <span class="item-corpo"><span class="item-tit">${esc(ev.title)}</span>${meta ? `<span class="item-meta">${meta}</span>` : ''}</span>
    ${avatares(ev.who)}
  </button>`;
}

function inicioSemana(data) { return addDays(data, -((weekday(data) + 6) % 7)); } // segunda-feira

function vistaSemana() {
  const { data: hoje } = agora();
  S.semanaRef = S.semanaRef || inicioSemana(hoje);
  const ini = S.semanaRef, fim = addDays(ini, 6);
  const a = parseYmd(ini), b = parseYmd(fim);
  const titulo = a.m === b.m ? `${a.d} a ${b.d} de ${MESES[a.m - 1]}` : `${a.d} ${MESES[a.m - 1].slice(0, 3)} a ${b.d} ${MESES[b.m - 1].slice(0, 3)}`;
  const evs = eventosFiltrados();
  let html = `<div class="nav-periodo"><button data-semana="-7" aria-label="Semana anterior">‹</button><h2>${titulo}</h2><button data-semana="7" aria-label="Próxima semana">›</button></div>${filtroHTML()}`;
  for (let i = 0; i < 7; i++) { const dt = addDays(ini, i); html += diaHTML(dt, dt === hoje ? 'Hoje' : null, evs, true); }
  if (ini !== inicioSemana(hoje)) html += `<button class="btn" data-semana="hoje" style="width:100%">Voltar para esta semana</button>`;
  return html;
}

function vistaMes() {
  const { data: hoje } = agora();
  const h = parseYmd(hoje);
  S.mesRef = S.mesRef || { y: h.y, m: h.m };
  S.diaSel = S.diaSel || hoje;
  const { y, m } = S.mesRef;
  const primeiro = ymd(y, m, 1);
  const off = (weekday(primeiro) + 6) % 7;
  const evs = eventosFiltrados();
  let html = `<div class="nav-periodo"><button data-mes="-1" aria-label="Mês anterior">‹</button><h2>${MESES[m - 1].replace(/^./, (c) => c.toUpperCase())} ${y}</h2><button data-mes="1" aria-label="Próximo mês">›</button></div>${filtroHTML()}<div class="mes">`;
  html += ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((d) => `<div class="sem">${d}</div>`).join('');
  const inicio = addDays(primeiro, -off);
  const total = Math.ceil((off + daysInMonth(y, m)) / 7) * 7;
  for (let i = 0; i < total; i++) {
    const dt = addDays(inicio, i);
    const p = parseYmd(dt);
    const lst = ocorrencias(evs, dt, dt);
    html += `<button data-dia="${dt}" class="${p.m !== m ? 'fora' : ''} ${dt === hoje ? 'hoje' : ''} ${dt === S.diaSel ? 'sel' : ''} ${lst.length ? 'tem' : ''}" aria-label="${p.d} de ${MESES[p.m - 1]}, ${lst.length ? lst.length + (lst.length > 1 ? ' compromissos' : ' compromisso') : 'livre'}"><span class="mes-num">${p.d}</span>${marcasDia(lst)}</button>`;
  }
  html += '</div>';
  html += diaHTML(S.diaSel, S.diaSel === hoje ? 'Hoje' : `${parseYmd(S.diaSel).d} de ${MESES[parseYmd(S.diaSel).m - 1]}`, evs, true);
  return html;
}

function vistaAjustes() {
  const n = nomes();
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const perm = 'Notification' in window ? Notification.permission : 'indisponivel';
  let notif;
  if (S.modo === 'demo') notif = `<p>No modo demonstração os lembretes aparecem como aviso na tela, com o app aberto. Depois de publicar no Cloudflare, eles chegam como notificação no celular.</p>`;
  else if (ios && !instalado) notif = `<p>No iPhone, as notificações só funcionam com o app instalado na tela de início:</p>
      <ol class="passos"><li>Abra este endereço no Safari</li><li>Toque em Compartilhar (o quadrado com a seta)</li><li>Escolha “Adicionar à Tela de Início”</li><li>Abra a Agenda pelo ícone e volte aqui</li></ol>`;
  else if (perm === 'granted') notif = `<p>Ativadas neste celular para ${esc(n[S.eu])}.</p><div class="acoes"><button class="btn" id="testar">Enviar notificação de teste</button><button class="btn" id="ativar">Reativar</button></div>`;
  else if (perm === 'denied') notif = `<p>As notificações foram bloqueadas. Libere em Ajustes do iPhone › Notificações › Agenda.</p>`;
  else notif = `<p>Receba os lembretes mesmo com o app fechado.</p><button class="btn prim" id="ativar">Ativar notificações</button>`;
  return `
    <h1 class="saudacao">Ajustes</h1><p class="hoje-data">Para ${esc(n.a)} e ${esc(n.b)}</p>
    <div class="grupo"><h3>Notificações</h3>${notif}</div>
    <div class="grupo"><h3>Resumos</h3><p>Uma mensagem com os compromissos do dia, de manhã, e uma prévia de amanhã, à noite.</p>
      <div class="dupla"><label class="campo"><span>Resumo da manhã</span><input type="time" id="resumo_hora" value="${esc(S.settings.resumo_hora || '07:00')}"></label>
      <label class="campo"><span>Prévia da noite</span><input type="time" id="resumo_noite" value="${S.settings.resumo_noite === '0' ? '' : esc(S.settings.resumo_noite || '21:30')}"></label></div>
      <label class="campo" style="display:flex;gap:10px;align-items:center;margin:0"><input type="checkbox" id="avisar_novo" ${S.settings.avisar_novo !== '0' ? 'checked' : ''} style="width:22px;height:22px"><span style="margin:0;color:var(--tinta)">Avisar quando um marcar compromisso para o outro</span></label>
    </div>
    <div class="grupo"><h3>Nomes</h3>
      <div class="dupla"><label class="campo"><span>Pastor</span><input id="nome_a" value="${esc(n.a)}"></label><label class="campo"><span>Pastora</span><input id="nome_b" value="${esc(n.b)}"></label></div>
      <p style="margin:0">Este celular é de: <strong>${esc(n[S.eu])}</strong> · <button class="btn" id="trocar" style="padding:6px 10px">Trocar</button></p>
    </div>
    <div class="grupo"><h3>Registro rápido</h3><p>Escreva como você falaria. O app entende dia, hora, quem vai, local, repetição e lembrete.</p>
      <ul class="passos dica" style="list-style:none;padding:0">
        <li><code>culto quinta 19h30 toda semana</code></li>
        <li><code>reunião obreiros amanhã 20h lembrar 1h antes</code></li>
        <li><code>aconselhamento sexta 15h às 16h pra ${esc(n.b.toLowerCase())}</code></li>
        <li><code>jantar com ${esc(n.b.toLowerCase())} sábado 20h @ restaurante</code></li>
        <li><code>aniversário da mãe 12/12 todo ano</code></li>
      </ul>
      <p style="margin-top:12px">Pela Siri: crie um Atalho com “Ditar texto” e depois “Abrir URL” <code>${esc(location.origin)}/?q=</code> + o texto ditado.</p>
    </div>
    <button class="btn" id="salvar-ajustes" style="width:100%" >Salvar ajustes</button>`;
}

function ligarEventosVista() {
  const app = $('#app');
  app.querySelectorAll('[data-ir-dia]').forEach((b) => b.onclick = () => { const p = parseYmd(b.dataset.irDia); S.aba = 'mes'; S.mesRef = { y: p.y, m: p.m }; S.diaSel = b.dataset.irDia; render(); scrollTo(0, 0); });
  app.querySelectorAll('[data-novo]').forEach((b) => b.onclick = () => abrirNovo({ date: b.dataset.novo }));
  app.querySelectorAll('[data-exemplo]').forEach((b) => b.onclick = () => abrirNovo({ texto: b.dataset.exemplo, semFoco: true }));
  app.querySelectorAll('[data-filtro]').forEach((b) => b.onclick = () => { S.filtro = b.dataset.filtro; LS.set('filtro', S.filtro); render(); });
  app.querySelectorAll('.ev-abrir').forEach((b) => b.onclick = () => { const ev = S.eventos.find((e) => e.id === b.dataset.id); if (ev) abrirDetalhe(ev, b.dataset.d); });
  app.querySelectorAll('[data-semana]').forEach((b) => b.onclick = () => { S.semanaRef = b.dataset.semana === 'hoje' ? null : addDays(S.semanaRef, +b.dataset.semana); render(); });
  app.querySelectorAll('[data-mes]').forEach((b) => b.onclick = () => { let { y, m } = S.mesRef; m += +b.dataset.mes; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } S.mesRef = { y, m }; S.diaSel = ymd(y, m, 1); render(); });
  app.querySelectorAll('[data-dia]').forEach((b) => b.onclick = () => { S.diaSel = b.dataset.dia; const p = parseYmd(b.dataset.dia); S.mesRef = { y: p.y, m: p.m }; render(); });
  if (S.aba === 'ajustes') {
    $('#ativar')?.addEventListener('click', ativarNotificacoes);
    $('#testar')?.addEventListener('click', async () => { try { const r = await chamar('POST', '/test-push'); aviso(r.enviados ? 'Notificação enviada' : 'Nenhum aparelho inscrito. Toque em Reativar.'); } catch (e) { aviso(e.message); } });
    $('#trocar').onclick = () => { S.eu = null; LS.set('eu', null); $('#rapido').classList.add('oculto'); $('#abas').classList.add('oculto'); telaEntrada(); };
    $('#salvar-ajustes').onclick = async () => {
      const obj = { nome_a: $('#nome_a').value.trim() || 'Nathan', nome_b: $('#nome_b').value.trim() || 'Lorrana', resumo_hora: $('#resumo_hora').value || '07:00', resumo_noite: $('#resumo_noite').value || '0', avisar_novo: $('#avisar_novo').checked ? '1' : '0' };
      try { await Dados.salvarAjustes(obj); aviso('Ajustes salvos'); render(); } catch (e) { aviso(e.message); }
    };
  }
}

document.querySelectorAll('.abas button').forEach((b) => b.onclick = () => { S.aba = b.dataset.aba; if (S.aba === 'semana') S.semanaRef = null; if (S.aba === 'mes') { S.mesRef = null; S.diaSel = null; } render(); scrollTo(0, 0); });

// ---------------- Marcar compromisso (toque rápido) ----------------
const ATALHOS = [
  { cat: 'culto', titulo: 'Culto', quem: 'ambos' },
  { cat: 'celula', titulo: 'Célula' },
  { cat: 'reuniao', titulo: 'Reunião' },
  { cat: 'aconselhamento', titulo: 'Aconselhamento' },
  { cat: 'visita', titulo: 'Visita' },
  { cat: 'ministracao', titulo: 'Ministração' },
  { cat: 'pessoal', titulo: '' },
  { cat: 'familia', titulo: '' },
];
const HORAS = ['07:00', '09:00', '10:00', '12:00', '14:00', '15:00', '17:00', '19:00', '19:30', '20:00'];
let salvando = false;

function abrirNovo(inicial = {}) {
  const hoje = agora().data;
  const n = nomes();
  // m = campos tocados à mão; a frase digitada não sobrescreve esses
  const m = {};
  let r = { title: '', date: inicial.date || hoje, time: null, end_time: null, who: S.eu, category: 'outro', location: '', recur: 'none', reminders: [], notes: '' };
  const lembretesPadrao = () => (r.time ? [...(LEMBRETE_PADRAO[r.category] || [30])] : []);
  r.reminders = lembretesPadrao();
  const dias = Array.from({ length: 8 }, (_, i) => addDays(hoje, i));
  const rotuloDia = (d) => (d === hoje ? 'Hoje' : d === addDays(hoje, 1) ? 'Amanhã' : `${DIAS_CURTO[weekday(d)].replace(/^./, (c) => c.toUpperCase())} ${parseYmd(d).d}`);

  abrirFolha(`
    <h2>Marcar na agenda</h2>
    <label class="campo" style="margin-top:12px"><span>O quê? Escreva ou toque no microfone do teclado para falar</span>
      <input id="n-texto" type="text" enterkeyhint="done" autocomplete="off" placeholder="Ex.: culto quinta 19h30"></label>
    <div class="campo"><span>Tipo</span><div class="opcoes" id="n-tipo">${ATALHOS.map((a) => `<button type="button" data-v="${a.cat}">${ic(a.cat)} ${CATEGORIAS[a.cat].nome}</button>`).join('')}</div></div>
    <div class="campo"><span>Dia</span><div class="rolar" id="n-dia">${dias.map((d) => `<button type="button" data-v="${d}">${rotuloDia(d)}</button>`).join('')}<label class="outro-dia">${ic('dia')} Outro<input type="date" id="n-data"></label></div></div>
    <div class="campo"><span>Horário</span><div class="rolar" id="n-hora"><button type="button" data-v="">Dia todo</button>${HORAS.map((h) => `<button type="button" data-v="${h}">${fmtHora(h)}</button>`).join('')}<label class="outro-dia">${ic('hora')} Outro<input type="time" id="n-time"></label></div></div>
    <div class="campo"><span>Quem vai</span><div class="seg" id="n-quem"><button type="button" data-v="a"><i class="ponto a"></i>${esc(n.a)}</button><button type="button" data-v="b"><i class="ponto b"></i>${esc(n.b)}</button><button type="button" data-v="ambos"><i class="ponto ambos"></i>Juntos</button></div></div>
    <div class="resumo-novo" id="n-resumo"></div>
    <div class="acoes fixas"><button class="btn" id="n-cancelar">Cancelar</button><button class="btn prim largo" id="n-salvar">Salvar</button><button class="btn" id="n-mais">Mais</button></div>
  `, (f) => {
    const texto = $('#n-texto', f);
    const desenhar = () => {
      f.querySelectorAll('#n-tipo button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === r.category));
      f.querySelectorAll('#n-dia button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === r.date));
      f.querySelectorAll('#n-hora button').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.v || null) === r.time));
      f.querySelectorAll('#n-quem button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === r.who));
      const fora = !dias.includes(r.date), foraH = r.time && !HORAS.includes(r.time);
      $('.outro-dia', f).classList.toggle('ativo', fora);
      $('#n-hora .outro-dia', f).classList.toggle('ativo', !!foraH);
      const cat = CATEGORIAS[r.category];
      const titulo = r.title || (r.category !== 'outro' ? cat.nome : '');
      const partes = [
        `${fmtData(r.date, hoje)}${r.time ? ' às ' + fmtHora(r.time) + (r.end_time ? ' até ' + fmtHora(r.end_time) : '') : ', dia todo'}`,
        esc(r.who === 'ambos' ? `${n.a} e ${n.b}` : n[r.who]),
        r.recur !== 'none' ? ic('repete', 'mini') + ' ' + RECUR_NOMES[r.recur] : '',
        r.location ? ic('local', 'mini') + ' ' + esc(r.location) : '',
        r.reminders.length ? ic('sino', 'mini') + ' ' + r.reminders.map(fmtAntes).join(' e ') : ic('semSino', 'mini') + ' sem lembrete',
      ].filter(Boolean);
      $('#n-resumo', f).innerHTML = titulo
        ? `<strong>${ic(r.category)} ${esc(titulo)}</strong><span>${partes.join(' · ')}</span>`
        : `<span>Escreva o que é, ou toque num tipo.</span>`;
      $('#n-salvar', f).disabled = !titulo;
      f.querySelectorAll('.rolar button[aria-pressed=true], .outro-dia.ativo').forEach((b) => b.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    };
    const aplicarTexto = () => {
      const t = texto.value;
      const p = interpretar(t, { hoje, eu: S.eu, nomes: n });
      r.title = p.title;
      if (p.category !== 'outro' && !m.category) r.category = p.category;
      if (p._dataExplicita && !m.date) r.date = p.date;
      if (p.time && !m.time) { r.time = p.time; r.end_time = p.end_time; }
      if ((p._quemExplicito || p.category === 'culto') && !m.who) r.who = p.who;
      r.recur = p.recur; r.location = p.location;
      r.reminders = /lembr|avis|alerta|sem (lembrete|aviso)/i.test(t) ? p.reminders : lembretesPadrao();
      desenhar();
    };
    texto.addEventListener('input', aplicarTexto);
    texto.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); texto.blur(); } });
    f.querySelectorAll('#n-tipo button').forEach((b) => b.onclick = () => {
      const a = ATALHOS.find((x) => x.cat === b.dataset.v);
      r.category = a.cat; m.category = true;
      if (a.quem && !m.who) r.who = a.quem;
      r.reminders = lembretesPadrao(); desenhar();
      if (!r.title && !a.titulo) texto.focus();
    });
    f.querySelectorAll('#n-dia button').forEach((b) => b.onclick = () => { r.date = b.dataset.v; m.date = true; desenhar(); });
    $('#n-data', f).onchange = (e) => { if (e.target.value) { r.date = e.target.value; m.date = true; desenhar(); } };
    f.querySelectorAll('#n-hora button').forEach((b) => b.onclick = () => { r.time = b.dataset.v || null; r.end_time = null; m.time = true; r.reminders = lembretesPadrao(); desenhar(); });
    $('#n-time', f).onchange = (e) => { if (e.target.value) { r.time = e.target.value; m.time = true; r.reminders = lembretesPadrao(); desenhar(); } };
    f.querySelectorAll('#n-quem button').forEach((b) => b.onclick = () => { r.who = b.dataset.v; m.who = true; desenhar(); });
    const final = () => ({ ...r, title: r.title || CATEGORIAS[r.category].nome });
    $('#n-cancelar', f).onclick = fecharFolha;
    $('#n-mais', f).onclick = () => { const d = final(); fecharFolha(); setTimeout(() => abrirFormulario(d, null), 270); };
    $('#n-salvar', f).onclick = async () => {
      if (salvando) return; salvando = true;
      try { const d = final(); fecharFolha(); await salvarNovo(d); } finally { salvando = false; }
    };
    if (inicial.texto) { texto.value = inicial.texto; aplicarTexto(); } else desenhar();
    if (!inicial.semFoco) setTimeout(() => texto.focus(), 320);
  });
}
$('#btn-marcar').addEventListener('click', () => abrirNovo());
$('#btn-marcar').innerHTML = `${ic('mais', 'marcar-ic')} Marcar na agenda`;
document.querySelectorAll('.abas button').forEach((b) => { const t = b.textContent.trim(); b.innerHTML = `${ic(b.dataset.aba)}${t}`; });

async function salvarNovo(r) {
  const ev = { title: r.title, date: r.date, time: r.time, end_time: r.end_time, who: r.who, category: r.category, location: r.location || null, notes: r.notes || null, recur: r.recur, reminders: r.reminders };
  try {
    const novo = await Dados.criar(ev);
    render();
    aviso(`Salvo · ${fmtData(novo.date, agora().data)}${novo.time ? ' às ' + fmtHora(novo.time) : ''}`, 'Desfazer', async () => { await Dados.excluir(novo.id); render(); aviso('Compromisso removido'); });
    if (navigator.vibrate) navigator.vibrate(15);
  } catch (err) { aviso('Não foi possível salvar: ' + err.message); }
}

// ---------------- Folha de detalhes e formulário ----------------
function abrirFolha(html, aoMontar) {
  const camada = $('#camada-folha');
  $('#aviso').classList.remove('ver');
  camada.innerHTML = `<div class="veu"></div><div class="folha" role="dialog" aria-modal="true">
    <div class="folha-topo"><div class="alca" aria-hidden="true"></div><button type="button" class="fechar" aria-label="Fechar">${ic('fechar')}</button></div>${html}</div>`;
  const veu = $('.veu', camada), folha = $('.folha', camada);
  requestAnimationFrame(() => { veu.classList.add('aberto'); folha.classList.add('aberta'); });
  veu.onclick = fecharFolha;
  $('.fechar', folha).onclick = fecharFolha;
  arrastarParaFechar(folha, veu);
  aoMontar?.(folha);
}

// Arrastar a janela para baixo fecha (como no iPhone). Só vale quando a janela está no topo
// e o gesto é vertical, para não atrapalhar a rolagem nem as fileiras de dias e horários.
function arrastarParaFechar(folha, veu) {
  let y0 = null, x0 = 0, dy = 0, trava = null, t0 = 0;
  const soltar = () => {
    if (trava === 'v') {
      const vel = dy / Math.max(1, Date.now() - t0);
      folha.style.transition = ''; veu.style.opacity = '';
      folha.style.transform = '';
      if (dy > 110 || (dy > 30 && vel > 0.5)) fecharFolha();
    }
    y0 = null; trava = null; dy = 0;
  };
  folha.addEventListener('touchstart', (e) => {
    if (folha.scrollTop > 0) { y0 = null; return; }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; trava = null; t0 = Date.now();
  }, { passive: true });
  folha.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const t = e.touches[0], ddy = t.clientY - y0, ddx = t.clientX - x0;
    if (!trava) {
      if (Math.abs(ddy) < 6 && Math.abs(ddx) < 6) return;
      trava = ddy > 0 && Math.abs(ddy) > Math.abs(ddx) && folha.scrollTop <= 0 ? 'v' : 'x';
      if (trava === 'v') { folha.style.transition = 'none'; document.activeElement?.blur?.(); }
    }
    if (trava !== 'v') return;
    e.preventDefault();
    dy = Math.max(0, ddy);
    folha.style.transform = `translateY(${dy}px)`;
    veu.style.opacity = String(1 - Math.min(dy / 500, 0.7));
  }, { passive: false });
  folha.addEventListener('touchend', soltar);
  folha.addEventListener('touchcancel', soltar);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharFolha(); });
function fecharFolha() {
  const camada = $('#camada-folha');
  const f = $('.folha', camada); if (!f) return;
  f.classList.remove('aberta'); $('.veu', camada).classList.remove('aberto');
  setTimeout(() => { camada.innerHTML = ''; }, 260);
}

function abrirDetalhe(ev, data) {
  const n = nomes(), cat = CATEGORIAS[ev.category] || CATEGORIAS.outro;
  const { data: hoje } = agora();
  const rem = remList(ev);
  const recorrente = ev.recur && ev.recur !== 'none';
  abrirFolha(`
    <h2>${ic(ev.category)} ${esc(ev.title)}</h2>
    <ul class="info">
      <li>${ic('dia')}<span>${fmtData(data, hoje)}${ev.time ? `, ${fmtHora(ev.time)}${ev.end_time ? ' às ' + fmtHora(ev.end_time) : ''}` : ' · dia todo'}</span></li>
      <li>${ic('pessoas', 'q-' + ev.who)}<span>${esc(nomeQuem(ev.who, n))}</span></li>
      ${ev.location ? `<li>${ic('local')}<span>${esc(ev.location)}</span></li>` : ''}
      <li>${ic('tipo')}<span>${cat.nome}</span></li>
      ${recorrente ? `<li>${ic('repete')}<span>${RECUR_NOMES[ev.recur]}</span></li>` : ''}
      <li>${rem.length ? ic('sino') : ic('semSino')}<span>${rem.length ? rem.map(fmtAntes).join(', ') : 'Sem lembrete'}</span></li>
      ${ev.notes ? `<li>${ic('nota')}<span style="white-space:pre-wrap">${esc(ev.notes)}</span></li>` : ''}
    </ul>
    <div class="acoes">
      <button class="btn prim largo" id="d-editar">Editar</button>
      <button class="btn" id="d-duplicar">Duplicar</button>
      <button class="btn perigo" id="d-excluir">Excluir</button>
    </div>
    <div id="d-confirma" class="oculto" style="margin-top:14px">
      <p style="margin:0 0 10px">${recorrente ? 'Excluir só este dia ou todos os da série?' : 'Excluir este compromisso?'}</p>
      <div class="acoes">${recorrente ? '<button class="btn perigo" id="d-ex-um">Só este dia</button><button class="btn perigo" id="d-ex-todos">Toda a série</button>' : '<button class="btn perigo" id="d-ex-todos">Excluir</button>'}<button class="btn" id="d-cancelar">Cancelar</button></div>
    </div>`, (f) => {
    $('#d-editar', f).onclick = () => { fecharFolha(); setTimeout(() => abrirFormulario({ ...ev, reminders: remList(ev) }, ev.id), 270); };
    $('#d-duplicar', f).onclick = () => { fecharFolha(); setTimeout(() => abrirFormulario({ ...ev, id: undefined, reminders: remList(ev), recur: 'none', date: data }, null), 270); };
    $('#d-excluir', f).onclick = () => $('#d-confirma', f).classList.remove('oculto');
    $('#d-cancelar', f).onclick = () => $('#d-confirma', f).classList.add('oculto');
    $('#d-ex-todos', f).onclick = async () => { try { await Dados.excluir(ev.id); fecharFolha(); render(); aviso('Compromisso excluído'); } catch (e) { aviso(e.message); } };
    $('#d-ex-um', f)?.addEventListener('click', async () => {
      const skips = [...new Set([...(ev.skips ? ev.skips.split(',') : []), data])].join(',');
      try { await Dados.atualizar(ev.id, { skips }); fecharFolha(); render(); aviso('Removido só deste dia'); } catch (e) { aviso(e.message); }
    });
  });
}

const OPC_LEMBRETE = [0, 15, 30, 60, 120, 1440];
function abrirFormulario(ev, id, doRapido = false) {
  const n = nomes();
  const f0 = { title: '', date: agora().data, time: '', end_time: '', who: S.eu, category: 'outro', location: '', recur: 'none', reminders: [60], notes: '', ...ev };
  let quem = f0.who, cat = f0.category, rems = new Set(remList(f0));
  abrirFolha(`
    <h2>${id ? 'Editar compromisso' : 'Novo compromisso'}</h2>
    <form id="f" style="margin-top:14px">
      <label class="campo"><span>O quê</span><input name="title" required value="${esc(f0.title)}" placeholder="Ex.: Culto de Ensino"></label>
      <div class="campo"><span>Quem</span><div class="seg" id="f-quem">
        <button type="button" data-v="a"><i class="ponto a"></i>${esc(n.a)}</button><button type="button" data-v="b"><i class="ponto b"></i>${esc(n.b)}</button><button type="button" data-v="ambos"><i class="ponto ambos"></i>Juntos</button></div></div>
      <div class="dupla"><label class="campo"><span>Dia</span><input type="date" name="date" required value="${esc(f0.date)}"></label>
        <label class="campo"><span>Repete</span><select name="recur">${Object.entries(RECUR_NOMES).map(([k, v]) => `<option value="${k}" ${f0.recur === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div class="dupla"><label class="campo"><span>Início</span><input type="time" name="time" value="${esc(f0.time || '')}"></label>
        <label class="campo"><span>Fim (opcional)</span><input type="time" name="end_time" value="${esc(f0.end_time || '')}"></label></div>
      <div class="campo"><span>Tipo</span><div class="opcoes" id="f-cat">${Object.entries(CATEGORIAS).map(([k, c]) => `<button type="button" data-v="${k}">${ic(k)} ${c.nome}</button>`).join('')}</div></div>
      <label class="campo"><span>Local</span><input name="location" value="${esc(f0.location || '')}" placeholder="Ex.: Templo sede"></label>
      <div class="campo"><span>Lembrar</span><div class="opcoes" id="f-rem">${OPC_LEMBRETE.map((m) => `<button type="button" data-v="${m}">${fmtAntes(m)}</button>`).join('')}</div></div>
      <label class="campo"><span>Anotações</span><textarea name="notes" placeholder="Texto bíblico, pauta, endereço…">${esc(f0.notes || '')}</textarea></label>
      <div class="acoes"><button class="btn prim largo" type="submit">${id ? 'Salvar alterações' : 'Salvar'}</button><button class="btn" type="button" id="f-cancelar">Cancelar</button></div>
    </form>`, (fl) => {
    const marcar = () => {
      fl.querySelectorAll('#f-quem button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === quem));
      fl.querySelectorAll('#f-cat button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === cat));
      fl.querySelectorAll('#f-rem button').forEach((b) => b.setAttribute('aria-pressed', rems.has(+b.dataset.v)));
    };
    marcar();
    fl.querySelectorAll('#f-quem button').forEach((b) => b.onclick = () => { quem = b.dataset.v; marcar(); });
    fl.querySelectorAll('#f-cat button').forEach((b) => b.onclick = () => { const antes = cat; cat = b.dataset.v; if (!id && [...rems].join() === (LEMBRETE_PADRAO[antes] || []).join()) rems = new Set(LEMBRETE_PADRAO[cat]); marcar(); });
    fl.querySelectorAll('#f-rem button').forEach((b) => b.onclick = () => { const v = +b.dataset.v; rems.has(v) ? rems.delete(v) : rems.add(v); marcar(); });
    $('#f-cancelar', fl).onclick = fecharFolha;
    $('#f', fl).onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const dados = { title: fd.get('title').trim(), date: fd.get('date'), time: fd.get('time') || null, end_time: fd.get('end_time') || null, who: quem, category: cat, location: fd.get('location').trim() || null, recur: fd.get('recur'), notes: fd.get('notes').trim() || null, reminders: [...rems].sort((a, b) => b - a) };
      if (!dados.title) return;
      try {
        if (id) { await Dados.atualizar(id, { ...dados, reminders: dados.reminders.join(',') }); fecharFolha(); render(); aviso('Alterações salvas'); }
        else { fecharFolha(); await salvarNovo(dados); }
      } catch (err) { aviso(err.message); }
    };
  });
}

// ---------------- Avisos e popups ----------------
let avisoTimer;
function aviso(texto, acao, fn) {
  const el = $('#aviso');
  el.innerHTML = `<span>${esc(texto)}</span>${acao ? `<button>${esc(acao)}</button>` : ''}`;
  if (acao) el.querySelector('button').onclick = () => { el.classList.remove('ver'); fn(); };
  el.classList.add('ver');
  clearTimeout(avisoTimer); avisoTimer = setTimeout(() => el.classList.remove('ver'), acao ? 6000 : 2800);
}

function mostrarPopup({ quando, titulo, texto, ev, data }) {
  const camada = $('#camada-popup');
  camada.innerHTML = `<div class="popup" role="alertdialog" aria-modal="true" aria-labelledby="pp-t"><div class="popup-card">
    <div class="pp-ic q-${ev ? ev.who : 'ambos'}">${ic(ev ? ev.category : 'sino', 'grande')}</div><div class="quando">${esc(quando)}</div><h2 id="pp-t">${esc(titulo)}</h2><p>${esc(texto)}</p>
    <div class="acoes"><button class="btn prim" id="pp-ok">Amém, entendi</button>${ev ? '<button class="btn" id="pp-adiar">Lembrar em 10 min</button>' : ''}</div></div></div>`;
  $('#pp-ok').onclick = () => { camada.innerHTML = ''; };
  $('#pp-adiar')?.addEventListener('click', () => { const ad = LS.get('adiados', []); ad.push({ id: ev.id, data, em: Date.now() + 10 * 60000 }); LS.set('adiados', ad); camada.innerHTML = ''; aviso('Vou lembrar de novo em 10 minutos'); });
  if (navigator.vibrate) navigator.vibrate([30, 60, 30]);
}
function popupDoEvento(ev, data, antes) {
  const msg = mensagemLembrete(ev, data, antes, S.eu, nomes());
  const [linha, frase] = msg.body.split('\n');
  const cat = CATEGORIAS[ev.category] || CATEGORIAS.outro;
  mostrarPopup({ quando: linha.replace(/^[^,]+, /, '').replace(/^./, (c) => c.toUpperCase()), titulo: ev.title, texto: frase, ev, data });
}
function mostrarPopupDePush(d) {
  const ja = LS.get('popups', {});
  const chave = `${d.evId}-${d.data}-${d.antes}`;
  if (ja[chave] || $('#camada-popup').innerHTML) return;
  const ev = S.eventos.find((e) => e.id === d.evId);
  if (ev) { ja[chave] = Date.now(); LS.set('popups', ja); popupDoEvento(ev, d.data, d.antes); }
}

// Lembretes enquanto o app está aberto (e no modo demonstração)
function verificarLembretesLocais() {
  if (!S.eu || $('#camada-popup').innerHTML) return;
  const ja = LS.get('popups', {});
  const now = Date.now();
  const { data: hoje } = agora();
  for (const { ev, data } of ocorrencias(S.eventos.filter((e) => participa(e, S.eu)), hoje, addDays(hoje, 2))) {
    if (!ev.time) continue;
    const ini = localParaMs(data, ev.time);
    for (const antes of remList(ev)) {
      const disparo = ini - antes * 60000;
      const chave = `${ev.id}-${data}-${antes}`;
      if (disparo <= now && now - disparo < 5 * 60000 && !ja[chave]) {
        ja[chave] = now; LS.set('popups', ja);
        popupDoEvento(ev, data, antes);
        if (S.modo === 'demo' && 'Notification' in window && Notification.permission === 'granted') {
          const m = mensagemLembrete(ev, data, antes, S.eu, nomes()); try { new Notification(m.title, { body: m.body, tag: m.tag }); } catch {}
        }
        return;
      }
    }
  }
  const ad = LS.get('adiados', []);
  const vencido = ad.find((a) => a.em <= now);
  if (vencido) {
    LS.set('adiados', ad.filter((a) => a !== vencido));
    const ev = S.eventos.find((e) => e.id === vencido.id);
    if (ev) popupDoEvento(ev, vencido.data, Math.max(0, Math.round((localParaMs(vencido.data, ev.time) - now) / 60000)));
  }
  // limpa marcas antigas
  for (const k of Object.keys(ja)) if (now - ja[k] > 3 * 86400000) delete ja[k];
  LS.set('popups', ja);
}

// ---------------- Notificações push ----------------
async function ativarNotificacoes() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return aviso('Este navegador não aceita notificações. No iPhone, instale o app na tela de início.');
    if (!S.vapid) return aviso('O servidor ainda não tem as chaves de notificação configuradas.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { render(); return aviso('Permissão negada'); }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uParaBytes(S.vapid) });
    await chamar('POST', '/subscribe', { subscription: sub.toJSON() });
    await chamar('POST', '/test-push');
    render(); aviso('Notificações ativadas. Enviamos um teste.');
  } catch (e) { aviso('Não foi possível ativar: ' + e.message); }
}
function b64uParaBytes(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); }

iniciar();
