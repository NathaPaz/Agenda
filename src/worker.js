import { sendPush } from './push.js';
import { agoraLocal, ocorrencias, addDays, localParaMs, mensagemLembrete, participa, toMin, fmtHora, CATEGORIAS, fmtData } from '../public/js/shared.js';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const CAMPOS = ['title', 'date', 'time', 'end_time', 'who', 'category', 'location', 'notes', 'recur', 'until', 'skips', 'reminders'];

// ---------- Configuração automática (tabelas, chaves de notificação, código de acesso) ----------
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, title TEXT NOT NULL, date TEXT NOT NULL, time TEXT, end_time TEXT, who TEXT NOT NULL DEFAULT 'ambos', category TEXT NOT NULL DEFAULT 'outro', location TEXT, notes TEXT, recur TEXT NOT NULL DEFAULT 'none', until TEXT, skips TEXT, reminders TEXT, created_by TEXT, updated_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_events_date ON events(date)`,
  `CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, person TEXT NOT NULL, created_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS sent (event_id TEXT NOT NULL, occ_date TEXT NOT NULL, kind TEXT NOT NULL, sent_at INTEGER, PRIMARY KEY (event_id, occ_date, kind))`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `INSERT OR IGNORE INTO settings (key, value) VALUES ('nome_a', 'Nathan'), ('nome_b', 'Lorrana'), ('resumo_hora', '07:00'), ('resumo_noite', '21:30'), ('avisar_novo', '1')`,
];
const PRIVADOS = ['app_pin', 'vapid_pub', 'vapid_priv'];
let preparado = null;

async function gerarChavesVapid() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  const jwk = await crypto.subtle.exportKey('jwk', k.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey));
  let b = ''; for (const x of raw) b += String.fromCharCode(x);
  return { pub: btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), priv: jwk.d };
}
async function lerSettings(env) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  return Object.fromEntries(results.map((r) => [r.key, r.value]));
}
// Roda uma vez por instância: cria o que faltar e devolve as chaves e o código
async function preparar(env) {
  if (!preparado) preparado = (async () => {
    await env.DB.batch(SCHEMA.map((q) => env.DB.prepare(q)));
    let s = await lerSettings(env);
    if (!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) && !(s.vapid_pub && s.vapid_priv)) {
      const c = await gerarChavesVapid();
      await env.DB.batch([
        env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('vapid_pub', ?)").bind(c.pub),
        env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('vapid_priv', ?)").bind(c.priv),
      ]);
      s = await lerSettings(env);
    }
  })().catch((e) => { preparado = null; throw e; });
  await preparado;
  const s = await lerSettings(env);
  return {
    pin: env.APP_PIN || s.app_pin || null,
    vapid: env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY
      ? { pub: env.VAPID_PUBLIC_KEY, priv: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT }
      : { pub: s.vapid_pub, priv: s.vapid_priv, subject: env.VAPID_SUBJECT },
  };
}
const publicos = (s) => Object.fromEntries(Object.entries(s).filter(([k]) => !PRIVADOS.includes(k)));

async function lerNomes(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
  const s = Object.fromEntries(results.map((r) => [r.key, r.value]));
  return { settings: s, nomes: { a: s.nome_a || 'Nathan', b: s.nome_b || 'Lorrana' } };
}
async function listarEventos(env) {
  const { results } = await env.DB.prepare('SELECT * FROM events ORDER BY date, time').all();
  return results;
}
function limpar(b) {
  const ev = {};
  for (const k of CAMPOS) if (k in b) ev[k] = b[k] === '' ? null : b[k];
  if (ev.reminders !== undefined && typeof ev.reminders !== 'string') ev.reminders = (ev.reminders || []).join(',');
  if (ev.title !== undefined) ev.title = String(ev.title).slice(0, 140);
  return ev;
}

async function enviarPara(env, pessoas, data) {
  const marks = pessoas.map(() => '?').join(',');
  const { results } = await env.DB.prepare(`SELECT * FROM subs WHERE person IN (${marks})`).bind(...pessoas).all();
  let ok = 0;
  for (const sub of results) {
    try {
      const st = await sendPush(sub, data, (await preparar(env)).vapid);
      if (st === 404 || st === 410) await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?').bind(sub.endpoint).run();
      else if (st < 300) ok++;
    } catch (e) { console.log('push falhou', e.message); }
  }
  return ok;
}

// Avisa o cônjuge quando um compromisso é marcado para ele/os dois
async function avisarConjuge(env, ev, autor, acao) {
  const outro = autor === 'a' ? 'b' : 'a';
  if (!participa(ev, outro)) return;
  const { nomes, settings } = await lerNomes(env);
  if (settings.avisar_novo === '0') return;
  const cat = CATEGORIAS[ev.category] || CATEGORIAS.outro;
  const hoje = agoraLocal().data;
  await enviarPara(env, [outro], {
    title: `${cat.emoji} ${nomes[autor]} ${acao} um compromisso`,
    body: `${ev.title} — ${fmtData(ev.date, hoje)}${ev.time ? ' às ' + fmtHora(ev.time) : ''}${ev.who === 'ambos' ? ' (vocês dois)' : ''}`,
    tag: `novo-${ev.id}`, url: `/?ev=${ev.id}&d=${ev.date}`,
  });
}

async function api(req, env, ctx, url) {
  const path = url.pathname.replace(/^\/api/, '');
  const cfg = await preparar(env);
  if (path === '/health') return json({ ok: true, temCodigo: !!cfg.pin });
  // Primeiro acesso: quem abrir primeiro cria o código da família
  if (path === '/setup' && req.method === 'POST') {
    if (cfg.pin) return json({ erro: 'O código de acesso já foi criado' }, 409);
    const { pin } = await req.json().catch(() => ({}));
    if (!pin || String(pin).trim().length < 4) return json({ erro: 'Use pelo menos 4 caracteres' }, 400);
    await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('app_pin', ?)").bind(String(pin).trim()).run();
    return json({ ok: true });
  }
  if (!cfg.pin || req.headers.get('X-Agenda-Pin') !== cfg.pin) return json({ erro: 'Código de acesso incorreto' }, 401);
  const autor = req.headers.get('X-Agenda-Pessoa') === 'b' ? 'b' : 'a';
  const body = ['POST', 'PUT'].includes(req.method) ? await req.json().catch(() => ({})) : null;

  if (path === '/bootstrap' && req.method === 'GET') {
    const { settings } = await lerNomes(env);
    return json({ settings: publicos(settings), events: await listarEventos(env), vapidPublicKey: cfg.vapid.pub || null, agora: Date.now() });
  }
  if (path === '/events' && req.method === 'POST') {
    const ev = limpar(body);
    if (!ev.title || !ev.date) return json({ erro: 'Título e data são obrigatórios' }, 400);
    ev.id = crypto.randomUUID().slice(0, 12);
    ev.created_by = autor;
    ev.updated_at = Date.now();
    const cols = Object.keys(ev);
    await env.DB.prepare(`INSERT INTO events (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).bind(...cols.map((c) => ev[c] ?? null)).run();
    ctx.waitUntil(avisarConjuge(env, ev, autor, 'marcou'));
    return json(ev, 201);
  }
  const mEv = path.match(/^\/events\/([\w-]+)$/);
  if (mEv && req.method === 'PUT') {
    const ev = limpar(body);
    ev.updated_at = Date.now();
    const cols = Object.keys(ev);
    await env.DB.prepare(`UPDATE events SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(...cols.map((c) => ev[c] ?? null), mEv[1]).run();
    // Mudou o horário: libera os lembretes para disparar de novo
    if ('date' in ev || 'time' in ev || 'reminders' in ev) await env.DB.prepare('DELETE FROM sent WHERE event_id = ?').bind(mEv[1]).run();
    const novo = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(mEv[1]).first();
    return json(novo);
  }
  if (mEv && req.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM events WHERE id = ?').bind(mEv[1]).run();
    await env.DB.prepare('DELETE FROM sent WHERE event_id = ?').bind(mEv[1]).run();
    return json({ ok: true });
  }
  if (path === '/settings' && req.method === 'PUT') {
    const permitidos = ['nome_a', 'nome_b', 'resumo_hora', 'avisar_novo', 'resumo_noite'];
    for (const [k, v] of Object.entries(body || {})) if (permitidos.includes(k)) await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, String(v).slice(0, 40)).run();
    return json(publicos((await lerNomes(env)).settings));
  }
  if (path === '/subscribe' && req.method === 'POST') {
    const s = body.subscription;
    if (!s?.endpoint || !s.keys?.p256dh || !s.keys?.auth) return json({ erro: 'Inscrição inválida' }, 400);
    await env.DB.prepare('INSERT INTO subs (endpoint, p256dh, auth, person, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET person = excluded.person, p256dh = excluded.p256dh, auth = excluded.auth').bind(s.endpoint, s.keys.p256dh, s.keys.auth, autor, Date.now()).run();
    return json({ ok: true });
  }
  if (path === '/unsubscribe' && req.method === 'POST') {
    await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?').bind(body.endpoint || '').run();
    return json({ ok: true });
  }
  if (path === '/test-push' && req.method === 'POST') {
    const { nomes } = await lerNomes(env);
    const n = await enviarPara(env, [autor], { title: '🔔 Notificações ativadas', body: `Tudo certo, ${nomes[autor]}! Seus lembretes vão chegar aqui.`, tag: 'teste', url: '/' });
    return json({ enviados: n });
  }
  return json({ erro: 'Não encontrado' }, 404);
}

// ---------- Lembretes (roda a cada minuto) ----------
async function marcarEnvio(env, chave, data, tipo) {
  const r = await env.DB.prepare('INSERT OR IGNORE INTO sent (event_id, occ_date, kind, sent_at) VALUES (?, ?, ?, ?)').bind(chave, data, tipo, Date.now()).run();
  return r.meta.changes > 0; // false = já enviado
}

export async function processarLembretes(env, nowMs = Date.now()) {
  await preparar(env);
  const agora = agoraLocal(nowMs);
  const eventos = (await listarEventos(env)).map((e) => ({ ...e, _rem: (e.reminders || '').split(',').filter((x) => x !== '').map(Number) }));
  const { nomes, settings } = await lerNomes(env);
  const JANELA = 15 * 60000; // tolera atraso do agendador
  const enviados = [];

  // Lembretes antes do compromisso (até 7 dias de antecedência)
  for (const { ev, data } of ocorrencias(eventos, agora.data, addDays(agora.data, 8))) {
    if (!ev.time) continue;
    const inicio = localParaMs(data, ev.time);
    for (const antes of ev._rem) {
      const disparo = inicio - antes * 60000;
      if (disparo > nowMs || nowMs - disparo > JANELA) continue;
      if (!(await marcarEnvio(env, ev.id, data, `r${antes}`))) continue;
      const pessoas = ev.who === 'ambos' ? ['a', 'b'] : [ev.who];
      for (const p of pessoas) {
        const msg = mensagemLembrete(ev, data, antes, p, nomes);
        await enviarPara(env, [p], { ...msg, url: `/?ev=${ev.id}&d=${data}`, popup: true, evId: ev.id, data, antes });
      }
      enviados.push(`${ev.title}@${data}-${antes}`);
    }
  }

  // Resumo da manhã e prévia da noite
  const resumos = [
    { tipo: 'manha', hora: settings.resumo_hora || '07:00', dia: agora.data },
    ...(settings.resumo_noite !== '0' ? [{ tipo: 'noite', hora: settings.resumo_noite || '21:30', dia: addDays(agora.data, 1) }] : []),
  ];
  for (const r of resumos) {
    const h = toMin(r.hora);
    if (agora.min < h || agora.min - h > 15) continue;
    for (const p of ['a', 'b']) {
      if (!(await marcarEnvio(env, `resumo-${r.tipo}-${p}`, agora.data, 'resumo'))) continue;
      const lista = ocorrencias(eventos, r.dia, r.dia).filter((o) => participa(o.ev, p));
      if (r.tipo === 'noite' && !lista.length) continue;
      const linhas = lista.slice(0, 6).map((o) => `${o.ev.time ? fmtHora(o.ev.time) : '•'} ${(CATEGORIAS[o.ev.category] || CATEGORIAS.outro).emoji} ${o.ev.title}`);
      const extra = lista.length > 6 ? `\n+${lista.length - 6} compromissos` : '';
      const n = lista.length;
      const msg = r.tipo === 'manha'
        ? { title: `☀️ Bom dia, ${nomes[p]}!`, body: n ? `Hoje você tem ${n} compromisso${n > 1 ? 's' : ''}:\n${linhas.join('\n')}${extra}` : 'Agenda livre hoje. Aproveite para descansar no Senhor. 🙏' }
        : { title: `🌙 Amanhã, ${nomes[p]}`, body: `${n} compromisso${n > 1 ? 's' : ''}:\n${linhas.join('\n')}${extra}` };
      await enviarPara(env, [p], { ...msg, tag: `resumo-${r.tipo}`, url: '/' });
    }
  }

  // Limpeza do histórico (1x por dia, de madrugada)
  if (agora.min === 180) await env.DB.prepare('DELETE FROM sent WHERE sent_at < ?').bind(nowMs - 40 * 86400000).run();
  return enviados;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, ctx, url); }
      catch (e) { console.log(e); return json({ erro: 'Erro no servidor', detalhe: e.message }, 500); }
    }
    return env.ASSETS.fetch(req);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(processarLembretes(env, event.scheduledTime));
  },
};
