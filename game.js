(() => {
  'use strict';

  /* ───────── 기본 도구 ───────── */
  const $ = (id) => document.getElementById(id);
  const canvas = $('arena');
  const ctx = canvas.getContext('2d');
  const TAU = Math.PI * 2;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const rand = (a, b) => a + Math.random() * (b - a);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const withJosa = (n) => { const c = n.charCodeAt(n.length - 1) - 0xac00; return n + (c >= 0 && c < 11172 && c % 28 ? '과' : '와'); };
  const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const TEST = new URLSearchParams(location.search).has('test');
  const PLAYER_COLORS = ['#c8e98f', '#f7b27a'];

  /* ───────── 동료 6종 (이 게임만의 오리지널) ───────── */
  const buddies = [
    { id: 'mossling', name: '모슬링', kind: '이끼 사슴', trait: '잎 두 장을 꾸준히 날려', color: '#9dd66f', dark: '#3d8558', light: '#e2f5b0',
      hp: 100, speed: 204, damage: 14, cadence: .62, range: 440, first: '잎새', last: '왈츠', joint: '둘 다 기운 회복' },
    { id: 'embercub', name: '엠버컵', kind: '불씨 곰', trait: '느리지만 주변까지 터져', color: '#f09a62', dark: '#a8483f', light: '#ffe0a0',
      hp: 110, speed: 192, damage: 27, cadence: .92, range: 430, first: '불씨', last: '축포', joint: '큰 폭발 피해' },
    { id: 'tidefin', name: '타이드핀', kind: '물결 뿔고래', trait: '물방울을 쉬지 않고 쏴', color: '#74cbd3', dark: '#356f92', light: '#d3f6ee',
      hp: 95, speed: 210, damage: 14, cadence: .33, range: 450, first: '물결', last: '파도', joint: '무리를 멀리 밀어냄' },
    { id: 'lumi', name: '루미', kind: '달나방', trait: '달조각이 곁을 맴돌아', color: '#d9cfe9', dark: '#6c628f', light: '#fff6cf',
      hp: 115, speed: 222, damage: 21, cadence: 1, range: 82, first: '달빛', last: '자장가', joint: '3초 동안 무적' },
    { id: 'pebble', name: '페블', kind: '조약돌 고슴도치', trait: '가까이서 돌 세 개를 퍼부어', color: '#c9ac86', dark: '#6b5647', light: '#f4e3c4',
      hp: 130, speed: 188, damage: 15, cadence: .78, range: 300, first: '조약돌', last: '지진', joint: '무리가 2초 멈춤' },
    { id: 'dallang', name: '딸랑', kind: '방울 달팽이', trait: '소리 물결로 둘레를 울려', color: '#eecb66', dark: '#8c6632', light: '#fff1bb',
      hp: 115, speed: 184, damage: 17, cadence: 1.05, range: 138, first: '방울', last: '합창', joint: '경험치를 전부 끌어옴' }
  ];
  const buddyOf = (id) => buddies.find((b) => b.id === id) || buddies[0];

  /* ───────── 성장 카드 ───────── */
  const upgrades = [
    { id: 'power', name: '단단한 마음', text: '공격 피해 25% 증가', label: '공격', apply: (p) => { p.damage *= 1.25; } },
    { id: 'tempo', name: '재빠른 손짓', text: '공격 간격 16% 단축', label: '속공', apply: (p) => { p.cadence *= .84; } },
    { id: 'haste', name: '가벼운 발걸음', text: '이동 속도 12% 증가', label: '이동', apply: (p) => { p.speed *= 1.12; } },
    { id: 'heart', name: '숲의 선물', text: '최대 기운 +25, 기운 전부 회복', label: '기운', apply: (p) => { p.maxHp += 25; if (!p.down) p.hp = p.maxHp; } },
    { id: 'reach', name: '긴 숨', text: '공격 거리와 줍는 거리 증가', label: '거리', apply: (p) => { p.range *= 1.16; p.magnet += 35; } },
    { id: 'many', name: '하나 더', text: '공격이 한 번에 하나 더 나가', label: '개수', apply: (p) => { p.extra += 1; } },
    { id: 'guard', name: '잎사귀 갑옷', text: '받는 피해 12% 감소', label: '방어', apply: (p) => { p.armor = Math.min(.5, p.armor + .12); } },
    { id: 'mend', name: '새벽 이슬', text: '1초마다 기운 1 회복', label: '회복', apply: (p) => { p.regen += 1; } },
    { id: 'bond', name: '이어진 끈', text: '합동기 게이지가 40% 빨리 차', label: '합동', duo: true, apply: () => { S.bond += .2; } },
    { id: 'hand', name: '내미는 손', text: '부활이 빨라지고 더 많이 회복', label: '부활', duo: true, apply: () => { S.reviveBoost += .5; } }
  ];

  /* ───────── 저장 ───────── */
  const KEY = 'little-keepers-duo-v1';
  const blank = { names: ['', ''], picks: ['mossling', 'embercub'], duo: true, sound: true, plays: 0, wins: 0, best: 0, revives: 0, joints: 0, log: [] };
  let save = { ...blank };
  try { save = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (_) { /* 저장이 막힌 브라우저 */ }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (_) { /* 저장 없이 진행 */ } };
  const nameOf = (i) => (save.names[i] || '').trim() || (i ? '둘째' : '첫째');

  /* ───────── 상태 ───────── */
  const S = {
    mode: 'menu', duo: true, players: [], foes: [], shots: [], gems: [], bits: [], rings: [], notes: [],
    time: 0, kills: 0, level: 1, xp: 0, nextXp: 6, pending: 0, boss: null, bossStage: 0,
    gauge: 0, bond: 1, reviveBoost: 1, near: false, nearFor: 0, spawn: 0, shake: 0, toast: 0, last: 0, lock: 0,
    cam: { x: 0, y: 0, z: 1 }, stats: null, cards: [], votes: [null, null], cursors: [0, 0]
  };
  let W = 0, H = 0, activeSlot = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S.mode !== 'playing') render();
  }

  /* ───────── 소리 ───────── */
  let audio = null; const soundAt = {};
  function beep(kind) {
    if (!save.sound || TEST) return;
    const table = { hit: [155, .08, 'triangle', .03], gem: [620, .07, 'sine', .014], level: [660, .2, 'sine', .04], pick: [520, .08, 'sine', .03],
      down: [220, .5, 'triangle', .05], up: [480, .35, 'sine', .05], joint: [330, .7, 'triangle', .06], win: [780, .8, 'triangle', .05], boss: [90, .7, 'sawtooth', .03] };
    const now = performance.now();
    if (now - (soundAt[kind] || 0) < 60) return;
    soundAt[kind] = now;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext; if (!Ctor) return;
      audio = audio || new Ctor(); if (audio.state === 'suspended') audio.resume();
      const [f, d, type, vol] = table[kind];
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * (kind === 'down' || kind === 'boss' ? .5 : kind === 'hit' ? .8 : 1.5), t + d);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + d);
    } catch (_) { /* 소리는 없어도 진행 */ }
  }

  /* ───────── 입력: 키보드(한글 입력 상태에서도 동작) · 패드 · 터치 ───────── */
  const keys = new Set();
  const sticks = [null, null];
  const padPrev = {};
  const MOVE = [
    { l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS' },
    { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown' }
  ];
  function pads() {
    if (!navigator.getGamepads) return [];
    return [...navigator.getGamepads()].filter(Boolean);
  }
  function padFor(i) {
    const list = pads(); if (!list.length) return null;
    if (!S.duo) return i === 0 ? list[0] : null;
    return list.length > 1 ? list[i] || null : (i === 1 ? list[0] : null);
  }
  function moveOf(i) {
    if (S.players[i].auto) return S.players[i].auto(S.players[i]);
    let x = 0, y = 0;
    for (const m of (S.duo ? [MOVE[i]] : MOVE)) {
      if (keys.has(m.l)) x -= 1; if (keys.has(m.r)) x += 1; if (keys.has(m.u)) y -= 1; if (keys.has(m.d)) y += 1;
    }
    const st = sticks[i]; if (st) { x += st.dx; y += st.dy; }
    const pad = padFor(i);
    if (pad) {
      if (Math.hypot(pad.axes[0] || 0, pad.axes[1] || 0) > .22) { x += pad.axes[0]; y += pad.axes[1]; }
      const b = pad.buttons; if (b[14]?.pressed) x -= 1; if (b[15]?.pressed) x += 1; if (b[12]?.pressed) y -= 1; if (b[13]?.pressed) y += 1;
    }
    const len = Math.hypot(x, y); return len > 1 ? { x: x / len, y: y / len } : { x, y };
  }
  function pollPads() {
    pads().forEach((pad, order) => {
      const i = S.duo && pads().length === 1 ? 1 : Math.min(order, 1);
      const ax = pad.axes[0] || 0;
      const now = { l: pad.buttons[14]?.pressed || ax < -.6, r: pad.buttons[15]?.pressed || ax > .6, a: pad.buttons[0]?.pressed, s: pad.buttons[9]?.pressed };
      const was = padPrev[pad.index] || {};
      if (S.mode === 'levelup') { if (now.l && !was.l) moveCursor(i, -1); if (now.r && !was.r) moveCursor(i, 1); if (now.a && !was.a) vote(i, S.cursors[i]); }
      if (now.s && !was.s) togglePause();
      padPrev[pad.index] = now;
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code.startsWith('Arrow') || (e.code === 'Space' && S.mode !== 'menu')) e.preventDefault();
    if (e.code === 'Escape') { togglePause(); return; }
    if (S.mode === 'levelup' && !e.repeat) {
      const second = S.duo ? 1 : 0;
      if (e.code === 'KeyA') moveCursor(0, -1); else if (e.code === 'KeyD') moveCursor(0, 1);
      else if (e.code === 'KeyW' || e.code === 'Space') { e.preventDefault(); vote(0, S.cursors[0]); }
      else if (e.code === 'ArrowLeft') moveCursor(second, -1); else if (e.code === 'ArrowRight') moveCursor(second, 1);
      else if (e.code === 'ArrowUp' || e.code === 'Enter') { e.preventDefault(); vote(second, S.cursors[second]); }
      else if (!S.duo && /^Digit[1-3]$/.test(e.code)) vote(0, Number(e.code.slice(5)) - 1);
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); if (S.mode === 'playing' && !TEST) togglePause(); });

  canvas.addEventListener('pointerdown', (e) => {
    if (S.mode !== 'playing' || e.pointerType === 'mouse') return;
    const i = S.duo && e.clientX > W / 2 ? 1 : 0;
    if (sticks[i]) return;
    canvas.setPointerCapture(e.pointerId);
    sticks[i] = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    const st = sticks.find((s) => s && s.id === e.pointerId); if (!st) return;
    const dx = e.clientX - st.ox, dy = e.clientY - st.oy, len = Math.hypot(dx, dy) || 1, n = Math.min(len, 46) / 46;
    st.dx = dx / len * n; st.dy = dy / len * n;
  });
  for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (e) => { for (let i = 0; i < 2; i++) if (sticks[i]?.id === e.pointerId) sticks[i] = null; });
  }

  /* ───────── 그림: 동료 ───────── */
  const oval = (c, x, y, rx, ry, fill, rot = 0) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); };
  const line = (c, pts, color, w) => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); };
  function face(c, y, gap, shut) {
    for (const s of [-1, 1]) {
      if (shut) line(c, [[s * gap - 2, y], [s * gap + 2, y]], '#26332e', 1.4);
      else { oval(c, s * gap, y, 1.9, 2.4, '#26332e'); oval(c, s * gap + .6, y - .9, .7, .7, '#fff'); }
      oval(c, s * (gap + 3), y + 3.6, 2, 1.2, 'rgba(235,120,100,.45)');
    }
  }
  function drawBuddy(c, b, o = {}) {
    const t = o.t || 0, body = o.flash ? '#fffbe8' : b.color, shut = o.down;
    c.save();
    if (o.down) { c.translate(0, 7); c.rotate(1.35); }
    if (o.flip) c.scale(-1, 1);
    const sway = Math.sin(t * 5) * .8;
    if (b.id === 'mossling') {
      for (const s of [-1, 1]) { line(c, [[s * 5, -11], [s * 9, -19], [s * 14, -22]], '#7a5a3c', 2.2); line(c, [[s * 9, -19], [s * 7, -25]], '#7a5a3c', 2); oval(c, s * 14, -23, 3, 2, b.dark, s * .5); oval(c, s * 7, -26, 2.6, 2, b.dark); }
      for (const s of [-1, 1]) oval(c, s * 12, -7, 5, 2.6, b.dark, s * -.4);
      for (const s of [-1, 1]) oval(c, s * 6, 14 + sway * s, 3, 3.4, '#6d5138');
      oval(c, 0, 1, 13, 14, body); oval(c, 0, 6, 8, 7, b.light);
      oval(c, -4, -11, 6, 3.4, b.dark, -.2); oval(c, 4, -12, 5, 3, '#5ea164', .2); face(c, -2, 5, shut);
    } else if (b.id === 'embercub') {
      for (const s of [-1, 1]) { oval(c, s * 9, -11, 5.2, 5.2, b.dark); oval(c, s * 9, -11, 2.6, 2.6, b.light); }
      for (const s of [-1, 1]) oval(c, s * 7, 14 + sway * s, 4, 3.2, b.dark);
      oval(c, 0, 1, 14.5, 14, body); oval(c, 0, 7, 8.5, 6, b.light);
      c.fillStyle = '#ffd36b'; c.beginPath(); c.moveTo(-4, -12); c.quadraticCurveTo(-3, -20, 1 + sway, -23); c.quadraticCurveTo(6, -17, 4, -12); c.fill();
      face(c, -2, 5.4, shut); oval(c, 0, 1.6, 2, 1.4, b.dark);
    } else if (b.id === 'tidefin') {
      c.fillStyle = b.dark; c.beginPath(); c.moveTo(-12, 5); c.quadraticCurveTo(-23, 2 + sway, -22, -8); c.quadraticCurveTo(-15, -6, -9, -1); c.fill();
      oval(c, 1, 2, 15, 12.5, body); oval(c, 3, 7, 11, 6.5, b.light);
      c.fillStyle = '#fff3cf'; c.beginPath(); c.moveTo(3, -9); c.lineTo(9, -24); c.lineTo(8.5, -8); c.fill(); line(c, [[5, -13], [8, -14]], '#d9bf86', 1); line(c, [[6.3, -17], [8.6, -18]], '#d9bf86', 1);
      oval(c, -6, 11 + sway, 5, 2.6, b.dark, .5); c.translate(3, 0); face(c, -1, 5, shut);
    } else if (b.id === 'lumi') {
      const flap = 1 + Math.sin(t * 9) * .12;
      for (const s of [-1, 1]) { oval(c, s * 13 * flap, -4, 9 * flap, 11, b.dark, s * .35); oval(c, s * 13 * flap, -4, 6 * flap, 8, body, s * .35); oval(c, s * 13 * flap, -4, 2.6, 2.6, b.light); oval(c, s * 10 * flap, 9, 6, 6, b.dark, s * -.3); }
      for (const s of [-1, 1]) { line(c, [[s * 3, -11], [s * 6, -19], [s * 10, -21]], b.dark, 1.6); oval(c, s * 10, -21, 1.8, 1.8, b.light); }
      oval(c, 0, 1, 9, 13, '#fdf6e6'); oval(c, 0, 9, 7.6, 5, body); face(c, -3, 4, shut);
    } else if (b.id === 'pebble') {
      c.fillStyle = b.dark; c.beginPath(); for (let i = 0; i <= 14; i++) { const a = Math.PI * .9 + i / 14 * Math.PI * 1.2, r = i % 2 ? 19.5 : 14.5; c.lineTo(Math.cos(a) * r, 1 + Math.sin(a) * r); } c.fill();
      for (const [x, y, r] of [[-9, -11, 3.6], [0, -15, 4], [9, -11, 3.4]]) oval(c, x, y, r, r * .8, '#a9a59a');
      for (const s of [-1, 1]) oval(c, s * 7, 13 + sway * s, 3.6, 3, b.dark);
      oval(c, 0, 3, 13, 11, body); oval(c, 0, 6, 8.5, 7, b.light); face(c, 1, 5, shut); oval(c, 0, 5, 2.2, 1.6, '#4b3a30');
    } else {
      oval(c, 3, 12, 16, 4.6, '#f2dcb6'); oval(c, 12, 5, 7, 9, '#f6e4c3');
      for (const s of [0, 1]) { line(c, [[10 + s * 5, -2], [10 + s * 6 + sway, -10]], '#dcb987', 2); oval(c, 10 + s * 6 + sway, -11, 2.2, 2.2, b.dark); }
      c.fillStyle = body; c.beginPath(); c.moveTo(-17, 10); c.quadraticCurveTo(-15, -15, -4, -17); c.quadraticCurveTo(8, -15, 9, 10); c.closePath(); c.fill();
      oval(c, -4, 10, 14, 3, b.dark); oval(c, -4, 12.6 + sway, 3, 3, '#6b4a22'); oval(c, -4, -18, 2.8, 2.8, b.dark); line(c, [[-10, -4], [-7, -10]], b.light, 2.4);
      c.translate(12, 1); c.scale(.72, .72); face(c, 2, 4.4, shut);
    }
    c.restore();
  }

  /* ───────── 메뉴 ───────── */
  function drawMenu() {
    S.duo = save.duo;
    document.body.classList.toggle('solo', !S.duo);
    for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String((b.dataset.mode === 'duo') === S.duo));
    if (!S.duo) activeSlot = 0;
    for (let i = 0; i < 2; i++) {
      const slot = $(`slot${i}`), b = buddyOf(save.picks[i]);
      slot.classList.toggle('active', activeSlot === i);
      slot.querySelector('.slot-name').textContent = b.name;
      slot.querySelector('.slot-trait').textContent = `${b.kind} · ${b.trait}`;
      paintPortrait(slot.querySelector('canvas'), b, 2.5);
    }
    const holder = $('roster'); holder.replaceChildren();
    for (const b of buddies) {
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'roster-item';
      const c = document.createElement('canvas'); c.width = 120; c.height = 108; paintPortrait(c, b, 1.9);
      const n = document.createElement('strong'); n.textContent = b.name;
      btn.append(c, n);
      save.picks.forEach((id, i) => { if (id === b.id && (S.duo || i === 0)) { const tag = document.createElement('i'); tag.className = `tag p${i}`; tag.textContent = `${i + 1}P`; btn.append(tag); } });
      btn.setAttribute('aria-label', `${b.name}, ${b.kind}, ${b.trait}`);
      btn.addEventListener('click', () => { save.picks[activeSlot] = b.id; persist(); beep('pick'); if (S.duo) activeSlot = 1 - activeSlot; drawMenu(); });
      holder.append(btn);
    }
    const [a, z] = save.picks.map(buddyOf);
    $('jointNote').textContent = S.duo ? `둘의 합동기: ${jointName(a, z)} — ${a.id === z.id ? a.joint : `${a.joint}, ${z.joint}`}` : '혼자서도 할 수 있어. 부활과 합동기는 둘이 할 때만 나와.';
    $('record').textContent = save.plays ? `지금까지 ${save.plays}판 · 지켜낸 숲 ${save.wins}번${save.best ? ` · 가장 빠른 승리 ${clock(save.best)}` : ''} · 일으켜 준 횟수 ${save.revives}` : '아직 기록이 없어. 첫 판을 시작해 봐.';
    $('soundButton').textContent = save.sound ? '소리 켬' : '소리 끔';
  }
  function paintPortrait(c, b, scale) {
    const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    g.translate(c.width / 2, c.height * .58); g.scale(scale, scale);
    oval(g, 0, 16, 17, 5, 'rgba(8,24,24,.35)'); drawBuddy(g, b, { t: .3 });
  }
  const jointName = (a, b) => `${a.first} ${b.last}`;

  function show(id) {
    for (const s of ['menuScreen', 'levelScreen', 'pauseScreen', 'endScreen']) $(s).classList.toggle('hidden', s !== id);
    $('hud').classList.toggle('hidden', id === 'menuScreen' || id === 'endScreen');
    $('topbar').classList.toggle('hidden', id !== 'menuScreen');
  }

  /* ───────── 판 시작 ───────── */
  function startRun() {
    const n = S.duo ? 2 : 1;
    Object.assign(S, { mode: 'playing', foes: [], shots: [], gems: [], bits: [], rings: [], notes: [], time: 0, kills: 0, level: 1, xp: 0, nextXp: 6, pending: 0,
      boss: null, bossStage: 0, gauge: 0, bond: 1, reviveBoost: 1, near: false, nearFor: 0, spawn: .4, shake: 0, toast: 0,
      stats: { together: 0, joints: 0, agree: 0, votes: 0 } });
    S.players = Array.from({ length: n }, (_, i) => {
      const b = buddyOf(save.picks[i]);
      return { i, b, x: n > 1 ? (i ? 45 : -45) : 0, y: 0, r: 14, hp: b.hp * (n > 1 ? 1 : 1.35), maxHp: b.hp * (n > 1 ? 1 : 1.35), regen: n > 1 ? 0 : .8, speed: b.speed, damage: b.damage, cadence: b.cadence, range: b.range,
        magnet: 72, extra: 0, armor: 0, cool: .3 + i * .15, safe: 1.5, flash: 0, walk: 0, flip: i === 1, down: false, revive: 0, kills: 0, downs: 0, saves: 0, spin: 0 };
    });
    Object.assign(S.cam, { x: 0, y: 0, z: baseZoom() });
    sticks[0] = sticks[1] = null; keys.clear();
    for (let i = 0; i < 2; i++) {
      $(`p${i}Panel`).classList.toggle('hidden', i >= n);
      if (i < n) { $(`p${i}Name`).textContent = n > 1 ? nameOf(i) : S.players[i].b.name; paintPortrait($(`p${i}Face`), S.players[i].b, 1.15); }
    }
    $('jointBox').classList.toggle('hidden', n < 2);
    show(null); updateHud();
    toast(n > 1 ? '가까이 붙어 있으면 합동기 게이지가 빨리 차' : '공격은 자동이야. 피하면서 조각을 모아');
    S.last = performance.now(); requestAnimationFrame(loop);
  }
  function toast(text) { $('toast').textContent = text; $('toast').classList.remove('hidden'); S.toast = 2.6; }

  const alive = () => S.players.filter((p) => !p.down);
  function nearestPlayer(o) { let best = null, bd = Infinity; for (const p of S.players) { if (p.down) continue; const d = dist(p, o); if (d < bd) { bd = d; best = p; } } return best; }
  const targets = () => (S.boss ? [...S.foes, S.boss] : S.foes);

  /* ───────── 적 ───────── */
  function edgePoint(extra = 30) {
    const a = rand(0, TAU), r = Math.min(900, Math.hypot(W, H) / 2 / S.cam.z + extra);
    return { x: S.cam.x + Math.cos(a) * r, y: S.cam.y + Math.sin(a) * r };
  }
  function spawnFoe() {
    if (S.foes.length > 130) return;
    const t = S.time, roll = Math.random();
    let kind = 'mote';
    if (t > 28 && roll > .62) kind = 'runner';
    if (t > 52 && roll > .86) kind = 'bramble';
    if (t > 95 && roll > .95) kind = 'spitter';
    const base = {
      mote: { hp: 22 + t * .2, speed: 50 + Math.min(26, t * .12), r: 12, damage: 9, xp: 1, color: '#d98173', dark: '#8f4452' },
      runner: { hp: 15 + t * .14, speed: 92 + Math.min(28, t * .11), r: 10, damage: 7, xp: 1, color: '#dfa851', dark: '#8b5734' },
      bramble: { hp: 78 + t * .6, speed: 36 + Math.min(15, t * .07), r: 19, damage: 16, xp: 4, color: '#8d84c0', dark: '#4c4270' },
      spitter: { hp: 46 + t * .3, speed: 44, r: 14, damage: 10, xp: 3, color: '#77a68a', dark: '#2f5a4c' }
    }[kind];
    S.foes.push({ kind, ...edgePoint(), ...base, maxHp: base.hp, hit: 0, bite: rand(0, .4), phase: rand(0, 7), stun: 0, kx: 0, ky: 0, shoot: rand(1, 3) });
  }
  function spawnBoss(final) {
    const hp = (final ? 2600 : 820) * (S.duo ? 1.8 : .4) * (1 + S.level * .02);
    S.boss = { kind: 'boss', final, ...edgePoint(10), hp, maxHp: hp, speed: final ? 60 : 54, r: final ? 46 : 33, damage: final ? 22 : 17, xp: 14, hit: 0, bite: 1, slam: 3.4, windup: 0, reach: final ? 150 : 112,
      dash: 6, dashing: 0, stun: 0, kx: 0, ky: 0, color: final ? '#a8574f' : '#bd7a5a', dark: final ? '#5b2c3b' : '#6f4236', name: final ? '고목의 수호자' : '그루터기 파수병' };
    $('bossName').textContent = S.boss.name; $('bossHud').classList.remove('hidden');
    toast(final ? '고목의 수호자가 깨어났어. 이 녀석만 넘으면 돼' : '그루터기 파수병이 나타났어'); beep('boss'); S.shake = 6;
  }

  /* ───────── 공격 ───────── */
  function hurt(foe, amount, owner, from) {
    if (foe.dead) return;
    foe.hp -= amount; foe.hit = .1; if (owner) foe.by = owner;
    if (from && foe !== S.boss) { const d = dist(foe, from) || 1; foe.kx += (foe.x - from.x) / d * 55; foe.ky += (foe.y - from.y) / d * 55; }
    if (foe.hp <= 0) defeat(foe);
  }
  function defeat(foe) {
    foe.dead = true; S.kills++; if (foe.by) foe.by.kills++;
    burst(foe.x, foe.y, foe.color, foe.r > 16 ? 14 : 7, 130);
    if (S.duo && alive().length === 2) S.gauge = Math.min(100, S.gauge + (S.near ? 1.05 : .4) * S.bond);
    if (foe === S.boss) {
      S.boss = null; $('bossHud').classList.add('hidden'); S.shake = 10;
      if (foe.final) { finish(true); return; }
      for (let k = 0; k < 10; k++) gem(foe.x + rand(-50, 50), foe.y + rand(-50, 50), 2);
      S.gems.push({ x: foe.x, y: foe.y, heart: true, phase: 0 }); toast('파수병을 넘었어. 곧 더 큰 녀석이 와');
      return;
    }
    if (Math.random() < .028) S.gems.push({ x: foe.x, y: foe.y, heart: true, phase: 0 }); else gem(foe.x, foe.y, foe.xp);
  }
  const gem = (x, y, xp) => S.gems.push({ x, y, xp, phase: rand(0, 7) });

  function attack(p, dt) {
    const id = p.b.id;
    if (id === 'lumi') {
      const n = 3 + p.extra; p.spin += dt * 2.9 / Math.sqrt(p.cadence);
      p.moons = Array.from({ length: n }, (_, k) => { const a = p.spin + k / n * TAU; return { x: p.x + Math.cos(a) * p.range, y: p.y + Math.sin(a) * p.range }; });
      for (const f of targets()) {
        f.moon = Math.max(0, (f.moon || 0) - dt / S.players.filter((q) => q.b.id === 'lumi' && !q.down).length);
        if (f.moon <= 0 && p.moons.some((m) => dist(m, f) < f.r + 12)) { f.moon = .32; hurt(f, p.damage, p, p); burst(f.x, f.y, p.b.light, 3, 60); }
      }
      return;
    }
    p.cool -= dt; if (p.cool > 0) return;
    let foe = null, bd = p.range;
    for (const f of targets()) { const d = dist(f, p) - f.r; if (d < bd) { bd = d; foe = f; } }
    if (!foe) return;
    p.cool = p.cadence;
    if (id === 'dallang') {
      S.rings.push({ x: p.x, y: p.y, r: 10, max: p.range * (1 + p.extra * .12), life: .32, full: .32, color: p.b.color });
      const reach = p.range * (1 + p.extra * .12);
      for (const f of targets()) if (dist(f, p) < reach + f.r) { hurt(f, p.damage * (1 + p.extra * .25), p, p); f.slow = 1.2; }
      return;
    }
    const a = Math.atan2(foe.y - p.y, foe.x - p.x);
    const count = { mossling: 2, embercub: 1, tidefin: 1, pebble: 3 }[id] + p.extra;
    const gap = id === 'pebble' ? .2 : .13;
    for (let k = 0; k < count; k++) {
      const b = a + (k - (count - 1) / 2) * gap, v = { mossling: 430, embercub: 360, tidefin: 540, pebble: 500 }[id];
      S.shots.push({ p, id, x: p.x, y: p.y, vx: Math.cos(b) * v, vy: Math.sin(b) * v, a: b, r: id === 'embercub' ? 8 : 6, damage: p.damage, pierce: id === 'mossling' ? 1 : 0, life: p.range / v + .15, hits: new Set() });
    }
  }
  function burst(x, y, color, n, power) {
    if (S.bits.length > 420) return;
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(power * .3, power); S.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(.25, .55), r: rand(1.5, 3.6), color }); }
  }

  /* ───────── 합동기 ───────── */
  function castJoint() {
    const [a, b] = S.players, x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    S.gauge = 0; S.stats.joints++; S.shake = 9; beep('joint');
    let power = 80 + S.level * 16; const kinds = [a.b.id, b.b.id];
    for (const k of kinds) if (k === 'embercub') power *= 1.45;
    for (let k = 0; k < 3; k++) S.rings.push({ x, y, r: 10, max: 430 - k * 90, life: .7 + k * .14, full: .7 + k * .14, color: k % 2 ? b.b.color : a.b.color, wide: true });
    for (const f of targets()) {
      const d = dist(f, { x, y }); if (d > 430) continue;
      if (kinds.includes('pebble')) f.stun = f === S.boss ? 1 : 2;
      if (kinds.includes('tidefin') && f !== S.boss) { f.kx += (f.x - x) / (d || 1) * 620; f.ky += (f.y - y) / (d || 1) * 620; }
      hurt(f, power, null);
      if (S.mode !== 'playing') return;
    }
    for (const p of S.players) {
      p.safe = Math.max(p.safe, kinds.includes('lumi') ? 3 : 1);
      for (const k of kinds) if (k === 'mossling') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * .22);
      burst(p.x, p.y, p.b.light, 16, 220);
    }
    if (kinds.includes('dallang')) for (const g of S.gems) g.pull = true;
    S.notes.push({ x, y: y - 50, text: jointName(a.b, b.b), life: 1.6 });
  }

  /* ───────── 피해 · 쓰러짐 · 부활 ───────── */
  function strike(p, amount) {
    if (p.down || p.safe > 0) return;
    p.hp -= amount * (1 - p.armor); p.safe = .6; p.flash = .16; S.shake = Math.max(S.shake, 4); burst(p.x, p.y, '#ffd4a1', 5, 80); beep('hit');
    if (p.hp > 0) return;
    p.hp = 0; p.down = true; p.revive = 0; p.downs++; p.moons = null; beep('down');
    if (!alive().length) finish(false); else toast(`${nameOf(p.i)} 쓰러짐. 곁에 서 있으면 다시 일어나`);
  }
  function updateRevive(dt) {
    for (const p of S.players) {
      if (!p.down) continue;
      const mate = S.players.find((q) => !q.down && dist(p, q) < 74);
      p.revive = clamp(p.revive + (mate ? dt * S.reviveBoost / 2.6 : -dt / 4), 0, 1);
      if (p.revive >= 1) {
        p.down = false; p.hp = p.maxHp * Math.min(.9, .3 + .15 * S.reviveBoost); p.safe = 2.2; mate.safe = Math.max(mate.safe, 1); mate.saves++; beep('up');
        S.rings.push({ x: p.x, y: p.y, r: 10, max: 190, life: .5, full: .5, color: PLAYER_COLORS[mate.i], wide: true });
        for (const f of S.foes) { const d = dist(f, p); if (d < 190) { f.kx += (f.x - p.x) / (d || 1) * 480; f.ky += (f.y - p.y) / (d || 1) * 480; f.stun = .5; } }
        S.notes.push({ x: p.x, y: p.y - 40, text: '다시 일어났어', life: 1.4 });
      }
    }
  }

  /* ───────── 성장 합의 ───────── */
  function gainXp(n) { S.xp += n; while (S.xp >= S.nextXp) { S.xp -= S.nextXp; S.level++; S.nextXp = Math.ceil(S.nextXp * 1.24 + 3); S.pending++; } }
  function openLevel() {
    S.pending--; S.mode = 'levelup'; S.lock = performance.now() + (TEST ? 0 : 450); beep('level');
    const pool = upgrades.filter((u) => S.duo || !u.duo), cards = [];
    while (cards.length < 3) { const u = pick(pool); if (!cards.includes(u)) cards.push(u); }
    S.cards = cards; S.votes = [null, null]; S.cursors = [0, S.duo ? 2 : 0];
    $('levelBadge').textContent = `레벨 ${S.level}`;
    $('levelHelp').textContent = S.duo ? '같은 카드를 고르면 둘 다 받고 기운도 회복해. 다르면 각자 고른 것만 받아.' : '카드 하나를 골라.';
    const holder = $('upgradeChoices'); holder.replaceChildren();
    cards.forEach((u, k) => {
      const el = document.createElement('div'); el.className = 'card';
      const label = document.createElement('span'); label.className = 'card-label'; label.textContent = u.label;
      const h = document.createElement('strong'); h.textContent = u.name;
      const d = document.createElement('p'); d.textContent = u.text;
      const row = document.createElement('div'); row.className = 'card-votes';
      for (let i = 0; i < S.players.length; i++) {
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = `vote p${i}`; btn.textContent = S.duo ? nameOf(i) : '고르기';
        btn.addEventListener('click', () => { S.cursors[i] = k; vote(i, k); }); row.append(btn);
      }
      el.append(label, h, d, row); holder.append(el);
    });
    $('levelKeys').textContent = S.duo ? `${nameOf(0)}: A D로 옮기고 W로 결정  /  ${nameOf(1)}: ← →로 옮기고 ↑로 결정` : 'A D 또는 ← →로 옮기고 W, ↑로 결정';
    paintVotes(); show('levelScreen');
  }
  function paintVotes() {
    [...$('upgradeChoices').children].forEach((el, k) => {
      [...el.querySelectorAll('.vote')].forEach((btn, i) => {
        btn.classList.toggle('cursor', S.cursors[i] === k && S.votes[i] === null);
        btn.classList.toggle('done', S.votes[i] === k);
        btn.disabled = S.votes[i] !== null;
      });
    });
  }
  function moveCursor(i, d) { if (S.mode !== 'levelup' || S.votes[i] !== null) return; S.cursors[i] = (S.cursors[i] + d + 3) % 3; paintVotes(); }
  function vote(i, k) {
    if (S.mode !== 'levelup' || performance.now() < S.lock || i >= S.players.length || S.votes[i] !== null) return;
    S.votes[i] = k; beep('pick'); paintVotes();
    if (S.votes.slice(0, S.players.length).some((v) => v === null)) return;
    S.mode = 'closing'; setTimeout(applyVotes, TEST ? 0 : 380);
  }
  function applyVotes() {
    if (S.mode !== 'closing') return;
    const [a, b] = S.votes; S.stats.votes++;
    if (S.duo && a === b) {
      const u = S.cards[a]; S.stats.agree++;
      S.players.forEach((p, i) => { if (!u.duo || i === 0) u.apply(p); if (!p.down) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * .15); });
      if (u.duo) u.apply();
      toast(`마음이 통했어. 둘 다 ${u.name}`);
    } else {
      S.players.forEach((p, i) => S.cards[S.votes[i]].apply(p));
      toast(S.duo ? `${nameOf(0)} ${S.cards[a].name}, ${nameOf(1)} ${S.cards[b].name}` : `${S.cards[a].name} 획득`);
    }
    if (S.pending > 0) { openLevel(); return; }
    resume();
  }
  function resume() { S.mode = 'playing'; show(null); for (const p of S.players) p.safe = Math.max(p.safe, .8); updateHud(); S.last = performance.now(); requestAnimationFrame(loop); }
  function togglePause() {
    if (S.mode === 'playing') { S.mode = 'paused'; show('pauseScreen'); $('resumeButton').focus(); }
    else if (S.mode === 'paused') resume();
  }

  /* ───────── 매 프레임 ───────── */
  const baseZoom = () => clamp(Math.min(W, H) / 560, .72, 1.95);
  function updateCamera(dt) {
    const base = baseZoom(), c = S.cam; let x = 0, y = 0, z = base;
    for (const p of S.players) { x += p.x / S.players.length; y += p.y / S.players.length; }
    if (S.duo) { const [a, b] = S.players; z = clamp(Math.min((W - 170) / (Math.abs(a.x - b.x) + 1), (H - 250) / (Math.abs(a.y - b.y) + 1)), base * .62, base); }
    const k = 1 - Math.exp(-dt * 7); c.x += (x - c.x) * k; c.y += (y - c.y) * k; c.z += (z - c.z) * k;
  }
  function update(dt) {
    S.time += dt; S.shake = Math.max(0, S.shake - dt * 24);
    if (S.toast > 0 && (S.toast -= dt) <= 0) $('toast').classList.add('hidden');

    for (const p of S.players) {
      p.safe = Math.max(0, p.safe - dt); p.flash = Math.max(0, p.flash - dt); if (p.down) continue;
      const m = moveOf(p.i); p.x += m.x * p.speed * dt; p.y += m.y * p.speed * dt; p.moving = Math.hypot(m.x, m.y); p.walk += p.moving * dt * 11;
      if (Math.abs(m.x) > .15) p.flip = m.x < 0;
      p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
      if (S.duo) { // 둘이 한 화면 밖으로 벌어지지 않게
        const o = S.players[1 - p.i], z = baseZoom() * .62, lx = Math.max(150, (W - 170) / z), ly = Math.max(150, (H - 250) / z);
        p.x = clamp(p.x, o.x - lx, o.x + lx); p.y = clamp(p.y, o.y - ly, o.y + ly);
      }
    }
    if (S.duo) {
      const [a, b] = S.players; S.near = !a.down && !b.down && dist(a, b) < 170;
      if (S.near) { S.stats.together += dt; S.gauge = Math.min(100, S.gauge + dt * .8 * S.bond); }
      S.nearFor = S.near && S.gauge >= 100 ? S.nearFor + dt : 0;
      if (S.nearFor > .35) { castJoint(); if (S.mode !== 'playing') return; }
    }
    updateRevive(dt); updateCamera(dt);

    S.spawn -= dt;
    const every = Math.max(.24, .95 - S.time * .0046) / (S.duo ? 1.45 : .72) * (S.boss ? 1.7 : 1);
    while (S.spawn <= 0) { spawnFoe(); S.spawn += rand(every * .65, every * 1.2); }
    if (S.bossStage === 0 && S.time > 70) { S.bossStage = 1; spawnBoss(false); }
    if (S.bossStage === 1 && S.time > 160 && !S.boss) { S.bossStage = 2; spawnBoss(true); }

    for (const p of S.players) { if (!p.down) attack(p, dt); if (S.mode !== 'playing') return; }

    const far = Math.min(900, Math.hypot(W, H) / 2 / S.cam.z + 30) * 1.5;
    for (const f of targets()) {
      if (f.dead) continue;
      const p = nearestPlayer(f); if (!p) return;
      f.hit = Math.max(0, f.hit - dt); f.stun = Math.max(0, f.stun - dt); f.slow = Math.max(0, (f.slow || 0) - dt); f.bite -= dt;
      f.x += f.kx * dt; f.y += f.ky * dt; const fr = Math.exp(-dt * 6); f.kx *= fr; f.ky *= fr;
      const d = dist(p, f) || 1, ux = (p.x - f.x) / d, uy = (p.y - f.y) / d;
      if (Math.hypot(f.x - S.cam.x, f.y - S.cam.y) > far) Object.assign(f, edgePoint());
      if (f.stun > 0) continue;
      if (f.kind === 'boss') { if (bossTurn(f, p, d, ux, uy, dt)) return; }
      else {
        const hold = f.kind === 'spitter' && d < 230 ? 0 : 1, v = f.speed * (f.slow ? .55 : 1) * hold;
        f.x += ux * v * dt; f.y += uy * v * dt;
        if (f.kind === 'spitter' && (f.shoot -= dt) <= 0 && d < 420) { f.shoot = 2.8; S.shots.push({ foe: true, x: f.x, y: f.y, vx: ux * 165, vy: uy * 165, r: 7, damage: f.damage, life: 3.2 }); }
      }
      if (d < f.r + p.r && f.bite <= 0) { f.bite = .7; strike(p, f.damage); if (S.mode !== 'playing') return; }
    }
    for (let i = 0; i < S.foes.length; i++) for (let j = i + 1; j < S.foes.length; j++) { // 겹침 풀기
      const a = S.foes[i], b = S.foes[j], dx = b.x - a.x, dy = b.y - a.y, min = (a.r + b.r) * .85, q = dx * dx + dy * dy;
      if (q < min * min && q > .01) { const d = Math.sqrt(q), push = (min - d) * .25; a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push; }
    }

    for (const s of S.shots) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (s.foe) { for (const p of S.players) if (!p.down && dist(p, s) < p.r + s.r) { s.life = 0; strike(p, s.damage); if (S.mode !== 'playing') return; break; } continue; }
      for (const f of targets()) {
        if (f.dead || s.hits.has(f) || dist(f, s) > f.r + s.r) continue;
        s.hits.add(f); burst(s.x, s.y, s.p.b.light, 3, 60); hurt(f, s.damage, s.p, s.p);
        if (s.id === 'embercub') { S.rings.push({ x: s.x, y: s.y, r: 6, max: 62, life: .25, full: .25, color: '#ffb45e' }); for (const o of targets()) if (o !== f && dist(o, s) < 62 + o.r) hurt(o, s.damage * .55, s.p, s); }
        if (S.mode !== 'playing') return;
        if (s.pierce-- <= 0) { s.life = 0; break; }
      }
    }
    for (const g of S.gems) {
      const p = nearestPlayer(g); if (!p) break; const d = dist(p, g) || 1; g.phase += dt * 3;
      if (g.pull || d < p.magnet) { const v = g.pull ? 620 : (1 - d / p.magnet) * 340 + 90; g.x += (p.x - g.x) / d * Math.min(d, v * dt); g.y += (p.y - g.y) / d * Math.min(d, v * dt); }
      if (d < p.r + 9) { g.dead = true; if (g.heart) { for (const q of S.players) if (!q.down) q.hp = Math.min(q.maxHp, q.hp + 25); S.notes.push({ x: p.x, y: p.y - 34, text: '기운 +25', life: 1 }); beep('up'); } else { gainXp(g.xp); beep('gem'); } }
    }
    for (const b of S.bits) { b.x += b.vx * dt; b.y += b.vy * dt; const fr = Math.pow(.08, dt); b.vx *= fr; b.vy *= fr; b.life -= dt; }
    for (const r of S.rings) { r.life -= dt; r.r = r.max * (1 - Math.pow(clamp(r.life / r.full, 0, 1), 2)); }
    for (const n of S.notes) { n.life -= dt; n.y -= dt * 22; }
    S.foes = S.foes.filter((f) => !f.dead); S.shots = S.shots.filter((s) => s.life > 0); S.gems = S.gems.filter((g) => !g.dead);
    S.bits = S.bits.filter((b) => b.life > 0); S.rings = S.rings.filter((r) => r.life > 0); S.notes = S.notes.filter((n) => n.life > 0);
    if (S.gems.length > 260) S.gems.splice(0, S.gems.length - 260);
    if (S.pending > 0) { openLevel(); return; }
    updateHud();
  }
  function bossTurn(b, p, d, ux, uy, dt) {
    if (b.windup > 0) {
      if ((b.windup -= dt) <= 0) {
        S.shake = 8; burst(b.x, b.y, '#efb0a1', 22, 260); S.rings.push({ x: b.x, y: b.y, r: 10, max: b.reach, life: .3, full: .3, color: '#f2a58f', wide: true });
        for (const q of S.players) if (dist(q, b) < b.reach + 6) { strike(q, b.damage); if (S.mode !== 'playing') return true; }
        if (b.final) for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; S.shots.push({ foe: true, x: b.x, y: b.y, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, r: 8, damage: 11, life: 3 }); }
      }
      return false;
    }
    if (b.dashing > 0) { b.dashing -= dt; b.x += b.vx * dt; b.y += b.vy * dt; return false; }
    b.slam -= dt; b.dash -= dt; b.x += ux * b.speed * dt; b.y += uy * b.speed * dt;
    if (b.slam <= 0 && d < b.reach * 1.25) { b.windup = .8; b.slam = 3.8; }
    else if (b.final && b.dash <= 0) { b.dash = 6.5; b.dashing = .65; b.vx = ux * 330; b.vy = uy * 330; }
    return false;
  }

  function updateHud() {
    S.players.forEach((p, i) => {
      $(`p${i}Fill`).style.transform = `scaleX(${clamp(p.hp / p.maxHp, 0, 1)})`;
      $(`p${i}Hp`).textContent = p.down ? '쓰러짐' : `${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}`;
      $(`p${i}Panel`).classList.toggle('is-down', p.down);
    });
    $('timerText').textContent = clock(S.time); $('killText').textContent = `물리친 무리 ${S.kills}`; $('levelText').textContent = `레벨 ${S.level}`;
    $('xpFill').style.transform = `scaleX(${clamp(S.xp / S.nextXp, 0, 1)})`;
    if (S.duo) {
      $('jointFill').style.transform = `scaleX(${S.gauge / 100})`; $('jointBox').classList.toggle('ready', S.gauge >= 100);
      $('jointText').textContent = S.gauge >= 100 ? '가까이 붙으면 합동기 발동' : S.near ? '합동기 빨리 차는 중' : '합동기';
    }
    if (S.boss) $('bossFill').style.transform = `scaleX(${clamp(S.boss.hp / S.boss.maxHp, 0, 1)})`;
  }

  /* ───────── 그림: 숲과 전투 ───────── */
  const hash = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  function drawGround(c, view) {
    c.fillStyle = '#41654b'; c.fillRect(view.l, view.t, view.r - view.l, view.b - view.t);
    const T = 150, x0 = Math.floor(view.l / T) - 1, x1 = Math.ceil(view.r / T) + 1, y0 = Math.floor(view.t / T) - 1, y1 = Math.ceil(view.b / T) + 1;
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const h = hash(gx, gy), x = (gx + .5) * T + (hash(gx + 91, gy) - .5) * 90, y = (gy + .5) * T + (hash(gx, gy + 57) - .5) * 90;
      if (h < .42) oval(c, x, y, 95 + h * 90, 58 + h * 60, h < .2 ? '#4a7051' : '#395a45', h * 3);
    }
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const h = hash(gx + 13, gy - 7), x = (gx + .5) * T + (hash(gx - 31, gy) - .5) * 120, y = (gy + .5) * T + (hash(gx, gy - 77) - .5) * 120;
      if (h < .4) for (let k = -1; k < 2; k++) line(c, [[x + k * 5, y], [x + k * 8, y - 9 + Math.abs(k) * 3]], '#6f9a62', 2);
      else if (h < .52) { for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; oval(c, x + Math.cos(a) * 3.6, y + Math.sin(a) * 3.6, 2.6, 2.6, h < .46 ? '#f0e6c4' : '#e6b59a'); } oval(c, x, y, 2, 2, '#e8c15f'); }
      else if (h < .58) { c.fillStyle = '#ead9bd'; c.fillRect(x - 2.5, y - 4, 5, 9); oval(c, x, y - 5, 8, 5, '#b8604f'); oval(c, x - 3, y - 6, 1.6, 1.2, '#f3dcc0'); }
      else if (h < .63) { oval(c, x, y, 13, 8, '#6d7a72'); oval(c, x - 2, y - 2, 9, 5, '#8b978d'); }
    }
  }
  function treesIn(view) {
    const T = 330, out = [];
    for (let gy = Math.floor(view.t / T) - 1; gy <= Math.ceil(view.b / T) + 1; gy++) for (let gx = Math.floor(view.l / T) - 1; gx <= Math.ceil(view.r / T) + 1; gx++) {
      const h = hash(gx + 401, gy + 77); if (h > .34 || (gx === 0 && gy === 0)) continue;
      out.push({ x: (gx + .5) * T + (h - .17) * 600, y: (gy + .5) * T + (hash(gx, gy + 9) - .5) * 180, s: 30 + h * 50 });
    }
    return out;
  }
  function drawTree(c, t) {
    const s = t.s, close = S.players.some((p) => Math.abs(p.x - t.x) < s && p.y < t.y && p.y > t.y - s * 2.2);
    oval(c, t.x, t.y, s * .9, s * .3, 'rgba(14,38,36,.35)'); c.fillStyle = '#5d4735'; c.fillRect(t.x - s * .12, t.y - s * .7, s * .24, s * .74);
    c.globalAlpha = close ? .4 : 1;
    oval(c, t.x, t.y - s * 1.15, s * .82, s * .74, '#2c5342'); oval(c, t.x - s * .35, t.y - s * 1.3, s * .5, s * .45, '#38654c'); oval(c, t.x + s * .2, t.y - s * 1.55, s * .45, s * .38, '#457657'); c.globalAlpha = 1;
  }
  function drawFoe(c, f) {
    const r = f.r; oval(c, f.x, f.y + r * .75, r, r * .4, 'rgba(14,38,36,.35)');
    c.save(); c.translate(f.x, f.y + Math.sin(S.time * 7 + f.phase) * 1.2);
    const col = f.hit > 0 ? '#fff4dc' : f.color;
    if (f.kind === 'bramble') {
      c.rotate(Math.sin(f.phase + S.time * 2) * .08); c.fillStyle = f.dark; c.beginPath(); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, q = i % 2 ? r * .9 : r * 1.28; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill(); oval(c, 0, 0, r * .92, r * .88, col);
    } else if (f.kind === 'runner') {
      c.fillStyle = f.dark; c.beginPath(); c.moveTo(-r, -2); c.lineTo(-r * .5, -r * 1.7); c.lineTo(0, -r * .5); c.lineTo(r * .5, -r * 1.7); c.lineTo(r, -2); c.fill(); oval(c, 0, 0, r * 1.05, r * .8, col);
    } else if (f.kind === 'spitter') {
      oval(c, 0, -r * .5, r * .55, r * 1, f.dark); oval(c, 0, 1, r, r * .9, col); oval(c, 0, r * .42, r * .34, r * .26, f.dark);
    } else { oval(c, 0, -r * .85, r * .2, r * .45, f.dark, .4); oval(c, 0, 0, r, r * .92, col); }
    for (const s of [-1, 1]) { oval(c, s * r * .34, -r * .1, r * .21, r * .24, '#fff7d7'); oval(c, s * r * .3, -r * .05, r * .1, r * .13, '#26332e'); line(c, [[s * r * .6, -r * .48], [s * r * .18, -r * .32]], f.dark, 2); }
    if (f.stun > 0) for (let k = 0; k < 3; k++) { const a = S.time * 5 + k / 3 * TAU; oval(c, Math.cos(a) * r * .8, -r * 1.25 + Math.sin(a) * 3, 2, 2, '#ffe28a'); }
    if (f.hp < f.maxHp) { c.fillStyle = '#17302c'; c.fillRect(-r, -r - 10, r * 2, 3); c.fillStyle = '#f2cb89'; c.fillRect(-r, -r - 10, r * 2 * clamp(f.hp / f.maxHp, 0, 1), 3); }
    c.restore();
  }
  function drawBoss(c, b) {
    const r = b.r;
    if (b.windup > 0) { const k = 1 - b.windup / .8; c.fillStyle = 'rgba(240,120,100,.16)'; c.beginPath(); c.arc(b.x, b.y, b.reach, 0, TAU); c.fill(); c.fillStyle = 'rgba(240,120,100,.24)'; c.beginPath(); c.arc(b.x, b.y, b.reach * k, 0, TAU); c.fill(); c.strokeStyle = '#f7b29d'; c.lineWidth = 3; c.beginPath(); c.arc(b.x, b.y, b.reach, 0, TAU); c.stroke(); }
    oval(c, b.x, b.y + r * .85, r * 1.25, r * .4, 'rgba(14,38,36,.4)');
    c.save(); c.translate(b.x, b.y);
    for (const s of [-1, 1]) { line(c, [[s * r * .5, -r * .6], [s * r * .9, -r * 1.3], [s * r * 1.35, -r * 1.45]], b.dark, r * .17); line(c, [[s * r * .9, -r * 1.3], [s * r * .8, -r * 1.75]], b.dark, r * .12); oval(c, s * r * 1.38, -r * 1.5, r * .24, r * .17, '#5d8a55'); oval(c, s * r * .8, -r * 1.8, r * .2, r * .16, '#6f9a62'); line(c, [[s * r * .5, r * .7], [s * r * .85, r * 1]], b.dark, r * .22); }
    oval(c, 0, 0, r, r * 1.02, b.hit > 0 ? '#fff1d0' : b.color); oval(c, 0, -r * .72, r * .72, r * .28, '#d9b083'); oval(c, 0, -r * .72, r * .46, r * .17, b.color); oval(c, 0, -r * .72, r * .2, r * .08, '#d9b083');
    for (const s of [-1, 1]) { oval(c, s * r * .34, -r * .04, r * .17, r * .15, '#2a1a1c'); oval(c, s * r * .34, -r * .04, r * .08, r * .08, '#ffd27d'); line(c, [[s * r * .58, -r * .32], [s * r * .18, -r * .16]], b.dark, r * .1); }
    line(c, [[-r * .32, r * .42], [-r * .12, r * .32], [r * .08, r * .42], [r * .3, r * .32]], b.dark, r * .09); c.restore();
  }
  function drawPlayer(c, p) {
    const hop = p.down ? 0 : Math.abs(Math.sin(p.walk)) * -3 * (p.moving || 0);
    oval(c, p.x, p.y + 16, 17, 6, 'rgba(14,38,36,.4)');
    if (S.duo) { c.strokeStyle = PLAYER_COLORS[p.i]; c.lineWidth = 2.4; c.beginPath(); c.ellipse(p.x, p.y + 16, 20, 8, 0, 0, TAU); c.stroke(); }
    c.save(); c.translate(p.x, p.y + hop); if (p.safe > 0 && !p.down) c.globalAlpha = .65 + Math.sin(S.time * 26) * .25; if (p.down) c.globalAlpha = .75;
    drawBuddy(c, p.b, { t: S.time + p.i, flash: p.flash > 0, flip: p.flip, down: p.down }); c.restore();
    if (p.moons) for (const m of p.moons) { oval(c, m.x, m.y, 9, 9, '#fff3c0'); oval(c, m.x + 3.4, m.y - 2, 7, 7, '#8f86b4'); }
    if (p.down) {
      c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 3; c.beginPath(); c.arc(p.x, p.y, 74, 0, TAU); c.stroke();
      c.strokeStyle = PLAYER_COLORS[1 - p.i]; c.lineWidth = 6; c.beginPath(); c.arc(p.x, p.y, 74, -Math.PI / 2, -Math.PI / 2 + TAU * p.revive); c.stroke();
    } else { const q = clamp(p.hp / p.maxHp, 0, 1); c.fillStyle = '#17302c'; c.fillRect(p.x - 18, p.y + 26, 36, 5); c.fillStyle = q < .3 ? '#ef7f68' : S.duo ? PLAYER_COLORS[p.i] : '#c8e98f'; c.fillRect(p.x - 17, p.y + 27, 34 * q, 3); }
  }
  function drawShot(c, s) {
    c.save(); c.translate(s.x, s.y);
    if (s.foe) { oval(c, 0, 0, s.r + 2, s.r + 2, 'rgba(70,20,40,.5)'); oval(c, 0, 0, s.r, s.r, '#e8705f'); oval(c, -2, -2, 2.4, 2.4, '#ffd9c4'); c.restore(); return; }
    c.rotate(s.a); const b = s.p.b;
    if (s.id === 'mossling') { oval(c, 0, 0, 10, 4.4, b.dark); oval(c, 0, 0, 8, 3, b.light); }
    else if (s.id === 'embercub') { oval(c, -7, 0, 9, 5, '#d9583f'); oval(c, 0, 0, 8, 7, '#ffb24d'); oval(c, 1, 0, 4, 4, '#fff1bd'); }
    else if (s.id === 'tidefin') { oval(c, 0, 0, 7, 7, '#4fa9c4'); oval(c, 0, 0, 5, 5, '#c9f3f4'); oval(c, 2, -2, 1.6, 1.6, '#fff'); }
    else { oval(c, 0, 0, 7, 5.6, '#6f6a60'); oval(c, 1, -1, 5, 3.6, '#c4beb0'); }
    c.restore();
  }
  function render() {
    if (!W) return;
    const menu = !S.players.length; const cam = menu ? { x: 330, y: 160, z: Math.max(1, Math.min(W, H) / 640) } : S.cam;
    const sx = menu ? 0 : rand(-S.shake, S.shake), sy = menu ? 0 : rand(-S.shake, S.shake);
    ctx.save(); ctx.translate(W / 2 + sx, H / 2 + sy); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
    const view = { l: cam.x - W / 2 / cam.z - 20, r: cam.x + W / 2 / cam.z + 20, t: cam.y - H / 2 / cam.z - 20, b: cam.y + H / 2 / cam.z + 20 };
    drawGround(ctx, view);
    if (S.duo && S.near && !menu) { const [a, b] = S.players; ctx.setLineDash([3, 9]); ctx.lineDashOffset = -S.time * 30; line(ctx, [[a.x, a.y + 14], [b.x, b.y + 14]], S.gauge >= 100 ? '#fff3b8' : 'rgba(255,243,184,.55)', S.gauge >= 100 ? 5 : 3); ctx.setLineDash([]); }
    for (const g of S.gems) {
      const y = g.y + Math.sin(g.phase) * 2.5;
      if (g.heart) { oval(ctx, g.x - 4, y - 2, 5.5, 5.5, '#ef7f78'); oval(ctx, g.x + 4, y - 2, 5.5, 5.5, '#ef7f78'); ctx.beginPath(); ctx.moveTo(g.x - 9, y); ctx.lineTo(g.x, y + 10); ctx.lineTo(g.x + 9, y); ctx.fill(); continue; }
      const r = g.xp > 1 ? 8 : 6; ctx.fillStyle = g.xp > 1 ? '#f6cf72' : '#b4efc2'; ctx.strokeStyle = '#1f4038'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(g.x, y - r); ctx.lineTo(g.x + r * .7, y); ctx.lineTo(g.x, y + r); ctx.lineTo(g.x - r * .7, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    for (const r of S.rings) { ctx.globalAlpha = clamp(r.life / r.full, 0, 1) * .85; ctx.strokeStyle = r.color; ctx.lineWidth = r.wide ? 12 : 5; ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(1, r.r), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    const things = [];
    for (const f of S.foes) things.push([f.y, drawFoe, f]); if (S.boss) things.push([S.boss.y, drawBoss, S.boss]);
    for (const p of S.players) things.push([p.y, drawPlayer, p]); for (const t of treesIn(view)) things.push([t.y, drawTree, t]);
    things.sort((a, b) => a[0] - b[0]); for (const [, fn, o] of things) fn(ctx, o);
    for (const s of S.shots) drawShot(ctx, s);
    for (const b of S.bits) { ctx.globalAlpha = clamp(b.life * 2.4, 0, 1); oval(ctx, b.x, b.y, b.r, b.r, b.color); } ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.font = '800 21px "Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif'; ctx.lineJoin = 'round';
    for (const n of S.notes) { ctx.globalAlpha = clamp(n.life * 1.6, 0, 1); ctx.strokeStyle = '#17302c'; ctx.lineWidth = 6; ctx.strokeText(n.text, n.x, n.y); ctx.fillStyle = '#fff6d8'; ctx.fillText(n.text, n.x, n.y); } ctx.globalAlpha = 1;
    ctx.restore();
    if (S.mode !== 'playing') return;
    if (S.boss) arrowTo(S.boss, '#f09a82');
    sticks.forEach((s, i) => { if (!s) return; ctx.globalAlpha = .55; ctx.strokeStyle = PLAYER_COLORS[i]; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.ox, s.oy, 46, 0, TAU); ctx.stroke(); oval(ctx, s.ox + s.dx * 46, s.oy + s.dy * 46, 22, 22, PLAYER_COLORS[i]); ctx.globalAlpha = 1; });
  }
  function arrowTo(o, color) {
    const x = W / 2 + (o.x - S.cam.x) * S.cam.z, y = H / 2 + (o.y - S.cam.y) * S.cam.z; if (x > 0 && x < W && y > 0 && y < H) return;
    const a = Math.atan2(y - H / 2, x - W / 2); ctx.save(); ctx.translate(clamp(x, 34, W - 34), clamp(y, 120, H - 34)); ctx.rotate(a); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -12); ctx.lineTo(-10, 12); ctx.fill(); ctx.restore();
  }

  /* ───────── 결과 카드 ───────── */
  function teamTitle(won) {
    const s = S.stats, [a, b] = S.players, saves = a.saves + b.saves;
    if (won && a.downs + b.downs === 0) return '흠집 하나 없는 팀';
    if (saves >= 3) return '몇 번이고 일으켜 주는 사이';
    if (s.votes >= 3 && s.agree / s.votes >= .6) return '말 안 해도 통하는 사이';
    if (s.joints >= 4) return '합이 척척 맞는 사이';
    if (s.together / S.time >= .7) return '한 발짝도 안 떨어지는 사이';
    return '각자 멋대로, 그래도 한 팀';
  }
  function finish(won) {
    if (S.mode === 'ended') return;
    S.mode = 'ended'; $('bossHud').classList.add('hidden'); $('toast').classList.add('hidden'); beep(won ? 'win' : 'down');
    if (S.duo) {
      save.plays++; save.revives += S.players[0].saves + S.players[1].saves; save.joints += S.stats.joints;
      if (won) { save.wins++; if (!save.best || S.time < save.best) save.best = Math.floor(S.time); }
      save.log = [{ d: new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }), won, t: Math.floor(S.time), title: teamTitle(won) }, ...save.log].slice(0, 5); persist();
    }
    S.won = won; paintResult(won); $('endLog').replaceChildren();
    if (S.duo) for (const r of save.log.slice(1, 4)) { const li = document.createElement('li'); li.textContent = `${r.d} · ${r.won ? '승리' : '패배'} ${clock(r.t)} · ${r.title}`; $('endLog').append(li); }
    $('endLogBox').classList.toggle('hidden', !$('endLog').children.length);
    $('endHead').textContent = won ? '숲을 지켜냈어' : '이번엔 숲이 더 셌어';
    $('endCopy').textContent = won ? '결과 카드를 저장해서 둘만의 기록으로 남겨 봐.' : S.bossStage === 2 ? '마지막 녀석까지 갔어. 정말 거의 다 왔어.' : '카드 고를 때 회복이나 방어를 섞으면 오래 버틸 수 있어.';
    render(); show('endScreen'); $('againButton').focus({ preventScroll: true });
  }
  function paintResult(won) {
    const c = $('resultCard'), g = c.getContext('2d'), F = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif'; const w = c.width = 1080, h = c.height = 1350;
    const text = (t, x, y, size, color, weight = 700, max) => { g.fillStyle = color; g.font = `${weight} ${size}px ${F}`; while (max && g.measureText(t).width > max && size > 20) g.font = `${weight} ${--size}px ${F}`; g.fillText(t, x, y); };
    g.fillStyle = '#17302c'; g.fillRect(0, 0, w, h);
    g.save(); g.beginPath(); g.rect(0, 0, w, 640); g.clip(); g.scale(1.9, 1.9); g.translate(700, 520); drawGround(g, { l: -720, r: -120, t: -540, b: -150 }); g.restore();
    const duo = S.duo, spots = duo ? [[330, 380], [750, 380]] : [[540, 380]];
    if (duo) { g.setLineDash([6, 24]); line(g, [[430, 470], [650, 470]], '#fff3b8', 8); g.setLineDash([]); }
    S.players.forEach((p, i) => { g.save(); g.translate(...spots[i]); g.scale(8.4, 8.4); oval(g, 0, 17, 18, 5, 'rgba(14,38,36,.4)'); drawBuddy(g, p.b, { t: .3, flip: i === 1 }); g.restore(); });
    text('작은 파수꾼', 64, 88, 34, '#f5f0df', 800); g.textAlign = 'right'; text(new Date().toLocaleDateString('ko-KR'), w - 64, 88, 30, '#dfe8cf', 600); g.textAlign = 'left';
    text(duo ? teamTitle(won) : won ? '혼자서도 해냈어' : '다음엔 둘이서', 64, 742, 66, '#fff6df', 800, w - 128);
    text(duo ? `${withJosa(nameOf(0))} ${nameOf(1)}, ${clock(S.time)} 동안 ${won ? '숲을 지켜냄' : '버팀'}` : `${clock(S.time)} 동안 ${won ? '숲을 지켜냄' : '버팀'}`, 64, 802, 34, '#c8e98f', 700, w - 128);
    if (duo) {
      const s = S.stats, rows = [['합동기', `${s.joints}번`], ['같은 카드 고른 횟수', `${s.votes}번 중 ${s.agree}번`], ['붙어 다닌 시간', `${Math.round(s.together / Math.max(1, S.time) * 100)}%`]];
      rows.forEach(([k, v], i) => { const y = 890 + i * 62; text(k, 64, y, 32, '#b0bdb1', 600); g.textAlign = 'right'; text(v, w - 64, y, 36, '#fff6df', 800); g.textAlign = 'left'; g.fillStyle = '#2b4a43'; g.fillRect(64, y + 20, w - 128, 2); });
      S.players.forEach((p, i) => { const x = i ? 560 : 64; g.fillStyle = PLAYER_COLORS[i]; g.fillRect(x, 1100, 8, 176); text(nameOf(i), x + 30, 1134, 38, '#fff6df', 800, 400); text(`${p.b.name} · 무리 ${p.kills}`, x + 30, 1186, 30, '#d1d8c5', 600, 420); text(`일으켜 줌 ${p.saves}번`, x + 30, 1230, 30, '#d1d8c5', 600); text(`쓰러짐 ${p.downs}번`, x + 30, 1272, 30, '#d1d8c5', 600); });
    } else { text(`물리친 무리 ${S.kills}`, 64, 920, 44, '#fff6df', 800); text(`레벨 ${S.level}`, 64, 990, 44, '#fff6df', 800); }
  }
  function saveCard() {
    $('resultCard').toBlob((blob) => {
      if (!blob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `작은파수꾼-${clock(S.time).replace(':', '분')}초.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  }

  /* ───────── 반복과 연결 ───────── */
  function loop(now) {
    if (S.mode !== 'playing') return;
    const dt = clamp((now - S.last) / 1000, 0, .035); S.last = now;
    update(dt); render(); if (S.mode === 'playing') requestAnimationFrame(loop);
  }
  if (!TEST) setInterval(pollPads, 33);
  $('startButton').addEventListener('click', startRun); $('againButton').addEventListener('click', startRun);
  const goHome = () => { S.mode = 'menu'; S.players = []; S.foes = []; S.shots = []; S.gems = []; S.bits = []; S.rings = []; S.notes = []; S.boss = null; $('bossHud').classList.add('hidden'); $('toast').classList.add('hidden'); drawMenu(); show('menuScreen'); render(); };
  $('homeButton').addEventListener('click', goHome); $('quitButton').addEventListener('click', goHome);
  $('pauseButton').addEventListener('click', togglePause); $('resumeButton').addEventListener('click', togglePause); $('saveCard').addEventListener('click', saveCard);
  $('soundButton').addEventListener('click', () => { save.sound = !save.sound; persist(); drawMenu(); beep('pick'); });
  for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => { save.duo = b.dataset.mode === 'duo'; persist(); drawMenu(); });
  for (let i = 0; i < 2; i++) {
    $(`name${i}`).value = save.names[i] || ''; $(`name${i}`).addEventListener('input', (e) => { save.names[i] = e.target.value.slice(0, 8); persist(); });
    $(`slot${i}`).addEventListener('click', () => { activeSlot = i; drawMenu(); });
  }
  window.addEventListener('resize', resize);
  drawMenu(); show('menuScreen'); resize();
  if (TEST) window.__game = { S, save, update, render, startRun, vote, applyVotes, finish, castJoint, spawnBoss, strike, buddies, drawMenu, openLevel, keys, updateHud };
})();
