/* =========================================================
   Schlag den Mulert – Showsteuerung
   Reines HTML/CSS/JS, keine Abhängigkeiten.
   ========================================================= */
(() => {
'use strict';

const GAMES = 20;
const TOTAL = GAMES * (GAMES + 1) / 2;            // 210
const STORE_KEY = 'sdm.state.v1';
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
  pool: [],             // {id, name, active}
  drawn: {},            // Spielnummer -> Spiel-ID
  settings: { bg: 'white', vol: 0.9, introEnd: 'zoom' },
  pie: false,
});

let state = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s) {
      const d = defaultState();
      return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } };
    }
  } catch (e) { /* ignore */ }
  return defaultState();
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
      case 'intro': if (IS_DISPLAY) Intro.play(data.gameNo, data.name, { sound: true }); break;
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
  const next = played + 1;
  const playedPts = played * (played + 1) / 2;
  const open = TOTAL - playedPts;
  let winner = null;
  if (s[0] > s[1] + open) winner = 0;
  else if (s[1] > s[0] + open) winner = 1;
  const tie = played === GAMES && s[0] === s[1];
  const finished = winner !== null || played >= GAMES;
  const matchball = [false, false];
  if (!finished) {
    for (const p of [0, 1]) {
      const o = 1 - p;
      if (s[p] + next > s[o] + (open - next)) matchball[p] = true;
    }
  }
  return { played, s, next, playedPts, open, winner, tie, finished, matchball };
}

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
    const num = $('#score' + p + ' .num');
    num.innerHTML = scoreHTML(a.s[p]);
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
  // Matchball / Sieg
  for (const p of [0, 1]) {
    const pl = $(`.player.p${p}`);
    const badge = $('#badge' + p);
    pl.classList.toggle('matchball', a.matchball[p]);
    pl.classList.toggle('winner', a.winner === p);
    let html = '';
    if (a.winner === p) html = '🏆 SIEG';
    else if (a.tie) html = 'GLEICHSTAND';
    else if (a.matchball[p]) html = 'MATCHBALL';
    if (html) badge.innerHTML = html;
    badge.classList.toggle('show', !!html);
  }
  lastRendered = { results: [...state.results], s: a.s };
}

function fitName(el) {
  el.style.fontSize = '';
  el.style.lineHeight = '';
  const max = 500;
  const w = el.scrollWidth;
  if (w > max) {
    const k = max / w;
    el.style.fontSize = (128 * k) + 'px';
  }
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
    // Beschriftung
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
   Steuerleiste
   --------------------------------------------------------- */
function gameById(id) { return state.pool.find(g => g.id === id); }
function drawnName(n) { const g = gameById(state.drawn[n]); return g ? g.name : null; }

function renderControls() {
  const a = analysis();
  for (const p of [0, 1]) {
    const b = $('#win' + p);
    $('.n', b).textContent = state.names[p];
    $('.g', b).textContent = a.finished ? '' : `Spiel ${a.next}`;
    b.disabled = a.finished;
  }
  $('#btnUndo').disabled = a.played === 0;
  let st;
  if (a.winner !== null) st = `<span class="mb">🏆 ${esc(state.names[a.winner])} gewinnt die Show mit ${a.s[a.winner]} : ${a.s[1 - a.winner]}!</span>`;
  else if (a.tie) st = `<span class="mb">Gleichstand ${a.s[0]} : ${a.s[1]} – Stechen!</span>`;
  else {
    const nm = drawnName(a.next);
    st = `<b>Spiel ${a.next}</b>${nm ? ' · ' + esc(nm) : ''} · ${a.next} ${a.next === 1 ? 'Punkt' : 'Punkte'}`;
    const mb = [0, 1].filter(p => a.matchball[p]).map(p => state.names[p]);
    if (mb.length) st += ` · <span class="mb">Matchball ${esc(mb.join(' & '))}</span>`;
  }
  $('#sbStatus').innerHTML = st;
  $('#btnDraw2').disabled = a.finished;
}

function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* ---------------------------------------------------------
   Spielauswahl
   --------------------------------------------------------- */
function usedMap() {
  const m = {};
  for (const [n, id] of Object.entries(state.drawn)) m[id] = +n;
  return m;
}

function renderGames() {
  const a = analysis();
  const used = usedMap();
  const list = $('#gameList');
  list.innerHTML = '';
  const avail = state.pool.filter(g => g.active && !used[g.id]).length;
  $('#poolInfo').textContent = `· ${state.pool.length} Spiele, ${avail} im Topf`;
  if (!state.pool.length) {
    list.innerHTML = '<li class="empty">Noch keine Spiele eingetragen.</li>';
  }
  state.pool.forEach(g => {
    const li = document.createElement('li');
    if (used[g.id]) li.classList.add('used');
    if (!g.active) li.classList.add('inactive');
    li.innerHTML = `
      ${used[g.id] ? `<span class="tag">Spiel ${used[g.id]}</span>` : ''}
      <input class="gname" type="text" value="${esc(g.name)}">
      <label class="chk" title="Nimmt an der Auslosung teil"><input type="checkbox" ${g.active ? 'checked' : ''}> im Topf</label>
      ${used[g.id]
        ? `<button class="small" data-act="release" title="Zurück in den Topf">↺</button>`
        : `<button class="small" data-act="pick" title="Ohne Zufall als Spiel ${a.next} präsentieren" ${a.finished ? 'disabled' : ''}>▶</button>`}
      <button class="small" data-act="del" title="Löschen">✕</button>`;
    $('.gname', li).addEventListener('change', e => {
      g.name = e.target.value.trim() || g.name; save(); renderAll();
    });
    $('.chk input', li).addEventListener('change', e => { g.active = e.target.checked; save(); renderAll(); });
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
        assignAndPresent(g);
      }
    });
    list.appendChild(li);
  });

  // Kopfbereich
  const nm = drawnName(a.next);
  $('#drawHeading').textContent = a.finished ? 'Show beendet' : `Spiel ${a.next}`;
  $('#drawCurrent').innerHTML = a.finished
    ? 'Alle Spiele entschieden.'
    : nm ? `Ausgelost: <span class="current-name">${esc(nm)}</span>` : 'Noch kein Spiel ausgelost.';
  const bd = $('#btnDraw');
  bd.textContent = `🎲 Spiel ${a.next} ${nm ? 'neu ' : ''}auslosen`;
  bd.disabled = a.finished;
  $('#btnReplay').disabled = !nm || a.finished;
}

function addGames(names) {
  const existing = new Set(state.pool.map(g => g.name.toLowerCase()));
  let n = 0;
  names.map(s => s.trim()).filter(Boolean).forEach(name => {
    if (existing.has(name.toLowerCase())) return;
    existing.add(name.toLowerCase());
    state.pool.push({ id: uid(), name, active: true });
    n++;
  });
  save(); renderAll();
  return n;
}

function randomInt(n) {
  const a = new Uint32Array(1); crypto.getRandomValues(a);
  return a[0] % n;
}

function drawGame() {
  const a = analysis();
  if (a.finished) return;
  const used = usedMap();
  if (state.drawn[a.next]) {
    if (!confirm(`Für Spiel ${a.next} wurde bereits „${drawnName(a.next)}“ ausgelost.\nNeu auslosen? (Das alte Spiel kommt zurück in den Topf.)`)) return;
    delete state.drawn[a.next];
  }
  const cands = state.pool.filter(g => g.active && !usedMap()[g.id]);
  if (!cands.length) { toast('Keine Spiele mehr im Topf – bitte unter „Spielauswahl“ welche eintragen.'); switchView('games'); return; }
  assignAndPresent(cands[randomInt(cands.length)]);
}

function assignAndPresent(g) {
  const a = analysis();
  if (a.finished) return;
  state.drawn[a.next] = g.id;
  save(); renderAll();
  present(a.next, g.name);
}

function present(gameNo, name) {
  const remote = displayConnected();
  if (bc) bc.postMessage({ type: 'intro', gameNo, name });
  Intro.play(gameNo, name, { sound: !remote });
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
  const ZOOM_START = 7450;

  // Keyframe-Helfer: [[ms, {props}], ...]
  function kf(element, frames, easing = 'ease-in-out') {
    const k = frames.map(([t, p]) => ({ offset: Math.min(1, t / T), easing, ...p }));
    if (k[0].offset !== 0) k.unshift({ ...k[0], offset: 0 });
    if (k[k.length - 1].offset !== 1) k.push({ ...k[k.length - 1], offset: 1 });
    const a = element.animate(k, { duration: T, fill: 'both' });
    anims.push(a);
    return a;
  }

  // Text in den Pill einpassen (1–3 Zeilen, möglichst groß)
  const canvas = document.createElement('canvas').getContext('2d');
  function layoutName(name) {
    const words = name.toUpperCase().split(/\s+/).filter(Boolean);
    const maxW = 560, maxH = 290, LH = 0.92, MAXF = 150;
    canvas.font = '100px "Russo One"';
    const width = s => canvas.measureText(s).width / 100;
    let best = { size: 0, lines: [name.toUpperCase()] };
    const tryLines = lines => {
      const w = Math.max(...lines.map(width));
      const size = Math.min(MAXF, maxW / w, maxH / (lines.length * LH));
      if (size > best.size) best = { size, lines };
    };
    tryLines([words.join(' ')]);
    for (let i = 1; i < words.length; i++) {
      tryLines([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
      for (let j = i + 1; j < words.length; j++)
        tryLines([words.slice(0, i).join(' '), words.slice(i, j).join(' '), words.slice(j).join(' ')]);
    }
    return best;
  }

  const tr = (o = {}) => {
    const { x = 0, y = 0, s = 1, rx = 0, ry = 0, rz = 0 } = o;
    return `translate(${x}px, ${y}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s})`;
  };

  function build(gameNo, name) {
    anims.forEach(a => a.cancel());
    anims = [];
    const em = $('#emblem'), wob = $('#wob');
    const L = $('#laurelL'), R = $('#laurelR');
    const ring = $('#ring'), pill = $('#pill'), flash = $('#flash');
    const t1 = $('#t1'), t2 = $('#t2');

    t1.textContent = `SPIEL ${gameNo}`;
    const lay = layoutName(name);
    t2.innerHTML = lay.lines.map(l => `<span>${esc(l)}</span>`).join('');
    t2.style.fontSize = lay.size + 'px';

    em.style.transformOrigin = '552px 270px';
    wob.style.transformOrigin = '552px 270px';
    ring.style.transformOrigin = '50% 50%';

    // Gesamtes Emblem: klein → groß → schrumpft → Ruhe → Zoom in die Kamera
    kf(em, [
      [0,    { transform: tr({ s: 0.62 }), filter: 'blur(0px)', opacity: 1 }],
      [200,  { transform: tr({ s: 0.70 }), filter: 'blur(0px)', opacity: 1 }],
      [420,  { transform: tr({ s: 1.45 }), filter: 'blur(0px)', opacity: 1 }],
      [1050, { transform: tr({ s: 1.40 }), filter: 'blur(0px)', opacity: 1 }],
      [1650, { transform: tr({ s: 1.00 }), filter: 'blur(0px)', opacity: 1 }],
      [2300, { transform: tr({ s: 0.74 }), filter: 'blur(0px)', opacity: 1 }],
      [ZOOM_START, { transform: tr({ s: 0.72 }), filter: 'blur(0px)', opacity: 1 }],
      [7900, { transform: tr({ s: 1.45, y: 30 }), filter: 'blur(0px)', opacity: 1 }],
      [8350, { transform: tr({ s: 2.8, y: 60 }), filter: 'blur(4px)', opacity: 0.75 }],
      [T,    { transform: tr({ s: 4.6, y: 90 }), filter: 'blur(14px)', opacity: 0 }],
    ]);

    // Wackeln / Kippen (3D)
    kf(wob, [
      [0,    { transform: tr() }],
      [1100, { transform: tr({ rz: 0 }) }],
      [1500, { transform: tr({ rz: -2, ry: 6 }) }],
      [2300, { transform: tr({ rz: 2, ry: -6 }) }],
      [3000, { transform: tr({ rz: -3, ry: 10, rx: 4 }) }],
      [3700, { transform: tr({ rz: 4, ry: -12, rx: -3 }) }],
      [4500, { transform: tr({ rz: -4, ry: 14, rx: 5 }) }],
      [5300, { transform: tr({ rz: 3, ry: -10, rx: -5 }) }],
      [6100, { transform: tr({ rz: -3, ry: 12, rx: 3 }) }],
      [6900, { transform: tr({ rz: 4, ry: -8, rx: -2 }) }],
      [7500, { transform: tr({ rz: -5, ry: 6, rx: 4 }) }],
      [T,    { transform: tr({ rz: -3, ry: 0 }) }],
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

    // Goldener Ring: fliegt riesig herein, dreht sich (3D) und legt sich um den Schriftzug
    kf(ring, [
      [0,    { transform: tr({ s: 3.4, ry: -55, rz: -15 }), opacity: 0 }],
      [100,  { transform: tr({ s: 3.0, ry: -45, rz: -12 }), opacity: 1 }],
      [300,  { transform: tr({ s: 1.9, x: 60, ry: 20, rz: -4 }), opacity: 1 }],
      [600,  { transform: tr({ s: 1.25, x: 170, ry: 86, rz: 2 }), opacity: 1 }],
      [850,  { transform: tr({ s: 1.05, x: 80, ry: 45, rz: 6 }), opacity: 1 }],
      [1100, { transform: tr({ s: 1.0, ry: 0, rz: 3 }), opacity: 1 }],
      [1350, { transform: tr({ s: 1.0, x: 60, ry: 55, rz: 0 }), opacity: 1 }],
      [1650, { transform: tr({ s: 1.0, x: 120, ry: 84, rz: -3 }), opacity: 1 }],
      [1950, { transform: tr({ s: 1.0, x: 20, ry: 15, rz: -1 }), opacity: 1 }],
      [2150, { transform: tr({ s: 1.0, ry: 0 }), opacity: 1 }],
      [T,    { transform: tr({ s: 1.0, ry: 0 }), opacity: 1 }],
    ]);

    // Goldene Füllung wischt von links herein
    kf(pill, [
      [0,    { clipPath: 'inset(0 100% 0 0 round 210px)', opacity: 0 }],
      [1900, { clipPath: 'inset(0 100% 0 0 round 210px)', opacity: 1 }],
      [2350, { clipPath: 'inset(0 0% 0 0 round 210px)', opacity: 1 }],
      [T,    { clipPath: 'inset(0 0% 0 0 round 210px)', opacity: 1 }],
    ], 'cubic-bezier(.5,0,.3,1)');

    // „SPIEL X“: zoomt heran (unscharf), setzt sich, verschwindet
    kf(t1, [
      [0,    { transform: tr({ s: 0.3 }), opacity: 0, filter: 'blur(0px)' }],
      [270,  { transform: tr({ s: 0.3 }), opacity: 0, filter: 'blur(2px)' }],
      [330,  { transform: tr({ s: 0.6 }), opacity: 1, filter: 'blur(2px)' }],
      [470,  { transform: tr({ s: 1.35 }), opacity: 1, filter: 'blur(5px)' }],
      [600,  { transform: tr({ s: 1.12 }), opacity: 1, filter: 'blur(1px)' }],
      [760,  { transform: tr({ s: 1.0 }), opacity: 1, filter: 'blur(0px)' }],
      [3350, { transform: tr({ s: 1.0 }), opacity: 1, filter: 'blur(0px)' }],
      [3550, { transform: tr({ s: 0.9 }), opacity: 0, filter: 'blur(3px)' }],
      [T,    { transform: tr({ s: 0.9 }), opacity: 0, filter: 'blur(3px)' }],
    ]);

    // Lichtblitz im Pill
    kf(flash, [
      [0,    { opacity: 0, transform: tr({ s: 0.4 }) }],
      [3400, { opacity: 0, transform: tr({ s: 0.4 }) }],
      [3700, { opacity: 1, transform: tr({ s: 1.0 }) }],
      [4050, { opacity: 0, transform: tr({ s: 1.2 }) }],
      [T,    { opacity: 0, transform: tr({ s: 1.2 }) }],
    ]);

    // Spielname
    kf(t2, [
      [0,    { transform: tr({ s: 0.5 }), opacity: 0, filter: 'blur(4px)' }],
      [3750, { transform: tr({ s: 0.5 }), opacity: 0, filter: 'blur(4px)' }],
      [3950, { transform: tr({ s: 1.12, rz: -3 }), opacity: 1, filter: 'blur(0px)' }],
      [4200, { transform: tr({ s: 1.0, rz: -3 }), opacity: 1, filter: 'blur(0px)' }],
      [T,    { transform: tr({ s: 1.0, rz: -3 }), opacity: 1, filter: 'blur(0px)' }],
    ]);

    anims.forEach(a => a.pause());
  }

  function bgClass() { return 'bg-' + (state.settings.bg || 'white'); }

  async function play(gameNo, name, { sound = true } = {}) {
    try { await document.fonts.load('100px "Russo One"'); } catch (e) { /* egal */ }
    el.className = 'intro ' + bgClass();
    el.hidden = false;
    el.style.opacity = 1;
    fitAll();
    build(gameNo, name);
    held = false;
    audio.pause();
    audio.currentTime = 0;
    audio.volume = Math.max(0, Math.min(1, +state.settings.vol));
    audio.muted = !sound;
    const p = audio.play();
    if (p && p.catch) p.catch(() => {});
    anims.forEach(a => { a.currentTime = 0; a.play(); });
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
      anims.forEach(a => { a.currentTime = ZOOM_START - 50; a.play(); });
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
  state.results.push(p);
  pieFreshGame = state.results.length;
  save(); renderAll();
}
function undo() {
  if (!state.results.length) return;
  const n = state.results.length;
  const last = state.results[n - 1];
  if (!confirm(`Spiel ${n} (${state.names[last]}, ${n} Punkte) rückgängig machen?`)) return;
  state.results.pop();
  save(); renderAll();
}
function togglePie(force) {
  state.pie = force === undefined ? !state.pie : force;
  save(); renderPie();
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
}

function renderAll() {
  renderBoard();
  renderPie();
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
  $('#pieOverlay').addEventListener('click', () => togglePie(false));
  $('#btnDraw').addEventListener('click', drawGame);
  $('#btnDraw2').addEventListener('click', drawGame);
  $('#btnReplay').addEventListener('click', () => {
    const a = analysis(); const nm = drawnName(a.next);
    if (nm) present(a.next, nm);
  });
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
    const n = addGames($('#bulkText').value.split(/\r?\n/));
    $('#bulkText').value = '';
    toast(`${n} Spiel${n === 1 ? '' : 'e'} hinzugefügt.`);
  });
  $('#btnExport').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ pool: state.pool }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sdm-spiele.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('#fileImport').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    const txt = await f.text();
    let names;
    try {
      const j = JSON.parse(txt);
      names = (j.pool || j).map(g => typeof g === 'string' ? g : g.name);
    } catch { names = txt.split(/\r?\n/); }
    const n = addGames(names);
    toast(`${n} Spiel${n === 1 ? '' : 'e'} importiert.`);
    e.target.value = '';
  });
  $('#btnResetDraws').addEventListener('click', () => {
    if (!confirm('Alle Auslosungen zurücksetzen? Alle Spiele kommen zurück in den Topf.')) return;
    state.drawn = {}; save(); renderAll();
  });

  $('#setName0').addEventListener('input', e => { state.names[0] = e.target.value || 'Spieler 1'; save(); renderAll(); });
  $('#setName1').addEventListener('input', e => { state.names[1] = e.target.value || 'Spieler 2'; save(); renderAll(); });
  $('#btnSwap').addEventListener('click', () => {
    if (state.results.length && !confirm('Seiten tauschen? Die bisherigen Punkte wandern mit den Namen mit.')) return;
    state.names.reverse();
    state.results = state.results.map(w => 1 - w);
    lastRendered = null;
    save(); renderAll();
  });
  $('#setBg').addEventListener('change', e => { state.settings.bg = e.target.value; save(); });
  $('#setVol').addEventListener('input', e => { state.settings.vol = +e.target.value; save(); });
  $('#setEnd').addEventListener('change', e => { state.settings.introEnd = e.target.value; save(); });
  $('#btnTestIntro').addEventListener('click', () => {
    const a = analysis();
    Intro.play(Math.min(a.next, GAMES), drawnName(a.next) || 'Rocket League', { sound: true });
  });
  $('#btnResetShow').addEventListener('click', () => {
    if (!confirm('Neue Show starten?\nAlle Punkte und Auslosungen werden gelöscht. Spiele-Pool und Namen bleiben erhalten.')) return;
    state.results = []; state.drawn = {}; state.pie = false;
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
    else if (k === 's') drawGame();
    else if (k === 'p') togglePresent();
    else if (k === 'escape') {
      if (state.pie) togglePie(false);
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
    document.title = 'Schlag den Mulert – Anzeige';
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
      .map(name => ({ id: uid(), name, active: true }));
  }
  renderAll();
  fitAll();
  document.fonts && document.fonts.ready.then(() => { renderBoard(); fitAll(); });
}
init();
})();
