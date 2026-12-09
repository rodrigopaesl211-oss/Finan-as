'use strict';
/* Minhas Finanças — app ligado à planilha pelo Apps Script (Code.gs). */

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const K = { cfg: 'fin.cfg', fila: 'fin.fila', cache: 'fin.cache.' };
const ICON = {
  'Receita principal': '💼', 'Receita extra': '✨', 'Telefone / Internet': '📱', 'Impostos / MEI': '🧾', 'Saúde': '🩺',
  'Academia': '🏋️', 'Cursos & Desenvolvimento': '📚', 'Supermercado': '🛒', 'Energia': '💡', 'Transporte': '🚕', 'Carro': '🚗',
  'Restaurantes & Delivery': '🍔', 'Assinaturas': '📺', 'Eletrônicos / Celular': '🎧', 'Lazer & Entretenimento': '🎬',
  'Viagens': '✈️', 'Fatura anterior': '💳', 'Reserva de Emergência': '🛟', 'Reembolso a receber (escritório)': '🏢',
};
const ORIGEM = { email: '📧 E-mail do banco', sms: '💬 SMS do banco', applepay: '📱 Apple Pay', app: '✍️ Manual' };
const GRUPOS_DESPESA = ['Custos Fixos', 'Variáveis Essenciais', 'Estilo de Vida'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const pad = (n) => String(n).padStart(2, '0');
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const mesAtual = () => hojeISO().slice(0, 7);
const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ddmm = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');
const ico = (c) => ICON[c] || '•';
const lerValor = (s) => {
  s = String(s || '').trim();
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const v = parseFloat(s.replace(/[^\d.]/g, ''));
  return isNaN(v) ? 0 : Math.round(v * 100) / 100;
};
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: (k) => localStorage.removeItem(k),
};

const S = { cfg: store.get(K.cfg, null), mes: mesAtual(), dados: null, tela: 's-home', filtro: 'Todos', offline: false };

/* ------------------------------ servidor ------------------------------ */

class ErroRede extends Error {}

async function api(req) {
  if (S.cfg?.demo) return checar(await window.DemoBackend.call(req));
  let resp;
  try {
    // Sem cabeçalhos extras: vira "text/plain" e o Google aceita sem pré-verificação (CORS).
    resp = await fetch(S.cfg.url, { method: 'POST', body: JSON.stringify({ ...req, token: S.cfg.token }), redirect: 'follow' });
  } catch (e) { throw new ErroRede('Sem conexão'); }
  if (!resp.ok) throw new ErroRede('Servidor respondeu ' + resp.status);
  let json;
  try { json = await resp.json(); } catch { throw new Error('Resposta inesperada do script. A URL está certa e implantada como App da Web?'); }
  return checar(json);
}
function checar(json) { if (!json || !json.ok) throw new Error(json?.erro || 'Erro desconhecido'); return json; }

async function carregar(mes = S.mes, { silencioso = false } = {}) {
  S.mes = mes;
  const cache = store.get(K.cache + mes, null);
  if (cache) { S.dados = cache; renderTudo(); }
  if (!silencioso && !cache) carregando(true);
  try {
    await enviarFila();
    const d = await api({ acao: 'resumo', mes });
    S.dados = d; store.set(K.cache + mes, d); setOffline(false);
    renderTudo();
  } catch (e) {
    if (e instanceof ErroRede) { setOffline(true); if (!cache) toast('Sem conexão e sem dados salvos deste mês'); }
    else toast('⚠️ ' + e.message);
  } finally { carregando(false); }
}

/* Lançamentos feitos sem internet ficam guardados e são enviados depois. */
async function enviarFila() {
  const fila = store.get(K.fila, []);
  if (!fila.length) return;
  const resta = [];
  for (let i = 0; i < fila.length; i++) {
    try { await api(fila[i]); }
    catch (e) {
      if (e instanceof ErroRede) { resta.push(...fila.slice(i)); break; }
      toast('⚠️ Um lançamento guardado foi recusado: ' + e.message);
    }
  }
  store.set(K.fila, resta);
  if (fila.length > resta.length) toast(`✓ ${fila.length - resta.length} lançamento(s) guardado(s) enviado(s)`);
}

function setOffline(v) {
  S.offline = v;
  const n = store.get(K.fila, []).length;
  const el = $('#netState');
  el.hidden = !v && !n;
  el.textContent = v ? (n ? `Offline · ${n} na fila` : 'Offline') : `${n} na fila`;
}

/* ------------------------------ telas ------------------------------ */

function go(id) {
  S.tela = id;
  $$('.screen').forEach((s) => s.classList.toggle('on', s.id === id));
  $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.go === id));
  $('#main').scrollTop = 0;
  document.body.classList.toggle('setup', id === 's-setup');
  if (id === 's-add') renderForm();
}

function situacao(limite, gasto, grupo, alerta) {
  if (grupo === 'Reserva') return gasto >= limite && limite > 0 ? ['Aporte feito', ''] : ['Falta aportar', 'warn'];
  if (!limite && !gasto) return ['Sem previsão', 'muted'];
  const p = limite ? gasto / limite : 9;
  if (p > 1.005) return ['Estourado', 'bad'];
  if (p >= alerta) return ['Atenção', 'warn'];
  return ['Dentro do limite', ''];
}
const barCls = (t) => (t === 'bad' || t === 'warn' ? t : '');
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const largura = (a, b) => (b ? Math.min(a / b, 1) * 100 : a ? 100 : 0);

function totais(d) {
  const soma = (f, campo) => d.categorias.filter(f).reduce((a, c) => a + c[campo], 0);
  const ehDesp = (c) => GRUPOS_DESPESA.includes(c.grupo);
  return {
    rec: soma((c) => c.grupo === 'Receitas', 'gasto'),
    gas: soma(ehDesp, 'gasto'),
    lim: soma(ehDesp, 'limite'),
    res: soma((c) => c.grupo === 'Reserva', 'gasto'),
    metaRes: soma((c) => c.grupo === 'Reserva', 'limite'),
  };
}

function renderTudo() {
  const d = S.dados;
  if (!d) return;
  const [a, m] = S.mes.split('-');
  $$('.mLabel').forEach((e) => (e.textContent = `${MESES[Number(m) - 1]} ${a}`));
  $('#demoTag').hidden = !S.cfg?.demo;
  const t = totais(d);

  // Início
  $('#hSaldo').textContent = brl(t.rec - t.gas - t.res);
  $('#hRec').textContent = brl(t.rec); $('#hGas').textContent = brl(t.gas); $('#hRes').textContent = brl(t.res);
  const uso = t.lim ? t.gas / t.lim : 0;
  $('#hUso').textContent = pct(t.gas, t.lim) + '%';
  const ub = $('#hUsoBar'); ub.style.width = largura(t.gas, t.lim) + '%'; ub.className = uso > 1 ? 'bad' : uso >= d.alerta ? 'warn' : '';
  $('#hGasto2').textContent = 'Gasto ' + brl(t.gas); $('#hLim').textContent = 'Limite ' + brl(t.lim);
  $('#groups').innerHTML = GRUPOS_DESPESA.map((g) => {
    const cs = d.categorias.filter((c) => c.grupo === g);
    const l = cs.reduce((x, c) => x + c.limite, 0), s = cs.reduce((x, c) => x + c.gasto, 0);
    const [lbl, tg] = situacao(l, s, g, d.alerta);
    return `<div class="card"><div class="grow"><span>${esc(g)}</span><span class="tag ${tg}">${lbl}</span></div>
      <div class="bar"><i class="${barCls(tg)}" style="width:${largura(s, l)}%"></i></div>
      <div class="meta"><span>${brl(s)} de ${brl(l)}</span><span>${pct(s, l)}%</span></div></div>`;
  }).join('');
  $('#recent').innerHTML = d.lancamentos.slice(0, 5).map(linhaHTML).join('') || '<div class="empty">Nenhum lançamento neste mês</div>';

  // Caixa de entrada
  const n = d.caixa.length;
  $('#inboxBanner').innerHTML = n ? `<button class="banner" data-go="s-rev"><div class="n">${n}</div><div><b>${n} lançamento${n > 1 ? 's' : ''} para revisar</b><small>Capturados do banco e Apple Pay</small></div><span class="go">›</span></button>` : '';
  renderRevisar();

  // Orçamento
  let html = '';
  [...GRUPOS_DESPESA, 'Reserva'].forEach((g) => {
    const cs = d.categorias.filter((c) => c.grupo === g);
    if (!cs.length) return;
    html += `<div class="sec">${esc(g)}</div><div class="card list">` + cs.map((c) => {
      const [lbl, tg] = situacao(c.limite, c.gasto, g, d.alerta);
      return `<div class="item catrow"><div style="display:flex;gap:12px;align-items:center"><div class="ico">${ico(c.nome)}</div>
        <div class="t" style="flex:1;min-width:0"><b>${esc(c.nome)}</b><small>${brl(c.gasto)} de ${c.limite ? brl(c.limite) : '—'}</small></div><span class="tag ${tg}">${lbl}</span></div>
        <div class="bar"><i class="${barCls(tg)}" style="width:${largura(c.gasto, c.limite)}%"></i></div></div>`;
    }).join('') + '</div>';
  });
  $('#catList').innerHTML = html;

  renderHist();

  // Reserva
  const r = d.reserva, saldo = r.saldoInicial + r.aportado;
  const meses = t.lim ? saldo / t.lim : 0;
  $('#rTot').textContent = brl(saldo);
  $('#rMeses').textContent = meses.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mês(es)';
  $('#rMin').textContent = r.metaMinMeses + ' meses'; $('#rIdeal').textContent = r.metaIdealMeses + ' meses';
  const [rl, rt] = situacao(t.metaRes, t.res, 'Reserva', d.alerta);
  $('#rTag').textContent = rl; $('#rTag').className = 'tag ' + rt;
  $('#rBar').style.width = largura(t.res, t.metaRes) + '%';
  $('#rMesTxt').textContent = `${brl(t.res)} de ${brl(t.metaRes)}`; $('#rPct').textContent = pct(t.res, t.metaRes) + '%';
  const alvo = t.lim * r.metaIdealMeses;
  $('#rIdealPct').textContent = pct(saldo, alvo) + '%';
  $('#rIdealBar').style.width = largura(saldo, alvo) + '%';
  $('#rIdealTxt').textContent = `${brl(saldo)} de ${brl(alvo)} (${r.metaIdealMeses} meses do limite de gastos)`;

  setOffline(S.offline);
}

function linhaHTML(x) {
  const entrada = x.grupo === 'Receitas', pend = x.status === 'Pendente';
  return `<div class="item ${pend ? 'tap' : ''}" ${pend ? `data-linha="${x.linha}"` : ''}><div class="ico">${ico(x.categoria)}</div>
    <div class="t"><b>${esc(x.descricao)}</b><small>${esc(x.categoria)} · ${ddmm(x.data)}</small></div>
    <div class="amt ${entrada ? 'in' : ''}">${entrada ? '+' : '−'} ${brl(x.valor)}<small class="${pend ? 'pend' : ''}">${esc(x.status)}${pend ? ' · tocar p/ pagar' : ' · ' + esc(String(x.pagamento || '').split(' ')[0])}</small></div></div>`;
}

function renderHist() {
  const d = S.dados;
  const opts = ['Todos', 'Receitas', ...GRUPOS_DESPESA, 'Reserva', 'Pendentes'];
  $('#histFilters').innerHTML = opts.map((o) => `<button class="chip ${o === S.filtro ? 'on' : ''}" data-f="${o}">${o}</button>`).join('');
  const lista = d.lancamentos.filter((x) => S.filtro === 'Todos' || (S.filtro === 'Pendentes' ? x.status === 'Pendente' : x.grupo === S.filtro));
  const total = lista.reduce((a, x) => a + (x.grupo === 'Receitas' ? 0 : x.valor), 0);
  $('#histList').innerHTML = lista.length
    ? `<div class="meta" style="padding:10px 0 2px"><span>${lista.length} lançamento(s)</span><span>Saídas: ${brl(total)}</span></div>` + lista.map(linhaHTML).join('')
    : '<div class="empty">Nada por aqui</div>';
}

function renderRevisar() {
  const d = S.dados;
  const cats = (tipo) => d.categorias.filter((c) => (tipo === 'Entrada' ? c.grupo === 'Receitas' : c.grupo !== 'Receitas'));
  $('#revList').innerHTML = d.caixa.length ? d.caixa.map((x) => `<div class="card rev" data-id="${esc(x.id)}">
    <div class="top"><span class="src">${ORIGEM[x.origem] || esc(x.origem)}</span>${x.situacao === 'Possível duplicado' ? '<span class="tag warn">Possível duplicado</span>' : '<span class="tag">Novo</span>'}</div>
    <div class="val">${x.tipo === 'Entrada' ? '+' : '−'} ${brl(x.valor)}</div>
    <div class="desc">${esc(x.descricao)} · ${ddmm(x.data)}</div>
    ${x.texto ? `<div class="orig">${esc(x.texto)}</div>` : ''}
    <select data-k="categoria" aria-label="Categoria"><option value="">Escolha a categoria…</option>${cats(x.tipo).map((c) => `<option ${c.nome === x.categoria ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select>
    <select data-k="pagamento" aria-label="Pagamento">${d.pagamentos.map((p) => `<option ${p === x.pagamento ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
    <div class="acts"><button class="no" data-a="descartar">Descartar</button><button class="ok" data-a="confirmar">Confirmar</button></div>
  </div>`).join('') : '<div class="card empty">Tudo revisado ✓</div>';
}

/* ------------------------------ novo lançamento ------------------------------ */

const F = { tipo: 'out', cat: null, pag: 'Pix / Transferência', st: 'ok' };

function renderForm() {
  const d = S.dados;
  if (!d) return;
  const cats = d.categorias.filter((c) => (F.tipo === 'in' ? c.grupo === 'Receitas' : c.grupo !== 'Receitas'));
  $('#fCats').innerHTML = cats.map((c) => `<button class="chip ${c.nome === F.cat ? 'on' : ''}" data-c="${esc(c.nome)}">${ico(c.nome)} ${esc(c.nome)}</button>`).join('');
  if (!d.pagamentos.includes(F.pag)) F.pag = d.pagamentos[0];
  $('#fPays').innerHTML = d.pagamentos.map((p) => `<button class="chip ${p === F.pag ? 'on' : ''}" data-p="${esc(p)}">${esc(p)}</button>`).join('');
  $('#stSeg').children[0].textContent = F.tipo === 'in' ? 'Recebido' : 'Pago';
  if (!$('#fData').value) $('#fData').value = hojeISO();
  validar();
}
function validar() { $('#fSave').disabled = !(lerValor($('#fVal').value) > 0 && F.cat && $('#fData').value); }

async function salvar() {
  const req = {
    acao: 'lancar', data: $('#fData').value, descricao: $('#fDesc').value.trim() || F.cat, categoria: F.cat,
    pagamento: F.pag, valor: lerValor($('#fVal').value), status: F.st === 'pend' ? 'Pendente' : F.tipo === 'in' ? 'Recebido' : 'Pago',
  };
  $('#fSave').disabled = true;
  carregando(true);
  try {
    await api(req);
    toast('✓ Lançado na planilha');
  } catch (e) {
    if (!(e instanceof ErroRede)) { carregando(false); validar(); return toast('⚠️ ' + e.message); }
    const fila = store.get(K.fila, []); fila.push(req); store.set(K.fila, fila);
    aplicarLocal(req);
    toast('Sem internet: guardado, vai ser enviado depois');
  }
  $('#fVal').value = ''; $('#fDesc').value = ''; F.cat = null; $('#fData').value = hojeISO();
  carregando(false);
  go('s-home');
  const mes = req.data.slice(0, 7);
  if (!S.offline || mes !== S.mes) carregar(mes, { silencioso: true });
}

/* Mostra na hora um lançamento que ainda está na fila (sem internet). */
function aplicarLocal(req) {
  const d = S.dados;
  if (!d || req.data.slice(0, 7) !== S.mes) return;
  const c = d.categorias.find((x) => x.nome === req.categoria);
  if (c) c.gasto = Math.round((c.gasto + req.valor) * 100) / 100;
  d.lancamentos.unshift({ linha: 0, data: req.data, descricao: req.descricao + ' (na fila)', categoria: req.categoria, grupo: c?.grupo, pagamento: req.pagamento, valor: req.valor, status: req.status });
  S.offline = true;
  renderTudo();
}

/* ------------------------------ util ------------------------------ */

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600); }
function carregando(v) { $('#loading').hidden = !v; }
function mudarMes(delta) {
  const [a, m] = S.mes.split('-').map(Number);
  const d = new Date(a, m - 1 + delta, 1);
  carregar(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
}

/* ------------------------------ configuração ------------------------------ */

function abrirSetup() {
  $('#cfgUrl').value = S.cfg?.url || '';
  $('#cfgToken').value = '';
  $('#cfgToken').placeholder = S.cfg?.token ? 'já salva (deixe vazio para manter)' : 'cole aqui';
  $('#cfgOut').hidden = !S.cfg;
  $('#cfgErr').hidden = true;
  go('s-setup');
}

async function conectar() {
  const url = $('#cfgUrl').value.trim();
  const token = $('#cfgToken').value.trim() || S.cfg?.token || '';
  const err = $('#cfgErr');
  err.hidden = true;
  const urlOk = /^https:\/\/script\.google(usercontent)?\.com\/.+\/exec$/.test(url) || /^http:\/\/localhost:\d+\/.+\/exec$/.test(url); // localhost = servidor de teste
  if (!urlOk) { err.textContent = 'A URL precisa ser a do App da Web e terminar em /exec.'; err.hidden = false; return; }
  if (!token) { err.textContent = 'Cole a chave secreta.'; err.hidden = false; return; }
  const anterior = S.cfg;
  S.cfg = { url, token };
  carregando(true);
  try {
    const d = await api({ acao: 'resumo', mes: S.mes });
    store.set(K.cfg, S.cfg); limparCache();
    S.dados = d; store.set(K.cache + S.mes, d);
    renderTudo(); go('s-home'); toast('✓ Conectado à planilha');
  } catch (e) {
    S.cfg = anterior;
    err.textContent = e instanceof ErroRede ? 'Não consegui falar com o script. Confira a URL e a internet.' : e.message;
    err.hidden = false;
  } finally { carregando(false); }
}

function limparCache() { Object.keys(localStorage).filter((k) => k.startsWith(K.cache)).forEach((k) => localStorage.removeItem(k)); }

/* ------------------------------ eventos ------------------------------ */

document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) { go(g.dataset.go); return; }
  const mn = e.target.closest('.mnav');
  if (mn) { mudarMes(Number(mn.dataset.d)); return; }
  const li = e.target.closest('.item[data-linha]');
  if (li && Number(li.dataset.linha) > 0) {
    const x = S.dados.lancamentos.find((l) => l.linha === Number(li.dataset.linha));
    if (x && confirm(`Marcar "${x.descricao}" (${brl(x.valor)}) como ${x.grupo === 'Receitas' ? 'recebido' : 'pago'}?`)) {
      carregando(true);
      api({ acao: 'marcarPago', linha: x.linha }).then(() => { toast('✓ Atualizado'); return carregar(S.mes, { silencioso: true }); })
        .catch((er) => toast('⚠️ ' + er.message)).finally(() => carregando(false));
    }
  }
});
$('#histFilters').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) { S.filtro = b.dataset.f; renderHist(); } });
$('#revList').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const card = b.closest('.rev');
  const req = { acao: b.dataset.a, id: card.dataset.id };
  if (req.acao === 'confirmar') {
    req.categoria = card.querySelector('[data-k="categoria"]').value;
    req.pagamento = card.querySelector('[data-k="pagamento"]').value;
    if (!req.categoria) return toast('Escolha a categoria');
  }
  carregando(true);
  try {
    await api(req);
    toast(req.acao === 'confirmar' ? '✓ Confirmado e lançado' : 'Descartado');
    await carregar(S.mes, { silencioso: true });
    if (!S.dados.caixa.length) go('s-home');
  } catch (er) { toast('⚠️ ' + er.message); } finally { carregando(false); }
});
$('#tipoSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  F.tipo = b.dataset.t; F.cat = null;
  [...$('#tipoSeg').children].forEach((x) => x.classList.toggle('on', x === b));
  renderForm();
});
$('#stSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  F.st = b.dataset.s;
  [...$('#stSeg').children].forEach((x) => x.classList.toggle('on', x === b));
});
$('#fCats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { F.cat = b.dataset.c; renderForm(); } });
$('#fPays').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) { F.pag = b.dataset.p; renderForm(); } });
$('#fVal').addEventListener('input', validar);
$('#fData').addEventListener('change', validar);
$('#fSave').addEventListener('click', salvar);
$('#btnSync').addEventListener('click', () => carregar(S.mes));
$('#btnCfg').addEventListener('click', abrirSetup);
$('#cfgSave').addEventListener('click', conectar);
$('#cfgDemo').addEventListener('click', () => { S.cfg = { demo: true }; store.set(K.cfg, S.cfg); limparCache(); go('s-home'); carregar(mesAtual()); });
$('#cfgOut').addEventListener('click', () => {
  if (!confirm('Desconectar este aparelho? A URL, a chave e os dados guardados aqui serão apagados (a planilha não muda).')) return;
  store.del(K.cfg); store.del(K.fila); limparCache(); S.cfg = null; S.dados = null; abrirSetup();
});
window.addEventListener('online', () => carregar(S.mes, { silencioso: true }));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.cfg) carregar(S.mes, { silencioso: true }); });

/* ------------------------------ início ------------------------------ */

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
if (S.cfg) { go('s-home'); carregar(mesAtual()); } else abrirSetup();
