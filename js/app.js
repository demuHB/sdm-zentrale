/* =========================================================
   SDM Zentrale – Showsteuerung für „Schlag den Mulert“
   Reines HTML/CSS/JS, keine Abhängigkeiten.
   ========================================================= */
(() => {
'use strict';

const GAMES = 20;
const TOTAL = GAMES * (GAMES + 1) / 2;            // 210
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
  settings: { bg: 'dark', vol: 0.9, introEnd: 'zoom', autoInfo: true, speed: 0.85, v: 2 },
  pie: false,
  info: false,
});

let state = load();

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
    notes: g.notes || '',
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
const winTiles = [[], []];

function buildBoard() {
  const top = $('#topTiles');
  for (let i = 0; i < GAMES; i++) {
    const t = document.createElement('div');
    t.className = 'tile';
    t.textContent = i + 1;
    t.style.left = (242 + (i % 10) * 80) + 'px';
    t.style.top = (i < 10 ? 28 : 88) + 'px';
    top.appendChild(t);
    topTiles.push(t);
  }
  const cols = [[186, 277, 367, 458], [736, 827, 917, 1008]];
  for (const p of [0, 1]) {
    const box = $('#wins' + p);
    for (let i = 0; i < GAMES; i++) {
      const t = document.createElement('div');
      t.className = 'tile';
      t.textContent = i + 1;
      t.style.left = cols[p][i % 4] + 'px';
      t.style.top = (476 + Math.floor(i / 4) * 69.5) + 'px';
      box.appendChild(t);
      winTiles[p].push(t);
    }
  }
}

function scoreHTML(n) {
  return String(n).split('').map(c => `<span class="d${c === '0' ? ' z' : ''}">${c}</span>`).join('');
}

let lastRendered = null;   // für Animationen nur bei Änderungen
function renderBoard() {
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
    const txt = cur.game.notes.trim();
    const box = $('#infoText');
    box.classList.toggle('empty', !txt);
    box.textContent = txt || 'Keine Anmerkungen eingetragen.';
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
  h += `<option value="${STECHEN}" ${sel === STECHEN ? 'selected' : ''}>Stechen</option>`;
  return h;
}

const openNotes = new Set();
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
    const hasNotes = !!g.notes.trim();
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
      <button class="small notes-btn ${hasNotes ? 'has' : ''} ${openNotes.has(g.id) ? 'open' : ''}" data-act="notes" title="Anmerkungen (Regeln, Technik …)">📝${hasNotes ? '' : ' +'}</button>
      ${u
        ? `<button class="small" data-act="release" title="Zurück in den Topf">↺</button>`
        : `<button class="small" data-act="pick" title="Ohne Zufall als ${a.finished ? 'nächstes Spiel' : gameLabel(a.next)} präsentieren" ${a.finished ? 'disabled' : ''}>▶</button>`}
      <button class="small" data-act="del" title="Löschen">✕</button>
      ${openNotes.has(g.id) ? `<textarea class="gnotes" rows="4" placeholder="Regeln, Ablauf, technische Notizen … (wird auf dem Scoreboard über „📝 Infos“ angezeigt)">${esc(g.notes)}</textarea>` : ''}`;

    $('.gname', li).addEventListener('change', e => { g.name = e.target.value.trim() || g.name; save(); renderAll(); });
    $('.gweight', li).addEventListener('change', e => {
      const v = parseFloat(String(e.target.value).replace(',', '.'));
      g.weight = Number.isFinite(v) ? Math.max(0, v) : 1; save(); renderAll();
    });
    $('.gfixed', li).addEventListener('change', e => { g.fixed = e.target.value; save(); renderAll(); });
    $('.chk input', li).addEventListener('change', e => { g.active = e.target.checked; save(); renderAll(); });
    const ta = $('.gnotes', li);
    if (ta) {
      ta.addEventListener('input', e => {
        g.notes = e.target.value;
        localStorage.setItem(STORE_KEY, JSON.stringify(state));
        const nb = $('.notes-btn', li);
        nb.classList.toggle('has', !!g.notes.trim());
        nb.textContent = g.notes.trim() ? '📝' : '📝 +';
        clearTimeout(ta._t); ta._t = setTimeout(() => { save(); renderInfo(); }, 400);
      });
    }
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
    if (el) { el.focus(); try { el.setSelectionRange(focusSel.pos, focusSel.pos); } catch (e) { /* */ } }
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
  state.info = state.settings.autoInfo !== false && !!String(g.notes || '').trim();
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
  $('#setSpeed').value = state.settings.speed || 0.85;
  $('#speedVal').textContent = Math.round((state.settings.speed || 0.85) * 100) + ' %';
}

function renderAll() {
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
  $('#infoOverlay').addEventListener('click', () => toggleInfo(false));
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
    const pool = state.pool.map(({ name, active, weight, fixed, notes }) => ({ name, active, weight, fixed, notes }));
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
    if (e.target.matches('input, textarea, select')) return;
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
