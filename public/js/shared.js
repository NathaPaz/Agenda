// Código compartilhado entre o app (navegador) e o servidor (Cloudflare Worker).
// Categorias, recorrência, interpretação de texto rápido e mensagens de lembrete.

export const TZ_OFFSET_MIN = -180; // America/Sao_Paulo (sem horário de verão desde 2019)

export const CATEGORIAS = {
  culto:          { nome: 'Culto',          emoji: '⛪', palavras: ['culto', 'celebracao', 'santa ceia', 'ceia', 'batismo', 'consagracao', 'vigilia', 'ebd', 'escola biblica', 'oracao', 'intercessao', 'jejum', 'apresentacao de crianca'] },
  celula:         { nome: 'Célula',         emoji: '🏡', palavras: ['celula', 'celulas', 'pequeno grupo', 'gc '] },
  reuniao:        { nome: 'Reunião',        emoji: '👥', palavras: ['reuniao', 'lideranca', 'lideres', 'obreiros', 'diaconato', 'diaconos', 'presbiterio', 'conselho', 'planejamento', 'equipe'] },
  aconselhamento: { nome: 'Aconselhamento', emoji: '🤝', palavras: ['aconselhamento', 'aconselhar', 'atendimento', 'gabinete', 'discipulado', 'mentoria', 'conversa com', 'conversar com', 'noivos', 'casal '] },
  visita:         { nome: 'Visita',         emoji: '🚗', palavras: ['visita', 'visitar', 'hospital', 'enfermo', 'funeral', 'velorio'] },
  ministracao:    { nome: 'Ministração',    emoji: '🎤', palavras: ['ministrar', 'ministracao', 'pregar', 'pregacao', 'conferencia', 'congresso', 'retiro', 'acampamento', 'ensaio', 'louvor', 'casamento', 'seminario', 'congresso', 'convite'] },
  pessoal:        { nome: 'Pessoal',        emoji: '🌿', palavras: ['medico', 'dentista', 'consulta', 'exame', 'academia', 'banco', 'mercado', 'cabelo', 'barbeiro', 'salao', 'oficina', 'carro', 'pagar', 'trabalho', 'apisul', 'cartorio'] },
  familia:        { nome: 'Família',        emoji: '❤️', palavras: ['aniversario', 'familia', 'filho', 'filha', 'filhos', 'escola', 'jantar', 'almoco', 'encontro', 'passeio', 'ferias', 'viagem', 'mae', 'pai', 'sogra', 'sogro', 'date'] },
  outro:          { nome: 'Outro',          emoji: '📌', palavras: [] },
};

// Lembrete padrão (minutos antes) por categoria
export const LEMBRETE_PADRAO = {
  culto: [120, 30], celula: [60], reuniao: [60], aconselhamento: [30], visita: [60],
  ministracao: [1440, 120], pessoal: [60], familia: [1440, 60], outro: [30],
};

export const FRASES = {
  culto: ['Que o Senhor use vocês hoje.', 'Bom culto! 🙌', 'Casa cheia, coração cheio.'],
  celula: ['Boa célula!', 'Que seja um tempo de comunhão.'],
  reuniao: ['Boa reunião.', 'Sabedoria nas decisões.'],
  aconselhamento: ['Ouvidos atentos e coração aberto.', 'Deus dá a palavra certa.'],
  visita: ['Leve paz por onde passar.', 'Boa visita.'],
  ministracao: ['Deus vai falar através de vocês.', 'Boa ministração! 🔥'],
  pessoal: ['Não esqueça 😉', 'Cuide-se também.'],
  familia: ['Família em primeiro lugar ❤️', 'Aproveitem!'],
  outro: ['Não esqueça 😉'],
};

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DIAS_CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export { DIAS, DIAS_CURTO, MESES, MESES_CURTO };

export const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---------- Datas (sempre strings 'AAAA-MM-DD' e 'HH:MM', hora local de Brasília) ----------
const pad = (n) => String(n).padStart(2, '0');
export function ymd(y, m, d) { return `${y}-${pad(m)}-${pad(d)}`; }
export function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; }
export function dayNum(s) { const { y, m, d } = parseYmd(s); return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
export function fromDayNum(n) { const dt = new Date(n * 86400000); return ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()); }
export function addDays(s, k) { return fromDayNum(dayNum(s) + k); }
export function weekday(s) { return ((dayNum(s) + 4) % 7 + 7) % 7; } // 1970-01-01 foi quinta
export function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
export function toMin(hhmm) { if (!hhmm) return null; const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; }
export function fromMin(t) { t = ((t % 1440) + 1440) % 1440; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; }

// "Agora" em Brasília, independente do fuso do aparelho/servidor
export function agoraLocal(nowMs = Date.now()) {
  const dt = new Date(nowMs + TZ_OFFSET_MIN * 60000);
  return { data: ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()), min: dt.getUTCHours() * 60 + dt.getUTCMinutes(), ms: nowMs };
}
// Data+hora local -> timestamp absoluto (ms)
export function localParaMs(data, hhmm) { const { y, m, d } = parseYmd(data); const mins = toMin(hhmm) || 0; return Date.UTC(y, m - 1, d) + (mins - TZ_OFFSET_MIN) * 60000; }

// ---------- Recorrência ----------
// recur: 'none' | 'weekly' | 'biweekly' | 'monthly' | 'yearly'
export function ocorreEm(ev, data) {
  if (data < ev.date) return false;
  if (ev.until && data > ev.until) return false;
  if (ev.skips && ev.skips.split(',').includes(data)) return false;
  const r = ev.recur || 'none';
  if (r === 'none') return data === ev.date;
  const diff = dayNum(data) - dayNum(ev.date);
  if (r === 'weekly') return diff % 7 === 0;
  if (r === 'biweekly') return diff % 14 === 0;
  const a = parseYmd(ev.date), b = parseYmd(data);
  if (r === 'monthly') return a.d === b.d || (a.d > daysInMonth(b.y, b.m) && b.d === daysInMonth(b.y, b.m));
  if (r === 'yearly') return a.m === b.m && (a.d === b.d || (a.m === 2 && a.d === 29 && b.d === 28 && daysInMonth(b.y, 2) === 28));
  return false;
}

// Ocorrências entre duas datas (inclusive), ordenadas por data/hora
export function ocorrencias(eventos, de, ate) {
  const out = [];
  for (let n = dayNum(de); n <= dayNum(ate); n++) {
    const data = fromDayNum(n);
    for (const ev of eventos) if (ocorreEm(ev, data)) out.push({ ev, data });
  }
  out.sort((x, y) => (x.data < y.data ? -1 : x.data > y.data ? 1 : (toMin(x.ev.time) ?? -1) - (toMin(y.ev.time) ?? -1)));
  return out;
}

export function participa(ev, pessoa) { return ev.who === 'ambos' || ev.who === pessoa; }

// ---------- Formatação ----------
export function fmtData(data, hoje) {
  if (hoje) {
    const d = dayNum(data) - dayNum(hoje);
    if (d === 0) return 'Hoje';
    if (d === 1) return 'Amanhã';
    if (d === -1) return 'Ontem';
  }
  const { m, d } = parseYmd(data);
  return `${DIAS_CURTO[weekday(data)]}, ${d} ${MESES_CURTO[m - 1]}`;
}
export function fmtHora(hhmm) { if (!hhmm) return ''; const [h, m] = hhmm.split(':'); return m === '00' ? `${+h}h` : `${+h}h${m}`; }
export function fmtAntes(min) {
  if (min === 0) return 'na hora';
  if (min % 1440 === 0) return min === 1440 ? '1 dia antes' : `${min / 1440} dias antes`;
  if (min % 60 === 0) return min === 60 ? '1h antes' : `${min / 60}h antes`;
  return `${min} min antes`;
}
export function fmtFalta(min) {
  if (min <= 0) return 'agora';
  if (min < 60) return `em ${min} min`;
  if (min < 1440) { const h = Math.floor(min / 60), r = min % 60; return r ? `em ${h}h${pad(r)}` : `em ${h === 1 ? '1 hora' : h + ' horas'}`; }
  const d = Math.round(min / 1440); return d === 1 ? 'amanhã' : `em ${d} dias`;
}
export const RECUR_NOMES = { none: 'Não repete', weekly: 'Toda semana', biweekly: 'A cada 15 dias', monthly: 'Todo mês', yearly: 'Todo ano' };

export function nomeQuem(who, nomes) {
  if (who === 'ambos') return `${nomes.a} e ${nomes.b}`;
  return nomes[who] || '';
}

// ---------- Mensagem de lembrete personalizada ----------
export function mensagemLembrete(ev, data, antesMin, pessoa, nomes) {
  const cat = CATEGORIAS[ev.category] || CATEGORIAS.outro;
  const frases = FRASES[ev.category] || FRASES.outro;
  const frase = frases[(dayNum(data) + (ev.title || '').length) % frases.length];
  const quando = antesMin === 0 ? 'Começando agora' : antesMin >= 1440 ? (antesMin === 1440 ? 'Amanhã' : `Em ${antesMin / 1440} dias`) + ` às ${fmtHora(ev.time)}` : fmtFalta(antesMin).replace(/^em/, 'Em') + ` · ${fmtHora(ev.time)}`;
  const saud = ev.who === 'ambos' ? `${nomes.a} e ${nomes.b}` : (nomes[pessoa] || '');
  const partes = [`${saud ? saud + ', ' : ''}${quando.charAt(0).toLowerCase() + quando.slice(1)}`];
  if (ev.location) partes.push(`📍 ${ev.location}`);
  return {
    title: `${cat.emoji} ${ev.title}`,
    body: `${partes.join(' · ')}\n${frase}`,
    tag: `${ev.id}-${data}`,
  };
}

// ---------- Interpretação do registro rápido ----------
// Ex.: "culto quinta 19h30 juntos toda semana lembrar 2h antes @ templo sede"
export function interpretar(texto, { hoje, eu, nomes }) {
  const res = { title: '', date: hoje, time: null, end_time: null, who: eu, category: 'outro', location: '', recur: 'none', reminders: null, notes: '', _dataExplicita: false, _quemExplicito: false };
  if (!texto || !texto.trim()) return res;
  let t = ' ' + texto.normalize('NFC').trim() + ' ';
  // Trabalhamos numa cópia sem acento com o MESMO comprimento, para recortar trechos do original.
  const norm = () => semAcento(t);
  const cortar = (ini, fim) => { t = t.slice(0, ini) + ' ' + t.slice(fim); };
  const achar = (re) => { const m = re.exec(norm()); return m; };

  // Local: "@ templo" ou "local: templo" (vai até o fim ou até outra palavra-chave)
  let m = achar(/\s(?:@|local:?)\s*([^@]+?)(?=\s(?:lembrar|lembrete|avisar|aviso|toda|todo|todas|todos|hoje|amanha|juntos)\b|\s*$)/);
  if (m) { res.location = t.substr(m.index + m[0].indexOf(m[1]), m[1].length).trim(); cortar(m.index, m.index + m[0].length); }

  // Lembretes: "lembrar 1h antes", "avisar 30 min e 1 dia antes", "sem lembrete"
  m = achar(/\ssem (?:lembrete|aviso)\b/);
  if (m) { res.reminders = []; cortar(m.index, m.index + m[0].length); }
  m = achar(/\s(?:lembrar|lembrete|lembra|avisar|aviso|avisa|alerta)(?:\s+(?:de|com|me))?((?:\s*(?:,|e)?\s*\d+\s*(?:min|minutos?|m|h|hr|horas?|d|dias?))+)(?:\s+antes)?\b/);
  if (m) {
    const lst = [];
    for (const x of m[1].matchAll(/(\d+)\s*(min|minutos?|m|h|hr|horas?|d|dias?)/g)) {
      const n = +x[1], u = x[2][0];
      lst.push(u === 'd' ? n * 1440 : u === 'h' ? n * 60 : n);
    }
    res.reminders = [...new Set(lst)].sort((a, b) => b - a);
    cortar(m.index, m.index + m[0].length);
  } else if ((m = achar(/\s(?:lembrar|avisar)\s+na hora\b/))) { res.reminders = [0]; cortar(m.index, m.index + m[0].length); }

  // Recorrência
  const diasRe = '(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:s)?(?:-feiras?)?';
  m = achar(new RegExp('\\s(?:toda|todo|todas as|todos os|todas|todos)\\s+(?:as\\s+|os\\s+)?' + diasRe + '\\b'));
  if (m) {
    res.recur = 'weekly';
    const alvo = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'].indexOf(m[1]);
    res.date = proximoDia(hoje, alvo, true); res._dataExplicita = true;
    cortar(m.index, m.index + m[0].length);
  }
  if ((m = achar(/\s(?:a cada (?:15|quinze) dias|quinzenal(?:mente)?)\b/))) { res.recur = 'biweekly'; cortar(m.index, m.index + m[0].length); }
  if ((m = achar(/\s(?:toda semana|todas as semanas|semanal(?:mente)?)\b/))) { res.recur = 'weekly'; cortar(m.index, m.index + m[0].length); }
  if ((m = achar(/\s(?:todo mes|todos os meses|mensal(?:mente)?)\b/))) { res.recur = 'monthly'; cortar(m.index, m.index + m[0].length); }
  if ((m = achar(/\s(?:todo ano|todos os anos|anual(?:mente)?)\b/))) { res.recur = 'yearly'; cortar(m.index, m.index + m[0].length); }

  // Datas
  if (!res._dataExplicita) {
    if ((m = achar(/\s(?:depois de amanha)\b/))) { res.date = addDays(hoje, 2); res._dataExplicita = true; cortar(m.index, m.index + m[0].length); }
    else if ((m = achar(/\s(?:amanha)\b/))) { res.date = addDays(hoje, 1); res._dataExplicita = true; cortar(m.index, m.index + m[0].length); }
    else if ((m = achar(/\s(?:hoje)\b/))) { res.date = hoje; res._dataExplicita = true; cortar(m.index, m.index + m[0].length); }
  }
  if (!res._dataExplicita && (m = achar(/\s(?:dia\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    const d = +m[1], mo = +m[2]; let y = m[3] ? +m[3] : null; if (y && y < 100) y += 2000;
    const r = resolverDiaMes(hoje, d, mo, y); if (r) { res.date = r; res._dataExplicita = true; cortar(m.index, m.index + m[0].length); }
  }
  if (!res._dataExplicita && (m = achar(/\s(?:dia\s+)?(\d{1,2})\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de\s+(\d{4}))?\b/))) {
    const mo = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'].indexOf(m[2]) + 1;
    const r = resolverDiaMes(hoje, +m[1], mo, m[3] ? +m[3] : null); if (r) { res.date = r; res._dataExplicita = true; cortar(m.index, m.index + m[0].length); }
  }
  if (!res._dataExplicita && (m = achar(new RegExp('\\s(?:(?:na|no)\\s+)?(?:(proxima|proximo)\\s+)?(' + 'domingo|segunda|terca|quarta|quinta|sexta|sabado|sab|dom' + ')(?:-feira)?(\\s+que vem)?\\b')))) {
    let nome = m[2]; if (nome === 'sab') nome = 'sabado'; if (nome === 'dom') nome = 'domingo';
    const alvo = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'].indexOf(nome);
    const dt = proximoDia(hoje, alvo, !(m[1] || m[3]));
    res.date = dt; res._dataExplicita = true; cortar(m.index, m.index + m[0].length);
  }
  if (!res._dataExplicita && (m = achar(/\s(?:no\s+)?dia\s+(\d{1,2})\b(?!\s*(?:h|:|\/))/))) {
    const r = resolverDia(hoje, +m[1]); if (r) { res.date = r; res._dataExplicita = true; cortar(m.index, m.index + m[0].length); }
  }

  // Horários: "19h30 às 21h", "19:30-21:00", "às 7 da noite", "meio-dia"
  const horaRe = '(\\d{1,2})(?:\\s*(?:h|:|hs|hrs)\\s*(\\d{2})?|(?=\\s*(?:da|de)\\s+(?:manha|tarde|noite)))\\s*(?:(?:da|de)\\s+(manha|tarde|noite))?';
  m = achar(new RegExp('\\s(?:as\\s+|a\\s+partir\\s+das\\s+|das\\s+)?' + horaRe + '\\s*(?:-|ate|as|a)\\s*' + horaRe + '(?=\\s|$)'));
  if (m) {
    const a = montarHora(m[1], m[2], m[3]), b = montarHora(m[4], m[5], m[6] || m[3]);
    if (a && b) { res.time = a; res.end_time = toMin(b) > toMin(a) ? b : fromMin(toMin(b) + 720) > a && toMin(b) + 720 < 1440 ? fromMin(toMin(b) + 720) : b; cortar(m.index, m.index + m[0].length); }
  }
  if (!res.time && (m = achar(new RegExp('\\s(?:as\\s+|a\\s+partir\\s+das\\s+|para\\s+as\\s+|pras\\s+)?' + horaRe + '(?=\\s|$)')))) {
    const a = montarHora(m[1], m[2], m[3]); if (a) { res.time = a; cortar(m.index, m.index + m[0].length); }
  }
  if (!res.time && (m = achar(/\s(?:ao\s+|as\s+|a\s+)?meio[\s-]dia\b/))) { res.time = '12:00'; cortar(m.index, m.index + m[0].length); }
  if (!res.time && (m = achar(/\s(?:as\s+)(\d{1,2})(?=\s|$)/))) { const h = +m[1]; if (h <= 23) { res.time = fromMin((h < 7 ? h + 12 : h) * 60); cortar(m.index, m.index + m[0].length); } }

  // Quem
  const nA = semAcento(nomes.a || ''), nB = semAcento(nomes.b || '');
  if ((m = achar(/\s(?:juntos|nos dois|ambos|a gente)\b/))) { res.who = 'ambos'; res._quemExplicito = true; cortar(m.index, m.index + m[0].length); }
  else if (nA && nB && (m = achar(new RegExp(`\\s(?:eu\\s+e\\s+(?:${escapeRe(nA)}|${escapeRe(nB)})|${escapeRe(nA)}\\s+e\\s+${escapeRe(nB)}|${escapeRe(nB)}\\s+e\\s+${escapeRe(nA)})\\b`)))) { res.who = 'ambos'; res._quemExplicito = true; cortar(m.index, m.index + m[0].length); }
  else if (nA && nB && (m = achar(new RegExp(`\\s(?:com|e)\\s+(?:a\\s+|o\\s+)?(?:pr\\.?\\s+|pra\\.?\\s+|pastora?\\s+)?${escapeRe(eu === 'a' ? nB : nA)}\\b`)))) { res.who = 'ambos'; res._quemExplicito = true; cortar(m.index, m.index + m[0].length); }
  else if ((m = achar(/\s(?:pra|para)\s+mim\b/))) { res.who = eu; res._quemExplicito = true; cortar(m.index, m.index + m[0].length); }
  else if ((m = achar(/\s(?:pra|para)\s+(?:ela|ele)\b/))) { res.who = eu === 'a' ? 'b' : 'a'; res._quemExplicito = true; cortar(m.index, m.index + m[0].length); }
  else if (nA && (m = achar(new RegExp(`\\s(?:pra |para |\\+)?(?:pr\\.?\\s+|pra\\.?\\s+|pastora?\\s+)?${escapeRe(nA)}\\b`)))) { res.who = 'a'; res._quemExplicito = true; cortar(m.index, m.index + m[0].length); }
  else if (nB && (m = achar(new RegExp(`\\s(?:pra |para |\\+)?(?:pr\\.?\\s+|pra\\.?\\s+|pastora?\\s+)?${escapeRe(nB)}\\b`)))) { res.who = 'b'; res._quemExplicito = true; cortar(m.index, m.index + m[0].length); }

  // Título: o que sobrou, sem conectivos soltos nas pontas
  let titulo = t.replace(/\s+/g, ' ').trim();
  const conect = /^(?:e|de|do|da|no|na|em|as|às|a|à|o|para|pra|com|dia|,|-|;|\.)\s+|\s+(?:e|de|do|da|no|na|em|as|às|a|à|o|para|pra|com|dia|,|-|;)$/i;
  for (let i = 0; i < 6; i++) titulo = titulo.replace(conect, '').replace(/[\s,;.\-]+$/, '').trim();
  res.title = titulo ? titulo.charAt(0).toUpperCase() + titulo.slice(1) : '';

  // Categoria pelas palavras do texto original
  res.category = categorizar(texto);
  if (!res._quemExplicito && res.category === 'culto') res.who = 'ambos';
  if (res.reminders === null) res.reminders = res.time ? [...LEMBRETE_PADRAO[res.category]] : [];
  return res;
}

export function categorizar(texto) {
  const n = ' ' + semAcento(texto) + ' ';
  for (const [k, c] of Object.entries(CATEGORIAS)) for (const p of c.palavras) if (new RegExp('[^a-z]' + escapeRe(p.trim()) + '(?:s)?[^a-z]').test(n)) return k;
  return 'outro';
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function proximoDia(hoje, alvo, incluiHoje) { const w = weekday(hoje); let d = (alvo - w + 7) % 7; if (d === 0 && !incluiHoje) d = 7; return addDays(hoje, d); }
function resolverDiaMes(hoje, d, mo, y) {
  if (mo < 1 || mo > 12 || d < 1) return null;
  const h = parseYmd(hoje); let ano = y || h.y;
  if (d > daysInMonth(ano, mo)) return null;
  let r = ymd(ano, mo, d); if (!y && r < hoje) r = ymd(ano + 1, mo, d); return r;
}
function resolverDia(hoje, d) {
  const h = parseYmd(hoje); let y = h.y, mo = h.m;
  if (d < h.d) { mo++; if (mo > 12) { mo = 1; y++; } }
  for (let i = 0; i < 3; i++) { if (d <= daysInMonth(y, mo)) return ymd(y, mo, d); mo++; if (mo > 12) { mo = 1; y++; } }
  return null;
}
function montarHora(h, mi, periodo) {
  let hh = +h, mm = mi ? +mi : 0; if (hh > 23 || mm > 59) return null;
  if (periodo === 'tarde' || periodo === 'noite') { if (hh < 12) hh += 12; }
  else if (periodo === 'manha') { if (hh === 12) hh = 0; }
  return fromMin(hh * 60 + mm);
}
