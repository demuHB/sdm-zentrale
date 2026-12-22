/* =========================================================
   SDM Zentrale – Showsteuerung für „Schlag den Mulert“
   Reines HTML/CSS/JS, keine Abhängigkeiten.
   ========================================================= */
(() => {
'use strict';

const GAME_MODES = [20, 15];                      // mögliche Show-Längen
let GAMES = 20;                                   // aktuelle Show-Länge (aus den Einstellungen)
let TOTAL = 210;                                  // Summe aller Punkte (20 → 210, 15 → 120)
const STORE_KEY = 'sdm.state.v1';
const STECHEN = 'S';                              // Schlüssel für das Stechen
const IS_DISPLAY = new URLSearchParams(location.search).has('display');

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------------------------------------------------------
   State
   --------------------------------------------------------- */
const defaultState = () => ({
  names: ['Dennis', 'Daniel'],
  results: [],          // Gewinner (0|1) für Spiel 1, 2, 3 … in Reihenfolge
  tiebreak: null,       // Gewinner des Stechens (0|1) oder null
  pool: [],             // {id, name, active, weight, fixed, notes}
  drawn: {},            // Spielnummer (bzw. 'S') -> Spiel-ID
  mbDone: {},           // Spielnummer -> Matchball bereits angekündigt
  lastIntro: null,      // zuletzt gezeigte Animation {t1, t2}
  settings: { bg: 'dark', vol: 0.9, introEnd: 'zoom', autoInfo: true, speed: 0.85, games: 20, v: 2 },
  pie: false,
  info: false,
});

/* ---------------------------------------------------------
   Anmerkungen: formatierter Text (fett, kursiv, unterstrichen, Farbe, Listen, Links)
   --------------------------------------------------------- */
const NOTE_COLORS = [
  ['#fbe266', 'Gold'], ['#ff6b5b', 'Rot'], ['#6ee07a', 'Grün'],
  ['#6cb8ff', 'Blau'], ['#ffa23a', 'Orange'], ['#c792ff', 'Lila'], ['#9a9a9a', 'Grau'],
];
const TAG_MAP = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', STRIKE: 's', UL: 'ul', OL: 'ol', LI: 'li',
  BR: 'br', DIV: 'div', P: 'div', H1: 'div', H2: 'div', H3: 'div', A: 'a', SPAN: 'span', FONT: 'span' };
const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'META', 'LINK', 'TITLE', 'HEAD']);
const safeColor = c => c && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]{3,20})$/i.test(c.trim()) ? c.trim() : '';
const safeHref = h => {
  h = String(h || '').trim();
  if (/^(https?:|mailto:)/i.test(h)) return h;
  if (/^www\./i.test(h)) return 'https://' + h;
  return '';
};

function textToHtml(t) {
  return esc(String(t || '')).replace(/\r\n?/g, '\n').replace(/\n/g, '<br>');
}

function cleanHtml(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html || '');
  const out = document.createElement('div');
  const walk = (src, dst) => {
    src.childNodes.forEach(n => {
      if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); return; }
      if (n.nodeType !== 1 || DROP_TAGS.has(n.tagName)) return;
      const tag = TAG_MAP[n.tagName];
      const st = n.style || {};
      // Formatierung aus style-Attributen (z. B. beim Einfügen aus Word/Google Docs)
      let target = dst;
      const wrap = t => { const w = document.createElement(t); target.appendChild(w); target = w; };
      if (!tag) { walk(n, dst); return; }
      if (tag === 'br') { dst.appendChild(document.createElement('br')); return; }
      if (tag === 'a') {
        const href = safeHref(n.getAttribute('href'));
        if (!href) { walk(n, dst); return; }
        const a = document.createElement('a');
        a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
        dst.appendChild(a); walk(n, a); return;
      }
      if (tag === 'span') {
        const color = safeColor(n.tagName === 'FONT' ? n.getAttribute('color') : st.color);
        if (/^(bold|[6-9]00)$/.test(st.fontWeight || '')) wrap('b');
        if (st.fontStyle === 'italic') wrap('i');
        if (/underline/.test(st.textDecoration || st.textDecorationLine || '')) wrap('u');
        if (color) { const sp = document.createElement('span'); sp.style.color = color; target.appendChild(sp); target = sp; }
        walk(n, target); return;
      }
      const el = document.createElement(tag);
      dst.appendChild(el);
      walk(n, el);
    });
  };
  walk(tpl.content, out);
  // leere Hüllen entfernen
  out.querySelectorAll('b,i,u,s,span').forEach(e => { if (!e.textContent && !e.querySelector('br')) e.remove(); });
  let h = out.innerHTML;
  h = h.replace(/(<br>|<div><br><\/div>|\s)+$/g, '');
  return h;
}

function notesText(html) {
  const d = document.createElement('div');
  d.innerHTML = String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|li)>/gi, '\n');
  return d.textContent.replace(/\u00a0/g, ' ').trim();
}

// URLs, www-Adressen und Windows-Pfade in Textknoten klickbar machen
const LINK_RE = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])|(www\.[^\s<>"]+[^\s<>".,;:!?)\]'])|([A-Za-z]:\\[^\n<>"|?*]*[^\s<>"|?*.,;:!)])|(\\\\[^\s\\]+\\[^\n<>"|?*]*[^\s<>"|?*.,;:!)])/g;
function linkify(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('a')) nodes.push(walker.currentNode);
  nodes.forEach(tn => {
    const txt = tn.nodeValue;
    LINK_RE.lastIndex = 0;
    if (!LINK_RE.test(txt)) return;
    LINK_RE.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0, m;
    while ((m = LINK_RE.exec(txt))) {
      if (m.index > last) frag.appendChild(document.createTextNode(txt.slice(last, m.index)));
      const a = document.createElement('a');
      a.textContent = m[0];
      if (m[1] || m[2]) { a.href = safeHref(m[0]); a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      else { a.href = '#'; a.className = 'path'; a.dataset.path = m[0]; a.title = 'Klicken = Pfad kopieren (im Explorer einfügen)'; }
      frag.appendChild(a);
      last = m.index + m[0].length;
    }
    if (last < txt.length) frag.appendChild(document.createTextNode(txt.slice(last)));
    tn.replaceWith(frag);
  });
}

let state = load();
syncGames();

// Spielanzahl aus den Einstellungen übernehmen (20 oder 15)
function syncGames() {
  const n = +state.settings.games;
  GAMES = GAME_MODES.includes(n) ? n : 20;
  TOTAL = GAMES * (GAMES + 1) / 2;
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s) {
      const d = defaultState();
      const st = { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } };
      // Migration: ab Version 2 ist der dunkle Hintergrund Standard
      if (!s.settings || !s.settings.v) { st.settings.bg = 'dark'; st.settings.v = 2; }
      st.pool = (st.pool || []).map(normGame);
      return st;
    }
  } catch (e) { /* ignore */ }
  return defaultState();
}
function normGame(g) {
  return {
    id: g.id || uid(),
    name: String(g.name || '').trim(),
    active: g.active !== false,
    weight: Number.isFinite(+g.weight) && g.weight !== '' && g.weight !== null ? Math.max(0, +g.weight) : 1,
    fixed: g.fixed === undefined || g.fixed === null || g.fixed === '' ? '' : String(g.fixed),
    notes: g.notesFmt === 'html' ? cleanHtml(g.notes || '') : textToHtml(g.notes || ''),
    notesFmt: 'html',
  };
}

function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
  bc && bc.postMessage({ type: 'state' });
}

/* ---------------------------------------------------------
   Sync mit Zuschauerfenster (BroadcastChannel)
   --------------------------------------------------------- */
const bc = 'BroadcastChannel' in window ? new BroadcastChannel('sdm') : null;
let displayAlive = 0;
if (bc) {
  bc.onmessage = ({ data }) => {
    switch (data.type) {
      case 'state': state = load(); renderAll(); break;
      case 'hello': if (!IS_DISPLAY) bc.postMessage({ type: 'state' }); break;
      case 'alive': displayAlive = Date.now(); break;
      case 'intro': if (IS_DISPLAY) Intro.play(data.spec, { sound: true }); break;
      case 'introCmd': if (IS_DISPLAY) Intro.command(data.cmd); break;
    }
  };
  if (IS_DISPLAY) {
    bc.postMessage({ type: 'hello' });
    setInterval(() => bc.postMessage({ type: 'alive' }), 1000);
  }
}
const displayConnected = () => !IS_DISPLAY && Date.now() - displayAlive < 2500;

/* ---------------------------------------------------------
   Punkte-Logik
   --------------------------------------------------------- */
function scores(results = state.results) {
  const s = [0, 0];
  results.forEach((w, i) => { s[w] += i + 1; });
  return s;
}
function analysis() {
  const played = state.results.length;
  const s = scores();
  const playedPts = played * (played + 1) / 2;
  const open = TOTAL - playedPts;
  let winner = null;
  if (s[0] > s[1] + open) winner = 0;
  else if (s[1] > s[0] + open) winner = 1;
  const tie = played === GAMES && s[0] === s[1];
  const stechen = tie && state.tiebreak === null;          // Stechen steht an
  if (tie && state.tiebreak !== null) winner = state.tiebreak;
  const finished = winner !== null || (played >= GAMES && !stechen);
  const next = stechen ? STECHEN : played + 1;              // Schlüssel des nächsten Spiels
  const matchball = [false, false];
  if (!finished && !stechen) {
    for (const p of [0, 1]) {
      const o = 1 - p;
      if (s[p] + next > s[o] + (open - next)) matchball[p] = true;
    }
  }
  const mbPending = (matchball[0] || matchball[1]) && !state.mbDone[next] && !state.drawn[next];
  return { played, s, next, playedPts, open, winner, tie, stechen, finished, matchball, mbPending };
}
const gameLabel = key => key === STECHEN ? 'Stechen' : `Spiel ${key}`;
const pointsLabel = key => key === STECHEN ? 'entscheidet die Show' : `${key} ${key === 1 ? 'Punkt' : 'Punkte'}`;

/* ---------------------------------------------------------
   Stage-Skalierung
   --------------------------------------------------------- */
function fit(stage, wrap, w, h) {
  const W = wrap.clientWidth, H = wrap.clientHeight;
  const k = Math.min(W / w, H / h);
  stage.style.transform = `translate(${(W - w * k) / 2}px, ${(H - h * k) / 2}px) scale(${k})`;
}
function fitAll() {
  fit($('#sbStage'), $('#sbWrap'), 1280, 832);
  fit($('#introStage'), $('#intro'), 1920, 1080);
}
window.addEventListener('resize', fitAll);

/* ---------------------------------------------------------
   Scoreboard aufbauen
   --------------------------------------------------------- */
const topTiles = [];
let lastRendered = null;   // für Animationen nur bei Änderungen
const winTiles = [[], []];

function buildBoard() {
  const top = $('#topTiles');
  top.innerHTML = ''; topTiles.length = 0;
  // Obere Leiste: 20 Spiele = 2 × 10, 15 Spiele = 8 + 7 (jeweils zentriert)
  const perRow = GAMES === 15 ? 8 : 10;
  for (let i = 0; i < GAMES; i++) {
    const row = i < perRow ? 0 : 1;
    const inRow = row ? GAMES - perRow : perRow;
    const col = row ? i - perRow : i;
    const left0 = 637 - ((inRow - 1) * 80 + 70) / 2;
    const t = document.createElement('div');
    t.className = 'tile';
    t.textContent = i + 1;
    t.style.left = Math.round(left0 + col * 80) + 'px';
    t.style.top = (row ? 88 : 28) + 'px';
    top.appendChild(t);
    topTiles.push(t);
  }
  // Gewinn-Kacheln: 20 Spiele = 4 Spalten × 5 Reihen, 15 Spiele = 3 Spalten × 5 Reihen
  const nCols = GAMES === 15 ? 3 : 4;
  const centers = [360, 910];
  for (const p of [0, 1]) {
    const box = $('#wins' + p);
    box.innerHTML = ''; winTiles[p].length = 0;
    const start = centers[p] - ((nCols - 1) * 90.67 + 76) / 2;
    for (let i = 0; i < GAMES; i++) {
      const t = document.createElement('div');
      t.className = 'tile';
      t.textContent = i + 1;
      t.style.left = Math.round(start + (i % nCols) * 90.67) + 'px';
      t.style.top = (476 + Math.floor(i / nCols) * 69.5) + 'px';
      box.appendChild(t);
      winTiles[p].push(t);
    }
  }
  lastRendered = null;
}

function scoreHTML(n) {
  return String(n).split('').map(c => `<span class="d${c === '0' ? ' z' : ''}">${c}</span>`).join('');
}

function renderBoard() {
  if (topTiles.length !== GAMES) buildBoard();
  const a = analysis();
  const prevLen = lastRendered ? lastRendered.results.length : state.results.length;
  const prevScores = lastRendered ? lastRendered.s : a.s;

  for (const p of [0, 1]) {
    $('#name' + p).textContent = state.names[p];
    fitName($('#name' + p));
    $('#score' + p + ' .num').innerHTML = scoreHTML(a.s[p]);
    if (a.s[p] !== prevScores[p]) {
      const box = $('#score' + p);
      box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump');
    }
  }
  for (let i = 0; i < GAMES; i++) {
    const w = state.results[i];
    topTiles[i].classList.toggle('on', w === undefined);
    topTiles[i].classList.toggle('current', !a.finished && i === a.played);
    for (const p of [0, 1]) {
      const on = w === p;
      const t = winTiles[p][i];
      t.classList.toggle('on', on);
      if (on && i >= prevLen) { t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); }
    }
  }
  // Matchball / Stechen / Sieg
  for (const p of [0, 1]) {
    const pl = $(`.player.p${p}`);
    const badge = $('#badge' + p);
    pl.classList.toggle('matchball', a.matchball[p]);
    pl.classList.toggle('winner', a.winner === p);
    let html = '';
    if (a.winner === p) html = '🏆 SIEG';
    else if (a.stechen) html = 'STECHEN';
    else if (a.matchball[p]) html = 'MATCHBALL';
    if (html) badge.innerHTML = html;
    badge.classList.toggle('show', !!html);
  }
  lastRendered = { results: [...state.results], s: a.s };
}

function fitName(el) {
  el.style.fontSize = '';
  const max = 500;
  const w = el.scrollWidth;
  if (w > max) el.style.fontSize = (128 * max / w) + 'px';
}

/* ---------------------------------------------------------
   Tortendiagramm
   --------------------------------------------------------- */
let pieFreshGame = null;
function renderPie() {
  const a = analysis();
  const svg = $('#pieSvg');
  const R = 270;
  const NS = 'http://www.w3.org/2000/svg';
  svg.innerHTML = '';
  let ang = 0;
  const pt = (r, t) => [r * Math.sin(t), -r * Math.cos(t)];
  const labels = [];
  for (let g = 1; g <= GAMES; g++) {
    const span = g / TOTAL * Math.PI * 2;
    const [x1, y1] = pt(R, ang), [x2, y2] = pt(R, ang + span);
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', `M0 0 L${x1} ${y1} A${R} ${R} 0 ${span > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z`);
    const played = g <= a.played;
    path.setAttribute('class', 'slice' + (played && g === pieFreshGame ? ' fresh' : ''));
    path.setAttribute('fill', played ? '#808080' : '#b5c51f');
    path.setAttribute('stroke', '#000');
    path.setAttribute('stroke-width', '3');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    const mid = ang + span / 2;
    const lr = R * 0.86;
    const fs = Math.max(11, Math.min(30, lr * span * 0.85));
    const [lx, ly] = pt(g < 4 ? R * 0.9 : lr, mid);
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', lx); t.setAttribute('y', ly);
    t.setAttribute('font-size', fs);
    t.textContent = g;
    labels.push(t);
    ang += span;
  }
  labels.forEach(l => svg.appendChild(l));
  const ring = document.createElementNS(NS, 'circle');
  ring.setAttribute('r', R + 4); ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', '#fff'); ring.setAttribute('stroke-width', '10');
  svg.appendChild(ring);

  $('#pieN').textContent = a.played;
  $('#pieWord').textContent = a.played === 1 ? 'Spiel' : 'Spielen';
  $('#piePlayed').innerHTML = scoreHTML(a.playedPts);
  $('#pieOpen').innerHTML = scoreHTML(a.open);
  $('#pieOverlay').classList.toggle('show', !!state.pie);
  $('#btnPie').classList.toggle('primary', !!state.pie);
}

/* ---------------------------------------------------------
   Spiel-Infos (Anmerkungen) auf dem Scoreboard
   --------------------------------------------------------- */
function currentGame() {
  const a = analysis();
  if (a.finished) return null;
  const g = gameById(state.drawn[a.next]);
  return g ? { key: a.next, game: g } : null;
}
function renderInfo() {
  const cur = currentGame();
  if (!cur && state.info) state.info = false;
  const btn = $('#btnInfo');
  btn.disabled = !cur;
  btn.classList.toggle('primary', !!state.info);
  btn.title = cur ? `Anmerkungen zu „${cur.game.name}“ ein/aus (I)` : 'Erst ein Spiel auslosen';
  if (cur) {
    $('#infoNo').innerHTML = cur.key === STECHEN
      ? '<span class="pie-n">Stechen</span>'
      : `Spiel <span class="pie-n">${cur.key}</span>`;
    $('#infoName').textContent = cur.game.name;
    const txt = notesText(cur.game.notes);
    const box = $('#infoText');
    box.classList.toggle('empty', !txt);
    if (txt) { box.innerHTML = cleanHtml(cur.game.notes); linkify(box); }
    else box.textContent = 'Keine Anmerkungen eingetragen.';
    // Schriftgröße nach Textmenge
    const len = txt.length;
    box.style.fontSize = (len < 120 ? 40 : len < 300 ? 34 : len < 600 ? 28 : len < 1000 ? 23 : 19) + 'px';
  }
  $('#infoOverlay').classList.toggle('show', !!state.info && !!cur);
}

/* ---------------------------------------------------------
   Steuerleiste
   --------------------------------------------------------- */
function gameById(id) { return state.pool.find(g => g.id === id); }
function drawnName(key) { const g = gameById(state.drawn[key]); return g ? g.name : null; }

function drawButtonSpec(a) {
  if (a.finished) return { text: '🎲 Auslosen', cls: '', disabled: true };
  if (a.mbPending) return { text: '🔥 Matchball', cls: 'mb-btn', disabled: false };
  if (a.stechen) return { text: `🎲 Stechen ${state.drawn[STECHEN] ? 'neu ' : ''}auslosen`, cls: 'primary', disabled: false };
  return { text: `🎲 Spiel ${a.next} ${state.drawn[a.next] ? 'neu ' : ''}auslosen`, cls: state.drawn[a.next] ? '' : 'primary', disabled: false };
}

function renderControls() {
  const a = analysis();
  for (const p of [0, 1]) {
    const b = $('#win' + p);
    $('.n', b).textContent = state.names[p];
    $('.g', b).textContent = a.finished ? '' : gameLabel(a.next);
    b.disabled = a.finished;
  }
  $('#btnUndo').disabled = a.played === 0;
  let st;
  if (a.winner !== null) st = `<span class="mb">🏆 ${esc(state.names[a.winner])} gewinnt die Show${state.tiebreak !== null ? ' im Stechen' : ''} mit ${a.s[a.winner]} : ${a.s[1 - a.winner]}!</span>`;
  else {
    const nm = drawnName(a.next);
    st = `<b>${gameLabel(a.next)}</b>${nm ? ' · ' + esc(nm) : ''} · ${pointsLabel(a.next)}`;
    if (a.stechen) st = `<span class="mb">Gleichstand ${a.s[0]} : ${a.s[1]}</span> · ` + st;
    const mb = [0, 1].filter(p => a.matchball[p]).map(p => state.names[p]);
    if (mb.length) st += ` · <span class="mb">Matchball ${esc(mb.join(' & '))}</span>`;
  }
  $('#sbStatus').innerHTML = st;
  const spec = drawButtonSpec(a);
  const b2 = $('#btnDraw2');
  b2.textContent = spec.text.replace(/ Spiel \d+| Stechen/, ' ').replace(/\s+/g, ' ').replace('neu auslosen', 'Neu auslosen').replace('🎲 auslosen', '🎲 Auslosen');
  if (a.mbPending) b2.textContent = '🔥 Matchball';
  b2.disabled = spec.disabled;
  b2.className = spec.cls;
}

function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* ---------------------------------------------------------
   Spielauswahl
   --------------------------------------------------------- */
function usedMap() {
  const m = {};
  for (const [n, id] of Object.entries(state.drawn)) m[id] = n;
  return m;
}

// Kandidaten + Wahrscheinlichkeiten für die nächste Auslosung
function drawPlan(key) {
  const used = usedMap();
  const free = state.pool.filter(g => !used[g.id]);
  const fixed = free.filter(g => g.fixed === String(key));
  if (fixed.length) return { fixed: fixed[0], cands: [], total: 0, conflict: fixed.length > 1 ? fixed : null };
  const cands = free.filter(g => g.active && !g.fixed && g.weight > 0);
  const total = cands.reduce((s, g) => s + g.weight, 0);
  return { fixed: null, cands, total };
}
function chanceOf(g, plan) {
  if (plan.fixed) return plan.fixed === g ? 1 : 0;
  if (!plan.total || !plan.cands.includes(g)) return 0;
  return g.weight / plan.total;
}

function fixedOptions(sel) {
  let h = `<option value="">—</option>`;
  for (let i = 1; i <= GAMES; i++) h += `<option value="${i}" ${sel === String(i) ? 'selected' : ''}>Spiel ${i}</option>`;
  if (sel && sel !== STECHEN && +sel > GAMES) h += `<option value="${sel}" selected>Spiel ${sel} (gibt es bei ${GAMES} Spielen nicht)</option>`;
  h += `<option value="${STECHEN}" ${sel === STECHEN ? 'selected' : ''}>Stechen</option>`;
  return h;
}

const openNotes = new Set();
function bindNotesEditor(ed, li, g) {
  const commit = () => {
    g.notes = cleanHtml(ed.innerHTML);
    g.notesFmt = 'html';
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    const has = !!notesText(g.notes);
    const nb = $('.notes-btn', li);
    nb.classList.toggle('has', has);
    nb.title = has ? 'Anmerkungen ansehen/bearbeiten' : 'Anmerkungen hinzufügen (Regeln, Technik …)';
    ed.classList.toggle('is-empty', !notesText(ed.innerHTML));
    clearTimeout(ed._t); ed._t = setTimeout(() => { save(); renderInfo(); }, 400);
  };
  ed.classList.toggle('is-empty', !notesText(ed.innerHTML));
  ed.addEventListener('input', commit);
  ed.addEventListener('blur', () => { ed.innerHTML = cleanHtml(ed.innerHTML); commit(); });
  // Einfügen: Formatierung behalten, aber bereinigen
  ed.addEventListener('paste', e => {
    const cd = e.clipboardData; if (!cd) return;
    e.preventDefault();
    const html = cd.getData('text/html');
    const clean = html ? cleanHtml(html.replace(/^[\s\S]*<!--StartFragment-->|<!--EndFragment-->[\s\S]*$/g, '')) : textToHtml(cd.getData('text/plain'));
    document.execCommand('insertHTML', false, clean);
  });
  // Strg+K = Link
  ed.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); notesCmd(ed, 'link'); commit(); }
  });
  const tools = $('.ntools', li);
  tools.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); }); // Markierung behalten
  tools.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    if (b.dataset.color) notesCmd(ed, 'color', b.dataset.color);
    else notesCmd(ed, b.dataset.cmd);
    commit();
  });
}

function notesCmd(ed, cmd, val) {
  ed.focus();
  document.execCommand('styleWithCSS', false, false);
  if (cmd === 'link') {
    const sel = window.getSelection();
    const selected = sel && String(sel);
    const url = prompt('Link-Adresse (https://…):', /^(https?:|www\.)/i.test(selected || '') ? selected : 'https://');
    const href = safeHref(url);
    if (!href) { if (url && url !== 'https://') toast('Nur Web-Links (https://…) oder mailto: sind möglich.'); return; }
    if (selected) document.execCommand('createLink', false, href);
    else document.execCommand('insertHTML', false, `<a href="${esc(href)}">${esc(url)}</a>&nbsp;`);
  } else if (cmd === 'color') {
    document.execCommand('foreColor', false, val);
  } else if (cmd === 'removeFormat') {
    document.execCommand('removeFormat');
    document.execCommand('unlink');
  } else {
    document.execCommand(cmd);
  }
}

function renderGames() {
  const a = analysis();
  const used = usedMap();
  const plan = a.finished ? null : drawPlan(a.next);
  const list = $('#gameList');
  // Fokus im Notizfeld beim Neuaufbau erhalten
  const focusId = document.activeElement && document.activeElement.closest && document.activeElement.closest('li[data-id]');
  const focusSel = focusId ? { id: focusId.dataset.id, cls: document.activeElement.className, pos: document.activeElement.selectionStart } : null;
  list.innerHTML = '';
  const avail = state.pool.filter(g => !used[g.id] && (g.fixed || (g.active && g.weight > 0))).length;
  $('#poolInfo').textContent = `· ${state.pool.length} Spiele, ${avail} verfügbar`;
  if (!state.pool.length) list.innerHTML = '<li class="empty">Noch keine Spiele eingetragen.</li>';

  // Doppelte Festlegungen erkennen
  const fixCount = {};
  state.pool.forEach(g => { if (g.fixed && !used[g.id]) fixCount[g.fixed] = (fixCount[g.fixed] || 0) + 1; });

  state.pool.forEach(g => {
    const li = document.createElement('li');
    li.dataset.id = g.id;
    const u = used[g.id];
    if (u) li.classList.add('used');
    if (!g.active && !g.fixed) li.classList.add('inactive');
    const ch = plan && !u ? chanceOf(g, plan) : 0;
    const pct = ch ? (ch >= 0.995 ? '100 %' : ch < 0.001 ? '<0,1 %' : (ch * 100).toFixed(ch < 0.1 ? 1 : 0).replace('.', ',') + ' %') : '–';
    const hasNotes = !!notesText(g.notes);
    const conflict = g.fixed && !u && fixCount[g.fixed] > 1;
    li.innerHTML = `
      <div class="grow">
        ${u ? `<span class="tag">${gameLabel(u)}</span>` : ''}
        <input class="gname" type="text" value="${esc(g.name)}" title="Name ändern">
      </div>
      <label class="fld" title="Gewicht für die Zufallsauslosung (1 = normal, 2 = doppelt so wahrscheinlich, 0 = nie zufällig)">
        Gewicht <input class="gweight" type="number" min="0" step="0.5" value="${g.weight}" ${g.fixed ? 'disabled' : ''}>
      </label>
      <label class="fld ${conflict ? 'conflict' : ''}" title="${conflict ? 'Achtung: mehrere Spiele sind auf diese Nummer festgelegt!' : 'Spiel fest auf eine Spielnummer legen'}">
        Fest auf <select class="gfixed">${fixedOptions(g.fixed)}</select>
      </label>
      <span class="chance ${ch >= 0.995 ? 'sure' : ''}" title="Chance bei der nächsten Auslosung">${pct}</span>
      <label class="chk" title="Nimmt an der Zufallsauslosung teil"><input type="checkbox" ${g.active ? 'checked' : ''} ${g.fixed ? 'disabled' : ''}> im Topf</label>
      <button class="small notes-btn ${hasNotes ? 'has' : ''} ${openNotes.has(g.id) ? 'open' : ''}" data-act="notes" title="${hasNotes ? 'Anmerkungen ansehen/bearbeiten' : 'Anmerkungen hinzufügen (Regeln, Technik …)'}">📝</button>
      ${u
        ? `<button class="small" data-act="release" title="Zurück in den Topf">↺</button>`
        : `<button class="small" data-act="pick" title="Ohne Zufall als ${a.finished ? 'nächstes Spiel' : gameLabel(a.next)} präsentieren" ${a.finished ? 'disabled' : ''}>▶</button>`}
      <button class="small" data-act="del" title="Löschen">✕</button>
      ${openNotes.has(g.id) ? `<div class="notes-editor">
        <div class="ntools">
          <button type="button" class="small" data-cmd="bold" title="Fett (Strg+B)"><b>F</b></button>
          <button type="button" class="small" data-cmd="italic" title="Kursiv (Strg+I)"><i>K</i></button>
          <button type="button" class="small" data-cmd="underline" title="Unterstrichen (Strg+U)"><u>U</u></button>
          <span class="nsep"></span>
          <button type="button" class="small" data-cmd="insertUnorderedList" title="Aufzählung">• Liste</button>
          <button type="button" class="small" data-cmd="insertOrderedList" title="Nummerierte Liste">1. Liste</button>
          <span class="nsep"></span>
          ${NOTE_COLORS.map(([c, n]) => `<button type="button" class="swatch" data-color="${c}" title="Textfarbe ${n}" style="--c:${c}"></button>`).join('')}
          <span class="nsep"></span>
          <button type="button" class="small" data-cmd="link" title="Markierten Text verlinken">🔗 Link</button>
          <button type="button" class="small" data-cmd="removeFormat" title="Formatierung des markierten Texts entfernen">✖ Format</button>
        </div>
        <div class="gnotes" contenteditable="true" spellcheck="true" data-placeholder="Regeln, Ablauf, technische Notizen … (wird auf dem Scoreboard über „📝 Infos“ angezeigt). Links (https://…) werden automatisch klickbar.">${cleanHtml(g.notes)}</div>
      </div>` : ''}`;

    $('.gname', li).addEventListener('change', e => { g.name = e.target.value.trim() || g.name; save(); renderAll(); });
    $('.gweight', li).addEventListener('change', e => {
      const v = parseFloat(String(e.target.value).replace(',', '.'));
      g.weight = Number.isFinite(v) ? Math.max(0, v) : 1; save(); renderAll();
    });
    $('.gfixed', li).addEventListener('change', e => { g.fixed = e.target.value; save(); renderAll(); });
    $('.chk input', li).addEventListener('change', e => { g.active = e.target.checked; save(); renderAll(); });
    const ta = $('.gnotes', li);
    if (ta) bindNotesEditor(ta, li, g);
    li.addEventListener('click', e => {
      const act = e.target.dataset && e.target.dataset.act;
      if (act === 'del') {
        if (!confirm(`„${g.name}“ löschen?`)) return;
        state.pool = state.pool.filter(x => x !== g);
        for (const [n, id] of Object.entries(state.drawn)) if (id === g.id) delete state.drawn[n];
        save(); renderAll();
      } else if (act === 'release') {
        for (const [n, id] of Object.entries(state.drawn)) if (id === g.id) delete state.drawn[n];
        save(); renderAll();
      } else if (act === 'pick') {
        if (analysis().mbPending) { toast('Zuerst den Matchball ankündigen (Button „🔥 Matchball“).'); return; }
        assignAndPresent(g);
      } else if (act === 'notes') {
        openNotes.has(g.id) ? openNotes.delete(g.id) : openNotes.add(g.id);
        renderGames();
        const t = $(`li[data-id="${g.id}"] .gnotes`); t && t.focus();
      }
    });
    list.appendChild(li);
  });
  if (focusSel) {
    const el = $(`li[data-id="${focusSel.id}"] .${focusSel.cls.split(' ')[0]}`);
    if (el) { el.focus(); try { if (el.setSelectionRange) el.setSelectionRange(focusSel.pos, focusSel.pos); } catch (e) { /* */ } }
  }

  // Kopfbereich
  const nm = a.finished ? null : drawnName(a.next);
  $('#drawHeading').textContent = a.finished ? 'Show beendet' : gameLabel(a.next);
  let cur;
  if (a.finished) cur = 'Alle Spiele entschieden.';
  else if (a.mbPending) cur = '<span class="current-name">Matchball!</span> Erst den Matchball ankündigen, dann auslosen.';
  else if (nm) cur = `Ausgelost: <span class="current-name">${esc(nm)}</span>`;
  else if (plan && plan.fixed) cur = `Fest eingeplant: <span class="current-name">${esc(plan.fixed.name)}</span>`;
  else if (plan && !plan.cands.length) cur = '<span class="warn">Kein Spiel verfügbar – bitte Spiele eintragen oder in den Topf legen.</span>';
  else cur = 'Noch kein Spiel ausgelost.';
  if (plan && plan.conflict) cur += `<br><span class="warn">Achtung: ${plan.conflict.length} Spiele sind auf ${gameLabel(a.next)} festgelegt – es wird „${esc(plan.fixed.name)}“ genommen.</span>`;
  $('#drawCurrent').innerHTML = cur;
  const spec = drawButtonSpec(a);
  const bd = $('#btnDraw');
  bd.textContent = spec.text;
  bd.disabled = spec.disabled;
  bd.className = 'big ' + (spec.cls || 'primary');
  $('#btnReplay').disabled = !state.lastIntro;
}

function addGames(items, { updateNotes = false } = {}) {
  const byName = new Map(state.pool.map(g => [g.name.toLowerCase(), g]));
  let n = 0, upd = 0;
  items.forEach(it => {
    const g = normGame(typeof it === 'string' ? { name: it } : it);
    if (!g.name) return;
    const old = byName.get(g.name.toLowerCase());
    if (old) {
      if (updateNotes && g.notes && g.notes !== old.notes) { old.notes = g.notes; upd++; }
      return;
    }
    byName.set(g.name.toLowerCase(), g);
    g.id = uid();
    state.pool.push(g);
    n++;
  });
  save(); renderAll();
  addGames.updated = upd;
  return n;
}

// Text aus Excel/Google Sheets (Tab-getrennt, ggf. mit Anführungszeichen) → [{name, notes}]
function parseTable(text) {
  text = String(text || '').replace(/\r\n?/g, '\n');
  const rows = [];
  let row = [], cell = '', i = 0, quoted = false, atStart = true;
  while (i < text.length) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 2; continue; }
        quoted = false; i++; continue;
      }
      cell += c; i++; continue;
    }
    if (c === '"' && atStart) { quoted = true; atStart = false; i++; continue; }
    if (c === '\t') { row.push(cell); cell = ''; atStart = true; i++; continue; }
    if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; atStart = true; i++; continue; }
    cell += c; atStart = false; i++;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows
    .map(r => ({ name: (r[0] || '').trim(), notes: r.slice(1).map(x => x.trim()).filter(Boolean).join('\n') }))
    .filter(r => r.name);
}

function importTable(text) {
  const items = parseTable(text);
  if (!items.length) return false;
  const n = addGames(items, { updateNotes: true });
  const u = addGames.updated;
  const withNotes = items.filter(i => i.notes).length;
  let msg = `${n} Spiel${n === 1 ? '' : 'e'} hinzugefügt`;
  if (withNotes) msg += ` (${withNotes} mit Erklärung)`;
  if (u) msg += `, bei ${u} vorhandenen die Anmerkung aktualisiert`;
  const skipped = items.length - n - u;
  if (skipped > 0) msg += `, ${skipped} schon vorhanden`;
  toast(msg + '.');
  return true;
}

function randomFloat() {
  const a = new Uint32Array(1); crypto.getRandomValues(a);
  return a[0] / 4294967296;
}

function drawGame() {
  const a = analysis();
  if (a.finished) return;
  if (a.mbPending) { announceMatchball(); return; }
  if (state.drawn[a.next]) {
    if (!confirm(`Für ${gameLabel(a.next)} wurde bereits „${drawnName(a.next)}“ ausgelost.\nNeu auslosen? (Das alte Spiel kommt zurück in den Topf.)`)) return;
    delete state.drawn[a.next];
  }
  const plan = drawPlan(a.next);
  let pick = plan.fixed;
  if (!pick) {
    if (!plan.cands.length) { toast('Keine Spiele mehr im Topf – bitte unter „Spielauswahl“ welche eintragen.'); switchView('games'); return; }
    let r = randomFloat() * plan.total;
    pick = plan.cands[plan.cands.length - 1];
    for (const g of plan.cands) { r -= g.weight; if (r < 0) { pick = g; break; } }
  }
  assignAndPresent(pick);
}

function announceMatchball() {
  const a = analysis();
  state.mbDone[a.next] = true;
  state.pie = false; state.info = false;
  save(); renderAll();
  present({ t1: 'MATCHBALL', t2: 'MATCHBALL' });
}

function assignAndPresent(g) {
  const a = analysis();
  if (a.finished) return;
  state.drawn[a.next] = g.id;
  state.pie = false;
  // Anmerkungen automatisch öffnen (erscheinen, sobald die Animation vorbei ist)
  state.info = state.settings.autoInfo !== false && !!notesText(g.notes);
  save(); renderAll();
  present({ t1: a.next === STECHEN ? 'STECHEN' : `SPIEL ${a.next}`, t2: g.name });
}

function present(spec) {
  state.lastIntro = spec;
  save(); renderGames();
  const remote = displayConnected();
  if (bc) bc.postMessage({ type: 'intro', spec });
  Intro.play(spec, { sound: !remote });
}

/* ---------------------------------------------------------
   SPIEL-ANIMATION
   Nachbau von „6 Rocket League.mov“ (8,8 s @ 25 fps)
   --------------------------------------------------------- */
const Intro = (() => {
  const el = $('#intro');
  const audio = new Audio('assets/f8.wav');
  audio.preload = 'auto';
  let anims = [];
  let raf = 0;
  let held = false;
  const T = 8800;               // Gesamtdauer
  const HOLD = 7350;            // hier wird bei „stehen lassen“ angehalten
  const ZOOM_START = 7650;
  // Dreh-Zeitpunkte (Emblem dreht sich einmal komplett um die Hochachse)
  const F0 = 3330, F90 = 3540, F270 = 3880, F360 = 4060;

  function kf(element, frames, easing = 'ease-in-out') {
    const k = frames.map(([t, p, e]) => ({ offset: Math.min(1, t / T), easing: e || easing, ...p }));
    if (k[0].offset !== 0) k.unshift({ ...k[0], offset: 0 });
    if (k[k.length - 1].offset !== 1) k.push({ ...k[k.length - 1], offset: 1 });
    const a = element.animate(k, { duration: T, fill: 'both' });
    anims.push(a);
    return a;
  }

  // Text in den Pill einpassen (mehrzeilig, möglichst groß)
  const canvas = document.createElement('canvas').getContext('2d');
  function layoutText(text, { maxW = 560, maxH = 290, maxF = 150, maxLines = 3 } = {}) {
    const words = text.toUpperCase().split(/\s+/).filter(Boolean);
    const LH = 0.92;
    canvas.font = '100px "Russo One"';
    const width = s => canvas.measureText(s).width / 100 + 0.12;  // + Rand für die Silberkontur
    let best = { size: 0, lines: [words.join(' ')] };
    const tryLines = lines => {
      const w = Math.max(...lines.map(width));
      const size = Math.min(maxF, maxW / w, maxH / (lines.length * LH));
      if (size > best.size) best = { size, lines };
    };
    tryLines([words.join(' ')]);
    if (maxLines > 1) for (let i = 1; i < words.length; i++) {
      tryLines([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
      if (maxLines > 2) for (let j = i + 1; j < words.length; j++)
        tryLines([words.slice(0, i).join(' '), words.slice(i, j).join(' '), words.slice(j).join(' ')]);
    }
    return best;
  }
  function setText(node, text, opts) {
    const lay = layoutText(text, opts);
    node.innerHTML = lay.lines.map(l => `<span>${esc(l)}</span>`).join('');
    node.style.fontSize = lay.size.toFixed(1) + 'px';
  }

  const tr = (o = {}) => {
    const { x = 0, y = 0, s = 1, rx = 0, ry = 0, rz = 0, p = 0 } = o;
    return `${p ? `perspective(${p}px) ` : ''}translate(${x}px, ${y}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s})`;
  };

  function build(spec) {
    anims.forEach(a => a.cancel());
    anims = [];
    const em = $('#emblem'), wob = $('#wob'), flip = $('#flip'), fade = $('#introFade');
    const L = $('#laurelL'), R = $('#laurelR');
    const ring = $('#ring'), pill = $('#pill'), flash = $('#flash');
    const t1 = $('#t1'), t2 = $('#t2');

    setText(t1, spec.t1, { maxW: 640, maxH: 170, maxF: 150, maxLines: 1 });
    setText(t2, spec.t2, { maxW: 600, maxH: 300, maxF: 150, maxLines: 3 });

    em.style.transformOrigin = '552px 270px';
    wob.style.transformOrigin = '552px 270px';
    flip.style.transformOrigin = '552px 265px';
    ring.style.transformOrigin = '50% 50%';

    // Gesamtes Emblem: klein → groß → schrumpft → Ruhe → Zoom in die Kamera
    kf(em, [
      [0,    { transform: tr({ s: 0.62 }) }],
      [200,  { transform: tr({ s: 0.70 }) }],
      [420,  { transform: tr({ s: 1.45 }) }],
      [1050, { transform: tr({ s: 1.40 }) }],
      [1650, { transform: tr({ s: 1.00 }) }],
      [2300, { transform: tr({ s: 0.74 }) }],
      // Zoom in die Kamera: ein einziger, gleichmäßig beschleunigender Flug
      [ZOOM_START, { transform: tr({ s: 0.72 }) }, 'cubic-bezier(.45,0,.9,.55)'],
      [T,    { transform: tr({ s: 5.6, y: 110 }) }],
    ]);
    // Ausblenden: weich, beginnt erst während des Zooms
    kf(fade, [
      [0,    { opacity: 1 }],
      [ZOOM_START + 300, { opacity: 1 }, 'cubic-bezier(.3,0,.7,1)'],
      [T,    { opacity: 0 }],
    ]);

    // Wackeln / Kippen
    kf(wob, [
      [0,    { transform: tr({ p: 2000 }) }],
      [1100, { transform: tr({ p: 2000 }) }],
      [1500, { transform: tr({ p: 2000, rz: -2, ry: 6 }) }],
      [2300, { transform: tr({ p: 2000, rz: 2, ry: -6 }) }],
      [3000, { transform: tr({ p: 2000, rz: -3, ry: 8, rx: 3 }) }],
      [F0,   { transform: tr({ p: 2000, rz: 0, ry: 0 }) }],
      [F360, { transform: tr({ p: 2000, rz: 0, ry: 0 }) }],
      [4500, { transform: tr({ p: 2000, rz: -3, ry: 12, rx: 5 }) }],
      [5300, { transform: tr({ p: 2000, rz: 2, ry: -10, rx: -5 }) }],
      [6100, { transform: tr({ p: 2000, rz: -2, ry: 10, rx: 3 }) }],
      [6900, { transform: tr({ p: 2000, rz: 1, ry: -6, rx: -2 }) }],
      [ZOOM_START, { transform: tr({ p: 2000 }) }],
      [T,    { transform: tr({ p: 2000 }) }],
    ]);

    // Die große Drehung: ganzes Emblem einmal um 360° (Vorderseite → gelbe Rückseite → neue Vorderseite)
    kf(flip, [
      [0,    { transform: tr({ p: 1400, ry: 0 }) }],
      [F0,   { transform: tr({ p: 1400, ry: 0 }) }, 'ease-in'],
      [F90,  { transform: tr({ p: 1400, ry: 90 }) }, 'linear'],
      [F270, { transform: tr({ p: 1400, ry: 270 }) }, 'ease-out'],
      [F360, { transform: tr({ p: 1400, ry: 360 }) }],
      [T,    { transform: tr({ p: 1400, ry: 360 }) }],
    ]);

    // Lorbeeren: überkreuzt in der Mitte → fahren auseinander
    kf(L, [
      [0,   { transform: tr({ x: 470, rz: 18 }), opacity: 0 }],
      [60,  { transform: tr({ x: 450, rz: 14 }), opacity: 1 }],
      [180, { transform: tr({ x: 383, rz: 0 }), opacity: 1 }],
      [260, { transform: tr({ x: 383 }), opacity: 1 }],
      [420, { transform: tr({ x: 0 }), opacity: 1 }],
      [T,   { transform: tr({ x: 0 }), opacity: 1 }],
    ], 'cubic-bezier(.3,.7,.3,1)');
    kf(R, [
      [0,   { transform: tr({ x: -470, rz: -18 }), opacity: 0 }],
      [60,  { transform: tr({ x: -450, rz: -14 }), opacity: 1 }],
      [180, { transform: tr({ x: -383, rz: 0 }), opacity: 1 }],
      [260, { transform: tr({ x: -383 }), opacity: 1 }],
      [420, { transform: tr({ x: 0 }), opacity: 1 }],
      [T,   { transform: tr({ x: 0 }), opacity: 1 }],
    ], 'cubic-bezier(.3,.7,.3,1)');

    // Goldener Ring: fliegt riesig herein, dreht sich und legt sich um den Schriftzug
    kf(ring, [
      [0,    { transform: tr({ p: 1600, s: 3.4, ry: -20, rz: -8 }), opacity: 0 }],
      [100,  { transform: tr({ p: 1600, s: 3.0, ry: -10, rz: -6 }), opacity: 1 }],
      [340,  { transform: tr({ p: 1600, s: 1.9, x: 20, ry: 0, rz: -3 }), opacity: 1 }, 'linear'],
      // 1. Drehung: einmal komplett herum
      [600,  { transform: tr({ p: 1600, s: 1.35, x: 120, ry: 90, rz: 0 }), opacity: 1 }, 'linear'],
      [960,  { transform: tr({ p: 1600, s: 1.12, x: 30, ry: 180, rz: 2 }), opacity: 1 }, 'linear'],
      [1100, { transform: tr({ p: 1600, s: 1.06, x: 60, ry: 270, rz: 1 }), opacity: 1 }, 'linear'],
      [1240, { transform: tr({ p: 1600, s: 1.03, x: 10, ry: 360, rz: 0 }), opacity: 1 }, 'ease-out'],
      // 2. Drehung: stoppt auf halber Strecke …
      [1520, { transform: tr({ p: 1600, s: 1.0, x: 110, ry: 435, rz: -2 }), opacity: 1 }, 'ease-in-out'],
      // … und dreht zurück
      [1920, { transform: tr({ p: 1600, s: 1.0, x: 0, ry: 360, rz: 0 }), opacity: 1 }],
      [T,    { transform: tr({ p: 1600, s: 1.0, ry: 360 }), opacity: 1 }],
    ]);

    // Goldene Füllung wischt von links herein
    kf(pill, [
      [0,    { clipPath: 'inset(0 100% 0 0 round 210px)', opacity: 0 }],
      [1900, { clipPath: 'inset(0 100% 0 0 round 210px)', opacity: 1 }],
      [2350, { clipPath: 'inset(0 0% 0 0 round 210px)', opacity: 1 }],
      [T,    { clipPath: 'inset(0 0% 0 0 round 210px)', opacity: 1 }],
    ], 'cubic-bezier(.5,0,.3,1)');

    // Lichtschein auf der gelben Rückseite
    kf(flash, [
      [0,    { opacity: 0 }],
      [F90,  { opacity: 0 }],
      [F90 + 60, { opacity: 0.95 }],
      [F270 - 40, { opacity: 0.95 }],
      [F270, { opacity: 0 }],
      [T,    { opacity: 0 }],
    ], 'linear');

    // Vorderseite 1: „SPIEL X“ – zoomt heran, dreht mit, verschwindet bei 90° (Kante)
    kf(t1, [
      [0,    { transform: tr({ s: 0.3 }), opacity: 0, filter: 'blur(0px)' }],
      [270,  { transform: tr({ s: 0.3 }), opacity: 0, filter: 'blur(2px)' }],
      [330,  { transform: tr({ s: 0.6 }), opacity: 1, filter: 'blur(2px)' }],
      [470,  { transform: tr({ s: 1.35 }), opacity: 1, filter: 'blur(5px)' }],
      [600,  { transform: tr({ s: 1.12 }), opacity: 1, filter: 'blur(1px)' }],
      [760,  { transform: tr({ s: 1.0 }), opacity: 1, filter: 'blur(0px)' }],
      [F90 - 1, { transform: tr({ s: 1.0 }), opacity: 1, filter: 'blur(0px)' }, 'step-end'],
      [F90,  { transform: tr({ s: 1.0 }), opacity: 0, filter: 'blur(0px)' }],
      [T,    { transform: tr({ s: 1.0 }), opacity: 0, filter: 'blur(0px)' }],
    ]);

    // Vorderseite 2: Spielname – erscheint, wenn die Vorderseite wieder kommt (270°)
    kf(t2, [
      [0,    { transform: tr({ s: 1.0 }), opacity: 0 }],
      [F270 - 1, { transform: tr({ s: 1.0 }), opacity: 0 }, 'step-end'],
      [F270, { transform: tr({ s: 1.0 }), opacity: 1 }],
      [T,    { transform: tr({ s: 1.0 }), opacity: 1 }],
    ]);

    anims.forEach(a => a.pause());
  }

  function introSpeed() { const v = +state.settings.speed; return v >= 0.5 && v <= 1.5 ? v : 0.85; }

  function bgClass() { return 'bg-' + (state.settings.bg || 'dark'); }

  async function play(spec, { sound = true } = {}) {
    try { await document.fonts.load('100px "Russo One"'); } catch (e) { /* egal */ }
    el.className = 'intro ' + bgClass();
    el.hidden = false;
    fitAll();
    build(spec);
    held = false;
    audio.pause();
    audio.currentTime = 0;
    audio.volume = Math.max(0, Math.min(1, +state.settings.vol));
    audio.muted = !sound;
    const p = audio.play();
    if (p && p.catch) p.catch(() => {});
    const rate = introSpeed();
    anims.forEach(a => { a.playbackRate = rate; a.currentTime = 0; a.play(); });
    cancelAnimationFrame(raf);
    const tick = () => {
      const t = anims[0] ? anims[0].currentTime : T;
      if (state.settings.introEnd === 'hold' && !held && t >= HOLD) {
        held = true;
        anims.forEach(a => { a.pause(); a.currentTime = HOLD; });
      }
      if (t >= T) { close(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function close() {
    cancelAnimationFrame(raf);
    el.hidden = true;
    anims.forEach(a => a.cancel());
    anims = [];
    audio.pause();
  }

  function command(cmd) {
    if (el.hidden) return;
    if (cmd === 'continue' && held) {
      held = false;
      anims.forEach(a => { a.playbackRate = introSpeed(); a.currentTime = ZOOM_START - 50; a.play(); });
    } else if (cmd === 'skip') {
      close();
    }
  }

  el.addEventListener('click', () => {
    if (held) { command('continue'); bc && bc.postMessage({ type: 'introCmd', cmd: 'continue' }); }
  });

  return { play, close, command, isOpen: () => !el.hidden, isHeld: () => held };
})();

/* ---------------------------------------------------------
   Aktionen
   --------------------------------------------------------- */
function win(p) {
  const a = analysis();
  if (a.finished) return;
  if (a.stechen) state.tiebreak = p;
  else { state.results.push(p); pieFreshGame = state.results.length; }
  state.info = false;
  save(); renderAll();
}
function undo() {
  if (state.tiebreak !== null) {
    if (!confirm(`Stechen (${state.names[state.tiebreak]}) rückgängig machen?`)) return;
    state.tiebreak = null;
    save(); renderAll();
    return;
  }
  if (!state.results.length) return;
  const n = state.results.length;
  const last = state.results[n - 1];
  if (!confirm(`Spiel ${n} (${state.names[last]}, ${n} Punkte) rückgängig machen?`)) return;
  state.results.pop();
  for (const k of Object.keys(state.mbDone)) if (+k > n) delete state.mbDone[k];
  save(); renderAll();
}
function togglePie(force) {
  state.pie = force === undefined ? !state.pie : force;
  if (state.pie) state.info = false;
  save(); renderPie(); renderInfo();
}
function toggleInfo(force) {
  if (!currentGame()) { state.info = false; renderInfo(); return; }
  state.info = force === undefined ? !state.info : force;
  if (state.info) state.pie = false;
  save(); renderPie(); renderInfo();
}
function switchView(v) {
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === v));
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  fitAll();
}
function togglePresent() {
  const on = !document.body.classList.contains('present');
  document.body.classList.toggle('present', on);
  if (on) {
    switchView('scoreboard');
    document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
  } else if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  setTimeout(fitAll, 50);
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && !IS_DISPLAY) document.body.classList.remove('present');
  setTimeout(fitAll, 50);
});

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

/* ---------------------------------------------------------
   Einstellungen
   --------------------------------------------------------- */
function renderSettings() {
  const n0 = $('#setName0'), n1 = $('#setName1');
  if (document.activeElement !== n0) n0.value = state.names[0];
  if (document.activeElement !== n1) n1.value = state.names[1];
  $('#setBg').value = state.settings.bg;
  $('#setVol').value = state.settings.vol;
  $('#setEnd').value = state.settings.introEnd;
  $('#setAutoInfo').checked = state.settings.autoInfo !== false;
  $('#setGames').value = String(GAMES);
  $('#setSpeed').value = state.settings.speed || 0.85;
  $('#speedVal').textContent = Math.round((state.settings.speed || 0.85) * 100) + ' %';
}

function renderAll() {
  syncGames();
  renderBoard();
  renderPie();
  renderInfo();
  renderControls();
  renderGames();
  renderSettings();
}

/* ---------------------------------------------------------
   Events
   --------------------------------------------------------- */
function bind() {
  $$('.tab').forEach(t => t.addEventListener('click', () => switchView(t.dataset.view)));
  $('#win0').addEventListener('click', () => win(0));
  $('#win1').addEventListener('click', () => win(1));
  $('#btnUndo').addEventListener('click', undo);
  $('#btnPie').addEventListener('click', () => togglePie());
  $('#btnInfo').addEventListener('click', () => toggleInfo());
  $('#pieOverlay').addEventListener('click', () => togglePie(false));
  $('#infoOverlay').addEventListener('click', e => {
    const a = e.target.closest('a');
    if (a) {
      e.stopPropagation();
      if (a.classList.contains('path')) {
        e.preventDefault();
        const p = a.dataset.path;
        (navigator.clipboard ? navigator.clipboard.writeText(p) : Promise.reject())
          .then(() => toast('Pfad kopiert – im Explorer in die Adresszeile einfügen.'))
          .catch(() => toast('Pfad: ' + p));
      }
      return;
    }
    toggleInfo(false);
  });
  $('#btnDraw').addEventListener('click', drawGame);
  $('#btnDraw2').addEventListener('click', drawGame);
  $('#btnReplay').addEventListener('click', () => { if (state.lastIntro) present(state.lastIntro); });
  $('#btnPresent').addEventListener('click', togglePresent);
  $('#btnDisplay').addEventListener('click', () => {
    window.open(location.pathname + '?display', 'sdm-display', 'popup,width=1280,height=832');
  });

  $('#addForm').addEventListener('submit', e => {
    e.preventDefault();
    const inp = $('#addName');
    if (addGames([inp.value])) inp.value = '';
    else if (inp.value.trim()) toast('Dieses Spiel steht schon in der Liste.');
    inp.focus();
  });
  $('#btnBulk').addEventListener('click', () => {
    if (importTable($('#bulkText').value)) $('#bulkText').value = '';
  });
  // Mehrzeiliges / Tab-getrenntes Einfügen direkt ins „Neues Spiel“-Feld → sofort übernehmen
  $('#addName').addEventListener('paste', e => {
    const text = e.clipboardData && e.clipboardData.getData('text/plain');
    if (!text || !/[\t\n]/.test(text.replace(/\s+$/, ''))) return;
    e.preventDefault();
    importTable(text);
  });
  $('#btnExport').addEventListener('click', () => {
    const pool = state.pool.map(({ name, active, weight, fixed, notes, notesFmt }) => ({ name, active, weight, fixed, notes, notesFmt }));
    const blob = new Blob([JSON.stringify({ pool }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sdm-spiele.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('#fileImport').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    const txt = await f.text();
    let items;
    try {
      const j = JSON.parse(txt);
      items = j.pool || j;
    } catch { items = txt.split(/\r?\n/); }
    const n = addGames(items);
    toast(`${n} Spiel${n === 1 ? '' : 'e'} importiert.`);
    e.target.value = '';
  });
  $('#btnResetDraws').addEventListener('click', () => {
    if (!confirm('Alle Auslosungen zurücksetzen? Alle Spiele kommen zurück in den Topf.')) return;
    state.drawn = {}; state.mbDone = {}; save(); renderAll();
  });

  $('#setName0').addEventListener('input', e => { state.names[0] = e.target.value || 'Spieler 1'; save(); renderAll(); });
  $('#setName1').addEventListener('input', e => { state.names[1] = e.target.value || 'Spieler 2'; save(); renderAll(); });
  $('#btnSwap').addEventListener('click', () => {
    if (state.results.length && !confirm('Seiten tauschen? Die bisherigen Punkte wandern mit den Namen mit.')) return;
    state.names.reverse();
    state.results = state.results.map(w => 1 - w);
    if (state.tiebreak !== null) state.tiebreak = 1 - state.tiebreak;
    lastRendered = null;
    save(); renderAll();
  });
  $('#setBg').addEventListener('change', e => { state.settings.bg = e.target.value; save(); });
  $('#setVol').addEventListener('input', e => { state.settings.vol = +e.target.value; save(); });
  $('#setEnd').addEventListener('change', e => { state.settings.introEnd = e.target.value; save(); });
  $('#setSpeed').addEventListener('input', e => { state.settings.speed = +e.target.value; $('#speedVal').textContent = Math.round(state.settings.speed * 100) + ' %'; save(); });
  $('#setGames').addEventListener('change', e => {
    const n = +e.target.value;
    if (n === GAMES) return;
    const played = state.results.length;
    if (played > n) {
      toast(`Es wurden schon ${played} Spiele gespielt – das passt nicht in eine Show mit ${n} Spielen. Erst „Neue Show starten“ oder Spiele rückgängig machen.`);
      e.target.value = String(GAMES); return;
    }
    const running = played > 0 || Object.keys(state.drawn).length > 0;
    if (running && !confirm(`Die laufende Show auf ${n} Spiele umstellen?\nBisherige Ergebnisse bleiben stehen, Punkte, Matchbälle und Stechen werden neu berechnet.`)) {
      e.target.value = String(GAMES); return;
    }
    state.settings.games = n;
    if (state.tiebreak !== null && !(played === n)) state.tiebreak = null;
    for (const k of Object.keys(state.drawn)) if (k !== STECHEN && +k > n) delete state.drawn[k];
    for (const k of Object.keys(state.mbDone)) if (k !== STECHEN && +k > n) delete state.mbDone[k];
    syncGames();
    save(); renderAll();
    const off = state.pool.filter(g => g.fixed && g.fixed !== STECHEN && +g.fixed > n).length;
    toast(`Show auf ${n} Spiele umgestellt (${TOTAL} Punkte).` + (off ? ` Achtung: ${off} Spiel${off === 1 ? ' ist' : 'e sind'} auf eine Nummer über ${n} festgelegt.` : ''));
  });
  $('#setAutoInfo').addEventListener('change', e => { state.settings.autoInfo = e.target.checked; save(); });
  $('#btnTestIntro').addEventListener('click', () => {
    Intro.play(state.lastIntro || { t1: 'SPIEL 6', t2: 'Rocket League' }, { sound: true });
  });
  $('#btnResetShow').addEventListener('click', () => {
    if (!confirm('Neue Show starten?\nAlle Punkte und Auslosungen werden gelöscht. Spiele-Pool und Namen bleiben erhalten.')) return;
    state.results = []; state.tiebreak = null; state.drawn = {}; state.mbDone = {};
    state.pie = false; state.info = false; state.lastIntro = null;
    lastRendered = null;
    save(); renderAll();
  });

  document.addEventListener('keydown', e => {
    if (e.target.matches('input, textarea, select') || e.target.isContentEditable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (Intro.isOpen()) {
      if (e.key === 'Escape') { Intro.close(); bc && bc.postMessage({ type: 'introCmd', cmd: 'skip' }); }
      else if ((e.key === ' ' || e.key === 'Enter') && Intro.isHeld()) {
        Intro.command('continue'); bc && bc.postMessage({ type: 'introCmd', cmd: 'continue' });
      }
      e.preventDefault();
      return;
    }
    if (IS_DISPLAY) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === '1') win(0);
    else if (k === 'arrowright' || k === '2') win(1);
    else if (k === 'backspace') { e.preventDefault(); undo(); }
    else if (k === 'd') togglePie();
    else if (k === 'i') toggleInfo();
    else if (k === 's') drawGame();
    else if (k === 'p') togglePresent();
    else if (k === 'escape') {
      if (state.pie) togglePie(false);
      else if (state.info) toggleInfo(false);
      else if (document.body.classList.contains('present')) togglePresent();
    }
    else return;
    e.preventDefault();
  });
}

/* ---------------------------------------------------------
   Start
   --------------------------------------------------------- */
function init() {
  if (IS_DISPLAY) {
    document.body.classList.add('display');
    document.title = 'SDM Zentrale – Anzeige';
    const gate = $('#displayGate');
    gate.hidden = false;
    gate.addEventListener('click', () => {
      gate.hidden = true;
      // Ton „freischalten“ (Autoplay-Regeln der Browser)
      const a = new Audio('assets/f8.wav'); a.muted = true; a.play().then(() => a.pause()).catch(() => {});
      document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
    });
  }
  buildBoard();
  bind();
  if (!state.pool.length && !localStorage.getItem(STORE_KEY)) {
    state.pool = ['Rocket League', 'Blamieren oder Kassieren', 'Wer weiß mehr?', 'Bierdeckel werfen', 'Sackhüpfen']
      .map(name => normGame({ name }));
  }
  renderAll();
  fitAll();
  document.fonts && document.fonts.ready.then(() => { renderBoard(); fitAll(); });
}
init();
})();
