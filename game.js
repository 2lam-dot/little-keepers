(() => {
  'use strict';

  /* ───────── 기본 도구 ───────── */
  const $ = (id) => document.getElementById(id);
  const canvas = $('arena');
  const overlay = $('overlay');
  const ctx = overlay.getContext('2d');
  const TAU = Math.PI * 2;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const rand = (a, b) => a + Math.random() * (b - a);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const withJosa = (n) => { const c = n.charCodeAt(n.length - 1) - 0xac00; return n + (c >= 0 && c < 11172 && c % 28 ? '과' : '와'); };
  const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const TEST = new URLSearchParams(location.search).has('test');
  const PLAYER_COLORS = ['#c8e98f', '#f7b27a'];
  const VER = 2; // 두 기기의 게임 버전이 같아야 함께 할 수 있음

  /* ───────── 한 판의 흐름과 난이도 ───────── */
  const RUN = 360, BOSS1 = 140, BOSS2 = 280, PACE = .8; // 한 판(초), 보스 등장, 적이 세지는 빠르기
  const DIFF = {
    easy: { name: '초급', text: '적이 약하고 느려. 부활은 제한이 없어.', hp: .8, speed: .9, dmg: .8, gap: 1.2, tell: 1.15, revives: 99, boss: .8, elite: 0 },
    normal: { name: '중급', text: '적이 고르게 세져. 부활은 한 판에 3번.', hp: 1.15, speed: 1.06, dmg: 1.25, gap: .95, tell: .8, revives: 3, boss: 1.25, elite: .02 },
    hard: { name: '고급', text: '적이 많고 빨라. 덩치 큰 정예가 자주 나와. 부활은 한 번뿐.', hp: 1.5, speed: 1.22, dmg: 1.7, gap: .75, tell: .55, revives: 1, boss: 1.7, elite: .07 }
  };
  const diffOf = (id) => (Object.hasOwn(DIFF, id) ? id : 'normal');

  /* ───────── 강아지 동료 4종 ───────── */
  const buddies = [
    { id: 'pome', name: '포메', kind: '포메라니안', trait: '왈! 바람에 적이 날아가', color: '#eb9a48', dark: '#d5813a', light: '#fff0d2', glow: '#ffc066',
      hp: 115, speed: 196, damage: 17, cadence: 1.05, range: 138, first: '왈왈', last: '합창', joint: '경험치를 전부 끌어옴' },
    { id: 'malti', name: '말티푸', kind: '흰 말티푸', trait: '비눗방울에 적을 가둬', color: '#fbf5ea', dark: '#eadcc4', light: '#d9fbff', glow: '#a8f0fb',
      hp: 100, speed: 208, damage: 14, cadence: .33, range: 450, first: '몽실', last: '거품', joint: '둘 다 기운 회복' },
    { id: 'poodle', name: '푸들', kind: '갈색 푸들', trait: '불붙은 뼈다귀로 그을려', color: '#8d5636', dark: '#6d3f26', light: '#fff1d4', glow: '#f0b27a',
      hp: 130, speed: 190, damage: 17, cadence: .74, range: 330, first: '곱슬', last: '간식파티', joint: '무리가 2초 멈춤' },
    { id: 'husky', name: '허스키', kind: '시베리안 허스키', trait: '눈덩이에 맞으면 미끄러져', color: '#66717f', dark: '#4a5462', light: '#eef8ff', glow: '#bfe4ff',
      hp: 110, speed: 200, damage: 27, cadence: .92, range: 430, first: '눈보라', last: '썰매', joint: '큰 피해' }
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
    { id: 'focus', name: '또렷한 눈', text: '기술 대기 시간 12% 감소', label: '기술', apply: (p) => { p.cdr *= .88; } },
    { id: 'bond', name: '이어진 끈', text: '합동기 게이지가 40% 빨리 차', label: '합동', duo: true, apply: () => { S.bond += .2; } },
    { id: 'hand', name: '내미는 손', text: '부활이 빨라지고 더 많이 회복', label: '부활', duo: true, apply: () => { S.reviveBoost += .5; } }
  ];

  /* ───────── 저장 ───────── */
  const KEY = 'little-keepers-duo-v1';
  const blank = { names: ['', ''], picks: ['pome', 'malti'], mode: 'online', level: 'normal', bests: {}, clears: {}, sound: true, plays: 0, wins: 0, best: 0, revives: 0, joints: 0, log: [] };
  let save = { ...blank };
  try { save = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (_) { /* 저장이 막힌 브라우저 */ }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (_) { /* 저장 없이 진행 */ } };
  const nameOf = (i) => ((S.online && S.names ? S.names[i] : save.names[i]) || '').trim() || (S.online ? (i === ME() ? '나' : '짝') : i ? '둘째' : '첫째');

  /* ───────── 상태 ───────── */
  const S = {
    mode: 'menu', duo: true, players: [], foes: [], shots: [], gems: [], bits: [], rings: [], notes: [],
    time: 0, kills: 0, level: 1, xp: 0, nextXp: 6, pending: 0, boss: null, bossStage: 0,
    gauge: 0, bond: 1, reviveBoost: 1, near: false, nearFor: 0, spawn: 0, shake: 0, toast: 0, last: 0, lock: 0,
    cam: { x: 0, y: 0, z: 1 }, stats: null, cards: [], votes: [null, null], cursors: [0, 0],
    online: false, names: null, remote: { x: 0, y: 0 }, ev: [], round: 0, run: 0, uid: 0, raf: 0,
    forest: null, freeze: 0, lures: [], shot: null, want: null, ropeWait: 0,
    diff: 'normal', D: DIFF.normal, zones: [], later: [], slowmo: 0, revives: 0, fork: 0, served: 1, warned: 0
  };
  const N = { role: null, peer: null, conn: null, mate: null, code: '', ready: false, invite: '', error: '', token: '' };
  const ME = () => (N.role === 'guest' ? 1 : 0);
  let W = 0, H = 0, activeSlot = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, R.dpr || 2);
    W = window.innerWidth; H = window.innerHeight;
    if (R.gl) { R.gl.setPixelRatio(dpr); R.gl.setSize(W, H, false); R.cam.aspect = W / H; R.cam.updateProjectionMatrix(); }
    overlay.width = Math.round(W * dpr); overlay.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S.mode !== 'playing') render();
  }

  /* ───────── 소리 ───────── */
  let audio = null; const soundAt = {};
  function beep(kind) {
    if (kind === 'joint' || kind === 'boss' || kind === 'down' || kind === 'up' || kind === 'gem' || kind === 'hit') emit(['s', kind]);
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
  const SKILL_KEYS = [['Space', 'KeyQ', 'KeyE', 'KeyR'], ['Enter', 'Comma', 'Period', 'Slash']], KEY_NAMES = [['Space', 'Q', 'E', 'R'], ['Enter', ',', '.', '/']]; // 구르기, 기술 1, 기술 2, 필살기
  function pads() {
    if (!navigator.getGamepads) return [];
    return [...navigator.getGamepads()].filter(Boolean);
  }
  function padFor(i) {
    const list = pads(); if (!list.length) return null;
    if (S.online) return i === ME() ? list[0] : null;
    if (!S.duo) return i === 0 ? list[0] : null;
    return list.length > 1 ? list[i] || null : (i === 1 ? list[0] : null);
  }
  function moveOf(i) {
    if (S.players[i].auto) return S.players[i].auto(S.players[i]);
    if (S.online && i !== ME()) return S.remote;
    let x = 0, y = 0;
    for (const m of (S.duo && !S.online ? [MOVE[i]] : MOVE)) {
      if (keys.has(m.l)) x -= 1; if (keys.has(m.r)) x += 1; if (keys.has(m.u)) y -= 1; if (keys.has(m.d)) y += 1;
    }
    const st = sticks[S.online ? 0 : i]; if (st) { x += st.dx; y += st.dy; }
    const pad = padFor(i);
    if (pad) {
      if (Math.hypot(pad.axes[0] || 0, pad.axes[1] || 0) > .22) { x += pad.axes[0]; y += pad.axes[1]; }
      const b = pad.buttons; if (b[14]?.pressed) x -= 1; if (b[15]?.pressed) x += 1; if (b[12]?.pressed) y -= 1; if (b[13]?.pressed) y += 1;
    }
    const len = Math.hypot(x, y); return len > 1 ? { x: x / len, y: y / len } : { x, y };
  }
  function pollPads() {
    pads().forEach((pad, order) => {
      const i = S.online ? ME() : S.duo && pads().length === 1 ? 1 : Math.min(order, 1);
      const ax = pad.axes[0] || 0;
      const now = { l: pad.buttons[14]?.pressed || ax < -.6, r: pad.buttons[15]?.pressed || ax > .6, a: pad.buttons[0]?.pressed, b: pad.buttons[1]?.pressed, x: pad.buttons[2]?.pressed, y: pad.buttons[3]?.pressed, s: pad.buttons[9]?.pressed };
      const was = padPrev[pad.index] || {};
      if (S.mode === 'levelup') { if (now.l && !was.l) moveCursor(i, -1); if (now.r && !was.r) moveCursor(i, 1); if (now.a && !was.a) vote(i, S.cursors[i]); }
      else if (S.mode === 'playing') ['a', 'x', 'y', 'b'].forEach((k, s) => { if (now[k] && !was[k]) useSkill(i, s); });
      if (now.s && !was.s) togglePause();
      padPrev[pad.index] = now;
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code.startsWith('Arrow') || (e.code === 'Space' && S.mode !== 'menu')) e.preventDefault();
    if (e.code === 'Escape') { togglePause(); return; }
    if (S.mode === 'levelup' && !e.repeat) {
      const first = S.online ? ME() : 0, second = S.online ? ME() : S.duo ? 1 : 0;
      if (e.code === 'KeyA') moveCursor(first, -1); else if (e.code === 'KeyD') moveCursor(first, 1);
      else if (e.code === 'KeyW' || e.code === 'Space') { e.preventDefault(); vote(first, S.cursors[first]); }
      else if (e.code === 'ArrowLeft') moveCursor(second, -1); else if (e.code === 'ArrowRight') moveCursor(second, 1);
      else if (e.code === 'ArrowUp' || e.code === 'Enter') { e.preventDefault(); vote(second, S.cursors[second]); }
      else if (!S.duo && /^Digit[1-3]$/.test(e.code)) vote(0, Number(e.code.slice(5)) - 1);
    }
    if (S.mode === 'playing') {
      const a = SKILL_KEYS[0].indexOf(e.code), b = SKILL_KEYS[1].indexOf(e.code);
      if (a >= 0 || b >= 0) { e.preventDefault(); if (!e.repeat) useSkill(S.online ? ME() : b >= 0 && S.duo ? 1 : 0, a >= 0 ? a : b); }
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); if (S.mode === 'playing' && !TEST && !S.online) togglePause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode === 'playing' && !TEST) togglePause(); else if (!document.hidden) stayAwake(); });

  canvas.addEventListener('pointerdown', (e) => {
    if (S.mode !== 'playing' || e.pointerType === 'mouse') return;
    const i = S.duo && !S.online && e.clientX > W / 2 ? 1 : 0;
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

  /* ───────── 3D 도구 ───────── */
  const T3 = window.THREE;
  const GEO = T3 ? { ball: new T3.SphereGeometry(1, 18, 13), tiny: new T3.SphereGeometry(1, 8, 6), cone: new T3.ConeGeometry(1, 1, 12), tube: new T3.CylinderGeometry(1, 1, 1, 9), gem: new T3.OctahedronGeometry(1) } : null;
  const v3 = (x, y, z) => new T3.Vector3(x, y, z);
  // 여러 덩어리를 색이 칠해진 하나의 모양으로 합침 (휴대폰에서 가볍게)
  function fuse(parts) {
    const pos = [], nor = [], col = [], c = new T3.Color(), m = new T3.Matrix4();
    for (const [geo, color, at, size, rot] of parts) {
      const q = rot && rot.isQuaternion ? rot : new T3.Quaternion().setFromEuler(new T3.Euler(...(rot || [0, 0, 0])));
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.applyMatrix4(m.compose(v3(...at), q, v3(...size))); c.set(color);
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    }
    const out = new T3.BufferGeometry();
    out.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new T3.Float32BufferAttribute(col, 3));
    return out;
  }
  const ball = (color, at, size, rot) => [GEO.ball, color, at, size, rot];
  const dot = (color, at, size) => [GEO.tiny, color, at, size];
  function stick(color, a, b, r) {
    const p = v3(...a), q = v3(...b), d = q.clone().sub(p), n = d.length();
    return [GEO.tube, color, p.add(q).multiplyScalar(.5).toArray(), [r, n, r], new T3.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.normalize())];
  }
  const both = (fn) => [fn(-1), fn(1)].flat();
  const eyes = (y, z, gap, r = 2.3) => both((s) => [dot('#22302c', [s * gap, y, z], [r, r * 1.25, r * .7]), dot('#ffffff', [s * gap + r * .35, y + r * .5, z + r * .6], [r * .34, r * .34, r * .3]), dot('#ee8f7c', [s * (gap + 4), y - 4, z - .8], [2.3, 1.4, 1])]);
  const clay = () => new T3.MeshStandardMaterial({ vertexColors: true, roughness: .72 });

  /* ───────── 3D 강아지 동료 (발은 0, 얼굴은 +z) ───────── */
  const FINE = T3 ? new T3.SphereGeometry(1, 26, 18) : null;
  const smooth = (color, at, size, rot) => [FINE, color, at, size, rot];
  // 둥근 덩어리 겉에 털 뭉치를 고르게 붙임. droop: 아래로 눕는 정도, long: 길쭉한 정도
  function fluff(colors, c, s, n, r, o = {}) {
    const out = [], { droop = 0, long = 1, skip } = o;
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + .5) / n * 2, a = i * 2.39996, w = Math.sqrt(1 - y * y), d = v3(Math.cos(a) * w, y, Math.sin(a) * w), p = [c[0] + d.x * s[0], c[1] + d.y * s[1], c[2] + d.z * s[2]];
      if (skip && skip(d, p)) continue;
      const k = r * (.86 + ((i * 37) % 11) / 34), dir = d.clone().add(v3(0, -droop, -droop * .3)).normalize();
      out.push([GEO.tiny2, colors[i % colors.length], p, [k, k * long, k], new T3.Quaternion().setFromUnitVectors(v3(0, 1, 0), dir)]);
    }
    return out;
  }
  if (T3) GEO.tiny2 = new T3.SphereGeometry(1, 8, 6);
  function dogParts(b) {
    const { id, color: C, dark: D, light: L } = b, body = [], tail = [], ear = [];
    const face = (y, z, gap, r, iris) => { for (const s of [-1, 1]) { body.push(ball(iris ? '#1d2126' : '#2a2022', [s * gap, y, z], [r, r * 1.14, r * .62])); if (iris) body.push(ball(iris, [s * gap, y, z + r * .22], [r * .8, r * .92, r * .52]), ball('#15181c', [s * gap, y, z + r * .5], [r * .56, r * .66, r * .3])); body.push(dot('#ffffff', [s * gap + r * .34, y + r * .5, z + r * .66], [r * .32, r * .32, r * .24])); } };
    const muzzle = (y, z, w, h, d, color, open) => { body.push(smooth(color, [0, y, z], [w, h, d]), ball('#2a2022', [0, y + h * .55, z + d * .9], [w * .36, h * .32, d * .24])); if (open) body.push(ball('#e8737a', [0, y - h * .8, z + d * .5], [w * .36, h * .62, d * .32], [.35, 0, 0])); else body.push(...both((s) => [stick('#4a3430', [0, y - h * .1, z + d * .98], [s * w * .38, y - h * .42, z + d * .78], .32)])); };
    let legs, shoulder;
    if (id === 'pome') { // 포메라니안: 동그란 털 뭉치, 작은 귀, 등에 얹힌 꼬리
      const M = ['#f0a24f', '#ea9440', '#f4b061'], W = ['#fbdca8', '#fff0d2', '#f8cf92'];
      body.push(smooth(C, [0, 14, -4], [12, 10.5, 13]), ...fluff(M, [0, 14, -4], [11.6, 10, 12.6], 170, 2.2, { droop: 1, long: 2.1 }));
      body.push(...fluff(W, [0, 16, 5], [11, 10, 7], 130, 2.1, { droop: 1, long: 2.1, skip: (d) => d.z < -.1 }));
      body.push(smooth(C, [0, 27, 8], [10.6, 9.6, 9.6]), ...fluff(M, [0, 26.5, 6], [10.6, 9, 8.4], 170, 1.9, { droop: .5, long: 1.9, skip: (d) => d.z > .4 }), ...both((s) => fluff(W, [s * 7.4, 23, 10], [3.4, 4, 3.6], 34, 1.4, { droop: .8, long: 1.9, skip: (d) => d.z < -.5 })));
      ear.push([GEO.cone, D, [6.6, 37.6, 7], [4, 9.4, 2.8], [0, .2, -.3]], [GEO.cone, '#f7b9a0', [6.6, 37.4, 8.7], [2.4, 6.6, 1.5], [0, .2, -.3]]);
      face(28, 16.7, 4.5, 2.1); muzzle(23.6, 16.6, 4, 3, 4.2, '#fff0d2', true);
      tail.push(...fluff(['#fbdca8', '#f4b061', '#fff0d2'], [0, 26, -13], [6.4, 7, 5.6], 110, 2.1, { long: 2.3 }), ball('#fbdca8', [0, 26, -13], [6, 6.6, 5]));
      legs = ['#fbdca8', 5.6, 6, -11, 3.1, 7];
    } else if (id === 'malti') { // 흰 말티푸: 몽실몽실한 곱슬, 늘어진 귀
      const M = ['#fffdf6', '#f8f1e4', '#fffaf0'];
      body.push(smooth(C, [0, 13.5, -4], [9.6, 8.8, 12.4]), ...fluff(M, [0, 13.5, -4], [9.4, 8.6, 12.2], 110, 2.7));
      body.push(smooth(C, [0, 27, 7], [11, 10.4, 10]), ...fluff(M, [0, 27.4, 6], [11.2, 10.6, 9.6], 130, 2.6, { skip: (d) => d.z > .55 && d.y < .5 }), ...fluff(M, [0, 35, 8.6], [6, 3.4, 5], 24, 2.6));
      ear.push(...fluff(['#f6ead6', '#fbf3e4', '#f1e2c8'], [12, 25, 5], [3.4, 8.4, 4.6], 46, 2.5), ball('#f6ead6', [12, 25, 5], [3.2, 8, 4.4]));
      face(27.6, 15.8, 4.6, 2.35); body.push(...fluff(M, [0, 22.6, 16], [4.6, 2.8, 3], 26, 2.1, { skip: (d) => d.y > .55 })); muzzle(23.6, 17, 3.7, 2.7, 3.6, '#fffdf6');
      body.push(...both((s) => [dot('#f7b4ac', [s * 8, 23.6, 14.6], [2, 1.3, .9])]), [new T3.TorusGeometry(8.6, 1.5, 8, 26), '#6fb7e8', [0, 18.6, 3], [1, 1, 1], [Math.PI / 2 - .35, 0, 0]], ball('#ffd24d', [0, 15.2, 11.4], [1.9, 1.9, 1.5]));
      tail.push(...fluff(M, [0, 23, -16.5], [3.6, 4.6, 3.6], 30, 2.4), ball(C, [0, 23, -16.5], [3.4, 4.4, 3.4]));
      legs = ['#fffaf0', 5, 4.4, -11, 3.3, 8, M];
    } else if (id === 'poodle') { // 갈색 푸들: 촘촘한 곱슬, 정수리 볼륨, 긴 귀, 방울 꼬리
      const M = ['#8d5636', '#9b6242', '#7d4a2d'];
      body.push(smooth(C, [0, 16, -4], [8, 8, 11]), ...fluff(M, [0, 16, -4], [7.9, 7.9, 10.9], 150, 1.75), ...fluff(M, [0, 18, 5], [7, 7.6, 5], 70, 1.9));
      body.push(smooth(C, [0, 29, 8], [8.2, 8.4, 8.4]), ...fluff(M, [0, 37, 6], [8.8, 6.6, 8], 110, 2), smooth(C, [0, 36.6, 6], [8.6, 6.4, 7.8]));
      ear.push(...fluff(['#7d4a2d', '#6d3f26', '#8d5636'], [10.6, 26, 5], [3.2, 9.4, 4.4], 74, 1.9), ball('#7d4a2d', [10.6, 26, 5], [3, 9, 4.2]));
      face(29.6, 15.4, 3.9, 2.1); muzzle(24.6, 17.4, 3.4, 2.9, 5.4, '#a56d4b');
      body.push([new T3.TorusGeometry(7.4, 1.9, 9, 26), '#e2574c', [0, 21, 4], [1, 1, 1], [Math.PI / 2 - .3, 0, 0]], [GEO.cone, '#e2574c', [0, 15.6, 11.6], [5.4, 9, 1.6], [Math.PI - .25, 0, 0]], dot('#ffe3b0', [0, 16.4, 12.8], [1, 1, .5]));
      tail.push(stick('#8d5636', [0, 20, -13], [0, 28, -17], 1.4), ...fluff(M, [0, 31, -18], [4, 4, 4], 44, 1.8), ball(C, [0, 31, -18], [3.9, 3.9, 3.9]));
      legs = ['#8d5636', 4.6, 4.4, -10, 2.5, 11, M];
    } else { // 시베리안 허스키: 매끈한 두 색 털, 하얀 얼굴 무늬, 선 귀, 푸른 눈
      body.push(smooth(C, [0, 16, -4], [9.4, 9, 14]), smooth(L, [0, 13.4, -2], [8.6, 7.6, 13.4]), smooth(L, [0, 17, 6], [8, 8.6, 6.4]), ...fluff([L, '#e9eef2'], [0, 18, 7], [7.4, 7, 5.6], 40, 2.3, { droop: .9, long: 1.8, skip: (d) => d.z < .1 || d.y > .5 }));
      body.push(smooth(C, [0, 29, 7], [11, 10, 9.8]), ...both((s) => [smooth(L, [s * 5.2, 26.4, 10.4], [6.2, 6.4, 6.8]), ball(L, [s * 4.6, 33.4, 13.6], [2.5, 1.7, 2], [-.5, 0, s * .3])]), smooth(L, [0, 23.6, 9.6], [8.6, 5, 7.4]), smooth(C, [0, 33.4, 12.6], [2.5, 5.8, 4.2], [-.32, 0, 0]), ...both((s) => fluff([L, '#e9eef2'], [s * 9, 24.6, 7.4], [2.6, 3.8, 3.6], 12, 2, { droop: .8, long: 1.8, skip: (d) => d.x * s < -.1 })));
      ear.push([GEO.cone, D, [7, 39.6, 5], [5, 10.6, 3.4], [0, .15, -.2]], [GEO.cone, '#f4c1b4', [6.9, 39, 7], [3, 7.6, 1.7], [0, .15, -.2]]);
      face(29.2, 16.2, 4.7, 2.3, '#63c1f2'); muzzle(24.4, 17.2, 4.2, 3.2, 5.2, '#ffffff', true);
      body.push(...both((s) => [ball(C, [s * 6.4, 13, -13], [4.4, 6.4, 5.6]), ball(C, [s * 6.4, 14, 5], [3.6, 5.4, 4])]));
      const c = new T3.CatmullRomCurve3([v3(0, 19, -16), v3(0, 28, -21), v3(0, 34, -16), v3(0, 32, -10)]); for (let i = 0; i <= 14; i++) { const p = c.getPoint(i / 14), q = 2.8 + Math.sin(i / 14 * Math.PI) * 2.1; tail.push(ball(i > 9 ? L : C, p.toArray(), [q, q, q])); }
      legs = [L, 5.4, 5.6, -13, 3, 11];
    }
    const [lc, lx, fz, bz, lr, lh, curl] = legs, leg = [[GEO.tube, lc, [0, -lh * .3, 0], [lr * .82, lh, lr * .82]], ball(lc, [0, -lh * .82, lr * .35], [lr * 1.08, lr * .8, lr * 1.3]), ...(curl ? fluff(curl, [0, -lh * .62, .3], [lr * .9, lr * 1.15, lr], 26, 1.5) : [])];
    const ROOT = { pome: [0, 19, -13], malti: [0, 17, -15], poodle: [0, 20, -13], husky: [0, 18, -16] }[id], EAR = { pome: [6, 33, 6], malti: [10, 32, 5], poodle: [9, 34, 5], husky: [6.6, 35, 5] }[id];
    return { body, tail, ear, tailAt: ROOT, earAt: EAR, leg, legAt: [[lx, fz], [-lx, fz], [lx, bz], [-lx, bz]], legY: lh * .82 + lr * .72 };
  }
  function makeBuddy(b) {
    const p = dogParts(b), g = new T3.Group(), mat = clay(), inner = new T3.Group(); mat.roughness = .85; mat.side = T3.DoubleSide; g.add(inner);
    const add = (list, x, y, z, parent = inner) => { const o = new T3.Mesh(fuse(list), mat); o.castShadow = true; o.position.set(x, y, z); parent.add(o); return o; };
    const root = p.tailAt, u = g.userData = { mat, inner, id: b.id }; add(p.body, 0, 0, 0);
    u.tail = new T3.Group(); u.tail.position.set(...root); inner.add(u.tail); add(p.tail, -root[0], -root[1], -root[2], u.tail);
    u.ears = [1, -1].map((s) => { const e = new T3.Group(), m = new T3.Group(), [x, y, z] = p.earAt; e.scale.x = s; m.position.set(x, y, z); e.add(m); inner.add(e); add(p.ear, -x, -y, -z, m); return m; });
    u.legs = p.legAt.map(([x, z]) => add(p.leg, x, p.legY, z)); return g;
  }
  function poseBuddy(g, o) {
    const u = g.userData, t = o.t || 0, k = o.moving || 0, w = (o.walk || 0) * 1.15, hop = Math.abs(Math.sin(w)) * 4.5 * k;
    u.inner.position.y = o.down ? 9 : hop; u.inner.rotation.set(o.down ? 0 : Math.sin(w * 2) * .05 * k, 0, o.down ? 1.42 : Math.sin(w) * .05 * k);
    u.inner.position.z = 0; if (o.spin > 0 && !o.down) { const q = o.spin * TAU, c = 17; u.inner.rotation.set(q, 0, 0); u.inner.position.y = c - c * Math.cos(q) + Math.sin(o.spin * Math.PI) * 10; u.inner.position.z = -c * Math.sin(q); }
    const sq = 1 + Math.sin(t * 4) * .012; u.inner.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    u.legs.forEach((l, i) => { l.rotation.x = o.down ? (i < 2 ? -.5 : .5) : Math.sin(w + (i === 0 || i === 3 ? 0 : Math.PI)) * .75 * k; });
    u.tail.rotation.set(0, 0, o.down ? 0 : Math.sin(t * (k ? 15 : 9)) * .3); const flop = u.id === 'malti' || u.id === 'poodle';
    u.ears.forEach((e) => { e.rotation.z = flop ? Math.abs(Math.sin(w)) * .34 * k : Math.sin(t * 2.3) * .04; });
    u.mat.emissive.set(o.flash ? '#a08a60' : '#000000');
  }

  /* ───────── 동료 사진 (메뉴 · 점수판 · 결과 카드) ───────── */
  const photos = {};
  function photo(b, yaw = -.35) {
    const key = b.id + yaw; if (photos[key] || !T3) return photos[key];
    try {
      if (!photo.gl) {
        photo.gl = new T3.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); photo.gl.setSize(560, 560, false);
        photo.scene = new T3.Scene(); lights(photo.scene); photo.cam = new T3.PerspectiveCamera(26, 1, 1, 500); photo.cam.position.set(0, 52, 142); photo.cam.lookAt(0, 23.5, 0);
      }
      const g = makeBuddy(b); poseBuddy(g, { t: .3 }); g.rotation.y = yaw; photo.scene.add(g); photo.gl.render(photo.scene, photo.cam); photo.scene.remove(g);
      const c = document.createElement('canvas'); c.width = c.height = 560; c.getContext('2d').drawImage(photo.gl.domElement, 0, 0); photos[key] = c;
    } catch (_) { return null; }
    return photos[key];
  }
  function lights(scene) {
    scene.add(new T3.HemisphereLight('#f4f7e4', '#55705a', 2.1));
    const sun = new T3.DirectionalLight('#fff0d2', 2.5); sun.position.set(-90, 190, 110); scene.add(sun, sun.target); return sun;
  }

  /* ───────── 메뉴 ───────── */
  function drawMenu() {
    S.online = save.mode === 'online'; S.duo = save.mode !== 'solo';
    const joined = S.online && N.mate, two = save.mode === 'duo' || joined;
    document.body.classList.toggle('solo', !two); document.body.classList.toggle('online', S.online);
    for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === save.mode));
    if (save.mode !== 'duo') activeSlot = 0;
    const picks = [save.picks[0], joined ? N.mate.pick : save.picks[1]];
    for (let i = 0; i < 2; i++) {
      const slot = $(`slot${i}`), b = buddyOf(picks[i]);
      slot.classList.toggle('active', activeSlot === i);
      slot.querySelector('.slot-name').textContent = b.name;
      slot.querySelector('.slot-trait').textContent = `${b.trait}. 기술은 ${SK[b.id].slice(1).map((k) => k.name).join(', ')}`;
      paintPortrait(slot.querySelector('canvas'), b);
    }
    const lv = diffOf(N.role === 'guest' && N.mate ? N.mate.level : save.level);
    for (const b of document.querySelectorAll('[data-level]')) { b.setAttribute('aria-pressed', String(b.dataset.level === lv)); b.disabled = N.role === 'guest'; }
    $('levelNote').textContent = N.role === 'guest' ? `${DIFF[lv].text} 난이도는 방장이 골라.` : DIFF[lv].text;
    $('name0').placeholder = S.online ? '내 이름' : '첫째 이름';
    $('name1').readOnly = S.online; $('name1').value = joined ? N.mate.name || '짝' : save.names[1] || '';
    const holder = $('roster'); holder.replaceChildren();
    for (const b of buddies) {
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'roster-item';
      const c = document.createElement('canvas'); c.width = 132; c.height = 120; paintPortrait(c, b);
      const n = document.createElement('strong'); n.textContent = b.name;
      btn.append(c, n);
      picks.forEach((id, i) => { if (id === b.id && (two || i === 0)) { const tag = document.createElement('i'); tag.className = `tag p${i}`; tag.textContent = S.online ? (i ? '짝' : '나') : `${i + 1}P`; btn.append(tag); } });
      btn.setAttribute('aria-label', `${b.name}, ${b.kind}, ${b.trait}`);
      btn.addEventListener('click', () => { save.picks[activeSlot] = b.id; persist(); beep('pick'); if (save.mode === 'duo') activeSlot = 1 - activeSlot; hello(); drawMenu(); });
      holder.append(btn);
    }
    const [a, z] = picks.map(buddyOf);
    $('jointNote').textContent = two ? `둘의 합동기: ${jointName(a, z)} — ${a.id === z.id ? a.joint : `${a.joint}, ${z.joint}`}` : S.online ? '짝이 들어오면 둘의 합동기가 여기 나와.' : '혼자서도 할 수 있어. 부활과 합동기는 둘이 할 때만 나와.';
    $('record').textContent = save.plays ? `지금까지 ${save.plays}판 · 지켜낸 숲 ${save.wins}번${Object.keys(DIFF).filter((k) => save.clears[k]).map((k) => ` · ${DIFF[k].name} ${save.clears[k]}번`).join('')} · 일으켜 준 횟수 ${save.revives}` : '아직 기록이 없어. 첫 판을 시작해 봐.';
    $('soundButton').textContent = save.sound ? '소리 켬' : '소리 끔';
    drawRoom();
  }
  function drawRoom() {
    const hosting = N.role === 'host', guest = N.role === 'guest', start = $('startButton');
    $('joinRow').classList.toggle('hidden', !S.online || !!N.role || !!N.invite);
    $('roomBox').classList.toggle('hidden', !S.online || !hosting); $('leaveRoom').classList.toggle('hidden', !S.online || (!N.role && !N.invite));
    $('roomCode').textContent = N.code || '····'; $('shareRoom').disabled = !N.ready;
    start.disabled = S.online && ((hosting && !N.mate) || guest);
    start.textContent = !S.online ? '숲으로 출발' : hosting ? (N.mate ? '둘이 출발' : N.ready ? '짝을 기다리는 중' : '방을 여는 중') : guest ? (N.mate ? '방장이 출발하면 시작돼' : '들어가는 중') : N.invite ? `${N.invite}번 방에 들어가기` : '방 만들기';
    $('roomNote').textContent = !S.online ? '한 판은 6분. 아침까지 버티거나 마지막 보스를 잡으면 이겨.' : N.error || (hosting ? (N.mate ? `${N.mate.name || '짝'} 들어왔어. 준비되면 출발해.` : '링크를 보내거나 번호를 알려 줘. 이 화면은 켜 둬.') : guest ? (N.mate ? `${N.mate.name || '방장'}의 방이야. 동료를 골라 둬.` : '잠깐만 기다려 줘.') : N.invite ? '이름을 쓰고 동료를 고른 다음 들어가.' : '한 명이 방을 만들고, 다른 한 명은 링크나 번호로 들어와.');
  }
  function paintPortrait(c, b) {
    const g = c.getContext('2d'), im = photo(b); g.clearRect(0, 0, c.width, c.height); if (!im) return;
    const s = Math.min(c.width, c.height) * 1.06; g.drawImage(im, (c.width - s) / 2, (c.height - s) / 2, s, s);
  }
  const jointName = (a, b) => `${a.first} ${b.last}`;

  function show(id) {
    for (const s of ['menuScreen', 'levelScreen', 'pauseScreen', 'endScreen', 'linkScreen']) $(s).classList.toggle('hidden', s !== id);
    $('hud').classList.toggle('hidden', id === 'menuScreen' || id === 'endScreen');
    $('topbar').classList.toggle('hidden', id !== 'menuScreen');
  }

  /* ───────── 온라인: 방장 기기가 계산하고, 짝 기기는 조작을 보내고 결과를 받음 ───────── */
  const KINDS = ['mote', 'runner', 'bramble', 'spitter'], SHOTS = ['malti', 'husky', 'poodle', 'foe'];
  const roomId = (code) => `little-keepers-duo-${code}`;
  const isGuest = () => S.online && N.role === 'guest';
  const emit = (e) => { if (S.online && N.role === 'host' && S.ev.length < 70) S.ev.push(e); };
  const send = (m) => { if (N.conn && N.conn.open) { try { N.conn.send(m); } catch (_) { /* 다음 번에 다시 보냄 */ } } };
  const hello = () => { if (N.role) send({ k: 'hi', name: (save.names[0] || '').trim(), pick: save.picks[0], level: save.level, ver: VER }); };

  function newPeer(id) {
    const local = TEST && new URLSearchParams(location.search).get('peer');
    const o = local ? { host: '127.0.0.1', port: Number(local), path: '/', secure: false } : {};
    return id ? new window.Peer(id, o) : new window.Peer(o);
  }
  function fail(text) { leaveRoom(); N.error = text; drawMenu(); }
  function hostRoom(retry = 0) {
    if (!window.Peer) { fail('접속 도구를 못 불러왔어. 인터넷을 확인하고 새로고침해 줘.'); return; }
    Object.assign(N, { role: 'host', ready: false, mate: null, error: '', code: String(Math.floor(1000 + Math.random() * 9000)) });
    const peer = N.peer = newPeer(roomId(N.code)); drawMenu();
    peer.on('open', () => { if (N.peer === peer) { N.ready = true; drawMenu(); } });
    peer.on('connection', (conn) => {
      const token = conn.metadata && conn.metadata.token;
      if (N.token && token !== N.token && N.conn && N.conn.open) { conn.on('open', () => { conn.send({ k: 'full' }); setTimeout(() => conn.close(), 400); }); return; }
      N.token = token; wire(conn);
    });
    peer.on('disconnected', () => { if (N.peer === peer && !peer.destroyed) setTimeout(() => { if (N.peer === peer && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 1500); });
    peer.on('error', (e) => {
      if (N.peer !== peer) return;
      if (e.type === 'unavailable-id' && retry < 4) { peer.destroy(); hostRoom(retry + 1); }
      else if (!N.ready) fail('방을 못 열었어. 인터넷을 확인하고 다시 해 줘.');
    });
  }
  function joinRoom(code) {
    if (!window.Peer) { fail('접속 도구를 못 불러왔어. 인터넷을 확인하고 새로고침해 줘.'); return; }
    Object.assign(N, { role: 'guest', code, mate: null, error: '', token: N.token || Math.random().toString(36).slice(2), tries: 0 });
    drawMenu(); dial();
  }
  function dial() {
    if (N.role !== 'guest' || (N.conn && N.conn.open)) return;
    if (++N.tries > (N.mate ? 25 : 5)) { N.mate ? fail('짝과 연결이 끊겼어.') : fail('못 들어갔어. 방 번호가 맞는지, 방장 화면이 켜져 있는지 봐 줘. 계속 안 되면 둘이 같은 와이파이에 붙어 봐.'); if (S.mode !== 'menu') goHome(); return; }
    clearTimeout(N.redial); N.redial = setTimeout(dial, 5000);
    if (N.peer) N.peer.destroy();
    const peer = N.peer = newPeer();
    peer.on('open', () => { if (N.peer === peer) wire(peer.connect(roomId(N.code), { serialization: 'json', reliable: true, metadata: { token: N.token } })); });
    peer.on('error', () => { /* 위 시간표대로 다시 시도 */ });
  }
  function wire(conn) {
    if (N.conn && N.conn !== conn) { const old = N.conn; N.conn = null; old.close(); }
    N.conn = conn;
    conn.on('open', () => {
      if (N.conn !== conn) return;
      N.heard = performance.now(); N.tries = 0; clearTimeout(N.redial); hello();
      if (N.role === 'host' && S.mode !== 'menu') { send(startMsg()); N.stAt = 0; }
    });
    conn.on('data', (m) => { if (N.conn === conn && m && typeof m === 'object') { N.heard = performance.now(); hear(m); } });
    conn.on('close', () => { if (N.conn === conn) lost(); });
    conn.on('error', () => { if (N.conn === conn) lost(); });
  }
  function lost() {
    if (!N.role) return;
    N.conn = null; S.remote = { x: 0, y: 0 };
    if (S.mode === 'menu' || S.mode === 'ended') { if (N.role === 'host') { N.mate = null; if (S.mode === 'menu') drawMenu(); } else dial(); return; }
    if (N.role === 'host' && S.mode === 'playing') S.mode = 'paused';
    show('linkScreen'); if (N.role === 'guest') dial();
  }
  function leaveRoom() {
    send({ k: 'bye' }); clearTimeout(N.redial); const { peer } = N;
    Object.assign(N, { role: null, conn: null, peer: null, mate: null, code: '', ready: false, invite: '', error: '', token: '' });
    if (peer) setTimeout(() => peer.destroy(), 250);
  }
  const startMsg = () => ({ k: 'start', picks: S.players.map((p) => p.b.id), names: S.names, run: S.run, diff: S.diff });

  function hear(m) {
    if (m.k === 'hi') {
      if (m.ver !== VER) { fail('둘의 게임 버전이 달라. 둘 다 새로고침하고 다시 들어와 줘.'); if (S.mode !== 'menu') goHome(true); return; }
      const first = !N.mate; N.mate = { name: String(m.name || '').slice(0, 8), pick: buddyOf(m.pick).id, level: diffOf(m.level) };
      if (S.mode === 'menu') { if (first) beep('up'); drawMenu(); }
    } else if (m.k === 'full') fail('이미 둘이 들어가 있는 방이야.');
    else if (m.k === 'bye') { const text = `${(N.mate && N.mate.name) || '짝'} 나갔어.`; fail(text); if (S.mode !== 'menu') goHome(true); N.error = text; drawMenu(); }
    else if (N.role === 'host') {
      if (m.k === 'i') S.remote = { x: clamp(+m.x || 0, -1, 1), y: clamp(+m.y || 0, -1, 1) };
      else if (m.k === 'v' && m.r === S.round) vote(1, clamp(m.c | 0, 0, 2), true);
      else if (m.k === 'k') useSkill(1, clamp(m.n | 0, 0, 3));
      else if (m.k === 'pz') { if (S.mode === 'playing') togglePause(); } else if (m.k === 'go') { if (S.mode === 'paused') togglePause(); }
      else if (m.k === 'again' && S.mode === 'ended') startRun();
    } else if (m.k === 'start') { if (S.run !== m.run) { S.run = m.run; S.names = m.names; S.diff = diffOf(m.diff); startRun(null, m.picks); } }
    else if (m.k === 's') applySnap(m);
    else if (m.k === 'st') applyState(m);
  }

  /* 방장 → 짝: 움직임 묶음 */
  function snapshot() {
    const q = Math.round, d = (n) => Math.round(n * 100) / 100, b = S.boss, e = S.ev; S.ev = [];
    return { k: 's', t: d(S.time), h: [S.kills, S.level, d(S.xp / S.nextXp), q(S.gauge), S.near ? 1 : 0, q(S.shake), S.bossStage, S.forest.wave, S.forest.houses, S.forest.trees, S.forest.lamps, S.forest.lit, S.revives, d(S.slowmo)], e,
      z: S.zones.flatMap((z) => [z.uid, ZONES.indexOf(z.type), q(z.x), q(z.y), d(z.life), d(z.a), q(z.r)]),
      l: S.lures.flatMap((l) => [l.uid, 0, q(l.x), q(l.y), d(l.life)]),
      p: S.players.map((p) => [q(p.x), q(p.y), d(p.hp), d(p.maxHp), p.down ? 1 : 0, d(p.revive), d(p.safe), p.flash > 0 ? 1 : 0, d(p.yaw), q(p.range), p.extra, q(p.speed), d(p.cadence), d(p.moving || 0), d(p.cd[1]), p.roll > 0 ? 2 : p.dash > 0 ? 1 : 0, d(p.cd[0]), d(p.cd[2]), d(p.cd[3]), q(p.shield), p.counter > 0 ? 1 : 0]),
      f: S.foes.flatMap((f) => [f.id, KINDS.indexOf(f.kind), q(f.x), q(f.y), q(f.hp / f.maxHp * 100), (f.hit > 0 ? 1 : 0) + (f.ice > 0 ? 2 : 0) + (f.burn > 0 ? 4 : 0) + (f.bub > 0 ? 8 : 0) + (f.raid ? 16 : 0) + (f.elite ? 32 : 0), q(f.h || 0)]),
      s: S.shots.slice(-110).flatMap((s) => [s.uid, SHOTS.indexOf(s.foe ? 'foe' : s.id), q(s.x), q(s.y), q(s.vx), q(s.vy)]),
      g: S.gems.filter((g) => dist(g, S.players[1]) < 1000).slice(-200).flatMap((g) => [g.uid, g.heart ? 2 : g.xp > 1 ? 1 : 0, q(g.x), q(g.y)]),
      b: b ? [b.final ? 1 : 0, q(b.x), q(b.y), q(b.hp), q(b.maxHp), d(b.windup), b.hit > 0 ? 1 : 0] : 0 };
  }
  function follow(list, flat, n, make, set) {
    const old = new Map(list.map((o) => [o.uid, o])), out = [];
    for (let i = 0; i < flat.length; i += n) { let o = old.get(flat[i]); if (!o) { o = make(flat, i); o.uid = flat[i]; o.x = flat[i + 2]; o.y = flat[i + 3]; } o.tx = flat[i + 2]; o.ty = flat[i + 3]; if (set) set(o, flat, i); out.push(o); }
    return out;
  }
  function applySnap(m) {
    if (!S.players.length) return;
    if (S.mode !== 'playing') { S.mode = 'playing'; show(null); run(); }
    S.time = m.t; [S.kills, S.level, S.xp, S.gauge] = m.h; S.nextXp = 1; S.near = !!m.h[4]; S.shake = Math.max(S.shake, m.h[5] - 1); S.bossStage = m.h[6];
    m.p.forEach((a, i) => { const p = S.players[i]; [p.tx, p.ty, p.hp, p.maxHp] = a; p.down = !!a[4]; p.revive = a[5]; p.safe = a[6]; if (a[7]) p.flash = .12; p.range = a[9]; p.extra = a[10]; p.speed = a[11]; p.cadence = a[12]; p.cd = [a[16], a[14], a[17], a[18]]; p.dash = a[15]; p.shield = a[19]; p.counter = a[20]; if (i !== ME() || p.dash) { p.yawTo = a[8]; p.moving = a[13]; } });
    S.foes = follow(S.foes, m.f, 7, (a, i) => ({ kind: KINDS[a[i + 1]], ...FOE_LOOK[KINDS[a[i + 1]]], maxHp: 100, phase: rand(0, 7), hit: 0, born: performance.now() }), (o, a, i) => { o.hp = a[i + 4]; const z = a[i + 5]; if (z & 1) o.hit = .12; o.ice = z & 2 ? .2 : 0; o.burn = z & 4 ? .2 : 0; o.bub = z & 8 ? .2 : 0; o.raid = !!(z & 16); o.elite = !!(z & 32); if (o.h > 0 && !a[i + 6]) o.land = .16; o.h = a[i + 6]; });
    S.revives = m.h[12]; S.slowmo = m.h[13];
    S.zones = follow(S.zones, m.z || [], 7, (a, i) => ({ type: ZONES[a[i + 1]] }), (o, a, i) => { o.life = a[i + 4]; o.a = a[i + 5]; o.r = a[i + 6]; });
    S.lures = follow(S.lures, m.l || [], 5, () => ({}), (o, a, i) => { o.life = a[i + 4]; });
    [S.forest.wave, S.forest.houses, S.forest.trees, S.forest.lamps, S.forest.lit] = m.h.slice(7);
    S.shots = follow(S.shots, m.s, 6, (a, i) => { const id = SHOTS[a[i + 1]]; return { id, foe: id === 'foe', r: id === 'husky' || id === 'foe' ? 8 : 6 }; }, (o, a, i) => { o.vx = a[i + 4]; o.vy = a[i + 5]; });
    S.gems = follow(S.gems, m.g, 4, (a, i) => ({ heart: a[i + 1] === 2, xp: a[i + 1] === 1 ? 2 : 1, phase: rand(0, 7) }));
    if (m.b) { const b = S.boss || { x: m.b[1], y: m.b[2], hit: 0 }; if (!S.boss) S.boss = bossLook(b, !!m.b[0]); b.tx = m.b[1]; b.ty = m.b[2]; b.hp = m.b[3]; b.maxHp = m.b[4]; b.windup = m.b[5]; if (m.b[6]) b.hit = .1; } else S.boss = null;
    $('bossHud').classList.toggle('hidden', !S.boss);
    for (const e of m.e) {
      if (e[0] === 'b') burst(e[1], e[2], e[3], e[4], e[5]); else if (e[0] === 'r') ring(e[1], e[2], e[3], e[4], e[5], e[6]);
      else if (e[0] === 'n') note(e[1], e[2], e[3], e[4]); else if (e[0] === 't') toast(e[1]); else if (e[0] === 's') beep(e[1]); else if (e[0] === 'z') { S.freeze = e[1]; S.shake = Math.max(S.shake, e[2]); } else if (e[0] === 'w') S.forest.fresh = 1.2; else if (e[0] === 'd') S.forest.dim = .5; else if (e[0] === 'm') moment(e[1], e[2], e[3], e[4]);
    }
    updateHud();
  }
  /* 방장 → 짝: 멈춤 · 카드 고르기 · 결과 */
  const stateMsg = () => ({ k: 'st', m: S.mode === 'closing' ? 'levelup' : S.mode, r: S.round, lv: S.served, fk: S.fork, c: S.fork ? [] : S.cards.map((u) => u.id), v: S.votes, end: S.mode === 'ended' ? { won: S.won, t: S.time, kills: S.kills, stage: S.bossStage, stats: S.stats, forest: S.forest, ps: S.players.map((p) => [p.kills, p.saves, p.downs]) } : 0 });
  function applyState(m) {
    if (!S.players.length) return;
    if (m.m === 'paused') { if (S.mode !== 'paused' || !$('linkScreen').classList.contains('hidden')) { S.mode = 'paused'; show('pauseScreen'); } }
    else if (m.m === 'levelup') {
      if (S.round !== m.r || S.mode !== 'levelup') { S.round = m.r; S.served = m.lv; S.fork = m.fk; S.mode = 'levelup'; S.cards = m.c.map((id) => upgrades.find((u) => u.id === id)); S.votes = [m.v[0], m.v[1]]; S.cursors = [0, S.fork ? 0 : 1]; S.lock = performance.now() + 350; beep('level'); renderLevel(); }
      else { S.votes[0] = m.v[0]; paintVotes(); }
    } else if (m.m === 'ended' && S.mode !== 'ended') {
      const e = m.end; Object.assign(S, { time: e.t, kills: e.kills, bossStage: e.stage, stats: e.stats, forest: { ...S.forest, ...e.forest } }); S.players.forEach((p, i) => { [p.kills, p.saves, p.downs] = e.ps[i]; }); finish(e.won);
    }
  }
  function netTick() {
    if (!N.role) return; const now = performance.now();
    if (N.conn && N.conn.open) {
      if (now - N.heard > 8000) { const c = N.conn; lost(); c.close(); return; }
      if (N.role === 'host') {
        if (S.mode === 'playing') send(snapshot());
        else if (now - (N.stAt || 0) > 600 || N.stMode !== S.mode + S.round + S.votes) { N.stAt = now; N.stMode = S.mode + S.round + S.votes; send(S.mode === 'menu' ? { k: 'p' } : stateMsg()); }
      } else if (S.mode === 'playing') { const m = moveOf(1); send({ k: 'i', x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100 }); }
      else if (now - (N.stAt || 0) > 1000) { N.stAt = now; send({ k: 'p' }); }
      if (N.role === 'host' && S.mode === 'paused' && !$('linkScreen').classList.contains('hidden')) show('pauseScreen');
    }
  }
  /* 짝 기기: 내 움직임은 바로 보여 주고, 나머지는 받은 위치로 부드럽게 */
  function guestFrame(dt) {
    S.time += dt; S.shake = Math.max(0, S.shake - dt * 24); const ease = 1 - Math.exp(-dt * 13);
    S.players.forEach((p, i) => {
      if (p.tx === undefined) return; let k = ease; const ox = p.x, oy = p.y;
      if (i === ME() && !p.down && !p.dash) { const m = moveOf(i); p.moving = Math.hypot(m.x, m.y); p.x += m.x * p.speed * dt; p.y += m.y * p.speed * dt; if (p.moving > .1) p.yawTo = Math.atan2(m.x, m.y); k = 1 - Math.exp(-dt * (p.moving ? 2.2 : 7)); }
      if (Math.hypot(p.tx - p.x, p.ty - p.y) > 170) k = 1;
      p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.walk += (p.moving || 0) * dt * 11; p.flash = Math.max(0, p.flash - dt); p.safe = Math.max(0, p.safe - dt); turn(p, dt);
      if (Math.hypot(p.x - ox, p.y - oy) > 400) S.cam.x = p.x;
    });
    for (const p of S.players) { p.cd = p.cd.map((c) => Math.max(0, c - dt)); p.spin = p.dash === 2 ? Math.min(1, (p.spin || 0) + dt / ROLL) : 0; }
    for (const z of S.zones) z.life = Math.max(0, z.life - dt);
    for (const o of [...S.foes, ...S.gems, ...S.lures, ...S.zones, ...(S.boss ? [S.boss] : [])]) { o.x += (o.tx - o.x) * ease; o.y += (o.ty - o.y) * ease; if (o.hit) o.hit = Math.max(0, o.hit - dt); if (o.phase !== undefined) o.phase += dt * 3; }
    for (const s of S.shots) { s.x += s.vx * dt; s.y += s.vy * dt; s.tx += s.vx * dt; s.ty += s.vy * dt; s.x += (s.tx - s.x) * ease * .5; s.y += (s.ty - s.y) * ease * .5; }
    if (S.boss && S.boss.windup > 0) S.boss.windup = Math.max(0, S.boss.windup - dt);
    effects(dt); updateCamera(dt);
  }

  /* ───────── 판 시작 ───────── */
  function startRun(_, given) {
    if (isGuest() && !given) { send({ k: 'again' }); return; }
    const n = S.duo ? 2 : 1, picks = given || (S.online ? [save.picks[0], N.mate ? N.mate.pick : 'malti'] : save.picks);
    if (S.online && !given) { S.names = [(save.names[0] || '').trim() || '방장', (N.mate && N.mate.name) || '짝']; S.run++; } else if (!S.online) S.names = null;
    if (!given) S.diff = diffOf(save.level); S.D = DIFF[S.diff];
    S.ev = []; S.remote = { x: 0, y: 0 }; S.round++; S.won = false; $('bossHud').classList.add('hidden'); stayAwake();
    Object.assign(S, { mode: 'playing', foes: [], shots: [], gems: [], bits: [], rings: [], notes: [], time: 0, kills: 0, level: 1, xp: 0, nextXp: 6, pending: 0,
      boss: null, bossStage: 0, gauge: 0, bond: 1, reviveBoost: 1, near: false, nearFor: 0, spawn: .4, shake: 0, toast: 0,
      stats: { together: 0, joints: 0, agree: 0, votes: 0, rope: 0, dodges: 0 }, forest: newForest(), freeze: 0, lures: [], shot: null, want: null, ropeWait: 0,
      zones: [], later: [], slowmo: 0, revives: S.D.revives, fork: 0, served: 1, warned: 0 });
    S.players = Array.from({ length: n }, (_, i) => {
      const b = buddyOf(picks[i]);
      return { i, b, yaw: 0, yawTo: 0, x: n > 1 ? (i ? 45 : -45) : 0, y: 20, r: 14, cd: [0, 2, 0, 0], up: [-1, -1, -1, -1], cdr: 1, dash: 0, roll: 0, shield: 0, shieldFor: 0, counter: 0, cheer: 0, sharp: 0, hp: b.hp * (n > 1 ? 1 : 1.35), maxHp: b.hp * (n > 1 ? 1 : 1.35), regen: n > 1 ? 0 : .8, speed: b.speed, damage: b.damage, cadence: b.cadence, range: b.range,
        magnet: 72, extra: 0, armor: 0, cool: .3 + i * .15, safe: 1.5, flash: 0, walk: 0, down: false, revive: 0, kills: 0, downs: 0, saves: 0 };
    });
    Object.assign(S.cam, { x: 0, y: 0, z: baseZoom() });
    sticks[0] = sticks[1] = null; keys.clear();
    for (let i = 0; i < 2; i++) {
      $(`p${i}Panel`).classList.toggle('hidden', i >= n);
      if (i < n) { $(`p${i}Name`).textContent = n > 1 ? nameOf(i) : S.players[i].b.name; paintPortrait($(`p${i}Face`), S.players[i].b); }
    }
    $('jointBox').classList.toggle('hidden', n < 2);
    show(null); updateHud();
    toast(n > 1 ? '마을 등불을 지켜 줘. 둘 사이 빛줄에 닿은 적은 다쳐' : '마을 등불을 지켜 줘. 공격은 저절로 나가');
    if (S.online && !given) send(startMsg());
    run();
  }
  function toast(text) {
    emit(['t', text]);
    $('toast').textContent = text; $('toast').classList.remove('hidden'); S.toast = 2.6; }

  const alive = () => S.players.filter((p) => !p.down);
  function nearestPlayer(o) { let best = null, bd = Infinity; for (const p of S.players) { if (p.down) continue; const d = dist(p, o); if (d < bd) { bd = d; best = p; } } return best; }
  const targets = () => (S.boss ? [...S.foes, S.boss] : S.foes);

  /* ───────── 적 ───────── */
  const FOE_LOOK = { mote: { r: 12, color: '#e0796b', dark: '#8f4452' }, runner: { r: 10, color: '#eab04e', dark: '#8b5734' }, bramble: { r: 19, color: '#9a8fd6', dark: '#4c4270' }, spitter: { r: 14, color: '#5fb3a1', dark: '#24584f' } };
  const bossLook = (b, final) => Object.assign(b, { final, r: final ? 46 : 33, reach: final ? 150 : 112, color: final ? '#b85c50' : '#c98560', dark: final ? '#5b2c3b' : '#6f4236', name: final ? '고목의 수호자' : '그루터기 파수병' });
  function edgePoint(extra = 30) {
    if (S.online) { // 각자 화면을 보므로 한 명 둘레에서, 다른 한 명 코앞은 피해서
      const c = pick(alive()) || S.players[0]; let q;
      for (let k = 0; k < 6; k++) { const a = rand(0, TAU); q = { x: c.x + Math.cos(a) * 640, y: c.y + Math.sin(a) * 640 }; if (S.players.every((p) => dist(p, q) > 420)) break; }
      return q;
    }
    const a = rand(0, TAU), r = Math.min(900, Math.hypot(W, H) / 2 / S.cam.z + extra);
    return { x: S.cam.x + Math.cos(a) * r, y: S.cam.y + Math.sin(a) * r };
  }
  function spawnFoe() {
    if (S.foes.length > 130) return;
    const t = S.time * PACE, roll = Math.random(), D = S.D;
    let kind = 'mote';
    if (t > 28 && roll > .62) kind = 'runner';
    if (t > 52 && roll > .86) kind = 'bramble';
    if (t > 60 && roll > .9) kind = 'spitter';
    const base = {
      mote: { hp: 22 + t * .2, speed: 50 + Math.min(26, t * .12), damage: 9, xp: 1 },
      runner: { hp: 15 + t * .14, speed: 92 + Math.min(28, t * .11), damage: 7, xp: 1 },
      bramble: { hp: 78 + t * .6, speed: 36 + Math.min(15, t * .07), damage: 16, xp: 4 },
      spitter: { hp: 46 + t * .3, speed: 44, damage: 10, xp: 3 }
    }[kind];
    const elite = S.time > 60 && Math.random() < D.elite, big = elite ? 3 : 1; if (elite) base.xp *= 4;
    const raid = kind !== 'spitter' && Math.random() < (S.duo ? .2 : .13), a = rand(0, TAU);
    S.foes.push({ kind, id: ++S.uid, raid, ...(raid ? { x: Math.cos(a) * 760, y: Math.sin(a) * 760 } : edgePoint()), ...FOE_LOOK[kind], ...base, elite, r: FOE_LOOK[kind].r * (elite ? 1.4 : 1), hp: base.hp * (S.duo ? 1.3 : 1) * D.hp * big, damage: base.damage * (S.duo ? 1.6 : 1) * D.dmg * (elite ? 1.4 : 1), speed: base.speed * (S.duo ? 1.22 : 1) * D.speed, maxHp: base.hp * (S.duo ? 1.3 : 1) * D.hp * big, hit: 0, bite: rand(0, .4), phase: rand(0, 7), stun: 0, kx: 0, ky: 0, shoot: rand(1, 3) });
  }
  function spawnBoss(final) {
    const hp = (final ? 2600 : 820) * (S.duo ? 1.8 : .4) * (1 + S.level * .02) * S.D.boss;
    S.boss = { kind: 'boss', ...bossLook({}, final), ...edgePoint(10), hp, maxHp: hp, speed: (final ? 60 : 54) * S.D.speed, damage: (final ? 22 : 17) * S.D.dmg, xp: 14, hit: 0, bite: 1, slam: 3.4, windup: 0,
      dash: 6, dashing: 0, stun: 0, kx: 0, ky: 0 };
    $('bossHud').classList.remove('hidden');
    toast(final ? '고목의 수호자가 깨어났어. 이 녀석만 넘으면 돼' : '그루터기 파수병이 나타났어'); beep('boss'); S.shake = 6;
  }

  /* ───────── 공격 ───────── */
  function hurt(foe, amount, owner, from) {
    if (foe.dead) return;
    if (owner) amount *= (owner.counter > 0 ? 2 : 1) * (owner.cheer > 0 ? 1.4 : 1);
    foe.hp -= amount; foe.hit = .12; if (owner) foe.by = owner;
    if (from && foe !== S.boss) { const d = dist(foe, from) || 1; foe.kx += (foe.x - from.x) / d * 55; foe.ky += (foe.y - from.y) / d * 55; }
    if (foe.hp <= 0) defeat(foe);
  }
  function defeat(foe) {
    foe.dead = true; S.kills++; if (foe.by) foe.by.kills++;
    burst(foe.x, foe.y, foe.color, foe.r > 16 ? 14 : 7, 130);
    if (S.duo && alive().length === 2) S.gauge = Math.min(100, S.gauge + (S.near ? .62 : .25) * S.bond);
    if (foe === S.boss) {
      S.boss = null; $('bossHud').classList.add('hidden'); S.shake = 10;
      if (foe.final) { moment(34, '고목의 수호자가 쓰러진 순간', foe.x, foe.y); render(); finish(true); return; }
      for (let k = 0; k < 10; k++) gem(foe.x + rand(-50, 50), foe.y + rand(-50, 50), 2);
      S.gems.push({ uid: ++S.uid, x: foe.x, y: foe.y, heart: true, phase: 0 }); toast('파수병을 넘었어. 곧 더 큰 녀석이 와');
      return;
    }
    if (Math.random() < .028) S.gems.push({ uid: ++S.uid, x: foe.x, y: foe.y, heart: true, phase: 0 }); else gem(foe.x, foe.y, foe.xp);
  }
  const gem = (x, y, xp) => S.gems.push({ uid: ++S.uid, x, y, xp, phase: rand(0, 7) });

  function attack(p, dt) {
    const id = p.b.id;
    p.cool -= dt; if (p.cool > 0) return;
    let foe = null, bd = p.range;
    for (const f of targets()) { const d = dist(f, p) - f.r; if (d < bd) { bd = d; foe = f; } }
    if (!foe) return;
    p.cool = p.cadence;
    if (id === 'pome') {
      ring(p.x, p.y, p.range * (1 + p.extra * .12), .32, p.b.glow); if (Math.random() < .3) note(p.x, p.y - 30, '왈!', .6);
      const reach = p.range * (1 + p.extra * .12);
      for (const f of targets()) if (dist(f, p) < reach + f.r) { hurt(f, p.damage * (1 + p.extra * .25), p, p); react(f, 'wind', p, .8); if (S.mode !== 'playing') return; }
      return;
    }
    const a = Math.atan2(foe.y - p.y, foe.x - p.x);
    const count = { husky: 1, malti: 1, poodle: 3 }[id] + p.extra;
    const gap = id === 'poodle' ? .2 : .13;
    for (let k = 0; k < count; k++) {
      const b = a + (k - (count - 1) / 2) * gap, v = { husky: 360, malti: 540, poodle: 500 }[id];
      S.shots.push({ uid: ++S.uid, p, id, x: p.x, y: p.y, vx: Math.cos(b) * v, vy: Math.sin(b) * v, a: b, r: id === 'husky' ? 8 : 6, damage: p.damage, pierce: 0, life: p.range / v + .15, hits: new Set() });
    }
  }
  function ring(x, y, max, life, color, wide) { S.rings.push({ x, y, r: 10, max, life, full: life, color, wide }); emit(['r', Math.round(x), Math.round(y), Math.round(max), life, color, wide ? 1 : 0]); }
  function note(x, y, text, life) { S.notes.push({ x, y, text, life }); emit(['n', Math.round(x), Math.round(y), text, life]); }
  function burst(x, y, color, n, power) {
    if (n > 4) emit(['b', Math.round(x), Math.round(y), color, n, power]);
    if (S.bits.length > 420) return;
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(power * .3, power); S.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(.25, .55), r: rand(1.5, 3.6), color }); }
  }

  /* ───────── 살아 있는 숲: 파도를 막으면 자라고, 뚫리면 등불이 꺼짐 ───────── */
  const WAVE = 38, HOME = 92; // 파도 길이(초), 마을 둘레
  const newForest = () => ({ wave: 1, houses: 1, trees: 4, lamps: 6, lit: 6, broke: 0, held: 0, lost: 0 });
  const slot = (i, n, r, turnBy = 0) => { const a = i / n * TAU + turnBy; return { x: Math.cos(a) * r, y: Math.sin(a) * r * .92 }; };
  const HOUSE_AT = [4, 2, 6, 0, 5, 1, 3].map((i) => { const a = Math.PI * (.93 + i / 6 * 1.14); return { x: Math.cos(a) * 128, y: Math.sin(a) * 104 + 8 }; }), LAMP_AT = Array.from({ length: 30 }, (_, i) => (i < 12 ? slot(i, 12, 64, .26) : slot(i - 12, 18, 158, .1)));
  const TREE_AT = Array.from({ length: 30 }, (_, k) => { const i = k * 11 % 30, a = Math.PI * (.9 + (i % 10) / 9 * 1.2 + (i % 3) * .03), q = 222 + Math.floor(i / 10) * 52; return { x: Math.cos(a) * q * 1.08, y: Math.sin(a) * q * .84 }; }); // 앞쪽은 비워 둬서 싸움이 보이게
  function nextWave() {
    const f = S.forest, ok = f.broke <= 3, n = f.wave;
    if (ok) { const had = f.houses; f.held++; f.houses = Math.min(7, f.houses + 1); f.trees = Math.min(30, f.trees + 5); f.lamps = Math.min(30, f.lamps + 4); f.lit = Math.min(f.lamps, f.lit + 6); toast(`${n}번째 파도를 막았어. ${had < 7 ? '집이 한 채 늘었어' : '마을이 환해졌어'}`); beep('up'); ring(0, 0, 260, .8, '#ffe08a', true); }
    else { f.trees = Math.min(30, f.trees + 1); toast(`${n}번째 파도가 끝났어. 등불 ${f.broke}개가 꺼졌어`); }
    f.broke = 0; f.wave++; f.fresh = 1.2; emit(['w']);
  }
  function breach(foe) {
    const f = S.forest; foe.dead = true; f.broke++; f.lost++; f.lit = Math.max(0, f.lit - 1); f.dim = .5; emit(['d']);
    burst(foe.x, foe.y, '#4a4a55', 9, 120); note(foe.x, foe.y - 20, '등불이 꺼졌어', 1.2); beep('down'); S.shake = Math.max(S.shake, 3);
  }

  /* ───────── 맞은 느낌: 스킬마다 다른 반응 ───────── */
  const freeze = (sec, shake) => { S.freeze = sec; S.shake = Math.max(S.shake, shake); emit(['z', sec, shake]); };
  function react(foe, kind, from, power = 1) {
    const d = dist(foe, from) || 1, ux = (foe.x - from.x) / d, uy = (foe.y - from.y) / d;
    if (foe === S.boss) { if (kind === 'fire') foe.burn = 1.6; if (kind === 'ice') foe.ice = .35; return; }
    if (kind === 'ice') { foe.ice = .95 * Math.min(1.5, power); foe.kx = ux * 190 * power; foe.ky = uy * 190 * power; }
    else if (kind === 'wind') { foe.vz = 165 * Math.sqrt(power); foe.h = Math.max(1, foe.h || 0); foe.kx = ux * 150 * power; foe.ky = uy * 150 * power; }
    else if (kind === 'fire') { foe.burn = 2.2; foe.kx += ux * 45; foe.ky += uy * 45; }
    else if (kind === 'bubble' && Math.random() < .24 * power) foe.bub = .85;
    if (foe.dead) foe.dead = true;
  }
  function suffer(f, dt) { // 이어지는 반응. true면 이번엔 스스로 못 움직임
    let stuck = false;
    if (f.ice > 0) { f.ice -= dt; stuck = f !== S.boss; if (Math.random() < dt * 9) puff(f, '#dff6ff'); }
    if (f.burn > 0) { f.burn -= dt; f.tick = (f.tick || 0) - dt; if (f.tick <= 0) { f.tick = .4; hurt(f, 3 + S.level * .6, f.by); } }
    if (f.bub > 0) { f.bub -= dt; stuck = true; }
    if (f.h > 0) { f.h += f.vz * dt; f.vz -= 520 * dt; stuck = true; if (f.h <= 0) { f.h = 0; f.land = .16; burst(f.x, f.y, '#dfe9c4', 4, 70); hurt(f, 6 + S.level, f.by); } }
    return stuck;
  }
  const puff = (f, color) => { if (S.bits.length < 400) S.bits.push({ x: f.x + rand(-8, 8), y: f.y + rand(-6, 6), vx: rand(-14, 14), vy: rand(-46, -18), life: rand(.35, .7), r: rand(2.4, 4.6), color }); };

  /* ───────── 버튼 4개: 구르기 · 기술 1 · 기술 2 · 필살기 ───────── */
  const ROLL = .28, UNLOCK = [1, 1, 3, 6], FORK = { 4: 1, 8: 2 }; // 구르는 시간, 열리는 레벨, 갈래 강화 레벨
  const ZONES = ['whirl', 'fire', 'wall', 'typhoon', 'dome', 'bones', 'snow'];
  const rollDef = { name: '구르기', short: '구르기', wait: 1.5 };
  const SK = {
    pome: [rollDef, { name: '크게 짖기', short: '짖기', wait: 9, ups: [['쩌렁쩌렁', '짖는 범위 40% 증가'], ['한 번 더 왈', '1초 뒤에 한 번 더 짖음']] },
      { name: '회오리', short: '회오리', wait: 13, ups: [['큰 회오리', '더 넓게, 더 오래 끌어모음'], ['매서운 바람', '회오리 피해 2배']] }, { name: '태풍', short: '태풍', wait: 40 }],
    malti: [rollDef, { name: '삑삑이 장난감', short: '삑삑이', wait: 12, ups: [['왕 삑삑이', '터지는 범위와 피해 60% 증가'], ['하나 더 던지기', '장난감을 앞뒤로 두 개 던짐']] },
      { name: '거품 방패', short: '방패', wait: 14, ups: [['두꺼운 거품', '막아 주는 양 60% 증가'], ['톡 터지는 거품', '방패가 사라질 때 둘레의 적을 날림']] }, { name: '거대 비눗방울', short: '큰 방울', wait: 42 }],
    poodle: [rollDef, { name: '핥아 주기', short: '핥기', wait: 14, ups: [['듬뿍 핥기', '회복이 30%에서 45%로 증가'], ['힘 나는 뽀뽀', '5초 동안 공격 40% 증가']] },
      { name: '불길', short: '불길', wait: 12, ups: [['긴 불길', '불길이 더 길고 오래감'], ['뜨거운 불길', '불길 피해 2배']] }, { name: '뼈다귀 비', short: '뼈다귀 비', wait: 40 }],
    husky: [rollDef, { name: '썰매 돌진', short: '썰매', wait: 7, ups: [['먼 썰매', '돌진 거리 50% 증가'], ['신난 썰매', '5마리 넘게 맞히면 대기 시간 절반']] },
      { name: '얼음벽', short: '얼음벽', wait: 13, ups: [['긴 얼음벽', '벽이 60% 길어짐'], ['깨지는 얼음벽', '사라질 때 깨지며 큰 피해']] }, { name: '눈사태', short: '눈사태', wait: 40 }]
  };
  const ahead = (p, a, d) => ({ x: p.x + Math.sin(a) * d, y: p.y + Math.cos(a) * d });
  function aim(p) { // 가장 가까운 적 쪽으로. 없으면 보는 쪽
    let best = null, bd = 460; for (const f of targets()) { const d = dist(f, p); if (!f.dead && d < bd) { bd = d; best = f; } }
    return best ? Math.atan2(best.x - p.x, best.y - p.y) : p.yaw;
  }
  function area(x, y, r, fn) { let n = 0; for (const f of targets()) { if (f.dead || Math.hypot(f.x - x, f.y - y) > r + f.r) continue; n++; fn(f); if (S.mode !== 'playing') break; } return n; }
  const zone = (type, at, by, o) => S.zones.push({ uid: ++S.uid, type, x: at.x, y: at.y, a: 0, tick: 0, every: .4, by, hits: new Set(), ...o });
  const pow = (base, per) => base + S.level * per;
  function bark(p, r) {
    ring(p.x, p.y, r, .45, '#eafbe0', true); ring(p.x, p.y, r * .64, .32, p.b.glow, true); beep('joint');
    const n = area(p.x, p.y, r, (f) => { hurt(f, pow(26, 7), p); react(f, 'wind', p, 2.1); }); if (S.mode !== 'playing') return;
    freeze(.1, 9); moment(n * 4, `${nameOf(p.i)}의 크게 짖기, ${n}마리를 날려 버림`, p.x, p.y);
  }
  function giveShield(p, amount, pop) { p.shield = Math.max(p.shield, amount); p.shieldFor = 7; p.shieldPop = pop; ring(p.x, p.y, 60, .5, '#a8f0fb', true); note(p.x, p.y - 30, '거품 방패', 1); }
  function endShield(p) { p.shield = 0; p.shieldFor = 0; burst(p.x, p.y, '#d9fbff', 12, 150); if (p.shieldPop) { ring(p.x, p.y, 140, .35, '#a8f0fb', true); area(p.x, p.y, 140, (f) => { hurt(f, pow(24, 6), p); react(f, 'wind', p, 1.3); }); } }
  const CAST = {
    pome: [null, (p, u) => { bark(p, u === 0 ? 330 : 235); if (u === 1) S.later.push({ t: .9, fn: () => { if (!p.down) bark(p, 235); } }); },
      (p, u) => { zone('whirl', ahead(p, aim(p), 150), p, { life: u === 0 ? 4.4 : 3.2, r: u === 0 ? 250 : 185, dmg: pow(7, 1.8) * (u === 1 ? 2 : 1) }); beep('up'); },
      (p) => { zone('typhoon', p, p, { life: 5, r: 290, dmg: pow(14, 4), every: .45 }); beep('boss'); freeze(.08, 9); }],
    malti: [null, (p, u) => { for (const d of u === 1 ? [95, -95] : [95]) S.lures.push({ uid: ++S.uid, ...ahead(p, p.yaw, d), life: 4.2, by: p, big: u === 0 ? 1.6 : 1 }); beep('pick'); },
      (p, u) => { const mate = S.players.find((q) => q !== p && !q.down), n = pow(45, 6) * (u === 0 ? 1.6 : 1); giveShield(p, mate ? n * .5 : n, u === 1); if (mate) giveShield(mate, n, u === 1); beep('up'); },
      (p) => { zone('dome', p, p, { life: 4, r: 230, every: .3 }); beep('joint'); freeze(.08, 6); }],
    poodle: [null, (p, u) => {
      const k = u === 0 ? .45 : .3; for (const q of S.players) { if (q.down) { if (S.revives > 0) q.revive = Math.min(.95, q.revive + .5); continue; } q.hp = Math.min(q.maxHp, q.hp + q.maxHp * k); if (u === 1) q.cheer = 5; ring(q.x, q.y, 70, .6, '#ffb3bd', true); burst(q.x, q.y, '#ff9fae', 14, 130); note(q.x, q.y + 74, u === 1 ? '기운과 힘이 나' : `기운 +${Math.round(k * 100)}%`, 1.1); } beep('up'); },
      (p, u) => { const a = aim(p); zone('fire', ahead(p, a, 24), p, { a, life: u === 0 ? 6.5 : 4.5, r: u === 0 ? 390 : 270, dmg: pow(9, 2.2) * (u === 1 ? 2 : 1) }); beep('boss'); },
      (p) => { zone('bones', p, p, { life: 3.4, r: 430, dmg: pow(26, 6), every: .13 }); beep('boss'); }],
    husky: [null, (p, u) => { p.dash = .34 * (u === 0 ? 1.5 : 1); p.dashAng = p.yaw; p.safe = Math.max(p.safe, .5); p.dashHit = new Set(); beep('boss'); freeze(.05, 5); },
      (p, u) => { const a = aim(p); zone('wall', ahead(p, a, 95), p, { a, life: 5, r: u === 0 ? 230 : 145, every: .7, boom: u === 1 }); beep('pick'); },
      (p) => { const a = aim(p); zone('snow', ahead(p, a, -140), p, { a, life: 1.5, r: 250, dmg: pow(70, 15) }); beep('boss'); freeze(.08, 11); }]
  };
  const can = (p, s) => !!p && !p.down && S.level >= UNLOCK[s] && p.cd[s] <= 0 && !(p.dash > 0) && !(p.roll > 0);
  function useSkill(i, s = 1) {
    if (S.mode !== 'playing') return; if (isGuest()) { send({ k: 'k', n: s }); return; }
    const p = S.players[i]; if (!can(p, s)) return; const def = SK[p.b.id][s];
    if (s === 0) { const m = moveOf(i); p.rollAng = Math.hypot(m.x, m.y) > .15 ? Math.atan2(m.x, m.y) : p.yaw; p.roll = ROLL; p.cd[0] = def.wait; burst(p.x, p.y, '#e6e3c4', 6, 90); return; }
    p.cd[s] = def.wait * p.cdr; note(p.x, p.y - 44, def.name, 1); CAST[p.b.id][s](p, p.up[s]);
  }
  function perfect(p) { // 맞기 직전에 구르면 적이 느려지고 잠깐 두 배로 세짐
    S.slowmo = 1.1; p.counter = 1.6; p.sharp = 4; S.stats.dodges++; note(p.x, p.y - 40, '딱 피했어! 반격', 1.2); ring(p.x, p.y, 120, .4, '#ffe08a', true); beep('up'); moment(9, `${nameOf(p.i)}, 코앞에서 구르고 반격`, p.x, p.y);
  }
  function updateSkills(dt) {
    for (const l of S.later) { l.t -= dt; if (l.t <= 0) { l.fn(); if (S.mode !== 'playing') return; } } S.later = S.later.filter((l) => l.t > 0);
    for (const p of S.players) {
      p.cd = p.cd.map((c) => Math.max(0, c - dt)); for (const k of ['counter', 'cheer', 'sharp']) p[k] = Math.max(0, p[k] - dt);
      if (p.down) { p.shield = p.roll = p.dash = 0; continue; }
      if (p.shield > 0 && (p.shieldFor -= dt) <= 0) { endShield(p); if (S.mode !== 'playing') return; }
      if (!(p.dash > 0)) continue;
      p.dash -= dt; p.x += Math.sin(p.dashAng) * 760 * dt; p.y += Math.cos(p.dashAng) * 760 * dt; p.yaw = p.yawTo = p.dashAng; p.moving = 1; puff(p, '#e8f7ff'); puff(p, '#bfe4ff');
      for (const f of targets()) if (!p.dashHit.has(f) && dist(f, p) < f.r + 34) { p.dashHit.add(f); hurt(f, pow(34, 8), p); react(f, 'ice', ahead(p, p.dashAng, -20), 1.7); if (S.mode !== 'playing') return; if (p.dashHit.size === 1) freeze(.1, 8); }
      if (p.dash <= 0) { if (p.up[1] === 1 && p.dashHit.size >= 5) p.cd[1] *= .5; ring(p.x, p.y, 90, .3, '#dff4ff', true); moment(p.dashHit.size * 5, `${nameOf(p.i)}의 썰매 돌진, ${p.dashHit.size}마리를 얼림`, p.x, p.y); }
    }
    for (const l of S.lures) {
      l.life -= dt; if (l.life > 0) continue; const r = 95 * (l.big || 1); ring(l.x, l.y, r, .35, '#ffd9f0', true); burst(l.x, l.y, '#ffd24d', 12, 170);
      const n = area(l.x, l.y, r, (f) => { hurt(f, pow(22, 6) * (l.big || 1), l.by); f.bub = f === S.boss ? 0 : 1.1; }); if (S.mode !== 'playing') return; if (n) freeze(.08, 6); moment(n * 4, `장난감에 속은 ${n}마리`, l.x, l.y);
    }
    S.lures = S.lures.filter((l) => l.life > 0);
    for (const z of S.zones) { updateZone(z, dt); if (S.mode !== 'playing') return; }
    S.zones = S.zones.filter((z) => z.life > 0);
  }
  function updateZone(z, dt) {
    const p = z.by, sn = Math.sin(z.a), cs = Math.cos(z.a); z.life -= dt; z.tick -= dt; const beat = z.tick <= 0; if (beat) z.tick += z.every; const over = z.life <= 0;
    if (z.type === 'whirl') {
      for (const f of S.foes) { const d = dist(f, z) || 1; if (d < z.r) { const v = Math.min(d, 190 * dt); f.x += (z.x - f.x) / d * v; f.y += (z.y - f.y) / d * v; } }
      if (beat) { const n = area(z.x, z.y, z.r * .6, (f) => hurt(f, z.dmg, p)); if (S.mode === 'playing') moment(n * 3, `${nameOf(p.i)}의 회오리에 ${n}마리`, z.x, z.y); }
    } else if (z.type === 'typhoon') {
      z.x = p.x; z.y = p.y; if (p.down) z.life = 0; if (beat) { ring(z.x, z.y, z.r, .4, '#dff3d8'); const n = area(z.x, z.y, z.r, (f) => { hurt(f, z.dmg, p); react(f, 'wind', z, 1.1); }); if (S.mode === 'playing') moment(n * 3, `${nameOf(p.i)}의 태풍에 ${n}마리`, z.x, z.y); }
    } else if (z.type === 'fire') {
      if (beat) for (const f of targets()) { const u = clamp((f.x - z.x) * sn + (f.y - z.y) * cs, 0, z.r); if (f.dead || Math.hypot(f.x - z.x - sn * u, f.y - z.y - cs * u) > 26 + f.r) continue; hurt(f, z.dmg, p); f.burn = 1.8; if (S.mode !== 'playing') return; }
    } else if (z.type === 'wall') {
      for (const f of S.foes) { const along = (f.x - z.x) * cs - (f.y - z.y) * sn, off = (f.x - z.x) * sn + (f.y - z.y) * cs, gap = f.r + 13; if (Math.abs(along) > z.r + f.r || Math.abs(off) > gap) continue; const push = (off < 0 ? -gap : gap) - off; f.x += sn * push; f.y += cs * push; if (beat) { hurt(f, pow(5, 1.5), p); f.ice = Math.max(f.ice || 0, .4); } }
      for (const s of S.shots) if (s.foe && Math.abs((s.x - z.x) * cs - (s.y - z.y) * sn) < z.r && Math.abs((s.x - z.x) * sn + (s.y - z.y) * cs) < 16) { s.life = 0; burst(s.x, s.y, '#dff6ff', 4, 80); }
      if (over && z.boom) { for (const k of [-.7, 0, .7]) ring(z.x + cs * z.r * k, z.y - sn * z.r * k, 100, .35, '#dff4ff', true); for (const f of targets()) { const u = clamp((f.x - z.x) * cs - (f.y - z.y) * sn, -z.r, z.r), at = { x: z.x + cs * u, y: z.y - sn * u }; if (f.dead || dist(f, at) > 100 + f.r) continue; hurt(f, pow(45, 10), p); react(f, 'ice', at, 1.4); if (S.mode !== 'playing') return; } freeze(.08, 8); }
    } else if (z.type === 'dome') {
      for (const q of S.players) if (!q.down && dist(q, z) < z.r) { q.safe = Math.max(q.safe, .25); q.hp = Math.min(q.maxHp, q.hp + q.maxHp * .06 * dt); }
      if (beat) for (const f of S.foes) if (dist(f, z) < z.r) f.bub = .5;
      if (over) { ring(z.x, z.y, z.r * 1.15, .5, '#d9fbff', true); burst(z.x, z.y, '#d9fbff', 30, 320); beep('joint'); const n = area(z.x, z.y, z.r * 1.1, (f) => { hurt(f, pow(70, 15), p); react(f, 'wind', z, 1.6); }); if (S.mode !== 'playing') return; freeze(.1, 11); moment(n * 4, `거대 비눗방울이 터지며 ${n}마리`, z.x, z.y); }
    } else if (z.type === 'bones') {
      z.x = p.x; z.y = p.y; if (beat) { const near = targets().filter((f) => !f.dead && dist(f, p) < z.r), f = near.length ? pick(near) : ahead(p, rand(0, TAU), rand(60, 300)); const at = { x: f.x, y: f.y }; ring(at.x, at.y, 64, .28, '#ffb469', true); burst(at.x, at.y, '#ff9a4d', 6, 150); S.shake = Math.max(S.shake, 4); area(at.x, at.y, 64, (o) => { hurt(o, z.dmg, p); react(o, 'fire', at, 1); }); }
    } else if (z.type === 'snow') {
      z.x += sn * 560 * dt; z.y += cs * 560 * dt; S.shake = Math.max(S.shake, 4);
      for (const f of targets()) { if (f.dead || z.hits.has(f) || Math.abs((f.x - z.x) * cs - (f.y - z.y) * sn) > z.r || Math.abs((f.x - z.x) * sn + (f.y - z.y) * cs) > 40 + f.r) continue; z.hits.add(f); hurt(f, z.dmg, p); react(f, 'ice', ahead(f, z.a, -20), 2.2); if (S.mode !== 'playing') return; }
      if (over) moment(z.hits.size * 4, `${nameOf(p.i)}의 눈사태에 ${z.hits.size}마리`, z.x, z.y);
    }
  }

  /* ───────── 둘 사이 빛줄 ───────── */
  const ROPE = 250;
  function updateRope(dt) {
    const [a, b] = S.players, d = dist(a, b), was = S.near;
    if (a.down || b.down) { S.near = false; S.ropeWait = .6; } else if (S.near && d > ROPE) { S.near = false; S.ropeWait = 1; const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; burst(x, y, '#fff3b8', 16, 170); note(x, y - 16, '줄이 끊겼어', .9); beep('hit'); }
    else if (!S.near) { S.ropeWait = Math.max(0, (S.ropeWait || 0) - dt); if (!S.ropeWait && d < ROPE * .8) { S.near = true; if (!was) { ring(a.x, a.y, 40, .3, '#fff3b8'); ring(b.x, b.y, 40, .3, '#fff3b8'); } } }
    if (!S.near) return;
    S.stats.together += dt; S.gauge = Math.min(100, S.gauge + dt * .6 * S.bond);
    const vx = b.x - a.x, vy = b.y - a.y, q = vx * vx + vy * vy || 1; let n = 0;
    for (const f of targets()) {
      const u = clamp(((f.x - a.x) * vx + (f.y - a.y) * vy) / q, 0, 1), px = a.x + vx * u, py = a.y + vy * u; f.zap = Math.max(0, (f.zap || 0) - dt);
      if (Math.hypot(f.x - px, f.y - py) > f.r + 9) continue; n++; if (f.zap > 0) continue;
      f.zap = .28; S.stats.rope += 1; burst(f.x, f.y, '#fff3b8', 5, 90); hurt(f, 8 + S.level * 1.8, Math.random() < .5 ? a : b, { x: px, y: py }); if (S.mode !== 'playing') return;
    }
    if (n >= 4) moment(n * 4, `빛줄 하나로 ${n}마리를 한꺼번에`, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }

  /* ───────── 오늘의 명장면: 가장 센 순간의 화면을 간직 ───────── */
  function moment(score, text, x, y) {
    if (score < 8 || score <= Math.max(S.shot ? S.shot.score : 0, S.want ? S.want.score : 0)) return;
    S.want = { score, text, x, y }; emit(['m', score, text, Math.round(x), Math.round(y)]);
  }
  function snapMoment() {
    const m = S.want; if (!m || !R.gl) return; S.want = null; const q = spot(m.x, 10, m.y), src = canvas, k = src.width / W, w = Math.min(W, H * 1.5, 640 * S.cam.z), h = w / 1.5;
    const c = document.createElement('canvas'); c.width = 960; c.height = 640; const x = clamp(q.x - w / 2, 0, W - w), y = clamp(q.y - h / 2, 0, H - h);
    try { c.getContext('2d').drawImage(src, x * k, y * k, w * k, h * k, 0, 0, 960, 640); S.shot = { ...m, image: c }; } catch (_) { /* 사진 없이 진행 */ }
  }

  /* ───────── 합동기 ───────── */
  function castJoint() {
    const [a, b] = S.players, x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    S.gauge = 0; S.stats.joints++; beep('joint'); let count = 0;
    let power = 80 + S.level * 16; const kinds = [a.b.id, b.b.id];
    for (const k of kinds) if (k === 'husky') power *= 1.45;
    for (let k = 0; k < 3; k++) ring(x, y, 430 - k * 90, .7 + k * .14, k % 2 ? b.b.glow : a.b.glow, true);
    for (const f of targets()) {
      const d = dist(f, { x, y }); if (d > 430) continue;
      if (kinds.includes('poodle')) f.stun = f === S.boss ? 1 : 2;
      count++; hurt(f, power, null); react(f, kinds.includes('husky') ? 'ice' : kinds.includes('pome') ? 'wind' : 'fire', { x, y }, 1.6);
      if (S.mode !== 'playing') return;
    }
    for (const p of S.players) {
      p.safe = Math.max(p.safe, 1);
      for (const k of kinds) if (k === 'malti') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * .22);
      burst(p.x, p.y, p.b.light, 16, 220);
    }
    if (kinds.includes('pome')) for (const g of S.gems) g.pull = true;
    freeze(.1, 11); moment(count * 4 + 6, `${jointName(a.b, b.b)} 한 방에 ${count}마리`, x, y);
    note(x, y - 50, jointName(a.b, b.b), 1.6);
  }

  /* ───────── 피해 · 쓰러짐 · 부활 ───────── */
  function strike(p, amount) {
    if (p.down) return; if (p.roll > 0) { if (!(p.sharp > 0)) perfect(p); return; } if (p.safe > 0) return;
    if (p.shield > 0) { const a = Math.min(p.shield, amount); p.shield -= a; amount -= a; burst(p.x, p.y, '#d9fbff', 5, 90); if (p.shield <= 0) endShield(p); if (amount <= 0 || S.mode !== 'playing') { p.safe = Math.max(p.safe, .45); return; } }
    p.hp -= amount * (1 - p.armor); p.safe = .6; p.flash = .16; S.shake = Math.max(S.shake, 4); burst(p.x, p.y, '#ffd4a1', 5, 80); beep('hit');
    if (p.hp > 0) return;
    p.hp = 0; p.down = true; p.revive = 0; p.downs++; beep('down');
    if (!alive().length) finish(false); else toast(S.revives > 0 ? `${nameOf(p.i)} 쓰러짐. 곁에 서 있으면 다시 일어나` : `${nameOf(p.i)} 쓰러짐. 부활을 다 써서 혼자 버텨야 해`);
  }
  function updateRevive(dt) {
    for (const p of S.players) {
      if (!p.down) continue; if (S.revives <= 0) { p.revive = 0; continue; }
      const mate = S.players.find((q) => !q.down && dist(p, q) < 74);
      p.revive = clamp(p.revive + (mate ? dt * S.reviveBoost / 2.6 : -dt / 4), 0, 1);
      if (p.revive >= 1 && mate) {
        if (S.revives < 50) S.revives--;
        p.down = false; p.hp = p.maxHp * Math.min(.9, .3 + .15 * S.reviveBoost); p.safe = 2.2; mate.safe = Math.max(mate.safe, 1); mate.saves++; beep('up');
        ring(p.x, p.y, 190, .5, PLAYER_COLORS[mate.i], true);
        for (const f of S.foes) { const d = dist(f, p); if (d < 190) { f.kx += (f.x - p.x) / (d || 1) * 480; f.ky += (f.y - p.y) / (d || 1) * 480; f.stun = .5; } }
        note(p.x, p.y - 40, '다시 일어났어', 1.4);
        moment(20 + S.foes.filter((f) => dist(f, p) < 220).length * 3, `${nameOf(mate.i)}, 달려와 ${nameOf(p.i)} 일으켜 줌`, p.x, p.y);
      }
    }
  }

  /* ───────── 성장 합의 ───────── */
  function gainXp(n) { S.xp += n; while (S.xp >= S.nextXp) { S.xp -= S.nextXp; S.level++; S.nextXp = Math.ceil(S.nextXp * 1.24 + 3); S.pending++; } }
  const cardCount = () => (S.fork ? 2 : 3);
  function openLevel() {
    S.pending--; S.round++; S.served = S.level - S.pending; S.fork = FORK[S.served] || 0; S.mode = 'levelup'; S.lock = performance.now() + (TEST ? 0 : 450); beep('level');
    const pool = upgrades.filter((u) => S.duo || !u.duo), cards = [];
    while (cards.length < 3) { const u = pick(pool); if (!cards.includes(u)) cards.push(u); }
    S.cards = cards; S.votes = [null, null]; S.cursors = [0, S.duo && !S.fork ? 2 : 0];
    renderLevel();
  }
  function renderLevel() {
    const who = S.players.map((_, i) => i), mine = S.online ? [ME()] : who;
    const list = S.fork ? mine.flatMap((i) => SK[S.players[i].b.id][S.fork].ups.map(([name, text], k) => ({ name, text, k, who: [i], label: `${mine.length > 1 ? `${nameOf(i)} · ` : ''}${SK[S.players[i].b.id][S.fork].name}` }))) : S.cards.map((u, k) => ({ ...u, k, who }));
    $('levelBadge').textContent = `레벨 ${S.served}`; $('levelTitle').textContent = S.fork ? '기술을 어떻게 키울까?' : '무엇을 받을까?';
    $('levelHelp').textContent = S.fork ? (S.duo ? '각자 자기 기술을 하나씩 골라. 이번 판 내내 이어져.' : '하나를 골라. 이번 판 내내 이어져.') : S.duo ? '같은 카드를 고르면 둘 다 받고 기운도 회복해. 다르면 각자 고른 것만 받아.' : '카드 하나를 골라.';
    const holder = $('upgradeChoices'); holder.replaceChildren(); holder.classList.toggle('fork', !!S.fork);
    for (const u of list) {
      const el = document.createElement('div'); el.className = 'card';
      const label = document.createElement('span'); label.className = `card-label${S.fork ? ` p${u.who[0]}` : ''}`; label.textContent = u.label;
      const h = document.createElement('strong'); h.textContent = u.name;
      const d = document.createElement('p'); d.textContent = u.text;
      const row = document.createElement('div'); row.className = 'card-votes';
      for (const i of u.who) {
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = `vote p${i}`; btn.textContent = !S.duo ? '고르기' : S.online && i === ME() ? '내가 고르기' : nameOf(i); if (S.online && i !== ME()) btn.classList.add('mate');
        btn.dataset.i = i; btn.dataset.k = u.k; btn.addEventListener('click', () => { S.cursors[i] = u.k; vote(i, u.k); }); row.append(btn);
      }
      el.append(label, h, d, row); holder.append(el);
    }
    $('levelKeys').textContent = S.duo && !S.online ? `${nameOf(0)}: A D로 옮기고 W로 결정  /  ${nameOf(1)}: ← →로 옮기고 ↑로 결정` : 'A D 또는 ← →로 옮기고 W, ↑로 결정';
    paintVotes(); show('levelScreen');
  }
  function paintVotes() {
    for (const btn of $('upgradeChoices').querySelectorAll('.vote')) {
      const i = +btn.dataset.i, k = +btn.dataset.k, far = S.online && i !== ME();
      btn.classList.toggle('cursor', S.cursors[i] === k && S.votes[i] === null && !far);
      btn.classList.toggle('done', S.votes[i] === k); btn.disabled = S.votes[i] !== null || far;
    }
  }
  function moveCursor(i, d) { if (S.mode !== 'levelup' || S.votes[i] !== null) return; S.cursors[i] = (S.cursors[i] + d + cardCount()) % cardCount(); paintVotes(); }
  function vote(i, k, far) {
    if (S.mode !== 'levelup' || (!far && performance.now() < S.lock) || i >= S.players.length || k >= cardCount() || S.votes[i] !== null) return;
    S.votes[i] = k; beep('pick'); paintVotes();
    if (isGuest()) { send({ k: 'v', c: k, r: S.round }); return; }
    if (S.votes.slice(0, S.players.length).some((v) => v === null)) return;
    S.mode = 'closing'; setTimeout(applyVotes, TEST ? 0 : 380);
  }
  function applyVotes() {
    if (S.mode !== 'closing') return;
    const [a, b] = S.votes; if (!S.fork) S.stats.votes++;
    if (S.fork) {
      const got = S.players.map((p, i) => { p.up[S.fork] = S.votes[i]; return SK[p.b.id][S.fork].ups[S.votes[i]][0]; }); S.fork = 0;
      toast(S.duo ? `${nameOf(0)} ${got[0]}, ${nameOf(1)} ${got[1]}` : `${got[0]} 획득`);
    } else if (S.duo && a === b) {
      const u = S.cards[a]; S.stats.agree++;
      S.players.forEach((p, i) => { if (!u.duo || i === 0) u.apply(p); if (!p.down) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * .15); });
      if (u.duo) u.apply();
      toast(`마음이 통했어. 둘 다 ${u.name}`);
    } else {
      S.players.forEach((p, i) => S.cards[S.votes[i]].apply(p));
      toast(S.duo ? `${nameOf(0)} ${S.cards[a].name}, ${nameOf(1)} ${S.cards[b].name}` : `${S.cards[a].name} 획득`);
    }
    if (S.served === UNLOCK[2]) toast('두 번째 기술이 열렸어. 새 버튼을 눌러 봐'); if (S.served === UNLOCK[3]) toast('필살기가 열렸어. 적이 몰릴 때 써 봐');
    if (S.pending > 0) { openLevel(); return; }
    resume();
  }
  function resume() {
    if (S.online && !N.conn) { S.mode = 'paused'; show('linkScreen'); return; }
    S.mode = 'playing'; show(null); for (const p of S.players) p.safe = Math.max(p.safe, .8); updateHud(); run();
  }
  function togglePause() {
    if (isGuest()) { if (S.mode === 'playing') send({ k: 'pz' }); else if (S.mode === 'paused') send({ k: 'go' }); return; }
    if (S.mode === 'playing') { S.mode = 'paused'; show('pauseScreen'); $('resumeButton').focus(); }
    else if (S.mode === 'paused') resume();
  }

  /* ───────── 매 프레임 ───────── */
  const baseZoom = () => clamp(Math.min(W, H) / 560, .72, 1.95);
  function updateCamera(dt) {
    const base = baseZoom(), c = S.cam; let x = 0, y = 0, z = base;
    if (S.online) { const p = S.players[ME()], k = 1 - Math.exp(-dt * 9); c.x += (p.x - c.x) * k; c.y += (p.y - c.y) * k; c.z = base; return; }
    for (const p of S.players) { x += p.x / S.players.length; y += p.y / S.players.length; }
    if (S.duo) { const [a, b] = S.players; z = clamp(Math.min((W - 170) / (Math.abs(a.x - b.x) + 1), (H - 250) / (Math.abs(a.y - b.y) + 1)), base * .62, base); }
    const k = 1 - Math.exp(-dt * 7); c.x += (x - c.x) * k; c.y += (y - c.y) * k; c.z += (z - c.z) * k;
  }
  function turn(p, dt) { const d = Math.atan2(Math.sin(p.yawTo - p.yaw), Math.cos(p.yawTo - p.yaw)); p.yaw += d * (1 - Math.exp(-dt * 14)); }
  function effects(dt) {
    const fo = S.forest; if (fo) { fo.fresh = Math.max(0, (fo.fresh || 0) - dt); fo.dim = Math.max(0, (fo.dim || 0) - dt); }
    for (const f of S.foes) { f.land = Math.max(0, (f.land || 0) - dt); if (f.burn > 0 && Math.random() < dt * 7) puff(f, Math.random() < .4 ? '#ff9a4d' : '#4b4648'); }
    if (S.toast > 0 && (S.toast -= dt) <= 0) $('toast').classList.add('hidden');
    for (const b of S.bits) { b.x += b.vx * dt; b.y += b.vy * dt; const fr = Math.pow(.08, dt); b.vx *= fr; b.vy *= fr; b.life -= dt; }
    for (const r of S.rings) { r.life -= dt; r.r = r.max * (1 - Math.pow(clamp(r.life / r.full, 0, 1), 2)); }
    for (const n of S.notes) { n.life -= dt; n.y -= dt * 22; }
    S.bits = S.bits.filter((b) => b.life > 0); S.rings = S.rings.filter((r) => r.life > 0); S.notes = S.notes.filter((n) => n.life > 0);
  }
  function update(dt) {
    S.time += dt; S.shake = Math.max(0, S.shake - dt * 24);

    for (const p of S.players) {
      p.safe = Math.max(0, p.safe - dt); p.flash = Math.max(0, p.flash - dt); if (p.down) continue;
      const m = moveOf(p.i); if (p.roll > 0) { p.roll -= dt; p.x += Math.sin(p.rollAng) * 560 * dt; p.y += Math.cos(p.rollAng) * 560 * dt; p.yaw = p.rollAng; } else if (!(p.dash > 0)) { p.x += m.x * p.speed * dt; p.y += m.y * p.speed * dt; } p.moving = Math.hypot(m.x, m.y); p.walk += p.moving * dt * 11;
      if (p.moving > .1) p.yawTo = Math.atan2(m.x, m.y); turn(p, dt);
      p.hp = Math.min(p.maxHp, p.hp + p.regen * dt); const out = Math.hypot(p.x, p.y) / 720; if (out > 1) { p.x /= out; p.y /= out; }
      if (S.duo) { // 둘이 한 화면 밖으로 벌어지지 않게
        const o = S.players[1 - p.i], z = baseZoom() * .62, lx = S.online ? 760 : Math.max(150, (W - 170) / z), ly = S.online ? 760 : Math.max(150, (H - 250) / z);
        p.x = clamp(p.x, o.x - lx, o.x + lx); p.y = clamp(p.y, o.y - ly, o.y + ly);
      }
    }
    if (S.duo) {
      updateRope(dt); if (S.mode !== 'playing') return;
      S.nearFor = S.near && S.gauge >= 100 ? S.nearFor + dt : 0;
      if (S.nearFor > .35) { castJoint(); if (S.mode !== 'playing') return; }
    }
    updateSkills(dt); if (S.mode !== 'playing') return;
    if (S.time > S.forest.wave * WAVE && S.bossStage < 2) nextWave();
    updateRevive(dt); updateCamera(dt);

    S.spawn -= dt;
    const every = Math.max(.24, .95 - S.time * PACE * .0046) / (S.duo ? 2 : .85) * (S.boss ? 1.7 : 1) * S.D.gap;
    while (S.spawn <= 0) { spawnFoe(); S.spawn += rand(every * .65, every * 1.2); }
    if (S.bossStage === 0 && S.time > BOSS1) { S.bossStage = 1; spawnBoss(false); }
    if (S.bossStage === 1 && S.time > BOSS2 && !S.boss) { S.bossStage = 2; spawnBoss(true); }
    if (!S.warned && S.time > RUN - 60) { S.warned = 1; toast('1분 남았어. 아침이 올 때까지 버텨'); }
    if (S.time >= RUN) { S.time = RUN; finish(true); return; }

    for (const p of S.players) { if (!p.down) attack(p, dt); if (S.mode !== 'playing') return; }

    const far = Math.min(900, Math.hypot(W, H) / 2 / S.cam.z + 30) * 1.5, real = dt, lag = S.slowmo > 0 ? .3 : 1; S.slowmo = Math.max(0, S.slowmo - dt); dt *= lag; // 딱 피하면 적만 느려짐
    for (const f of targets()) {
      if (f.dead) continue;
      let p = nearestPlayer(f); if (!p) return; const lure = S.lures.find((l) => dist(l, f) < 430);
      f.hit = Math.max(0, f.hit - dt); f.stun = Math.max(0, f.stun - dt); f.slow = Math.max(0, (f.slow || 0) - dt); f.bite -= dt;
      f.x += f.kx * dt; f.y += f.ky * dt; const fr = Math.exp(-dt * (f.ice > 0 ? 1.3 : f.h > 0 ? 1.6 : 6)); f.kx *= fr; f.ky *= fr;
      const d = dist(p, f) || 1, ux = (p.x - f.x) / d, uy = (p.y - f.y) / d;
      if ((S.online ? d : Math.hypot(f.x - S.cam.x, f.y - S.cam.y)) > (S.online ? 980 : far) && !f.raid) Object.assign(f, edgePoint());
      if (suffer(f, dt) || f.stun > 0) continue; if (f.dead) continue;
      if (f.kind === 'boss') { if (bossTurn(f, p, d, ux, uy, dt)) return; }
      else {
        const hold = f.kind === 'spitter' && d < 230 ? 0 : 1, v = f.speed * (f.slow ? .55 : 1) * hold;
        let gx = ux, gy = uy;
        if (lure) { const q = dist(lure, f) || 1; if (q > 26) { gx = (lure.x - f.x) / q; gy = (lure.y - f.y) / q; } else { gx = gy = 0; } }
        else if (f.raid && d > 125) { const q = Math.hypot(f.x, f.y) || 1; if (q < HOME * .5) { breach(f); continue; } gx = -f.x / q; gy = -f.y / q; }
        const w = f.raid && d > 125 ? v * .72 : v; f.x += gx * w * dt; f.y += gy * w * dt;
        if (f.kind === 'spitter' && (f.shoot -= dt) <= 0 && d < 420) { f.shoot = 2.8; S.shots.push({ uid: ++S.uid, foe: true, x: f.x, y: f.y, vx: ux * 165, vy: uy * 165, r: 7, damage: f.damage, life: 3.2 }); }
      }
      if (d < f.r + p.r && f.bite <= 0) { f.bite = .7; strike(p, f.damage); if (S.mode !== 'playing') return; }
    }
    dt = real;
    for (let i = 0; i < S.foes.length; i++) for (let j = i + 1; j < S.foes.length; j++) { // 겹침 풀기
      const a = S.foes[i], b = S.foes[j], dx = b.x - a.x, dy = b.y - a.y, min = (a.r + b.r) * .85, q = dx * dx + dy * dy;
      if (q < min * min && q > .01) { const d = Math.sqrt(q), push = (min - d) * .25; a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push; }
    }

    for (const s of S.shots) {
      const sd = s.foe ? dt * lag : dt; s.x += s.vx * sd; s.y += s.vy * sd; s.life -= sd;
      if (s.foe) { for (const p of S.players) if (!p.down && dist(p, s) < p.r + s.r) { s.life = 0; strike(p, s.damage); if (S.mode !== 'playing') return; break; } continue; }
      for (const f of targets()) {
        if (f.dead || s.hits.has(f) || dist(f, s) > f.r + s.r) continue;
        s.hits.add(f); burst(s.x, s.y, s.p.b.light, 3, 60); hurt(f, s.damage, s.p, s.p); react(f, { husky: 'ice', poodle: 'fire', malti: 'bubble' }[s.id], { x: s.x - s.vx * .05, y: s.y - s.vy * .05 });
        if (s.id === 'husky') { ring(s.x, s.y, 62, .25, '#e3f5ff'); for (const o of targets()) if (o !== f && dist(o, s) < 62 + o.r) { hurt(o, s.damage * .55, s.p, s); react(o, 'ice', s, .8); } }
        if (S.mode !== 'playing') return;
        if (s.pierce-- <= 0) { s.life = 0; break; }
      }
    }
    for (const g of S.gems) {
      const p = nearestPlayer(g); if (!p) break; const d = dist(p, g) || 1; g.phase += dt * 3;
      if (g.pull || d < p.magnet) { const v = g.pull ? 620 : (1 - d / p.magnet) * 340 + 90; g.x += (p.x - g.x) / d * Math.min(d, v * dt); g.y += (p.y - g.y) / d * Math.min(d, v * dt); }
      if (d < p.r + 9) { g.dead = true; if (g.heart) { for (const q of S.players) if (!q.down) q.hp = Math.min(q.maxHp, q.hp + 25); note(p.x, p.y - 34, '기운 +25', 1); beep('up'); } else { gainXp(g.xp); beep('gem'); } }
    }
    effects(dt);
    S.foes = S.foes.filter((f) => !f.dead); S.shots = S.shots.filter((s) => s.life > 0); S.gems = S.gems.filter((g) => !g.dead);
    if (S.gems.length > 260) S.gems.splice(0, S.gems.length - 260);
    if (S.pending > 0) { openLevel(); return; }
    updateHud();
  }
  function bossTurn(b, p, d, ux, uy, dt) {
    if (b.windup > 0) {
      if ((b.windup -= dt) <= 0) {
        S.shake = 8; burst(b.x, b.y, '#efb0a1', 22, 260); ring(b.x, b.y, b.reach, .3, '#f2a58f', true);
        for (const q of S.players) if (dist(q, b) < b.reach + 6) { strike(q, b.damage); if (S.mode !== 'playing') return true; }
        if (b.final) for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; S.shots.push({ uid: ++S.uid, foe: true, x: b.x, y: b.y, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, r: 8, damage: 11 * S.D.dmg, life: 3 }); }
      }
      return false;
    }
    if (b.dashing > 0) { b.dashing -= dt; b.x += b.vx * dt; b.y += b.vy * dt; return false; }
    b.slam -= dt; b.dash -= dt; b.x += ux * b.speed * dt; b.y += uy * b.speed * dt;
    if (b.slam <= 0 && d < b.reach * 1.25) { b.windup = S.D.tell; b.slam = 3 + S.D.tell; }
    else if (b.final && b.dash <= 0) { b.dash = 6.5; b.dashing = .65; b.vx = ux * 330; b.vy = uy * 330; }
    return false;
  }

  const BTN = [0, 1].map((i) => { // 화면 버튼: 위 줄 기술 2 · 필살기, 아래 줄 기술 1 · 구르기
    const out = []; for (const s of [2, 3, 1, 0]) {
      const b = document.createElement('button'); b.type = 'button'; b.className = `skill s${s}`; b.tabIndex = -1; b.append(document.createElement('b'), document.createElement('span'), document.createElement('i')); b.children[2].textContent = KEY_NAMES[i][s];
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); useSkill(S.online ? ME() : i, s); }); b.addEventListener('contextmenu', (e) => e.preventDefault()); $(`pad${i}`).append(b); out[s] = b;
    } return out;
  });
  function updateHud() {
    S.players.forEach((p, i) => {
      $(`p${i}Fill`).style.transform = `scaleX(${clamp(p.hp / p.maxHp, 0, 1)})`;
      $(`p${i}Hp`).textContent = p.down ? '쓰러짐' : `${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}`;
      $(`p${i}Panel`).classList.toggle('is-down', p.down);
    });
    const left = Math.max(0, Math.ceil(RUN - S.time)); $('timerText').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; $('timerText').classList.toggle('soon', left <= 30);
    $('killText').textContent = `${S.bossStage === 2 ? '마지막 밤' : `파도 ${S.forest.wave}`} · 등불 ${S.forest.lit}/${S.forest.lamps}${S.duo && S.revives < 50 ? ` · 부활 ${S.revives}` : ''}`;
    for (const i of [0, 1]) {
      const p = S.players[S.online ? ME() : i], on = !!p && (i === 0 || (S.duo && !S.online)); $(`pad${i}`).classList.toggle('hidden', !on); if (!on) continue;
      BTN[i].forEach((b, s) => {
        const def = SK[p.b.id][s], open = S.level >= UNLOCK[s], ok = open && p.cd[s] <= 0 && !p.down, left = open ? Math.round(clamp(p.cd[s] / def.wait, 0, 1) * 50) * 2 : 100, text = !open ? `레벨 ${UNLOCK[s]}` : p.cd[s] > 0 ? `${Math.ceil(p.cd[s])}초` : '', key = def.short + ok + left + text;
        if (b.seen === key) return; b.seen = key; b.classList.toggle('ready', ok); b.classList.toggle('locked', !open); b.style.setProperty('--left', `${left}%`); b.children[0].textContent = def.short; b.children[1].textContent = text;
      });
    }
    $('levelText').textContent = `레벨 ${S.level}`;
    $('xpFill').style.transform = `scaleX(${clamp(S.xp / S.nextXp, 0, 1)})`;
    if (S.duo) {
      $('jointFill').style.transform = `scaleX(${S.gauge / 100})`; $('jointBox').classList.toggle('ready', S.gauge >= 100);
      $('jointText').textContent = S.gauge >= 100 ? '가까이 붙으면 합동기 발동' : S.near ? '빛줄 이어짐' : '빛줄 끊김 · 가까이 가면 다시 이어져';
    }
    if (S.boss) $('bossName').textContent = S.boss.name;
    if (S.boss) $('bossFill').style.transform = `scaleX(${clamp(S.boss.hp / S.boss.maxHp, 0, 1)})`;
  }

  /* ───────── 3D 숲과 전투 ───────── */
  const R = {}, TMP = T3 ? new T3.Object3D() : null, VEC = T3 ? v3(0, 0, 0) : null, COL = T3 ? new T3.Color() : null;
  const hash = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const foeParts = (k) => {
    const { r, color: C, dark: D } = FOE_LOOK[k];
    const look = (y, z) => both((s) => [dot('#fff7d7', [s * r * .36, y, z], [r * .24, r * .27, r * .14]), dot('#22302c', [s * r * .33, y - .4, z + r * .11], [r * .12, r * .15, r * .09]), [GEO.tube, D, [s * r * .38, y + r * .36, z], [r * .07, r * .5, r * .1], [0, 0, s * (Math.PI / 2 + .45)]]]);
    if (k === 'bramble') { const spikes = []; for (let i = 0; i < 22; i++) { const y = 1 - (i + .5) / 22 * 1.7, a = i * 2.4, w = Math.sqrt(1 - Math.min(1, y * y)), d = v3(Math.cos(a) * w, y, Math.sin(a) * w).normalize(); if (d.z > .62) continue; spikes.push([GEO.cone, D, [d.x * r * 1.05, r + d.y * r, d.z * r * 1.05], [r * .2, r * .62, r * .2], new T3.Quaternion().setFromUnitVectors(v3(0, 1, 0), d)]); } return [ball(C, [0, r, 0], [r, r * .98, r]), ...spikes, ...look(r * 1.15, r * .9)]; }
    if (k === 'runner') return [ball(C, [0, r * .95, 0], [r * .95, r * .85, r * 1.15]), ...both((s) => [[GEO.cone, D, [s * r * .5, r * 2, -r * .2], [r * .3, r * 1.2, r * .22], [-.35, 0, s * -.25]]]), ball(D, [0, r, -r * 1.3], [r * .28, r * .28, r * .6]), ...look(r * 1.1, r * 1)];
    if (k === 'spitter') return [ball(C, [0, r * .8, 0], [r, r * .8, r]), ball(D, [0, r * 1.75, -r * .1], [r * .5, r * .75, r * .5]), ball(D, [0, r * .5, r * .86], [r * .3, r * .24, r * .24]), ...look(r * 1, r * .82)];
    return [ball(C, [0, r * .92, 0], [r, r * .92, r]), stick(D, [0, r * 1.7, 0], [r * .25, r * 2.35, 0], r * .12), dot(D, [r * .3, r * 2.4, 0], [r * .24, r * .24, r * .24]), ...look(r * 1.05, r * .88)];
  };
  function bossModel(final) {
    const { r, color: C, dark: D } = bossLook({}, final), g = new T3.Group();
    const parts = [ball(C, [0, r, 0], [r, r, r * .94]), [GEO.tube, C, [0, r * 1.62, 0], [r * .78, r * .56, r * .78]], [GEO.tube, '#e0b98c', [0, r * 1.91, 0], [r * .7, r * .04, r * .7]], [GEO.tube, C, [0, r * 1.93, 0], [r * .46, r * .04, r * .46]], [GEO.tube, '#e0b98c', [0, r * 1.95, 0], [r * .24, r * .04, r * .24]],
      stick(D, [-r * .3, r * .52, r * .84], [-r * .05, r * .6, r * .92], r * .05), stick(D, [-r * .05, r * .6, r * .92], [r * .28, r * .52, r * .84], r * .05), ball('#5d8a55', [-r * .7, r * 1.5, r * .3], [r * .3, r * .16, r * .3]), ball('#6f9a62', [r * .6, r * 1.62, -r * .4], [r * .34, r * .16, r * .3]),
      ...both((s) => [dot('#2a1a1c', [s * r * .34, r * 1.12, r * .84], [r * .19, r * .17, r * .12]), dot('#ffd27d', [s * r * .34, r * 1.12, r * .93], [r * .09, r * .1, r * .06]), stick(D, [s * r * .62, r * 1.5, r * .7], [s * r * .16, r * 1.3, r * .95], r * .07),
        stick(D, [s * r * .55, r * 1.7, 0], [s * r * 1.05, r * 2.35, 0], r * .11), stick(D, [s * r * 1.05, r * 2.35, 0], [s * r * 1.5, r * 2.5, 0], r * .08), stick(D, [s * r * 1.05, r * 2.35, 0], [s * r * .95, r * 2.85, 0], r * .08), ball('#5d8a55', [s * r * 1.55, r * 2.55, 0], [r * .28, r * .2, r * .26]), ball('#6f9a62', [s * r * .95, r * 2.92, 0], [r * .24, r * .2, r * .24]),
        stick(D, [s * r * .85, r * .9, r * .2], [s * r * 1.3, r * .35, r * .5], r * .16), ball(D, [s * r * 1.32, r * .3, r * .52], [r * .24, r * .22, r * .24]), ball(D, [s * r * .5, r * .12, r * .25], [r * .32, r * .16, r * .42])])];
    const mat = clay(), m = new T3.Mesh(fuse(parts), mat); m.castShadow = true; g.add(m); g.userData.mat = mat; return g;
  }
  function pool(geo, mat, n, shadow) { const m = new T3.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = !!shadow; m.count = 0; m.instanceMatrix.setUsage(T3.DynamicDrawUsage); m.setColorAt(0, COL.set('#ffffff')); R.scene.add(m); return m; }
  function put(m, x, h, y, sx, sy, sz, yaw = 0, color, tilt = 0) {
    if (m.count >= m.instanceMatrix.count) return; const i = m.count++;
    TMP.position.set(x, h, y); TMP.rotation.set(tilt, yaw, 0); TMP.scale.set(sx, sy, sz); TMP.updateMatrix(); m.setMatrixAt(i, TMP.matrix); m.setColorAt(i, color || COL.setRGB(1, 1, 1));
  }
  function flat(geo, color, opacity, h) { const m = new T3.Mesh(geo, new T3.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T3.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.y = h; m.visible = false; R.scene.add(m); return m; }
  function initWorld() {
    if (!T3) return false;
    try { R.gl = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (_) { return false; }
    const phone = matchMedia('(pointer:coarse)').matches; R.dpr = phone ? 1.6 : 2;
    R.gl.shadowMap.enabled = true; R.gl.shadowMap.type = T3.PCFSoftShadowMap;
    R.scene = new T3.Scene(); R.scene.background = new T3.Color('#3c6650'); R.scene.fog = new T3.Fog('#3c6650', 900, 2000); R.cam = new T3.PerspectiveCamera(36, 1, 20, 5000);
    R.sun = lights(R.scene); R.sun.castShadow = true; R.sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); R.sun.shadow.bias = -.0008; R.sun.shadow.normalBias = 1.2;
    // 땅: 이어 붙여도 티 안 나는 무늬
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#6fa05f'; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 46; i++) { const x = hash(i, 1) * 1024, y = hash(i, 2) * 1024, r = 40 + hash(i, 3) * 120; g.fillStyle = i % 3 ? 'rgba(88,136,78,.5)' : 'rgba(136,176,104,.42)'; for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * .66, i, 0, TAU); g.fill(); } }
    for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? 'rgba(60,104,62,.35)' : 'rgba(178,206,132,.35)'; g.fillRect(hash(i, 7) * 1020, hash(i, 8) * 1020, 3, 5); }
    const tex = new T3.CanvasTexture(c); tex.wrapS = tex.wrapT = T3.RepeatWrapping; tex.repeat.set(10, 10); tex.colorSpace = T3.SRGBColorSpace; tex.anisotropy = 4;
    R.ground = new T3.Mesh(new T3.PlaneGeometry(9000, 9000), new T3.MeshStandardMaterial({ map: tex, roughness: 1 })); R.ground.rotation.x = -Math.PI / 2; R.ground.receiveShadow = true; R.scene.add(R.ground);
    const m = clay(), glow = new T3.MeshBasicMaterial();
    R.foe = {}; for (const k of KINDS) R.foe[k] = pool(fuse(foeParts(k)), m, 140, true);
    R.tree = pool(fuse([[GEO.tube, '#7a5a3e', [0, .35, 0], [.13, .8, .13]], ball('#3f7a54', [0, 1.1, 0], [.78, .62, .78]), ball('#4e8d5e', [-.28, 1.42, .16], [.5, .44, .5]), ball('#63a368', [.16, 1.72, 0], [.46, .4, .46])]), m, 60, true);
    R.tuft = pool(fuse([-1, 0, 1].map((s) => [GEO.cone, s ? '#7db065' : '#93c274', [s * 3.4, 4.5, 0], [1.4, s ? 9 : 12, 1.4], [0, 0, s * -.3]])), m, 260);
    R.flower = pool(fuse([stick('#5f9356', [0, 0, 0], [0, 7, 0], .6), ...[0, 1, 2, 3, 4].map((i) => dot('#ffffff', [Math.cos(i / 5 * TAU) * 3.2, 7.4, Math.sin(i / 5 * TAU) * 3.2], [2.4, 1, 2.4])), dot('#f2c14e', [0, 8, 0], [2, 1.2, 2])]), m, 120);
    R.shroom = pool(fuse([[GEO.tube, '#f0e2c8', [0, 4, 0], [2.6, 8, 2.6]], ball('#cf6350', [0, 9, 0], [8, 5.4, 8]), ...[[3, 13, 3], [-4, 12.4, 2], [1, 13.6, -3]].map((p) => dot('#fff3e0', p, [1.6, 1, 1.6]))]), m, 60, true);
    R.stone = pool(fuse([ball('#93a097', [0, 3, 0], [12, 7, 9]), ball('#a9b4aa', [8, 2, 4], [6, 4.4, 5])]), m, 60, true);
    const box = new T3.BoxGeometry(1, 1, 1), roof = new T3.ConeGeometry(1, 1, 4), warm = new T3.MeshBasicMaterial({ vertexColors: true });
    R.house = pool(fuse([[box, '#f3e2c0', [0, 13, 0], [34, 26, 28]], [box, '#c9a878', [0, 2, 0], [37, 4, 31]], [roof, '#ffffff', [0, 37, 0], [31, 24, 28], [0, Math.PI / 4, 0]], [box, '#8a5a3c', [0, 9, 14.4], [9, 17, 1.6]], [box, '#8a6a50', [11, 41, -4], [6, 16, 6]], ...both((s) => [[box, '#8a5a3c', [s * 11, 15, 14.2], [8.6, 9, 1]]])]), m, 10, true);
    R.window = pool(fuse(both((s) => [[box, '#ffd97a', [s * 11, 15, 14.9], [6.6, 7, .8]]])), warm, 10);
    R.post = pool(fuse([[GEO.tube, '#6b4e3a', [0, 13, 0], [1.5, 26, 1.5]], stick('#6b4e3a', [0, 25, 0], [7, 27, 0], 1.1), [box, '#4d3a30', [7, 25.6, 0], [6.4, 1.6, 6.4]]]), m, 34, true);
    R.lamp = pool(fuse([ball('#ffffff', [7, 20.6, 0], [3.8, 4.6, 3.8])]), warm, 34);
    const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gg = gc.getContext('2d'), gr = gg.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, 'rgba(255,214,120,1)'); gr.addColorStop(.4, 'rgba(255,180,80,.42)'); gr.addColorStop(1, 'rgba(255,160,60,0)'); gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128);
    R.warm = new T3.PointLight('#ffb765', 0, 420, 1.1); R.warm.position.set(0, 90, 40); R.scene.add(R.warm);
    R.glow = pool(new T3.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(gc), transparent: true, opacity: .55, depthWrite: false, blending: T3.AdditiveBlending }), 40);
    R.plaza = new T3.Mesh(new T3.CircleGeometry(1, 48), new T3.MeshStandardMaterial({ color: '#d3b98a', roughness: 1, transparent: true, opacity: .75, depthWrite: false })); R.plaza.rotation.x = -Math.PI / 2; R.plaza.position.y = .5; R.plaza.receiveShadow = true; R.scene.add(R.plaza);
    R.heart0 = new T3.Mesh(fuse([[GEO.tube, '#9aa39b', [0, 4, 0], [22, 8, 22]], [GEO.tube, '#b4bcb2', [0, 9, 0], [18, 4, 18]], stick('#7a5a3e', [0, 8, 0], [0, 52, 0], 3.4), stick('#7a5a3e', [-15, 46, 0], [15, 46, 0], 2), ball('#e2574c', [0, 58, 0], [7, 8, 7]), dot('#ffe08a', [0, 67, 0], [3, 3, 3])]), m); R.heart0.castShadow = true; R.scene.add(R.heart0);
    R.toy = pool(fuse([ball('#ff6f61', [0, 13, 0], [13, 13, 13]), [new T3.TorusGeometry(13, 1.8, 8, 26), '#fff3d6', [0, 13, 0], [1, 1, 1], [.5, .4, 0]], ball('#ffd24d', [0, 26, 0], [3.4, 2.4, 3.4])]), m, 4, true);
    R.swirl = pool(new T3.TorusGeometry(1, .06, 6, 30).rotateX(Math.PI / 2), new T3.MeshBasicMaterial({ transparent: true, opacity: .4, depthWrite: false }), 40);
    R.flame = pool(GEO.cone, new T3.MeshBasicMaterial({ transparent: true, opacity: .85, depthWrite: false }), 120);
    R.snow = pool(GEO.ball, new T3.MeshStandardMaterial({ roughness: .9 }), 90, true);
    R.ice = pool(new T3.ConeGeometry(1, 1, 5), new T3.MeshStandardMaterial({ color: '#bfeaff', emissive: '#2f7fa8', roughness: .15, flatShading: true, transparent: true, opacity: .85 }), 60, true);
    R.dome = pool(FINE, new T3.MeshStandardMaterial({ color: '#d8fbff', emissive: '#3f9fc0', transparent: true, opacity: .42, roughness: .1, depthWrite: false }), 6);
    R.bubble = pool(GEO.ball, new T3.MeshStandardMaterial({ color: '#d8fbff', emissive: '#3f9fc0', transparent: true, opacity: .58, roughness: .1, depthWrite: false }), 60);
    R.beam = [[3.2, '#fffbe0', .95], [9, '#ffe27a', .34]].map(([w, color, opacity]) => { const o = new T3.Mesh(GEO.tube, new T3.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); o.userData.w = w; o.visible = false; R.scene.add(o); return o; });
    R.hemi = R.scene.children.find((o) => o.isHemisphereLight);
    R.gem = pool(GEO.gem, new T3.MeshStandardMaterial({ roughness: .25, emissive: '#1f4a5a', flatShading: true }), 280);
    R.heart = pool(fuse([ball('#f0776f', [-3.6, 9, 0], [5, 5, 4]), ball('#f0776f', [3.6, 9, 0], [5, 5, 4]), [GEO.cone, '#f0776f', [0, 3.4, 0], [7.4, 10, 4], [Math.PI, 0, 0]]]), m, 40, true);
    R.shot = pool(GEO.ball, glow, 320); R.bone = pool(fuse([stick('#fff6e2', [-6, 0, 0], [6, 0, 0], 2), ...both((s) => [-2.2, 2.2].map((z) => ball('#fff6e2', [s * 7, 0, z], [2.9, 2.6, 2.9])))]), m, 160, true); R.bit = pool(GEO.tiny, glow, 440); R.link = pool(GEO.tiny, glow, 24);
    R.ring = Array.from({ length: 22 }, () => flat(new T3.RingGeometry(.9, 1, 48), '#ffffff', 1, 3));
    R.warn = flat(new T3.CircleGeometry(1, 48), '#f2705c', .2, 1.6); R.fill = flat(new T3.CircleGeometry(1, 48), '#f2705c', .32, 1.8); R.edge = flat(new T3.RingGeometry(.97, 1, 64), '#ffc0ae', .95, 2);
    R.mark = [0, 1].map((i) => flat(new T3.RingGeometry(22, 27, 36), i ? '#ff9b52' : '#f8ffd8', .95, 1.2)); R.help = [0, 1].map(() => flat(new T3.RingGeometry(71, 74, 48), '#ffffff', .4, 1.4));
    R.actor = [null, null]; R.boss = {}; return true;
  }
  function scenery(x0, y0, reach) {
    const each = (T, fn) => { for (let gy = Math.floor((y0 - reach * 1.25) / T); gy <= Math.ceil((y0 + reach * .8) / T); gy++) for (let gx = Math.floor((x0 - reach) / T); gx <= Math.ceil((x0 + reach) / T); gx++) fn(gx, gy, T); };
    for (const k of ['tuft', 'flower', 'shroom', 'stone', 'tree']) R[k].count = 0;
    village();
    each(150, (gx, gy, T) => {
      const h = hash(gx + 13, gy - 7), x = (gx + .5) * T + (hash(gx - 31, gy) - .5) * 120, y = (gy + .5) * T + (hash(gx, gy - 77) - .5) * 120; if (Math.hypot(x, y) < 215) return;
      if (h < .4) put(R.tuft, x, 0, y, 1.2, 1.2, 1.2, h * 9); else if (h < .54) put(R.flower, x, 0, y, 1.3, 1.3, 1.3, h * 20, COL.set(h < .47 ? '#fff6df' : '#ffc9b4')); else if (h < .6) put(R.shroom, x, 0, y, 1.1, 1.1, 1.1, h * 9); else if (h < .65) put(R.stone, x, 0, y, 1.2, 1.2, 1.2, h * 50);
    });
    each(330, (gx, gy, T) => {
      const h = hash(gx + 401, gy + 77); if (h > .34 || (gx === 0 && gy === 0)) return;
      const x = (gx + .5) * T + (h - .17) * 600, y = (gy + .5) * T + (hash(gx, gy + 9) - .5) * 180, s = 46 + h * 70; if (Math.hypot(x, y) < 330) return;
      const hide = [...S.players, ...(S.boss ? [S.boss] : [])].some((p) => Math.abs(p.x - x) < s && p.y < y + 6 && p.y > y - s * 1.7) ? .34 : 1; put(R.tree, x, 0, y, s, s * hide, s, h * 40);
    });
  }
  const ROOFS = ['#d9604c', '#4f8fbf', '#e0a13c', '#6fa55a', '#a86fb0', '#cf7a4a', '#3f9c93'];
  function village() { // 숲 상태가 곧 점수판
    const f = S.forest; for (const k of ['house', 'window', 'post', 'lamp', 'glow']) R[k].count = 0; const on = !!f; R.plaza.visible = R.heart0.visible = on; if (!on) return;
    R.plaza.scale.setScalar(120 + f.houses * 8); const night = dusk(), pop = 1 + Math.sin(clamp(1.2 - f.fresh, 0, 1) * Math.PI) * (f.fresh > 0 ? .25 : 0), behind = (q, w) => S.players.some((p) => Math.abs(p.x - q.x) < w && p.y < q.y + 4 && p.y > q.y - 52);
    for (let i = 0; i < f.houses; i++) { const q = HOUSE_AT[i], k = i === f.houses - 1 ? pop : 1, low = behind(q, 26) ? .45 : 1; put(R.house, q.x, 0, q.y, 1.15 * k, 1.15 * k * low, 1.15 * k, 0, COL.set(ROOFS[i]).lerp(new T3.Color('#ffffff'), .28)); const lit = f.lit > i; put(R.window, q.x, 0, q.y, 1.15 * k, 1.15 * k * low, 1.15 * k, 0, COL.set(lit ? '#ffffff' : '#3b3f4a')); }
    for (let i = 0; i < f.lamps; i++) { const q = LAMP_AT[i], lit = i < f.lit, wob = lit ? 1 + Math.sin(S.time * 5 + i * 2) * .06 : 1; put(R.post, q.x, 0, q.y, 1.1, 1.1, 1.1); put(R.lamp, q.x, 0, q.y, 1.1, 1.1, 1.1, 0, COL.set(lit ? '#ffe08a' : '#4b4f58')); if (lit) put(R.glow, q.x + 7, 1.6, q.y, 46 * wob, 1, 46 * wob, 0, COL.setScalar(.25 + night * .85)); }
    R.warm.intensity = night * 430 * (f.lit / 30) * (f.dim > 0 && Math.sin(S.time * 60) > 0 ? .4 : 1);
    for (let i = 0; i < f.trees; i++) { const q = TREE_AT[i], z = 40 + (i * 7) % 16; put(R.tree, q.x, 0, q.y, z, z * (behind(q, z * .8) ? .4 : 1), z, i); }
  }
  const dusk = () => clamp((S.time - 30) / 210, 0, 1) * clamp((RUN - S.time) / 25, .15, 1); // 끝날 무렵 동이 틈
  function drawZones(t) {
    for (const k of ['swirl', 'flame', 'snow', 'ice', 'dome']) R[k].count = 0;
    for (const p of S.players) if (p.shield > 0 && !p.down) { const w = 40 + Math.sin(t * 6) * 1.5; put(R.dome, p.x, 24, p.y, w, w, w); }
    for (const z of S.zones) {
      const k = clamp(z.life * 3, .05, 1), sn = Math.sin(z.a), cs = Math.cos(z.a);
      if (z.type === 'whirl') for (let i = 0; i < 9; i++) { const r = (12 + i * 9) * k * z.r / 185; put(R.swirl, z.x + Math.sin(t * 8 + i * .7) * 6, 6 + i * 13, z.y + Math.cos(t * 8 + i * .7) * 6, r, 42, r, t * 9 + i, COL.set(i % 2 ? '#ffffff' : '#cdeebd'), .1); if (i < 8) put(R.bit, z.x + Math.cos(t * 9 + i * 2) * r * 1.1, 10 + i * 12, z.y + Math.sin(t * 9 + i * 2) * r * 1.1, 4, 4, 4, 0, COL.set(i % 2 ? '#7db065' : '#d9c08a')); }
      else if (z.type === 'typhoon') for (let i = 0; i < 11; i++) { const r = (70 + i * 22) * k; put(R.swirl, z.x, 5 + i * 9, z.y, r, 34, r, t * 6 + i, COL.set(i % 2 ? '#ffffff' : '#bfe3c0'), .04); const q = t * (7 - i * .3) + i * 2.1; put(R.bit, z.x + Math.cos(q) * r, 12 + i * 9, z.y + Math.sin(q) * r, 7, 7, 7, 0, COL.set(i % 3 ? '#7db065' : '#fff6df')); }
      else if (z.type === 'fire') { const n = Math.round(z.r / 17); for (let i = 0; i < n; i++) { const u = (i + .5) / n * z.r, w = Math.sin(t * 13 + i * 2.3), h = (26 + w * 9 + (i % 3) * 6) * k, o = (hash(i, 3) - .5) * 20; put(R.flame, z.x + sn * u + cs * o, h / 2, z.y + cs * u - sn * o, 10, h, 10, i, COL.set(i % 2 ? '#ff7a2e' : '#ffb03d')); put(R.flame, z.x + sn * u + cs * o, h * .3, z.y + cs * u - sn * o + 2, 5, h * .6, 5, i, COL.set('#ffe58a')); } }
      else if (z.type === 'wall') { const n = Math.round(z.r / 14); for (let i = 0; i <= n; i++) { const u = (i / n - .5) * 2 * z.r, h = (52 + hash(i, 5) * 30) * k; put(R.ice, z.x + cs * u, h / 2 - 2, z.y - sn * u, 14, h, 14, i * 1.7, COL.set(i % 2 ? '#ffffff' : '#c9efff')); } }
      else if (z.type === 'dome') { const w = z.r * (1 + Math.sin(t * 5) * .015); put(R.dome, z.x, 0, z.y, w, w * .62, w); }
      else if (z.type === 'bones') for (let i = 0; i < 16; i++) { const u = (t * 2.4 + i / 16 * 3) % 1, c = Math.floor(t * 2.4 + i / 16 * 3), q = hash(i, c) * TAU, d = Math.sqrt(hash(c, i + 9)) * z.r * .8, x = z.x + Math.cos(q) * d, y = z.y + Math.sin(q) * d, h = 330 * (1 - u); put(R.bone, x, h + 8, y, 1.7, 1.7, 1.7, t * 9 + i, COL.setRGB(1.4, .85, .5), t * 7 + i); put(R.shot, x, h + 24, y, 6, 12, 6, 0, COL.set('#ff9a3d')); }
      else if (z.type === 'snow') for (let i = 0; i < 40; i++) { const back = i % 2, u = (Math.floor(i / 2) / 19 - .5) * 2 * z.r, r = (back ? 16 : 25) + hash(i, 4) * 15, d = back ? -34 - hash(i, 6) * 26 : (hash(i, 8) - .5) * 16; put(R.snow, z.x + cs * u + sn * d, r * .7 + Math.abs(Math.sin(t * 12 + i)) * 9, z.y - sn * u + cs * d, r * k, r * k, r * k, 0, COL.set(i % 3 ? '#ffffff' : '#dcefff')); }
    }
  }
  function daylight() {
    const k = S.players.length ? dusk() : 0; if (Math.abs(k - (R.k ?? -1)) < .004) return; R.k = k; const mix = (a, b) => new T3.Color(a).lerp(new T3.Color(b), k);
    R.sun.color = mix('#fff0d2', '#b9c4f2'); R.sun.intensity = 2.5 - k * 1.2; R.hemi.color = mix('#f4f7e4', '#a3aede'); R.hemi.groundColor = mix('#55705a', '#33405e'); R.hemi.intensity = 2.1 - k * .75; R.scene.background = mix('#3c6650', '#1d2c44'); R.scene.fog.color = R.scene.background;
  }
  const SHOT_LOOK = { malti: ['#a8f0fb', 7, 7, 7], husky: ['#ffffff', 9, 9, 9], foe: ['#f2654f', 8, 8, 8] };

  function easeLoad(now) {
    const gap = now - (R.seen || now); R.seen = now; if (gap <= 0 || gap > 400) return;
    R.slow = (R.slow || 16) * .97 + gap * .03; if (R.slow < 30 || now - (R.eased || now) < 2500) { R.eased = R.eased || now; return; }
    R.eased = now; if (R.dpr > 1) { R.dpr = Math.max(1, R.dpr - .4); resize(); } else R.gl.shadowMap.autoUpdate = false; // 많이 느리면 그림자는 두 번에 한 번만
  }
  function render() {
    if (!W || !R.gl) return;
    if (S.mode === 'playing') easeLoad(performance.now());
    const menu = !S.players.length, cam = menu ? { x: 330, y: 160, z: Math.max(1, Math.min(W, H) / 640) } : S.cam, t = S.time, now = performance.now();
    const tall = H / cam.z, D = tall / 2 / Math.tan(18 * Math.PI / 180), jig = menu ? 0 : S.shake;
    R.cam.position.set(cam.x + rand(-jig, jig), D * .72, cam.y + D * .69 + rand(-jig, jig)); R.cam.lookAt(R.cam.position.x, 14, R.cam.position.z - D * .69); R.cam.updateMatrixWorld();
    R.scene.fog.near = D * 1.25; R.scene.fog.far = D * 2.3;
    R.ground.position.set(Math.round(cam.x / 900) * 900, 0, Math.round(cam.y / 900) * 900);
    const reach = Math.min(1150, Math.hypot(W, H) / 2 / cam.z * 1.15 + 80), sh = Math.min(760, reach);
    R.sun.target.position.set(cam.x, 0, cam.y - 40); R.sun.position.set(cam.x - 260, 620, cam.y + 260); const sc = R.sun.shadow.camera; if (sc.right !== sh) { sc.left = -sh; sc.right = sh; sc.top = sh; sc.bottom = -sh; sc.near = 50; sc.far = 1700; sc.updateProjectionMatrix(); }
    scenery(cam.x, cam.y, reach);

    daylight(); for (const k of KINDS) R.foe[k].count = 0; R.toy.count = R.bubble.count = 0;
    for (const l of S.lures) { const b = Math.abs(Math.sin(l.life * 7)); put(R.toy, l.x, b * 15, l.y, 1.15, 1.15 * (.86 + b * .14), 1.15, l.life * 4); }
    for (const f of S.foes) {
      if (!f.born) f.born = now; const p = nearestPlayer(f), up = f.h || 0, held = f.ice > 0 || f.bub > 0 || up > 0 || f.stun > 0, z = clamp((now - f.born) / 320, .02, 1) * (f.elite ? 1.7 : 1.18);
      const hop = held ? 0 : Math.abs(Math.sin(t * (f.kind === 'runner' ? 11 : 6) + f.phase)) * (f.kind === 'bramble' ? 2 : 5), hit = f.hit > 0 ? f.hit / .12 : 0, flat = f.land > 0 ? .55 : 1 - hit * .28, lift = f.bub > 0 ? 16 + Math.sin(t * 7 + f.phase) * 3 : 0;
      const home = f.raid && (!p || dist(p, f) > 125), yaw = up > 0 ? now / 60 + f.phase : f.ice > 0 ? now / 130 + f.phase : home ? Math.atan2(-f.x, -f.y) : p ? Math.atan2(p.x - f.x, p.y - f.y) : 0;
      const tint = hit ? COL.setRGB(2.3, 2.1, 1.8) : f.ice > 0 ? COL.setRGB(.75, 1.5, 2.3) : f.burn > 0 ? COL.setRGB(.42 + Math.sin(now / 60) * .12, .27, .22) : f.stun > 0 ? COL.setRGB(.7, .85, 1.2) : f.elite ? COL.setRGB(1.5, .95, .62) : COL.setRGB(1, 1, 1);
      put(R.foe[f.kind], f.x, hop + up + lift, f.y, z / Math.sqrt(flat), z * flat, z / Math.sqrt(flat), yaw, tint, up > 0 ? now / 110 : 0);
      if (f.bub > 0) put(R.bubble, f.x, f.r * 1.15 + lift, f.y, f.r * 1.75, f.r * 1.75, f.r * 1.75);
    }
    for (const kind of [0, 1]) if (R.boss[kind]) R.boss[kind].visible = false;
    const b = S.boss; R.warn.visible = R.fill.visible = R.edge.visible = !!(b && b.windup > 0);
    if (b) {
      const g = R.boss[+b.final] || (R.boss[+b.final] = bossModel(b.final), R.scene.add(R.boss[+b.final]), R.boss[+b.final]), p = nearestPlayer(b), crouch = b.windup > 0 ? .86 + Math.sin(t * 40) * .02 : 1; g.visible = true;
      g.position.set(b.x, Math.abs(Math.sin(t * 4)) * 5, b.y); g.scale.set(1 / Math.sqrt(crouch), crouch, 1 / Math.sqrt(crouch)); if (p) g.rotation.y = Math.atan2(p.x - b.x, p.y - b.y); g.rotation.z = Math.sin(t * 4) * .05; g.userData.mat.emissive.set(b.hit > 0 ? '#7a6850' : '#000000');
      if (b.windup > 0) { for (const m of [R.warn, R.fill, R.edge]) m.position.set(b.x, m.position.y, b.y); R.warn.scale.setScalar(b.reach); R.edge.scale.setScalar(b.reach); R.fill.scale.setScalar(Math.max(1, b.reach * (1 - b.windup / S.D.tell))); }
    }
    R.bone.count = R.shot.count = R.bit.count = R.gem.count = R.heart.count = R.link.count = 0; drawZones(t);
    for (let i = 0; i < 2; i++) {
      const p = S.players[i], a = R.actor[i]; R.mark[i].visible = !!p && S.duo; R.help[i].visible = !!p && p.down;
      if (a && (!p || a.userData.id !== p.b.id)) { R.scene.remove(a); R.actor[i] = null; } if (!p) continue;
      const g = R.actor[i] || (R.actor[i] = makeBuddy(p.b), R.scene.add(R.actor[i]), R.actor[i]);
      poseBuddy(g, { t: t + i, walk: p.walk, moving: p.moving, down: p.down, flash: p.flash > 0, spin: p.roll > 0 ? 1 - p.roll / ROLL : p.spin || 0 }); g.position.set(p.x, 0, p.y); g.scale.setScalar(1.3); g.rotation.y = p.yaw || 0; if (p.safe > 0 && !p.down && p.flash <= 0) g.userData.mat.emissive.setScalar(.045 + Math.sin(now / 70) * .045); if (p.counter > 0) g.userData.mat.emissive.set('#8a6414');
      R.mark[i].position.set(p.x, 1.2, p.y); R.help[i].position.set(p.x, 1.4, p.y);
    }
    const tied = S.duo && S.near && !menu; for (const o of R.beam) o.visible = tied;
    if (tied) {
      const [p, q] = S.players, full = S.gauge >= 100, d = dist(p, q) || 1, tight = clamp((d - 170) / (ROPE - 170), 0, 1), n = 9;
      for (const o of R.beam) { o.position.set((p.x + q.x) / 2, 15, (p.y + q.y) / 2); o.quaternion.setFromUnitVectors(v3(0, 1, 0), v3((q.x - p.x) / d, 0, (q.y - p.y) / d)); const w = o.userData.w * (1 + Math.sin(t * 16) * .12) * (full ? 1.7 : 1 - tight * .55); o.scale.set(w, d, w); o.material.color.set(tight > .55 ? '#ff9c6b' : o.userData.w > 5 ? '#ffe27a' : '#fffbe0'); }
      for (let i = 0; i < n; i++) { const u = ((i + t * 1.6) % n) / n; put(R.link, p.x + (q.x - p.x) * u, 15 + Math.sin(u * 9 + t * 8) * 5, p.y + (q.y - p.y) * u, 3, 3, 3, 0, COL.set('#ffffff')); }
    }
    for (const s of S.shots) {
      if (!s.foe && s.id === 'poodle') { put(R.bone, s.x, 15, s.y, 1, 1, 1, now / 55 + (s.uid % 7), COL.setRGB(1.5, .8, .45)); const v = Math.hypot(s.vx, s.vy); put(R.shot, s.x - s.vx / v * 8, 15, s.y - s.vy / v * 8, 5, 5, 5, 0, COL.set('#ff9a3d')); put(R.shot, s.x - s.vx / v * 15, 15, s.y - s.vy / v * 15, 3, 3, 3, 0, COL.set('#ffd257')); continue; }
      const [c, x, y, z] = SHOT_LOOK[s.foe ? 'foe' : s.id]; put(R.shot, s.x, 15, s.y, x, y, z, 0, COL.set(c));
      if (s.id === 'husky' && !s.foe) { const v = Math.hypot(s.vx, s.vy); put(R.shot, s.x - s.vx / v * 10, 14, s.y - s.vy / v * 10, 5.4, 5.4, 5.4, 0, COL.set('#cdeaff')); }
      if (s.id === 'malti' && !s.foe) put(R.shot, s.x - 2, 21, s.y + 2, 2, 2, 2, 0, COL.set('#ffffff'));
    }
    for (const o of S.gems) { const h = 9 + Math.sin(o.phase) * 2.5; if (o.heart) put(R.heart, o.x, h - 5, o.y, 1.2, 1.2, 1.2, Math.sin(o.phase * .6) * .6); else { const r = o.xp > 1 ? 1.35 : 1; put(R.gem, o.x, h, o.y, 5 * r, 8 * r, 5 * r, o.phase * .7, COL.set(o.xp > 1 ? '#ffd166' : '#5fe6ff')); } }
    for (const o of S.bits) { const k = clamp(o.life * 3, .1, 1) * o.r; put(R.bit, o.x, 12 + o.life * 16, o.y, k, k, k, 0, COL.set(o.color)); }
    R.ring.forEach((m, i) => { const r = S.rings[S.rings.length - 1 - i]; m.visible = !!r; if (!r) return; m.position.set(r.x, 3, r.y); m.scale.setScalar(Math.max(1, r.r)); m.material.color.set(r.color); m.material.opacity = clamp(r.life / r.full, 0, 1) * .85; });
    for (const k of [...KINDS.map((x) => R.foe[x]), R.tree, R.tuft, R.flower, R.shroom, R.stone, R.gem, R.heart, R.bone, R.shot, R.bit, R.link, R.house, R.window, R.post, R.lamp, R.glow, R.toy, R.bubble, R.swirl, R.flame, R.snow, R.ice, R.dome]) { k.instanceMatrix.needsUpdate = true; k.instanceColor.needsUpdate = true; }
    if (!R.gl.shadowMap.autoUpdate) R.gl.shadowMap.needsUpdate = (R.odd = !R.odd);
    R.gl.render(R.scene, R.cam); if (S.want) snapMoment(); drawOverlay(menu);
  }

  /* ───────── 위에 겹치는 글자와 게이지 ───────── */
  function spot(x, h, y) { VEC.set(x, h, y).project(R.cam); return { x: (VEC.x + 1) / 2 * W, y: (1 - VEC.y) / 2 * H }; }
  function drawOverlay(menu) {
    ctx.clearRect(0, 0, W, H); if (menu) return;
    if (S.slowmo > 0 && S.mode === 'playing') { ctx.fillStyle = `rgba(120,170,255,${Math.min(.2, S.slowmo * .3)})`; ctx.fillRect(0, 0, W, H); }
    const z = S.cam.z, F = '"Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif';
    const meter = (q, w, h, k, color) => { ctx.fillStyle = 'rgba(16,36,33,.85)'; ctx.fillRect(q.x - w / 2 - 1, q.y - 1, w + 2, h + 2); ctx.fillStyle = color; ctx.fillRect(q.x - w / 2, q.y, w * clamp(k, 0, 1), h); };
    for (const f of S.foes) if (f.hp < f.maxHp) meter(spot(f.x, f.r * 2 + 12, f.y), f.r * 2 * z, 3, f.hp / f.maxHp, '#f2cb89');
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    const label = (text, q, size, color) => { ctx.font = `800 ${size}px ${F}`; ctx.strokeStyle = '#17302c'; ctx.lineWidth = size / 4; ctx.strokeText(text, q.x, q.y); ctx.fillStyle = color; ctx.fillText(text, q.x, q.y); };
    S.players.forEach((p, i) => {
      if (p.down) { const q = spot(p.x, 44, p.y), r = 15 * z; ctx.lineCap = 'round'; ctx.lineWidth = 6 * z; ctx.strokeStyle = 'rgba(16,36,33,.8)'; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.stroke(); ctx.strokeStyle = PLAYER_COLORS[1 - i]; ctx.lineWidth = 4 * z; ctx.beginPath(); ctx.arc(q.x, q.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * p.revive + .01); ctx.stroke(); return; }
      const k = p.hp / p.maxHp, q = spot(p.x, 0, p.y + 36); meter(q, 38 * z, 4 * z, k, k < .3 ? '#ef7f68' : S.duo ? PLAYER_COLORS[i] : '#c8e98f');
      if (S.online && i !== ME()) label(nameOf(i), spot(p.x, 74, p.y), 13, '#fff6df');
    });
    for (const n of S.notes) { ctx.globalAlpha = clamp(n.life * 1.6, 0, 1); label(n.text, spot(n.x, 30, n.y), 17 + 5 * z, '#fff6d8'); } ctx.globalAlpha = 1;
    if (S.mode !== 'playing') return;
    arrowTo({ x: 0, y: 0 }, S.forest.dim > 0 ? '#ff7d62' : '#ffe08a', '마을'); if (S.boss) arrowTo(S.boss, '#f09a82'); if (S.online) { const i = 1 - ME(); arrowTo(S.players[i], PLAYER_COLORS[i], nameOf(i)); }
    sticks.forEach((s, i) => { if (!s) return; const c = PLAYER_COLORS[S.online ? ME() : i]; ctx.globalAlpha = .6; ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.ox, s.oy, 46, 0, TAU); ctx.stroke(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(s.ox + s.dx * 46, s.oy + s.dy * 46, 22, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; });
  }
  function arrowTo(o, color, text) {
    const q = spot(o.x, 10, o.y), top = W < 621 ? 175 : 110; if (q.x > 8 && q.x < W - 8 && q.y > 40 && q.y < H - 8) return;
    const a = Math.atan2(o.y - S.cam.y, o.x - S.cam.x), k = Math.min((W / 2 - 34) / Math.abs(Math.cos(a) || .001), (H / 2 - 40) / Math.abs(Math.sin(a) || .001)), x = W / 2 + Math.cos(a) * k, y = clamp(H / 2 + Math.sin(a) * k, top, H - 40);
    ctx.save(); ctx.translate(x, y); ctx.save(); ctx.rotate(a); ctx.fillStyle = color; ctx.strokeStyle = '#17302c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(-10, -13); ctx.lineTo(-10, 13); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    if (text) { ctx.font = '700 13px "Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = '#17302c'; ctx.lineWidth = 3; const tx = x < 60 ? 14 : x > W - 60 ? -14 : 0; ctx.strokeText(text, tx, 30); ctx.fillStyle = '#fff6df'; ctx.fillText(text, tx, 30); } ctx.restore();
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
    if (S.online && !isGuest() && S.mode === 'playing') send(snapshot()); if (S.want) render();
    S.mode = 'ended'; $('bossHud').classList.add('hidden'); $('toast').classList.add('hidden'); beep(won ? 'win' : 'down');
    if (S.duo) {
      save.plays++; save.revives += S.players[0].saves + S.players[1].saves; save.joints += S.stats.joints;
      if (won) { save.wins++; save.clears = { ...save.clears, [S.diff]: (save.clears[S.diff] || 0) + 1 }; if (!save.bests[S.diff] || S.time < save.bests[S.diff]) save.bests = { ...save.bests, [S.diff]: Math.floor(S.time) }; }
      save.log = [{ d: new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }), won, lv: S.D.name, t: Math.floor(S.time), title: teamTitle(won) }, ...save.log].slice(0, 5); persist();
    }
    S.won = won; paintResult(won); $('endLog').replaceChildren();
    if (S.duo) for (const r of save.log.slice(1, 4)) { const li = document.createElement('li'); li.textContent = `${r.d} · ${r.lv ? `${r.lv} ` : ''}${r.won ? '승리' : '패배'} ${clock(r.t)} · ${r.title}`; $('endLog').append(li); }
    $('endLogBox').classList.toggle('hidden', !$('endLog').children.length);
    $('endHead').textContent = won ? (S.time >= RUN - 1 ? '아침까지 숲을 지켜냈어' : '숲을 지켜냈어') : '이번엔 숲이 더 셌어';
    $('endCopy').textContent = won ? '결과 카드를 저장해서 둘만의 기록으로 남겨 봐.' : S.bossStage === 2 ? '마지막 녀석까지 갔어. 정말 거의 다 왔어.' : S.stats.dodges ? '카드 고를 때 회복이나 방어를 섞으면 오래 버틸 수 있어.' : '맞기 직전에 구르면 적이 느려져. 그때 공격이 두 배로 세져.';
    $('againButton').textContent = isGuest() ? '한 판 더 하자고 하기' : '한 판 더'; render(); show('endScreen'); $('againButton').focus({ preventScroll: true });
  }
  function forestPhoto(w, h) { // 지금 숲을 마을 앞에서 한 장
    if (!R.gl) return null; const keep = { cam: { ...S.cam }, W, H, foes: S.foes, shots: S.shots, bits: S.bits, rings: S.rings, notes: S.notes, gems: S.gems, lures: S.lures, zones: S.zones, slowmo: S.slowmo, boss: S.boss, near: S.near }, pose = S.players.map((p) => ({ ...p }));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    try {
      Object.assign(S, { foes: [], shots: [], bits: [], rings: [], notes: [], gems: [], lures: [], zones: [], slowmo: 0, boss: null, near: S.duo, shake: 0 }); W = w; H = h; R.gl.setPixelRatio(1); R.gl.setSize(w, h, false); R.cam.aspect = w / h; R.cam.updateProjectionMatrix();
      S.players.forEach((p, i) => Object.assign(p, { x: S.duo ? (i ? 34 : -34) : 0, y: 62, yaw: i ? -.25 : .25, down: false, moving: 0, walk: 0, safe: 0, flash: 0, dash: 0, roll: 0, spin: 0, shield: 0, counter: 0 })); Object.assign(S.cam, { x: 0, y: 6, z: h / 430 });
      render(); c.getContext('2d').drawImage(canvas, 0, 0, w, h);
    } catch (_) { return null; } finally { S.players.forEach((p, i) => Object.assign(p, pose[i])); const { cam, W: w0, H: h0, ...rest } = keep; Object.assign(S, rest); Object.assign(S.cam, cam); W = w0; H = h0; resize(); }
    return c;
  }
  function paintResult(won) {
    const c = $('resultCard'), g = c.getContext('2d'), F = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif', w = c.width = 1080, h = c.height = 1920, s = S.stats, f = S.forest, duo = S.duo;
    const text = (t, x, y, size, color, weight = 700, max) => { g.fillStyle = color; g.font = `${weight} ${size}px ${F}`; while (max && g.measureText(t).width > max && size > 20) g.font = `${weight} ${--size}px ${F}`; g.fillText(t, x, y); };
    const right = (...a) => { g.textAlign = 'right'; text(...a); g.textAlign = 'left'; };
    g.fillStyle = '#17302c'; g.fillRect(0, 0, w, h);
    const view = forestPhoto(1080, 780); if (view) g.drawImage(view, 0, 0); const shade = g.createLinearGradient(0, 0, 0, 170); shade.addColorStop(0, 'rgba(15,32,34,.75)'); shade.addColorStop(1, 'rgba(15,32,34,0)'); g.fillStyle = shade; g.fillRect(0, 0, w, 170);
    text(`작은 파수꾼 · ${S.D.name}`, 64, 84, 36, '#fff6df', 800); right(new Date().toLocaleDateString('ko-KR'), w - 64, 84, 30, '#fff6df', 600);
    text(duo ? teamTitle(won) : won ? '혼자서도 지켜 낸 숲' : '다음엔 둘이서', 64, 886, 68, '#fff6df', 800, w - 128);
    text(`${duo ? `${withJosa(nameOf(0))} ${nameOf(1)}, ` : ''}${clock(S.time)} 동안 ${won ? '숲을 지켜냄' : '버팀'}`, 64, 944, 34, '#c8e98f', 700, w - 128);
    [['켜진 등불', `${f.lit}/${f.lamps}`], ['집', `${f.houses}채`], ['막은 파도', `${f.held}번`]].forEach(([k, v], i) => { const x = 64 + i * 330; text(v, x, 1040, 56, '#ffe08a', 800); text(k, x, 1082, 28, '#b0bdb1', 600); });
    const top = 1130, m = S.shot; g.fillStyle = '#234840'; g.fillRect(64, top, w - 128, 480);
    if (m && m.image) { const iw = w - 128, ih = 480, k = iw / 960; g.drawImage(m.image, 0, (640 - ih / k) / 2, 960, ih / k, 64, top, iw, ih); const b = g.createLinearGradient(0, top + 270, 0, top + ih); b.addColorStop(0, 'rgba(15,32,34,0)'); b.addColorStop(1, 'rgba(15,32,34,.9)'); g.fillStyle = b; g.fillRect(64, top + 270, iw, ih - 270); }
    text('오늘의 명장면', 92, top + 408, 28, '#ffe08a', 800); text(m ? m.text : '다음 판에서 만들어 볼까', 92, top + 452, 40, '#fff6df', 800, w - 190);
    if (duo) S.players.forEach((p, i) => { const x = i ? 560 : 64, im = photo(p.b, i ? -.4 : .4); if (im) g.drawImage(im, x - 28, 1632, 190, 190); text(nameOf(i), x + 158, 1696, 38, '#fff6df', 800, 290); text(`${p.b.name} · 무리 ${p.kills}`, x + 158, 1742, 28, '#d1d8c5', 600, 290); text(`일으켜 줌 ${p.saves}번`, x + 158, 1782, 28, '#d1d8c5', 600); });
    else text(`물리친 무리 ${S.kills} · 레벨 ${S.level}`, 64, 1700, 40, '#fff6df', 800);
    if (duo) { g.fillStyle = '#2b4a43'; g.fillRect(64, 1836, w - 128, 2); text(`합동기 ${s.joints}번   빛줄에 닿은 적 ${s.rope}번   같은 카드 ${s.agree}/${s.votes}`, 64, 1882, 28, '#b0bdb1', 600, w - 128); }
  }
  function saveCard() {
    $('resultCard').toBlob(async (blob) => {
      if (!blob) return; const name = `작은파수꾼-${clock(S.time).replace(':', '분')}초.png`;
      try { const file = new File([blob], name, { type: 'image/png' }); if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  }

  /* ───────── 반복과 연결 ───────── */
  function run() { cancelAnimationFrame(S.raf); S.last = performance.now(); S.raf = requestAnimationFrame(loop); }
  function loop(now) {
    if (S.mode !== 'playing') return;
    const dt = clamp((now - S.last) / 1000, 0, 1 / 9); S.last = now;
    if (S.freeze > 0) { S.freeze -= dt; S.shake = Math.max(0, S.shake - dt * 14); } else if (isGuest()) guestFrame(dt); else for (let left = dt; left > 0 && S.mode === 'playing'; left -= .034) { if (S.freeze > 0) break; update(Math.min(left, .034)); } // 느린 기기에서도 같은 속도
    render(); if (S.mode === 'playing') { cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(loop); }
  }
  let awake = null;
  async function stayAwake() { try { if (S.mode !== 'menu' && navigator.wakeLock && (!awake || awake.released)) awake = await navigator.wakeLock.request('screen'); } catch (_) { /* 화면 꺼짐 방지가 없는 기기 */ } }
  function goHome(keep) {
    if (S.online && N.role && keep !== true) leaveRoom();
    S.mode = 'menu'; Object.assign(S, { players: [], foes: [], shots: [], gems: [], bits: [], rings: [], notes: [], zones: [], lures: [], boss: null, names: null });
    $('bossHud').classList.add('hidden'); $('toast').classList.add('hidden'); drawMenu(); show('menuScreen'); render();
  }
  async function shareRoom() {
    const url = `${location.origin}${location.pathname}?room=${N.code}`, data = { title: '작은 파수꾼', text: `숲에서 만나자. 방 번호 ${N.code}`, url };
    try { if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share(data); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); $('shareRoom').textContent = '링크 복사됨'; } catch (_) { $('roomNote').textContent = url; }
    setTimeout(() => { $('shareRoom').textContent = '초대 링크 보내기'; }, 2200);
  }
  if (!TEST) setInterval(pollPads, 33);
  setInterval(netTick, 62);
  $('startButton').addEventListener('click', () => {
    if (!S.online || (N.role === 'host' && N.mate)) startRun();
    else if (N.invite) joinRoom(N.invite); else if (!N.role) hostRoom();
  });
  $('joinButton').addEventListener('click', () => { const code = $('joinCode').value.replace(/\D/g, ''); if (code.length === 4) joinRoom(code); else { N.error = '방 번호 네 자리를 써 줘.'; drawRoom(); } });
  $('joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('joinButton').click(); });
  $('shareRoom').addEventListener('click', shareRoom); $('leaveRoom').addEventListener('click', () => { leaveRoom(); drawMenu(); });
  $('againButton').addEventListener('click', () => { if (isGuest()) $('againButton').textContent = '방장에게 말했어'; startRun(); });
  $('homeButton').addEventListener('click', goHome); $('quitButton').addEventListener('click', goHome); $('linkQuit').addEventListener('click', goHome);
  for (const b of document.querySelectorAll('[data-level]')) b.addEventListener('click', () => { save.level = b.dataset.level; persist(); beep('pick'); hello(); drawMenu(); });
  $('pauseButton').addEventListener('click', togglePause); $('resumeButton').addEventListener('click', togglePause); $('saveCard').addEventListener('click', saveCard);
  $('soundButton').addEventListener('click', () => { save.sound = !save.sound; persist(); drawMenu(); beep('pick'); });
  for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => { if (save.mode === b.dataset.mode) return; if (N.role) leaveRoom(); N.error = ''; save.mode = b.dataset.mode; persist(); drawMenu(); });
  for (let i = 0; i < 2; i++) {
    $(`name${i}`).value = save.names[i] || ''; $(`name${i}`).addEventListener('input', (e) => { save.names[i] = e.target.value.slice(0, 8); persist(); hello(); });
    $(`slot${i}`).addEventListener('click', () => { if (save.mode !== 'duo') return; activeSlot = i; drawMenu(); });
  }
  window.addEventListener('resize', resize);
  const invited = (new URLSearchParams(location.search).get('room') || '').replace(/\D/g, '');
  if (invited.length === 4) { save.mode = 'online'; N.invite = invited; }
  if (!initWorld()) { $('roomNote').textContent = ''; document.body.classList.add('no3d'); }
  save.picks = save.picks.map((id) => buddyOf(id).id); if (save.picks[1] === save.picks[0] && save.plays === 0) save.picks[1] = 'malti';
  drawMenu(); show('menuScreen'); resize();
  if (TEST) window.__game = { S, N, R, save, update, render, startRun, vote, applyVotes, finish, castJoint, spawnBoss, strike, useSkill, nextWave, react, hurt, moment, buddies, drawMenu, openLevel, keys, updateHud, snapshot, gem, applySnap, SK, DIFF, upgrades };
})();
