'use strict';
// 태엽 저택의 비밀: 폰 화면. 정답은 서버에만 있고, 폰은 받은 화면 정보만 그린다.

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AGES = [['low', '초등 저학년'], ['high', '초등 고학년'], ['mid', '중등'], ['adult', '성인']];
const DIFFS = [[1, '쉬움'], [2, '보통'], [3, '어려움']];
const REC_DIFF = { low: 1, high: 2, mid: 2, adult: 3 };
const SHADOW_POOL = ['⌛', '☂️', '🔑', '🎩', '🧸', '🎻', '🧭', '🔭', '🪞', '🎲', '🍄', '🐌', '🦉', '🐈', '🌵', '🍎', '🫖', '✂️', '🪴', '🔔', '⚓', '💡', '🦋', '🐟', '🐢', '🦆', '🎺', '📷', '🧤', '🥕'];

let V = null, ws = null, offset = 0, wantClose = false;
let profile = JSON.parse(localStorage.getItem('fg_profile') || 'null') || { name: '', age: 'adult', diff: 3 };
let ui = { notes: false, elim: new Set(), lastPhaseKey: '', sections: {}, introPage: 0, fold: {} };
let net = { up: false, rtt: null, lastPong: 0, check: null, ai: null };
const NET_DOT = { good: '🟢', ok: '🟡', weak: '🟠', off: '🔴' };
const NET_TXT = { good: '연결 좋음', ok: '연결 보통', weak: '연결 약함', off: '끊김' };
const ROOM_TASK = [
  ['내 목록의 물건이 그림 속에 숨어 있어요. 찾아서 누르세요. 두 번 누르면 크게 보여요. 엉뚱한 곳을 누르면 시간이 줄어요.', '물건마다 🔑 숫자, 📜 순서 단서, 💡 확인 힌트가 나와요. 서로 말로 모아 자물쇠 네 자리를 맞춰요.'],
  ['짝과 서로 다른 사진을 말로 비교해 달라진 곳을 찾아 눌러요.', '바닥에 떨어진 증거와 옷 색 표로 범인이 아닌 사람을 골라요.'],
  ['두 팀이 동시에 미로를 풀어요. 지도 담당이 말로 길을 알려 주고, 걷는 담당이 버튼으로 움직여요.', '🔧 레버를 당기면 상대 팀 출구가 열려요. 1라운드 발자국과 신발 표로 범인이 아닌 사람을 골라요.'],
  ['카드를 뒤집으면 그림 이름을 말하고, 같은 그림을 가진 사람이 바로 뒤집어 짝을 맞춰요.', '짝을 맞추면 나오는 쪽지와 용의자들의 말을 비교해 거짓말쟁이를 골라요.'],
  ['각자 맡은 톱니 미니게임을 끝내면 글자 조각이 수첩에 생겨요.', '조각을 서로 말해 이어 붙이면 범인이 새벽 태엽을 숨긴 곳이 돼요.'],
  ['용의자에게 질문해 단서를 확인하고, 범인·숨긴 곳·방법을 모두 같게 골라요.', '고발할 때 근거를 한 문장 적으면 보너스 별을 받을 수 있어요.'],
];

// ---------- 연결 ----------
function store(k, v) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }

function connect(code) {
  wantClose = false;
  store('fg_code', code);
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws?code=${code}`);
  ws.onopen = () => {
    retryN = 0;
    net.up = true; net.lastPong = Date.now(); renderNet();
    const pid = localStorage.getItem('fg_pid_' + code);
    ws.send(JSON.stringify({ t: 'join', pid, ...profile }));
  };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.t === 'joined') store('fg_pid_' + m.code, m.pid);
    else if (m.t === 'state') { offset = m.now - Date.now(); V = m.v; render(); }
    else if (m.t === 'pong') { net.rtt = Date.now() - m.c; net.lastPong = Date.now(); renderNet(); }
    else if (m.t === 'toast') toast(m.msg, m.kind);
    else if (m.t === 'bump') { toast('벽이에요!', 'bad'); }
    else if (m.t === 'err') {
      toast(m.msg, 'bad');
      if (m.fatal) { wantClose = true; store('fg_code', null); ws.close(); V = null; render(); }
    }
  };
  ws.onclose = () => {
    net.up = false; renderNet();
    if (wantClose) return;
    // 끊기면 점점 간격을 늘려 다시 붙는다 (1초 → 최대 10초)
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { if (!wantClose) connect(code); }, Math.min(10000, 1000 * 2 ** retryN++));
  };
}

// 화면을 내렸다 돌아오거나 인터넷이 돌아오면 바로 다시 붙는다
let retryTimer = null, retryN = 0, checkTimer = null;
function resume() {
  const code = localStorage.getItem('fg_code');
  if (wantClose || !code || !localStorage.getItem('fg_pid_' + code)) return;
  const fresh = () => {
    clearTimeout(retryTimer); retryN = 0;
    if (ws) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch { } }
    net.up = false; renderNet();
    connect(code);
  };
  if (!ws || ws.readyState >= 2) return fresh();
  if (ws.readyState === 0) { clearTimeout(checkTimer); checkTimer = setTimeout(() => { if (ws && ws.readyState === 0) fresh(); }, 5000); return; }
  // 열려 있다고 나와도 실제로는 죽은 연결일 수 있어 3초 안에 답이 오는지 본다
  const sentAt = Date.now();
  try { ws.send(JSON.stringify({ t: 'ping', c: sentAt, rtt: net.rtt })); } catch { return fresh(); }
  clearTimeout(checkTimer);
  checkTimer = setTimeout(() => { if (net.lastPong < sentAt) fresh(); }, 3000);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resume(); });
window.addEventListener('focus', resume);
window.addEventListener('online', resume);
window.addEventListener('pageshow', resume);

setInterval(() => {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', c: Date.now(), rtt: net.rtt }));
  renderNet();
}, 4000);

function myNet() {
  if (!net.up) return 'off';
  if (Date.now() - net.lastPong > 12000) return 'weak';
  if (net.rtt === null) return 'ok';
  return net.rtt < 300 ? 'good' : net.rtt < 900 ? 'ok' : 'weak';
}

function renderNet() {
  const q = V ? myNet() : null;
  const dot = $('#net');
  if (dot) { dot.textContent = q ? NET_DOT[q] : ''; dot.title = q ? NET_TXT[q] : ''; }
  const b = $('#reconn');
  if (b) b.classList.toggle('hidden', !V || wantClose || q !== 'off');
}

function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }

function toast(msg, kind = '') {
  const d = document.createElement('div');
  d.className = kind; d.textContent = msg;
  $('#toast').appendChild(d);
  setTimeout(() => d.remove(), 2900);
  if (kind === 'bad' && navigator.vibrate) navigator.vibrate(120);
  if (kind === 'good' && navigator.vibrate) navigator.vibrate([30, 40, 30]);
}

// ---------- 화면 조각 갱신 ----------
function sections(list) {
  const app = $('#app');
  const ids = list.map(x => x[0]).join('|');
  if (app.dataset.ids !== ids) {
    app.innerHTML = list.map(([id]) => `<section id="s-${id}"></section>`).join('');
    app.dataset.ids = ids;
    ui.sections = {};
  }
  for (const [id, html] of list) {
    if (ui.sections[id] !== html) {
      $('#s-' + id).innerHTML = html;
      ui.sections[id] = html;
    }
  }
  mountWidgets();
}

function chrome(show) {
  for (const id of ['#top', '#bottom', '#log']) $(id).classList.toggle('hidden', !show);
  requestAnimationFrame(layout);
}

// 아래 고정 줄(단서 줄, 수첩·힌트 버튼)의 실제 높이만큼 화면 아래 여백을 둬서 버튼이 가려지지 않게 한다
function layout() {
  const nav = $('#bottom'), log = $('#log'), typing = document.body.classList.contains('typing');
  const nh = nav && !nav.classList.contains('hidden') && !typing ? nav.offsetHeight : 0;
  if (log) log.style.bottom = nh + 'px';
  const lh = log && !log.classList.contains('hidden') && !typing && log.textContent.trim() ? log.offsetHeight : 0;
  document.body.style.paddingBottom = (nh + lh + 24) + 'px';
  const d = $('#drawer'); if (d) d.style.bottom = nh + 'px';
}
window.addEventListener('resize', layout);
if (window.ResizeObserver) { const ro = new ResizeObserver(layout); ['#bottom', '#log'].forEach(id => { const el = $(id); if (el) ro.observe(el); }); }
document.addEventListener('focusin', e => {
  if (!e.target.matches('input, textarea')) return;
  document.body.classList.add('typing'); layout();
  setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
});
document.addEventListener('focusout', e => { if (e.target.matches('input, textarea')) { document.body.classList.remove('typing'); layout(); } });

function render() {
  if (!V) return renderHome();
  const p = V.phase;
  const inPlay = p === 'room' || p === 'final';
  chrome(inPlay || p === 'result');
  $('#bottom').querySelector('[data-act=hint]').classList.toggle('hidden', !inPlay);
  $('#roomTitle').textContent = V.roomName ? `${V.roomIdx < 5 ? `방 ${V.roomIdx + 1}. ` : ''}${V.roomName}` : '';
  const total = (V.results || []).reduce((a, r) => a + (r?.stars || 0), 0);
  $('#starsBar').textContent = `⭐ ${total}`;
  $('#noteCount').textContent = V.notes.length ? `(${V.notes.length})` : '';
  $('#log').innerHTML = V.log.slice(-2).map(l => `<div>🤖 ${esc(l)}</div>`).join('');
  renderDrawer();
  requestAnimationFrame(layout);
  if (p === 'lobby') return renderLobby();
  if (p === 'intro') return renderIntro();
  if (p === 'result') return renderResult();
  if (p === 'end') return renderEnd();
  const hint = V.hint ? [['hint', `<div class="card">💡 <b>힌트 ${V.hint.lv}</b> ${esc(V.hint.text)}</div>`]] : [];
  const t = ROOM_TASK[V.roomIdx], folded = ui.fold[V.roomIdx];
  hint.unshift(['task', t ? `<div class="card" data-act="fold" style="padding:8px 12px"><b>🎯 이 방에서 할 일</b> <span class="muted">${folded ? '펼치기 ▾' : '접기 ▴'}</span>${folded ? '' : `<p>1. ${esc(t[0])}</p><p>2. ${esc(t[1])}</p>${guideRows()}`}</div>` : '']);
  if (p === 'final') return sections([...hint, ...renderFinal()]);
  if (V.roomIdx !== 0) ui.zoom = null;
  const r = [renderR1, renderR2, renderR3, renderR4, renderR5][V.roomIdx];
  sections([...hint, ...r()]);
}

// 방마다 정답 모양, 내 폰과 남의 폰에 있는 것, 진행 상황
function guideRows() {
  const r = V.r;
  if (!r || V.phase !== 'room') return '';
  let rows = [];
  const el = n => n ? `범인 아닌 사람 ${n}명 지우기` : '';
  const elimSt = r.elimNeed ? ` · 용의자 지우기 ${r.elimDone ? '완료' : '아직'}` : '';
  if (V.roomIdx === 1) {
    const tot = r.counts.reduce((a, c) => a + c.total, 0), fd = r.counts.reduce((a, c) => a + c.found, 0);
    rows = [
      ['정답', `달라진 곳 ${tot}곳 모두 찾기 + ${el(r.elimNeed)}`],
      ['내 폰', `${r.mode === 'before' ? '사건 전 사진' : r.mode === 'after' ? '사건 후 사진' : '사건 전·후 사진 둘 다'}${r.colorTable ? ', 옷 색 표' : ''}`],
      ['다른 폰', `${r.partner ? `${r.partner}: ${r.mode === 'before' ? '사건 후' : '사건 전'} 사진 · ` : ''}옷 색 표: ${(r.colorBy || []).join(', ')}`],
      ['단서', '달라진 곳에서 나온 증거는 그 사진을 본 두 사람 수첩에 적혀요'],
      ['진행', `달라진 곳 ${fd}/${tot}${elimSt}`],
    ];
  } else if (V.roomIdx === 2) {
    const role = { nav: '🗺️ 지도 담당 (길을 말로 알려 줘요)', drv: '🧒 걷는 담당 (주변만 보여요)', solo: '혼자 지도 보며 걷기', help: '먼저 나왔어요. 상대 팀 지도를 보고 도와주기', none: '신발 표 맞춰 보기' }[r.role];
    const all = r.rounds.flat();
    rows = [
      ['정답', `${r.nRounds}라운드 모두 빠져나오기 + ${el(r.elimNeed)}`],
      ['내 역할', (r.team ? r.team + ' · ' : '') + role],
      ['협동', r.twoTeams === false ? '한 팀이라 레버 없이 출구가 열려 있어요' : '🔧 내 팀 레버를 당기면 상대 팀 🚪가 열려요. 둘 다 당겨야 나가요'],
      ['단서', '1라운드 출구의 발자국은 그 팀 수첩에, 신발 표는 모두에게 있어요'],
      ['진행', `탈출 ${all.filter(x => x.done).length}/${all.length}${elimSt}`],
    ];
  } else if (V.roomIdx === 3) {
    rows = [
      ['정답', `카드 짝 ${r.pairs.total}쌍 맞추기 + 거짓말한 사람 1명 고르기`],
      ['내 폰', `내 카드 ${r.cards.length}장. 짝은 다른 사람 폰에 있을 수 있어요`],
      ['단서', '짝을 맞추면 나온 쪽지가 그 두 사람 수첩에 적혀요. 용의자의 말은 모두에게 보여요'],
      ['진행', `짝 ${r.pairs.done}/${r.pairs.total} · 거짓말쟁이 ${r.liarDone ? '찾음' : '아직'}`],
    ];
  } else if (V.roomIdx === 4) {
    const mine = r.games.filter(g => g.mine).length;
    rows = [
      ['정답', `톱니 미니게임 ${r.games.length}개 모두 끝내기`],
      ['내 폰', mine ? `내 미니게임 ${mine}개` : '내 미니게임은 없어요. 다른 사람을 도와요'],
      ['단서', '끝낸 사람 수첩에 글자 조각이 생겨요. 조각을 이어 붙인 말은 마지막 고발에서 숨긴 곳을 고를 때 써요'],
      ['진행', `${r.games.filter(g => g.done).length}/${r.games.length}`],
    ];
  }
  if (!rows.length) return '';
  return `<div class="guide">${rows.map(([a, b]) => `<div><b>${esc(a)}</b> ${esc(b)}</div>`).join('')}</div>`;
}

function renderDrawer() {
  const d = $('#drawer');
  d.classList.toggle('hidden', !ui.notes);
  if (!ui.notes) return;
  d.innerHTML = `<h2>📒 내 수첩</h2><p class="muted">내 폰에만 보이는 단서예요. 필요한 건 말로 알려 주세요.</p>
    <ul>${V.notes.map(n => `<li>${esc(n)}</li>`).join('') || '<li class="muted">아직 단서가 없어요.</li>'}</ul>
    ${V.suspects ? `<h3>용의자</h3>${V.suspects.map(s => `<div class="tag">${esc(s.role)} ${esc(s.name)}</div>`).join('')}` : ''}
    <button class="main" data-act="notes">닫기</button>
    ${V.phase !== 'lobby' && V.phase !== 'end' ? (V.hostId === V.me.id
      ? `<button class="danger" style="width:100%;margin-top:16px" data-act="endgame">게임 끝내기 (방장)</button><p class="muted">모두의 게임이 끝나고 정답이 공개돼요.</p>`
      : `<p class="muted" style="margin-top:16px">게임 끝내기는 방장만 할 수 있어요.</p>`) : ''}`;
}

// ---------- 처음 화면 ----------
function renderHome() {
  chrome(false);
  const params = new URLSearchParams(location.search);
  const pre = (params.get('code') || '').toUpperCase();
  const saved = localStorage.getItem('fg_code');
  sections([
    ['home', `<h1>🕰️ 태엽 저택의 비밀</h1>
      <p class="muted" style="text-align:center">폰 4대로 함께 푸는 가족 추리 탈출 게임</p>`],
    ['prof', `<div class="card"><h3>내 정보</h3>
      <input id="nameIn" maxlength="8" placeholder="별명 (예: 아빠, 하늘)" value="${esc(profile.name)}">
      <h3>수준</h3><div class="row">${AGES.map(([k, n]) => `<button data-act="age" data-v="${k}" class="${profile.age === k ? 'sel' : ''}">${n}</button>`).join('')}</div>
      <h3>난이도</h3><div class="row">${DIFFS.map(([k, n]) => `<button data-act="diff" data-v="${k}" class="${profile.diff === k ? 'sel' : ''}">${n}</button>`).join('')}</div>
      <p class="muted">추천: 초등 저학년 쉬움, 고학년·중등 보통, 성인 어려움. 실수하면 내 난이도만큼 시간이 줄어요.</p></div>`],
    ['go', `<button class="main" data-act="create">새 방 만들기</button>
      <div class="card"><h3>방 코드로 들어가기</h3><div class="row"><input id="codeIn" maxlength="4" placeholder="ABCD" value="${esc(pre)}" style="text-transform:uppercase"><button data-act="joinCode">들어가기</button></div>
      ${saved ? `<button style="width:100%;margin-top:8px" data-act="rejoin" data-code="${esc(saved)}">하던 방 ${esc(saved)}으로 돌아가기</button>` : ''}</div>`],
    ['chk', `<div class="card"><h3>📶 연결 점검</h3><div id="chkBox">${checkHtml()}</div>
      <button style="width:100%;margin-top:8px" data-act="check" ${net.check === 'run' ? 'disabled' : ''}>${net.check ? '다시 점검' : '연결 점검하기'}</button></div>`],
    ['rec', `<div class="card" id="recBox"><h3>🏆 역대 기록</h3><p class="muted">불러오는 중…</p></div>`],
  ]);
  loadRecords();
}

function checkHtml() {
  const c = net.check;
  if (!c) return '<p class="muted">게임 전에 서버와 AI가 잘 연결되는지 확인해요.</p>';
  if (c === 'run') return '<p class="muted">점검하는 중…</p>';
  const row = (ok, label, txt) => `<div class="sus"><span>${ok === true ? '🟢' : ok === 'mid' ? '🟡' : '🔴'} ${label}</span><span class="muted">${esc(txt)}</span></div>`;
  return row(c.server, '게임 서버', c.serverTxt) + row(c.ai, 'AI 대사 (Gemini)', c.aiTxt) + row(c.wake, '화면 꺼짐 방지', c.wakeTxt);
}

async function runCheck() {
  net.check = 'run'; ui.sections = {}; render();
  const c = {};
  const times = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    try { const r = await fetch('/api/health', { cache: 'no-store' }); if (r.ok) times.push(performance.now() - t0); } catch { }
  }
  if (!times.length) { c.server = false; c.serverTxt = '연결 안 됨. 와이파이나 데이터를 확인해 주세요'; }
  else {
    const ms = Math.round(times.sort((a, b) => a - b)[Math.floor(times.length / 2)]);
    c.server = ms < 400 ? true : ms < 1000 ? 'mid' : false;
    c.serverTxt = `${ms}ms ${ms < 400 ? '좋음' : ms < 1000 ? '보통' : '느림'}`;
  }
  try {
    const a = await (await fetch('/api/ai-check', { cache: 'no-store' })).json();
    net.ai = a;
    c.ai = a.ok ? true : 'mid';
    c.aiTxt = a.ok ? '사용 가능' : `${aiWhy(a)}, 기본 대사로 진행`;
  } catch { c.ai = 'mid'; c.aiTxt = '확인 못 함, 기본 대사로 진행'; }
  c.wake = 'wakeLock' in navigator ? true : 'mid';
  c.wakeTxt = c.wake === true ? '지원' : '미지원, 화면 자동 꺼짐을 길게 해 주세요';
  net.check = c; ui.sections = {}; render();
}

function aiWhy(a) {
  const r = a.reason || '';
  const T = {
    no_key: '서버에 API 키가 없어요',
    bad_key: 'Google이 API 키를 받지 않아요',
    quota: '오늘 무료 사용량을 다 썼어요',
    busy: 'Google AI가 지금 붐벼요. 잠시 뒤 저절로 다시 써요',
    not_found: '쓸 수 있는 모델을 찾지 못했어요',
    no_model: '쓸 수 있는 모델을 찾지 못했어요',
    network: 'Google AI에 연결하지 못했어요',
    timeout: 'Google AI가 늦게 답해요',
  };
  if (T[r]) return T[r];
  if (r === 'http_429') return T.quota;
  if (r === 'http_404') return T.not_found;
  if (r.startsWith('http_5')) return T.busy;
  return `응답 없음(${r || '원인 모름'})`;
}

async function loadAi() {
  if (net.ai) return;
  net.ai = 'loading';
  try { net.ai = await (await fetch('/api/ai-check', { cache: 'no-store' })).json(); } catch { net.ai = { key: false, ok: false }; }
  ui.sections = {}; render();
}

let recLoaded = false;
async function loadRecords() {
  if (recLoaded) return; recLoaded = true;
  try {
    const list = await (await fetch('/api/records')).json();
    const box = $('#recBox'); if (!box) return;
    box.innerHTML = `<h3>🏆 역대 기록</h3>` + (list.length ? list.map((r, i) => `<div class="sus"><span>${i + 1}. ${esc(r.names.join(', '))}</span><span>⭐${r.stars} · ${Math.round(r.seconds / 60)}분</span></div>`).join('') : '<p class="muted">아직 기록이 없어요.</p>');
  } catch { }
}

function saveProfile() {
  const n = $('#nameIn'); if (n) profile.name = n.value.trim().slice(0, 8);
  localStorage.setItem('fg_profile', JSON.stringify(profile));
}

// ---------- 대기실 ----------
function aiLine() {
  const a = net.ai;
  if (!a || a === 'loading') return '🤖 AI 대사 확인 중…';
  return a.ok ? '🟢 AI 대사(Gemini) 사용 가능' : `🟡 AI 대사는 쉬어요(${esc(aiWhy(a))}). 기본 대사로 진행해요`;
}

function renderLobby() {
  loadAi();
  const me = V.me, host = V.hostId === me.id;
  const link = `${location.origin}/?code=${V.code}`;
  sections([
    ['lob', `<h2>대기실</h2><div class="card"><p class="muted">방 코드</p><div class="big">${esc(V.code)}</div>
      <button style="width:100%" data-act="share" data-link="${esc(link)}">초대 링크 보내기</button></div>`],
    ['pl', `<div class="card"><h3>탐정단 (${V.players.length}/4)</h3>${V.players.map(p => `<div class="sus"><span>${NET_DOT[p.net] || '🟡'} ${p.id === V.hostId ? '👑 ' : ''}${esc(p.name)}${p.id === me.id ? ' (나)' : ''}</span><span class="muted">${AGES.find(a => a[0] === p.age)[1]} · ${DIFFS[p.diff - 1][1]} · ${NET_TXT[p.net] || ''}</span></div>`).join('')}
      <p class="muted">${aiLine()}</p></div>`],
    ['me', `<div class="card"><h3>내 난이도 바꾸기</h3><div class="row">${DIFFS.map(([k, n]) => `<button data-act="ldiff" data-v="${k}" class="${me.diff === k ? 'sel' : ''}">${n}</button>`).join('')}</div></div>`],
    ['st', host ? `<button class="main" data-act="start">${V.players.length < 4 ? `${V.players.length}명으로 ` : ''}시작하기</button><p class="muted">4명이 모두 들어오면 시작해 주세요.</p>` : `<p class="muted" style="text-align:center">방장이 시작하기를 누르면 시작해요.</p>`],
  ]);
}

// ---------- 도입: 배경, 게임 방식, 화면 사용법 ----------
function renderIntro() {
  const readyN = V.players.filter(p => p.ready).length;
  const iAmReady = V.players.find(p => p.id === V.me.id)?.ready;
  const pg = iAmReady ? 2 : ui.introPage;
  const dots = `<p class="muted" style="text-align:center">${[0, 1, 2].map(i => i === pg ? '●' : '○').join(' ')}</p>`;
  const nav = (back, next) => `<div class="row">${back ? `<button data-act="ipage" data-v="${pg - 1}">이전</button>` : ''}${next ? `<button class="main" style="margin-top:0" data-act="ipage" data-v="${pg + 1}">다음</button>` : ''}</div>`;
  const pages = [
    [['i1', `<h1>🕰️ 사건의 배경</h1>${dots}<div class="card"><p>${esc(V.story.intro)}</p></div>`],
     ['i2', `<div class="card"><h3>용의자</h3>${V.suspects.map(s => `<div class="sus" style="display:block"><b>${esc(s.role)} ${esc(s.name)}</b><div class="muted">${esc(s.line)}</div></div>`).join('')}</div>`],
     ['i3', nav(false, true) + `<button style="width:100%;margin-top:8px" data-act="skipIntro">설명 건너뛰기 (해 본 사람)</button>`]],
    [['i1', `<h1>🧩 게임 방식</h1>${dots}`],
     ['i2', `<div class="card"><h3>🚪 방 5개와 마지막 고발</h3><p>현관 홀, 서재, 정원 미로, 부엌, 시계탑을 차례로 풀고, 마지막에 범인·숨긴 곳·방법을 고발해요.</p></div>
       <div class="card"><h3>🗣️ 단서는 말로 나눠요</h3><p>단서는 찾은 사람 폰에만 보여요. 내 폰에 나온 것을 소리 내어 알려 줘야 다 같이 풀 수 있어요.</p></div>
       <div class="card"><h3>⏱️ 시간과 별</h3><p>방마다 제한 시간이 있어요. 시간이 많이 남을수록 별을 더 받아요(최대 3개). 틀리면 <b>내 난이도만큼</b> 시간이 줄어요(쉬움 15초, 보통 30초, 어려움 45초).</p>
       <p>시간이 다 돼도 끝나지 않아요. 연장전에서 틱톡이 1분마다 도와주니 끝까지 갈 수 있어요.</p></div>`],
     ['i3', nav(true, true)]],
    [['i1', `<h1>📱 화면 사용법</h1>${dots}`],
     ['i2', `<div class="card"><h3>📒 수첩</h3><p>아래쪽 수첩 버튼에 내가 얻은 단서가 모여요.</p></div>
       <div class="card"><h3>💡 힌트</h3><p>막히면 힌트 버튼을 눌러요. 3단계까지 있고, 쓸 때마다 내 난이도만큼 시간이 줄어요.</p></div>
       <div class="card"><h3>👑 방장</h3><p>방이 끝날 때마다 모두 "준비됐어요"를 누르면 다음 방으로 가요. 누가 늦으면 방장이 "기다리지 않고 진행"을 누를 수 있어요.</p></div>
       <div class="card"><h3>📶 연결</h3><p>위쪽 점이 내 연결 상태예요. 🟢 좋음, 🟡 보통, 🟠 약함, 🔴 끊김. 끊겨도 자동으로 다시 들어가요.</p></div>`],
     ['i3', (iAmReady ? '' : nav(true, false)) + readyButton(readyN)]],
  ];
  sections(pages[pg]);
}

function readyButton(readyN) {
  const me = V.me, ready = V.players.find(p => p.id === me.id)?.ready;
  return `<button class="main" data-act="ready" ${ready ? 'disabled' : ''}>${ready ? '다른 사람을 기다려요' : '준비됐어요'} (${readyN}/${V.players.filter(p => p.on).length})</button>
    ${V.hostId === me.id ? `<button style="width:100%;margin-top:8px" data-act="force">기다리지 않고 진행 (방장)</button>` : ''}`;
}

// ---------- 방 결과 ----------
function renderResult() {
  const r = V.results[V.roomIdx] || { stars: 0, used: 0 };
  const readyN = V.players.filter(p => p.ready).length;
  sections([
    ['res', `<h2>${esc(V.roomName)} 통과!</h2><div class="stars">${'⭐'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</div>
      <p class="muted" style="text-align:center">걸린 시간 ${Math.floor(r.used / 60)}분 ${r.used % 60}초</p>
      <div class="card">${V.log.slice(-3).map(l => `<p>🤖 ${esc(l)}</p>`).join('')}</div>
      <p class="muted">새로 얻은 단서는 📒 수첩에 있어요.</p>`],
    ['rd', readyButton(readyN)],
  ]);
}

// ---------- 방 1: 현관 홀 ----------
const ZW = 180, ZH = 240;
function r1Scene(r) {
  const z = ui.zoom;
  const vb = z ? `${Math.round(z.x)} ${Math.round(z.y)} ${ZW} ${ZH}` : '0 0 360 480';
  const marks = r.found.map(f => `<circle cx="${f.x}" cy="${f.y}" r="${Math.round(f.s * 0.62)}" fill="none" stroke="${f.mine ? '#8fe3a4' : '#f5d36b'}" stroke-width="3"/>`).join('');
  return `<svg class="scene hscene${z ? ' zoomed' : ''}" id="hscene" viewBox="${vb}">${r.svg}${marks}</svg>
    <p class="muted center">${z ? '🔍 2배로 보는 중 · 끌어서 옮기기 · 두 번 누르면 원래대로' : '두 번 누르면 2배로 커져요'}</p>`;
}
function icon(d, cls = 'ico') {
  return `<svg class="${cls}" viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function renderR1() {
  const r = V.r;
  const left = r.list.filter(i => !i.f).length;
  const mark = { key: '🔑', clue: '📜', hint: '💡' };
  const items = r.list.map(i => `<span class="${i.f ? 'done' : ''}">${i.pic ? icon(i.pic) : ''}${i.got ? mark[i.got] : ''}${esc(i.label)}${i.digit !== null ? ` → <b>${i.digit}</b>` : ''}</span>`).join('');
  const found = r.list.filter(i => i.txt).map(i => `<p>${mark[i.got]} ${esc(i.txt)}</p>`).join('');
  const share = r.board.every(b => b.keys === 1) ? '한 사람에 1개씩' : r.board.filter(b => b.keys).map(b => `${b.name} ${b.keys}개`).join(', ');
  const board = r.board.map(b => `<div class="sus"><span>${b.me ? '<b>' : ''}${esc(b.name)}${b.me ? ' (나)</b>' : ''}</span><span>🔑 ${b.keysFound}/${b.keys} · 📜 ${b.clues} · 💡 ${b.hints} · 남은 ${b.left}</span></div>`).join('');
  const tries = r.tries.length ? `<p class="muted">${r.tries.map(t => `${esc(t.by)}: ${t.code} → 자리 맞음 ${t.hit}개`).join('<br>')}</p>` : '';
  return [
    ['r1s', r1Scene(r)],
    ['r1l', `<div class="card"><h3>내가 찾을 것 <span class="muted">남은 ${left}개</span></h3><div class="list">${items}</div>
      <p class="muted">물건마다 🔑 숫자, 📜 순서 단서, 💡 확인 힌트 중 하나가 숨어 있어요. 어느 게 키인지는 찾아야 알아요.</p>${found ? `<div class="guide">${found}</div>` : ''}</div>`],
    ['r1k', `<div class="card"><h3>🔒 자물쇠 4자리 <span class="slots">_ _ _ _</span></h3>
      <p>키 물건 4개 = 숫자 4개 (${esc(share)}). 📜 순서 단서 ${r.nClues}개와 💡 힌트는 키가 아닌 물건에서 나와요. 서로 읽어 주며 맞춰요.</p>
      ${board}
      <div class="row"><input id="lockIn" inputmode="numeric" maxlength="4" placeholder="0000"><button data-act="lock">열기</button></div>${tries}</div>`],
  ];
}

function mountScene(el) {
  el.dataset.m = '1';
  let down = null, lastTap = null, timer = null;
  const toPt = (e) => { const pt = el.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(el.getScreenCTM().inverse()); };
  const clampZ = (v, max) => Math.max(0, Math.min(max, v));
  el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, z: ui.zoom ? { ...ui.zoom } : null, moved: false }; });
  el.addEventListener('pointermove', e => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 10) down.moved = true;
    if (down.moved && down.z) {
      const k = ZW / el.getBoundingClientRect().width;
      ui.zoom = { x: clampZ(down.z.x - dx * k, 360 - ZW), y: clampZ(down.z.y - dy * k, 480 - ZH) };
      el.setAttribute('viewBox', `${Math.round(ui.zoom.x)} ${Math.round(ui.zoom.y)} ${ZW} ${ZH}`);
    }
  });
  el.addEventListener('pointercancel', () => { down = null; });
  el.addEventListener('pointerup', e => {
    if (!down) return;
    const moved = down.moved; down = null;
    if (moved) return;
    const p = toPt(e), now = Date.now();
    if (lastTap && now - lastTap.t < 320 && Math.hypot(lastTap.x - e.clientX, lastTap.y - e.clientY) < 40) {
      clearTimeout(timer); lastTap = null;
      ui.zoom = ui.zoom ? null : { x: clampZ(p.x - ZW / 2, 360 - ZW), y: clampZ(p.y - ZH / 2, 480 - ZH) };
      render();
      return;
    }
    lastTap = { t: now, x: e.clientX, y: e.clientY };
    timer = setTimeout(() => { lastTap = null; send({ t: 'tap', x: Math.round(p.x), y: Math.round(p.y) }); }, 300);
  });
}

// ---------- 방 2: 서재 ----------
function spotSvg(objs, found, si) {
  return `<svg class="scene" data-act="spot" data-si="${si}" viewBox="0 0 300 300">${objs.map(o => `<text x="${o.x}" y="${o.y}" font-size="${o.s}" text-anchor="middle" dominant-baseline="central" style="${o.f ? `filter:${o.f}` : ''}">${o.e}</text>`).join('')}
    ${found.map(f => `<circle cx="${f.x}" cy="${f.y}" r="${f.r}" fill="none" stroke="#8fe3a4" stroke-width="4"/>`).join('')}</svg>`;
}

function elimCard(r) {
  if (!r.elimNeed || r.elimDone) return r.elimDone ? `<div class="card good">✔ 용의자 제외 완료</div>` : '';
  return `<div class="card"><h3>🕵️ 범인이 아닌 사람 ${r.elimNeed}명 고르기</h3>${V.suspects.map(s => `<div class="sus"><span>${esc(s.role)} ${esc(s.name)}</span><button data-act="elimT" data-sid="${s.id}" class="${ui.elim.has(s.id) ? 'sel' : ''}">${ui.elim.has(s.id) ? '제외' : '선택'}</button></div>`).join('')}
    <button class="main" data-act="elim" ${ui.elim.size === r.elimNeed ? '' : 'disabled'}>이 사람들은 범인이 아니에요</button></div>`;
}

function renderR2() {
  const r = V.r;
  const modeText = r.mode === 'before' ? `📷 <b>사건 전 사진</b>이에요. ${esc(r.partner)}님은 사건 후 사진을 봐요.` : r.mode === 'after' ? `📷 <b>사건 후 사진</b>이에요. ${esc(r.partner)}님은 사건 전 사진을 봐요.` : '📷 위가 사건 전, 아래가 사건 후 사진이에요.';
  const pics = [r.before && spotSvg(r.before, r.found, r.si), r.after && spotSvg(r.after, r.found, r.si)].filter(Boolean).join('<div style="height:8px"></div>');
  return [
    ['r2i', `<p>${modeText} 서로 말로 설명하며 달라진 곳을 찾아 누르세요.</p>`],
    ['r2s', pics],
    ['r2c', `<div class="card">${r.counts.map(c => `<div class="sus"><span>${esc(c.names.join(' · '))}</span><span>${c.found}/${c.total}</span></div>`).join('')}</div>`],
    ['r2t', r.colorTable ? `<div class="card"><h3>👔 용의자 옷 색 (내 폰에만)</h3>${r.colorTable.map(x => `<div class="sus"><span>${esc(x.name)}</span><span>${esc(x.v)}</span></div>`).join('')}</div>` : ''],
    ['r2e', elimCard(r)],
  ];
}

// ---------- 방 3: 정원 미로 ----------
function mazeSvg(r, full) {
  const C = 40, W = r.w * C, H = r.h * C;
  let s = `<svg class="maze" viewBox="-4 -4 ${W + 8} ${H + 8}">`;
  for (let i = 0; i < r.w * r.h; i++) {
    const x = (i % r.w) * C, y = Math.floor(i / r.w) * C;
    const m = full ? r.cells[i] : r.local[i];
    if (m === undefined) { s += `<rect x="${x}" y="${y}" width="${C}" height="${C}" fill="#0b0f0b"/>`; continue; }
    s += `<rect x="${x}" y="${y}" width="${C}" height="${C}" fill="#2f4a2c"/>`;
    const L = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#9bd27f" stroke-width="5" stroke-linecap="round"/>`;
    if (!(m & 1)) s += L(x, y, x + C, y);
    if (!(m & 2)) s += L(x + C, y, x + C, y + C);
    if (!(m & 4)) s += L(x, y + C, x + C, y + C);
    if (!(m & 8)) s += L(x, y, x, y + C);
  }
  const mark = (i, t) => { if (i < 0 || !(full || r.local[i] !== undefined)) return ''; return `<text x="${(i % r.w) * C + C / 2}" y="${Math.floor(i / r.w) * C + C / 2}" font-size="24" text-anchor="middle" dominant-baseline="central">${t}</text>`; };
  s += mark(r.goal, r.gateOpen && r.leverPulled ? '🚪' : '🔒');
  if (r.lever >= 0) s += mark(r.lever, r.leverPulled ? '✅' : '🔧');
  const px = (r.pos % r.w) * C + C / 2, py = Math.floor(r.pos / r.w) * C + C / 2;
  s += `<text x="${px}" y="${py}" font-size="26" text-anchor="middle" dominant-baseline="central">🧒</text></svg>`;
  return s;
}

function renderR3() {
  const r = V.r;
  const st = x => x.done ? '✔ 탈출' : `${x.lever ? '🔧✔' : '🔧…'} ${x.gate ? '🚪열림' : '🔒잠김'}`;
  const board = `<div class="card">${r.rounds.map((ls, k) => `<p class="muted">${k + 1}라운드${k === r.round ? ' · 진행 중' : ''}</p>${ls.map(x => `<div class="sus"><span>${esc(x.team)} 🗺️ ${esc(x.nav)} → 🧒 ${esc(x.drv)}</span><span>${k < r.round || x.done ? '✔ 탈출' : k === r.round ? st(x) : ''}</span></div>`).join('')}`).join('')}</div>`;
  const need = r.twoTeams ? (!r.leverPulled ? '먼저 🔧 레버에 들렀다가 🚪로 가요.' : !r.gateOpen ? '레버는 당겼어요. 상대 팀이 레버를 당기면 🚪가 열려요.' : '레버도 당기고 문도 열렸어요. 🚪로 가요!') : '🚪로 가요!';
  let main;
  if (r.allDone) main = `<div class="card good">✔ 미로를 모두 빠져나왔어요!</div>`;
  else if (r.role === 'nav') main = `<div class="card"><p>🗺️ <b>${esc(r.team)} 지도 담당</b>이에요. 🧒가 ${esc(r.drv)}님 위치예요. 말로 길을 알려 주세요. ${need}</p>${r.drvAway ? `<p class="muted">${esc(r.drv)}님 연결이 끊겨서 내가 대신 움직일 수 있어요.</p>` : ''}${mazeSvg(r, true)}${r.drvAway ? dpad() : ''}</div>`;
  else if (r.role === 'drv') main = `<div class="card"><p>🧒 <b>${esc(r.team)} 걷는 담당</b>이에요. 주변만 보여요. ${esc(r.nav)}님 말을 듣고 움직이세요. ${need}</p>${mazeSvg(r, false)}${dpad()}</div>`;
  else if (r.role === 'solo') main = `<div class="card"><p>🧒 <b>${esc(r.team)}</b> 혼자 지도를 보며 걸어요. ${need}</p>${mazeSvg(r, true)}${dpad()}</div>`;
  else if (r.role === 'help') main = `<div class="card"><p>🙌 먼저 나왔어요! <b>${esc(r.team)}</b> 지도예요. 🧒가 ${esc(r.drv)}님 위치예요. 길을 같이 알려 주세요. ${need}</p>${mazeSvg(r, true)}${r.drvAway ? dpad() : ''}</div>`;
  else main = `<div class="card"><p>신발 표와 발자국을 맞춰 보세요.</p></div>`;
  return [
    ['r3s', board],
    ['r3m', main],
    ['r3t', `<div class="card"><h3>👟 용의자 신발 바닥</h3>${r.shoeTable.map(x => `<div class="sus"><span>${esc(x.name)}</span><span>${esc(x.v)}</span></div>`).join('')}<p class="muted">1라운드 ${r.twoTeams === false ? '' : 'A팀 '}출구에서 발자국이 나와요. 그 팀 수첩에 적혀요.</p></div>`],
    ['r3e', elimCard(r)],
  ];
}

function dpad() {
  return `<div class="dpad"><span></span><button data-act="move" data-dir="up">⬆️</button><span></span>
    <button data-act="move" data-dir="left">⬅️</button><span></span><button data-act="move" data-dir="right">➡️</button>
    <span></span><button data-act="move" data-dir="down">⬇️</button><span></span></div>`;
}

// ---------- 방 4: 부엌 ----------
function renderR4() {
  const r = V.r;
  return [
    ['r4c', `<div class="card"><h3>내 카드</h3><div class="cards">${r.cards.map(c => `<button data-act="flip" data-id="${c.id}" class="${c.done ? 'done' : c.s ? 'face' : ''}">${c.s || '❔'}</button>`).join('')}</div>
      <p class="muted">짝 ${r.pairs.done}/${r.pairs.total}${r.upBy.length ? ` · 지금 뒤집은 사람: ${esc(r.upBy.join(', '))}` : ''}</p></div>`],
    ['r4q', `<div class="card"><h3>🗣️ 용의자들의 말</h3>${r.claims.map(c => `<p>${esc(c)}</p>`).join('')}</div>`],
    ['r4l', r.liarDone ? `<div class="card good">✔ 거짓말쟁이를 찾았어요</div>` : `<div class="card"><h3>🤥 거짓말한 사람은?</h3><p class="muted">쪽지와 맞지 않는 말을 한 사람을 고르세요.</p><div class="row">${V.suspects.map(s => `<button data-act="liar" data-sid="${s.id}">${esc(s.name)}</button>`).join('')}</div></div>`],
  ];
}

// ---------- 방 5: 시계탑 ----------
const GAME_NAME = { shadow: '그림자 맞추기', simon: '톱니 불빛 순서', pendulum: '진자 멈추기', pipe: '톱니 길 잇기' };
function renderR5() {
  const r = V.r;
  const list = [['r5i', `<div class="card">${r.games.map(g => `<div class="sus"><span>⚙️ ${GAME_NAME[g.game]} · ${esc(g.owner)}</span><span>${g.done ? '✔' : '…'}</span></div>`).join('')}</div>`]];
  for (const g of r.games.filter(g => g.mine)) {
    list.push(['g-' + g.game, g.done ? `<div class="card good">✔ ${GAME_NAME[g.game]} 완료! 조각은 수첩에 있어요.</div>` : `<div class="card"><h3>⚙️ ${GAME_NAME[g.game]}</h3><div class="gw" data-game="${g.game}" data-params='${esc(JSON.stringify(g.params))}'></div></div>`]);
  }
  return list;
}

function mountWidgets() {
  const hs = document.querySelector('#hscene:not([data-m])');
  if (hs) mountScene(hs);
  document.querySelectorAll('.gw:not([data-m])').forEach(el => {
    el.dataset.m = '1';
    const p = JSON.parse(el.dataset.params);
    ({ shadow: wShadow, simon: wSimon, pendulum: wPendulum, pipe: wPipe })[el.dataset.game](el, p);
  });
}
const mg = (game, ok) => send({ t: 'mg', game, ok });

function wShadow(el, p) {
  let round = 0;
  const next = () => {
    if (round >= p.rounds) return mg('shadow', true);
    const opts = shuffleA(SHADOW_POOL).slice(0, p.options);
    const target = opts[Math.floor(Math.random() * opts.length)];
    el.innerHTML = `<p>이 물건의 그림자를 고르세요 (${round + 1}/${p.rounds})</p><div style="font-size:54px;text-align:center">${target}</div>
      <div class="shadow-opts">${opts.map(o => `<button data-o="${o}"><span>${o}</span></button>`).join('')}</div>`;
    el.querySelectorAll('button').forEach(b => b.onclick = () => {
      if (b.dataset.o === target) { round++; next(); } else { mg('shadow', false); b.disabled = true; }
    });
  };
  next();
}

function wSimon(el, p) {
  const seq = Array.from({ length: p.len }, () => Math.floor(Math.random() * 4));
  const icons = ['🔴', '🔵', '🟢', '🟡'];
  let input = [], busy = false;
  el.innerHTML = `<p>불빛 순서를 잘 보고 똑같이 누르세요. (${p.len}개)</p><div class="gears">${icons.map((c, i) => `<button data-i="${i}">${c}</button>`).join('')}</div><button class="main" data-play>순서 보기</button><p class="muted" data-st></p>`;
  const btns = [...el.querySelectorAll('.gears button')];
  const st = el.querySelector('[data-st]');
  const play = async () => {
    busy = true; input = []; st.textContent = '보는 중…';
    for (const i of seq) { await sleep(250); btns[i].classList.add('lit'); await sleep(520); btns[i].classList.remove('lit'); }
    busy = false; st.textContent = '이제 누르세요!';
  };
  el.querySelector('[data-play]').onclick = () => { if (!busy) play(); };
  btns.forEach(b => b.onclick = async () => {
    if (busy) return;
    const i = +b.dataset.i;
    b.classList.add('lit'); setTimeout(() => b.classList.remove('lit'), 180);
    input.push(i);
    if (seq[input.length - 1] !== i) { mg('simon', false); st.textContent = '틀렸어요. 다시 보기를 누르세요.'; input = []; return; }
    st.textContent = `${input.length}/${seq.length}`;
    if (input.length === seq.length) mg('simon', true);
  });
}

function wPendulum(el, p) {
  let hits = 0, t0 = performance.now(), zone = newZone(), raf;
  function newZone() { const c = 0.2 + Math.random() * 0.6; return [c - p.zone / 2, c + p.zone / 2]; }
  el.innerHTML = `<p>움직이는 바늘이 노란 칸 안에 있을 때 멈추세요. (${p.hits}번)</p><div class="pend"><div class="zone"></div><div class="needle"></div></div><button class="main" data-stop>멈춤!</button><p class="muted" data-st>0/${p.hits}</p>`;
  const zEl = el.querySelector('.zone'), nEl = el.querySelector('.needle'), st = el.querySelector('[data-st]');
  const drawZone = () => { zEl.style.left = zone[0] * 100 + '%'; zEl.style.width = (zone[1] - zone[0]) * 100 + '%'; };
  drawZone();
  let pos = 0;
  const loop = (now) => {
    if (!document.body.contains(el)) return cancelAnimationFrame(raf);
    pos = (Math.sin((now - t0) / 1000 * 2.2 * p.speed) + 1) / 2;
    nEl.style.left = `calc(${pos * 100}% - 3px)`;
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  el.querySelector('[data-stop]').onclick = () => {
    if (pos >= zone[0] && pos <= zone[1]) { hits++; st.textContent = `${hits}/${p.hits}`; zone = newZone(); drawZone(); if (hits >= p.hits) { cancelAnimationFrame(raf); mg('pendulum', true); } }
    else { mg('pendulum', false); st.textContent = `빗나갔어요. ${hits}/${p.hits}`; }
  };
}

function rotcw(m, r) { for (let i = 0; i < r; i++) m = ((m << 1) & 15) | (m >> 3); return m; }
function wPipe(el, p) {
  const n = p.n, rot = p.rot.slice();
  const mask = (i) => rotcw(p.tiles[i], rot[i]);
  const connected = () => {
    const start = p.start * n;
    const seen = new Set();
    if (!(mask(start) & 8)) return { ok: false, seen };
    const q = [start]; seen.add(start);
    const D = [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]];
    while (q.length) {
      const c = q.shift(), x = c % n, y = Math.floor(c / n), m = mask(c);
      for (const [b, dx, dy, ob] of D) {
        if (!(m & b)) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const ni = ny * n + nx;
        if (!(mask(ni) & ob) || seen.has(ni)) continue;
        seen.add(ni); q.push(ni);
      }
    }
    const end = p.start * n + n - 1;
    return { ok: seen.has(end) && !!(mask(end) & 2), seen };
  };
  const tileSvg = (m) => {
    const L = (x2, y2) => `<line x1="20" y1="20" x2="${x2}" y2="${y2}" stroke="#f2c46d" stroke-width="7" stroke-linecap="round"/>`;
    return `<svg viewBox="0 0 40 40" width="100%" height="100%">${m & 1 ? L(20, 0) : ''}${m & 2 ? L(40, 20) : ''}${m & 4 ? L(20, 40) : ''}${m & 8 ? L(0, 20) : ''}<circle cx="20" cy="20" r="5" fill="#f2c46d"/></svg>`;
  };
  let done = false;
  const draw = () => {
    const c = connected();
    el.innerHTML = `<p>조각을 눌러 돌려서 왼쪽 ▶ 에서 오른쪽 ▶ 까지 길을 이으세요.</p>
      <div style="display:flex;align-items:center;gap:4px"><span style="padding-top:${(p.start + 0.5) / n * 100}%">▶</span>
      <div class="pipe" style="grid-template-columns:repeat(${n},1fr);flex:1">${rot.map((_, i) => `<button data-i="${i}" class="${c.seen.has(i) ? 'on' : ''}">${tileSvg(mask(i))}</button>`).join('')}</div><span>▶</span></div>`;
    el.querySelectorAll('button').forEach(b => b.onclick = () => { if (done) return; const i = +b.dataset.i; rot[i] = (rot[i] + 1) % 4; draw(); });
    if (c.ok && !done) { done = true; mg('pipe', true); }
  };
  draw();
}

// ---------- 마지막 고발 ----------
function renderFinal() {
  const r = V.r, me = V.me;
  const sus = V.suspects;
  const mine = r.mine || {};
  const sel = (name, opts, cur) => `<select data-pick="${name}"><option value="">고르세요</option>${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  return [
    ['fa', `<div class="card"><h3>🗣️ 심문</h3>
      <select id="askWho">${sus.map(s => `<option value="${s.id}">${esc(s.role)} ${esc(s.name)}</option>`).join('')}</select>
      <div class="row" style="margin-top:8px">${Object.entries(r.ask.presets).map(([k, q]) => `<button data-act="askp" data-k="${k}" style="font-size:14px">${esc(q)}</button>`).join('')}</div>
      ${V.aiOn ? `<div class="row" style="margin-top:8px"><input id="askQ" maxlength="100" placeholder="직접 질문하기"><button data-act="askf" style="flex:0 0 auto">묻기</button></div>` : ''}</div>`],
    ['fq', `<div class="card"><p class="muted">남은 질문 ${r.ask.left}개${r.ask.busy ? ' · 대답 기다리는 중…' : ''}</p>${r.ask.qa.map(x => `<div class="qa"><b>${esc(x.by)} → ${esc(x.who)}:</b> ${esc(x.q)}<br>💬 ${esc(x.a)}</div>`).join('') || '<p class="muted">아직 질문이 없어요.</p>'}</div>`],
    ['fp', `<div class="card"><h3>⚖️ 내 고발</h3>
      <p class="muted">범인</p>${sel('culprit', sus.map(s => [s.id, `${s.role} ${s.name}`]), mine.culprit)}
      <p class="muted">숨긴 곳</p>${sel('place', r.places.map(x => [x, x]), mine.place)}
      <p class="muted">방법</p>${sel('method', r.methods.map(x => [x, x]), mine.method)}</div>`],
    ['fall', `<div class="card"><h3>모두의 의견</h3>${r.picks.map(p => {
      const pk = p.pick || {};
      const cn = sus.find(s => s.id === pk.culprit);
      return `<div class="sus" style="display:block"><b>${esc(p.name)}</b> <span class="muted">${cn ? esc(cn.name) : '?'} · ${esc(pk.place || '?')} · ${esc(pk.method || '?')}</span></div>`;
    }).join('')}${r.feedback ? `<p class="bad">${esc(r.feedback)}</p>` : ''}</div>`],
    ['fx', `<div class="card"><input id="reason" maxlength="120" placeholder="근거 한 문장 (보너스 별)"><button class="main" data-act="accuse">고발하기!</button></div>`],
  ];
}

// ---------- 끝 ----------
function renderEnd() {
  const e = V.end, r = V.r;
  const names = ['현관 홀', '서재', '정원 미로', '부엌', '시계탑', '마지막 고발 보너스'];
  sections([
    ['end', `<h1>${e.success ? '🎉 사건 해결!' : '🕰️ 사건 종료'}</h1><div class="stars">⭐ ${e.total} / 18</div>
      <h2 style="text-align:center">${esc(e.title)}</h2><p class="muted" style="text-align:center">총 ${Math.floor(e.seconds / 60)}분 ${e.seconds % 60}초</p>
      <div class="card"><p>🤖 ${esc(e.ending)}</p></div>
      <div class="card"><h3>정답</h3><p>범인: ${esc(r.answer.culprit)}<br>숨긴 곳: ${esc(r.answer.place)}<br>방법: ${esc(r.answer.method)}</p></div>
      <div class="card">${names.map((n, i) => `<div class="sus"><span>${n}</span><span>${'⭐'.repeat(V.results[i]?.stars || 0) || '-'}</span></div>`).join('')}
      <p class="muted">보너스: 한 번에 맞힘 ${r.bonus.firstTry ? '✔' : '✘'} · 근거 ${r.bonus.reasonOk ? '✔' : '✘'} · 시간 안에 고발</p></div>
      <button class="main" data-act="newgame">새 게임</button>`],
  ]);
}

// ---------- 입력 ----------
document.addEventListener('click', async (e) => {
  requestWake();
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const a = el.dataset.act;
  if (a === 'age') { saveProfile(); profile.age = el.dataset.v; profile.diff = REC_DIFF[profile.age]; saveProfile(); ui.sections = {}; return renderHome(); }
  if (a === 'diff') { saveProfile(); profile.diff = +el.dataset.v; saveProfile(); ui.sections = {}; return renderHome(); }
  if (a === 'create' || a === 'joinCode' || a === 'rejoin') {
    saveProfile();
    if (!profile.name) return toast('별명을 적어 주세요.', 'bad');
    let code;
    if (a === 'create') code = (await (await fetch('/api/new')).json()).code;
    else if (a === 'rejoin') code = el.dataset.code;
    else code = ($('#codeIn').value || '').trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) return toast('방 코드 네 글자를 확인해 주세요.', 'bad');
    history.replaceState(null, '', '/?code=' + code);
    return connect(code);
  }
  if (a === 'share') {
    const link = el.dataset.link;
    if (navigator.share) navigator.share({ title: '태엽 저택의 비밀', text: `방 코드 ${V.code}`, url: link }).catch(() => { });
    else { navigator.clipboard?.writeText(link); toast('링크를 복사했어요.'); }
    return;
  }
  if (a === 'ldiff') { profile.diff = +el.dataset.v; saveProfile(); return send({ t: 'update', diff: profile.diff }); }
  if (a === 'endgame') {
    if (!confirm('게임을 끝낼까요? 모두의 게임이 끝나고 정답이 공개돼요.')) return;
    ui.notes = false;
    return send({ t: 'endgame' });
  }
  if (a === 'start') {
    const weak = V.players.filter(p => p.net === 'weak' || p.net === 'off');
    if (weak.length && !confirm(`${weak.map(p => p.name).join(', ')} 연결이 약해요. 그래도 시작할까요?`)) return;
    ui.introPage = 0;
    return send({ t: 'start' });
  }
  if (a === 'check') return runCheck();
  if (a === 'ipage') { ui.introPage = Math.max(0, Math.min(2, +el.dataset.v)); window.scrollTo(0, 0); return render(); }
  if (a === 'skipIntro') { ui.introPage = 2; return send({ t: 'ready' }); }
  if (a === 'fold') { ui.fold[V.roomIdx] = !ui.fold[V.roomIdx]; return render(); }
  if (a === 'ready') return send({ t: 'ready' });
  if (a === 'force') return send({ t: 'force' });
  if (a === 'notes') { ui.notes = !ui.notes; return renderDrawer(); }
  if (a === 'hint') {
    if (!V) return;
    if (V.hintLv >= 3) return toast('이 방의 힌트는 모두 받았어요.');
    if (confirm(`힌트 ${V.hintLv + 1}단계를 받으면 ${V.hintCost}초가 줄어요. 받을까요?`)) send({ t: 'hint' });
    return;
  }
  if (a === 'lock') { const v = $('#lockIn').value; if (v.length === 4) send({ t: 'lock', code: v }); return; }
  if (a === 'spot') {
    const rect = el.getBoundingClientRect();
    return send({ t: 'spot', si: +el.dataset.si, x: (e.clientX - rect.left) * 300 / rect.width, y: (e.clientY - rect.top) * 300 / rect.height });
  }
  if (a === 'elimT') { const id = +el.dataset.sid; ui.elim.has(id) ? ui.elim.delete(id) : ui.elim.add(id); return render(); }
  if (a === 'elim') { send({ t: 'elim', ids: [...ui.elim] }); ui.elim.clear(); return render(); }
  if (a === 'move') return send({ t: 'move', dir: el.dataset.dir });
  if (a === 'flip') return send({ t: 'flip', id: +el.dataset.id });
  if (a === 'liar') { if (confirm('이 사람이 거짓말을 했다고 고를까요?')) send({ t: 'liar', sid: +el.dataset.sid }); return; }
  if (a === 'askp') return send({ t: 'ask', sid: +$('#askWho').value, preset: el.dataset.k });
  if (a === 'askf') { const q = $('#askQ').value.trim(); if (!q) return; $('#askQ').value = ''; return send({ t: 'ask', sid: +$('#askWho').value, q }); }
  if (a === 'accuse') return send({ t: 'accuse', reason: $('#reason').value });
  if (a === 'newgame') { if (V && V.phase === 'lobby' && ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'leave' })); wantClose = true; store('fg_code', null); ws?.close(); V = null; ui = { notes: false, elim: new Set(), sections: {}, introPage: 0, fold: {} }; recLoaded = false; history.replaceState(null, '', '/'); return render(); }
});

document.addEventListener('change', (e) => {
  const s = e.target.closest('[data-pick]');
  if (!s || !V?.r) return;
  const mine = { ...(V.r.mine || {}) };
  const k = s.dataset.pick;
  mine[k] = k === 'culprit' ? (s.value === '' ? null : +s.value) : (s.value || null);
  send({ t: 'pick', culprit: mine.culprit ?? null, place: mine.place ?? null, method: mine.method ?? null });
});

let wake = null;
async function requestWake() { try { if (!wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } } catch { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake = null; requestWake(); } });

// ---------- 타이머 ----------
setInterval(() => {
  const t = V?.timer, el = $('#timer');
  if (!t) { el.textContent = ''; el.className = ''; return; }
  if (t.overtime) { el.textContent = '연장전'; el.className = 'ot'; return; }
  const left = Math.max(0, t.endsAt - (Date.now() + offset));
  const m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
  el.textContent = `${m}:${String(s).padStart(2, '0')}`;
  el.className = left < 60000 ? 'low' : '';
}, 250);

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function shuffleA(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

// 앱 설치용 서비스 워커
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => { }));

// 시작
(function boot() {
  const params = new URLSearchParams(location.search);
  const saved = localStorage.getItem('fg_code');
  const code = (params.get('code') || saved || '').toUpperCase();
  // 앱을 다시 열어 주소에 방 코드가 없어도, 하던 방이 있으면 그 자리로 돌아간다
  if (code && saved === code && localStorage.getItem('fg_pid_' + code)) {
    if (!params.get('code')) history.replaceState(null, '', '/?code=' + code);
    connect(code);
  }
  render();
})();
