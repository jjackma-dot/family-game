// 판마다 새 사건과 방 문제를 만드는 코드. 정답은 서버에만 남는다.
import { ICONS, makeHall } from './hidden.js';
import { ITEMS, CARD_SYMBOLS, SUSPECTS, COLORS, SHOES, ALIBI_PLACES, HIDE_PLACES, METHODS } from './content.js';

export const rnd = (n) => Math.floor(Math.random() * n);
export const pick = (a) => a[rnd(a.length)];
export function shuffle(a) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function avgDiff(players) {
  const s = players.reduce((a, p) => a + p.diff, 0) / Math.max(1, players.length);
  return clamp(Math.round(s), 1, 3);
}

// ---------- 사건 ----------
export function makeCase(players) {
  const avg = avgDiff(players);
  const n = [3, 4, 5][avg - 1];
  const sus = shuffle(SUSPECTS).slice(0, n).map((s, i) => ({ id: i, ...s }));
  const culprit = rnd(n);
  const others = shuffle(sus.filter(s => s.id !== culprit).map(s => s.id));
  const e2 = others.slice(0, n === 5 ? 2 : 1);           // 서재(단추)에서 제외될 사람
  const e3 = n >= 4 ? others.slice(e2.length, e2.length + 1) : []; // 정원(발자국)에서 제외될 사람
  const innocentLeft = others.find(id => !e2.includes(id) && !e3.includes(id));

  const colors = shuffle(COLORS);
  const C = colors[0];
  let ci = 1;
  const shoes = shuffle(SHOES);
  const S = shoes[0];
  let si = 1;
  for (const s of sus) {
    s.color = e2.includes(s.id) ? colors[ci++] : C;
    s.shoe = e3.includes(s.id) ? shoes[si++] : (e2.includes(s.id) ? pick(SHOES) : S);
  }
  // 알리바이: 무고한 사람은 서로 다른 곳에 진짜로 있었고, 범인은 빈 곳에 있었다고 거짓말
  const places = shuffle(ALIBI_PLACES);
  let pi = 0;
  for (const s of sus) {
    if (s.id === culprit) continue;
    s.truth = places[pi]; s.claim = places[pi]; pi++;
  }
  const culp = sus[culprit];
  culp.claim = places[pi];
  culp.truth = { n: '서재', doing: '태엽 상자를 열고 있었다' };

  const hide = pick(HIDE_PLACES);
  const method = pick(METHODS);
  const hearer = innocentLeft ?? others[0];
  return {
    n, avg, suspects: sus, culprit, e2, e3, innocentLeft,
    button: C, footprint: S, hide, method, hearer,
    hideOptions: shuffle([hide, ...shuffle(HIDE_PLACES.filter(h => h !== hide)).slice(0, 3)]),
    methodOptions: METHODS,
  };
}

// ---------- 방 1: 숨은그림찾기 + 순서 추리 ----------
function permutations(a) {
  if (a.length <= 1) return [a];
  const out = [];
  a.forEach((v, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).forEach(p => out.push([v, ...p])));
  return out;
}

export function makeOrderClues(order, labels, withKeys = false) {
  // order: 키 번호들의 실제 순서. labels[k]: 화면에 보일 이름
  const pos = {}; order.forEach((k, i) => pos[k] = i);
  const keys = order.slice();
  const all = permutations(keys);
  const cands = [];
  for (const a of keys) for (const b of keys) if (a !== b) {
    if (pos[a] < pos[b]) cands.push({ ks: [a, b], txt: `${labels[a]} 숫자는 ${labels[b]} 숫자보다 앞이에요.`, ok: p => p.indexOf(a) < p.indexOf(b) });
    if (pos[b] === pos[a] + 1) cands.push({ ks: [a, b], txt: `${labels[a]} 숫자 바로 다음이 ${labels[b]} 숫자예요.`, ok: p => p.indexOf(b) === p.indexOf(a) + 1 });
  }
  for (const a of keys) {
    if (pos[a] === 0) cands.push({ ks: [a], txt: `${labels[a]} 숫자가 맨 앞이에요.`, ok: p => p[0] === a });
    if (pos[a] === 3) cands.push({ ks: [a], txt: `${labels[a]} 숫자가 맨 끝이에요.`, ok: p => p[3] === a });
  }
  const sh = shuffle(cands);
  const chosen = [];
  let remaining = all;
  for (const c of sh) {
    const next = remaining.filter(c.ok);
    if (next.length < remaining.length) { chosen.push(c); remaining = next; }
    if (remaining.length === 1) break;
  }
  // 군더더기 빼기
  for (let i = chosen.length - 1; i >= 0; i--) {
    const without = chosen.filter((_, j) => j !== i);
    if (all.filter(p => without.every(c => c.ok(p))).length === 1) chosen.splice(i, 1);
  }
  return withKeys ? chosen.map(c => ({ txt: c.txt, ks: c.ks })) : chosen.map(c => c.txt);
}

const POS = ['첫째', '둘째', '셋째', '넷째'];
// 자물쇠 번호에 대해 참인 확인 힌트들
export function makeCheckHints(code, order, labels) {
  const d = [...code].map(Number);
  const out = [];
  d.forEach((v, i) => {
    out.push(`${POS[i]} 자리 숫자는 ${v % 2 ? '홀수' : '짝수'}예요.`);
    out.push(`${POS[i]} 자리 숫자는 ${v >= 5 ? '5 이상' : '5보다 작아'}요.`.replace('5 이상요', '5 이상이에요'));
  });
  out.push(`네 자리 숫자를 모두 더하면 ${d.reduce((a, b) => a + b, 0)}이에요.`);
  order.forEach((k, i) => {
    const wrong = shuffle([0, 1, 2, 3].filter(j => j !== i))[0];
    out.push(`${labels[k]} 숫자는 ${POS[wrong]} 자리가 아니에요.`);
  });
  const extra = [];
  d.forEach((v, i) => { for (let x = 0; x < 10; x++) if (x !== v) extra.push(`${POS[i]} 자리 숫자는 ${x}이(가) 아니에요.`); });
  return [...shuffle(out), ...shuffle(extra)];
}

export function makeRoom1(players) {
  const P = players.length;
  const bank = shuffle(ICONS);
  // 1) 키 물건 4개: 사람마다 돌아가며 1개씩 (3명이면 한 명이 2개)
  const keyIcons = [0, 1, 2, 3].map(j => ({ ic: bank.pop(), owner: players[j % P].id }));
  const order = shuffle([0, 1, 2, 3]);
  const digits = keyIcons.map(() => rnd(10));
  const code = order.map(j => digits[j]).join('');
  const labels = keyIcons.map(q => q.ic.n);
  const clueObjs = makeOrderClues(order, labels, true);
  const clues = clueObjs.map(c => c.txt);
  // 2) 순서 단서는 그 단서에 나온 숫자의 주인이 아닌 사람에게, 고르게
  const load = Object.fromEntries(players.map(p => [p.id, 0]));
  const clueOwner = clueObjs.map(c => {
    const owners = c.ks.map(j => keyIcons[j].owner);
    let cand = players.filter(p => !owners.includes(p.id));
    if (!cand.length) cand = players;
    cand = cand.slice().sort((a, b) => load[a.id] - load[b.id]);
    load[cand[0].id]++;
    return cand[0].id;
  });
  // 3) 사람마다 물건 수: 난이도 기본값, 모자라면 키+단서+힌트 1개가 들어가게 늘림
  const objs = [];
  const want = {};
  players.forEach(p => {
    const keys = keyIcons.filter(q => q.owner === p.id);
    want[p.id] = Math.max([4, 5, 6][p.diff - 1], keys.length + load[p.id] + 1);
    keys.forEach(q => objs.push({ k: q.ic.k, n: q.ic.n, r: q.ic.r, diff: p.diff, owner: p.id }));
    for (let j = keys.length; j < want[p.id]; j++) { const ic = bank.pop(); objs.push({ k: ic.k, n: ic.n, r: ic.r, diff: p.diff, owner: p.id }); }
  });
  const decoyN = Math.min(6, bank.length);
  for (let j = 0; j < decoyN; j++) { const ic = bank.pop(); objs.push({ k: ic.k, n: ic.n, r: ic.r, diff: 1 + (j % 3), owner: null }); }
  const { svg, placed } = makeHall(shuffle(objs));
  const scene = placed.map((o, i) => ({ id: i, k: o.k, n: o.n, r: o.r, x: o.x, y: o.y, s: o.s, owner: o.owner }));
  const keyItems = keyIcons.map((q, j) => { const it = scene.find(o => o.k === q.ic.k); return { id: it.id, k: it.k, n: it.n, owner: q.owner, digit: digits[j] }; });
  // 4) 키 아닌 물건마다 순서 단서 또는 확인 힌트
  const info = {};
  const free = id => scene.filter(o => o.owner === id && !keyItems.some(q => q.id === o.id) && !info[o.id]);
  clues.forEach((txt, j) => {
    let it = free(clueOwner[j])[0];
    if (!it) { const alt = players.find(p => free(p.id).length); if (alt) { clueOwner[j] = alt.id; it = free(alt.id)[0]; } }
    if (it) info[it.id] = { kind: 'clue', txt };
  });
  const hints = makeCheckHints(code, order, labels);
  let h = 0;
  for (const o of shuffle(scene.filter(o => o.owner))) if (!keyItems.some(q => q.id === o.id) && !info[o.id]) info[o.id] = { kind: 'hint', txt: hints[h++ % hints.length] };
  return { svg, scene, keyItems, order, code, clues, clueOwner, info, found: {}, tries: [] };
}

// ---------- 방 2: 틀린그림찾기 ----------
function makeSpotScene(nDiff, hard, evidences) {
  const cells = shuffle([...Array(16).keys()]);
  const objCells = cells.slice(0, 12), freeCells = cells.slice(12);
  const pool = shuffle(ITEMS);
  const cellXY = c => ({ x: 38 + (c % 4) * 75 + rnd(20) - 10, y: 38 + Math.floor(c / 4) * 75 + rnd(20) - 10 });
  const before = objCells.map((c, i) => ({ id: i, e: pool[i].e, n: pool[i].n, ...cellXY(c), s: 32 + rnd(10), f: '' }));
  const after = before.map(o => ({ ...o }));
  const diffs = [];
  let fi = 0;
  for (const ev of evidences) {
    const p = cellXY(freeCells[fi++]);
    after.push({ id: 100 + diffs.length, e: ev.e, n: ev.n, ...p, s: 30, f: '' });
    diffs.push({ x: p.x, y: p.y, r: 30, label: ev.label, evidence: ev.kind });
  }
  const kinds = hard ? ['remove', 'swap', 'move', 'grow', 'tint', 'tint'] : ['remove', 'swap', 'move', 'grow'];
  const targets = shuffle(after.slice(0, 12));
  let ti = 0;
  let spare = pool.slice(12);
  while (diffs.length < nDiff && ti < targets.length) {
    const o = targets[ti++];
    const kind = pick(kinds);
    if (kind === 'remove') {
      o.gone = true;
      diffs.push({ x: o.x, y: o.y, r: 30, label: `${o.n}이(가) 사라졌어요` });
    } else if (kind === 'swap') {
      const s = spare.shift();
      diffs.push({ x: o.x, y: o.y, r: 30, label: `${o.n}이(가) ${s.n}(으)로 바뀌었어요` });
      o.e = s.e; o.n = s.n;
    } else if (kind === 'move') {
      const ox = o.x, oy = o.y;
      o.x = clamp(o.x + (rnd(2) ? 28 : -28), 20, 280); o.y = clamp(o.y + (rnd(2) ? 18 : -18), 20, 280);
      diffs.push({ x: (ox + o.x) / 2, y: (oy + o.y) / 2, r: 42, label: `${o.n} 위치가 옮겨졌어요` });
    } else if (kind === 'grow') {
      o.s = Math.round(o.s * 1.45);
      diffs.push({ x: o.x, y: o.y, r: 34, label: `${o.n}이(가) 커졌어요` });
    } else {
      o.f = 'hue-rotate(120deg) saturate(1.6)';
      diffs.push({ x: o.x, y: o.y, r: 30, label: `${o.n} 색이 달라졌어요` });
    }
  }
  return { before, after: after.filter(o => !o.gone), diffs: diffs.map((d, i) => ({ ...d, id: i, found: false })) };
}

export function makeRoom2(players, cs) {
  const P = players.length;
  const pairs = [];
  for (let i = 0; i < P; i += 2) pairs.push(players.slice(i, i + 2).map(p => p.id));
  const btn = { kind: 'button', e: cs.button.e, n: '단추', label: `바닥에 떨어진 ${cs.button.n} 단추` };
  const trace = { kind: 'method', e: cs.method.e, n: '흔적', label: cs.method.trace };
  const scenes = pairs.map((pair, i) => {
    const afterHolder = players.find(p => p.id === pair[pair.length - 1]);
    const nDiff = [5, 7, 9][afterHolder.diff - 1];
    const evs = pairs.length === 1 ? [btn, trace] : (i === 0 ? [btn] : [trace]);
    return { pair, ...makeSpotScene(nDiff, afterHolder.diff === 3, evs) };
  });
  // 옷 색 표는 단추를 찾은 짝이 아닌 사람에게 보인다
  const colorViewers = pairs.length > 1 ? pairs[1] : players.map(p => p.id);
  return { scenes, colorViewers, elimAnswer: cs.e2.slice().sort(), elimDone: false };
}

// ---------- 방 3: 정원 미로 ----------
export function makeMaze(w, h) {
  // 칸마다 열린 방향 비트: 1 위, 2 오른쪽, 4 아래, 8 왼쪽
  const cells = new Array(w * h).fill(0);
  const seen = new Array(w * h).fill(false);
  const stack = [0]; seen[0] = true;
  const D = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]];
  while (stack.length) {
    const c = stack[stack.length - 1];
    const x = c % w, y = Math.floor(c / w);
    const opts = shuffle(D).filter(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[ny * w + nx]; });
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy, b, ob] = opts[0];
    const n = (y + dy) * w + (x + dx);
    cells[c] |= b; cells[n] |= ob; seen[n] = true; stack.push(n);
  }
  return { w, h, cells, start: 0, goal: w * h - 1 };
}

// 미로 안에서 출발→출구 길에서 2~4칸 벗어난 막다른 곳에 레버를 둔다
export function placeLever(mz) {
  const { w, cells, goal } = mz, N = cells.length;
  const B = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]];
  const nb = c => B.filter(([b]) => cells[c] & b).map(([, dx, dy]) => c + dy * w + dx);
  const prev = { 0: -1 }, q = [0];
  while (q.length) { const c = q.shift(); for (const n of nb(c)) if (!(n in prev)) { prev[n] = c; q.push(n); } }
  const path = new Set(); for (let c = goal; c !== -1; c = prev[c]) path.add(c);
  const off = new Array(N).fill(-1), q2 = [...path].filter(c => c !== goal); // 출구 뒤쪽 칸은 고르지 않는다
  for (const c of path) off[c] = 0;
  while (q2.length) { const c = q2.shift(); for (const n of nb(c)) if (off[n] < 0) { off[n] = off[c] + 1; q2.push(n); } }
  const cand = [];
  for (let c = 1; c < N; c++) if (c !== goal && off[c] > 0) cand.push(c);
  if (!cand.length) { const all = [...path].filter(c => c !== 0 && c !== goal); return all[Math.floor(all.length / 2)] ?? goal; }
  const dead = c => nb(c).length === 1;
  const score = c => Math.abs(off[c] - 3) - (dead(c) ? 0.5 : 0);
  const best = Math.min(...cand.map(score));
  const pool = cand.filter(c => score(c) === best);
  return pool[Math.floor(Math.random() * pool.length)];
}

// ---------- 방 3: 정원 미로 (두 팀 동시, 서로의 레버) ----------
export function makeRoom3(players, cs) {
  const teams = [];
  for (let i = 0; i < players.length; i += 2) teams.push(players.slice(i, i + 2));
  const two = teams.length > 1;
  const finds = two
    ? [[`진흙 발자국: ${cs.footprint.e} ${cs.footprint.n}`, '장미 덤불에 걸린 실밥 한 가닥'],
       ['정원 창고 열쇠 (창고 안에 시계탑 지도가 있어요)', '깨진 화분 조각']]
    : [[`진흙 발자국: ${cs.footprint.e} ${cs.footprint.n}`], ['정원 창고 열쇠 (창고 안에 시계탑 지도가 있어요)']];
  const rounds = [0, 1].map(k => teams.map((t, ti) => {
    const nav = t[k % t.length].id, drv = t[(k + 1) % t.length].id;
    const d = players.find(p => p.id === drv).diff;
    const size = [5, 6, 7][d - 1];
    const maze = makeMaze(size, size);
    return {
      team: ti, nav, drv, maze, pos: 0, fog: d === 3 ? 1 : 2,
      lever: two ? placeLever(maze) : -1, leverPulled: !two, gateOpen: !two,
      find: { label: finds[k][ti] }, done: false, viewers: [...new Set([nav, drv])],
    };
  }));
  return { rounds, round: 0, elimAnswer: cs.e3.slice().sort(), elimDone: cs.e3.length === 0 };
}

// ---------- 방 4: 같은 그림 맞추기 + 알리바이 ----------
export function makeRoom4(players, cs) {
  const hands = players.map(p => [3, 4, 5][p.diff - 1]);
  let total = hands.reduce((a, b) => a + b, 0);
  if (total % 2) { const i = players.reduce((bi, p, j) => (p.diff > players[bi].diff ? j : bi), 0); hands[i]++; total++; }
  const nPairs = total / 2;
  const syms = shuffle(CARD_SYMBOLS).slice(0, nPairs);
  const deck = shuffle(syms.flatMap((s, i) => [{ s, pair: i }, { s, pair: i }]));
  let k = 0;
  const cards = [];
  players.forEach((p, i) => { for (let j = 0; j < hands[i]; j++) { cards.push({ id: cards.length, owner: p.id, ...deck[k++], done: false }); } });

  const sus = cs.suspects;
  const required = [];
  for (const s of sus) {
    if (s.id === cs.culprit) {
      required.push(`11시 40분 ${s.claim.n}에는 아무도 없었어요. (${s.claim.proof})`);
    } else {
      required.push(`${s.role} ${s.name}은(는) 11시 40분에 ${s.truth.n}에서 ${s.truth.doing}. (${s.truth.proof})`);
    }
  }
  const flavor = shuffle([
    '박사는 11시 30분에 서재 문을 잠그고 잠자리에 들었어요.',
    '11시 45분쯤 복도의 촛불이 갑자기 꺼졌어요.',
    '자정 종이 울릴 때 저택 보안장치가 켜졌어요.',
    '식료품 창고의 치즈가 조금 없어졌어요. 아마 고양이 짓이에요.',
    '박사의 일기: "새벽 태엽은 내일 발표회에서 공개한다."',
    '정원 창고 열쇠는 늘 현관 열쇠걸이에 걸려 있어요.',
    '11시 50분에 누군가 계단을 급히 내려가는 소리가 났어요.',
    '응접실 괘종시계는 5분 빠르게 맞춰져 있어요.',
  ]);
  const notes = [];
  const req = shuffle(required);
  if (req.length > nPairs) {
    for (let i = 0; i < nPairs; i++) notes.push([]);
    req.forEach((r, i) => notes[i % nPairs].push(r));
  } else {
    req.forEach(r => notes.push([r]));
    while (notes.length < nPairs) notes.push([flavor[notes.length % flavor.length]]);
  }
  const noteByPair = shuffle(notes);
  const claims = sus.map(s => ({ sid: s.id, txt: `${s.role} ${s.name}: "저는 11시 40분에 ${s.claim.n}에 있었어요."` }));
  return { cards, noteByPair, claims, up: [], matched: {}, liarAnswer: cs.culprit, liarDone: false };
}

// ---------- 방 5: 시계탑 미니게임 ----------
const PREF = { low: ['shadow', 'simon', 'pendulum', 'pipe'], high: ['simon', 'shadow', 'pendulum', 'pipe'], mid: ['pendulum', 'simon', 'pipe', 'shadow'], adult: ['pipe', 'pendulum', 'simon', 'shadow'] };

export function splitChunks(word, k) {
  const chars = [...word.replace(/\s/g, '')];
  const out = [];
  for (let i = 0; i < k; i++) {
    const a = Math.round(i * chars.length / k), b = Math.round((i + 1) * chars.length / k);
    out.push(chars.slice(a, b).join(''));
  }
  return out;
}

export function makePipe(n) {
  // 왼쪽 가운데에서 오른쪽 가운데까지 이어지는 길을 만들고 조각을 돌려 놓는다
  const start = Math.floor(n / 2);
  let path = null;
  for (let t = 0; t < 200 && !path; t++) {
    const seen = new Set();
    const p = [[0, start]];
    seen.add(`0,${start}`);
    let ok = false;
    for (let s = 0; s < n * n * 2; s++) {
      const [x, y] = p[p.length - 1];
      if (x === n - 1 && y === start) { ok = true; break; }
      const opts = shuffle([[1, 0], [0, 1], [0, -1], [1, 0]]).map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !seen.has(`${a},${b}`));
      if (!opts.length) break;
      const nx = opts[0];
      seen.add(`${nx[0]},${nx[1]}`); p.push(nx);
    }
    if (ok) path = p;
  }
  // 칸별 연결 비트 (1 위, 2 오른쪽, 4 아래, 8 왼쪽)
  const grid = new Array(n * n).fill(0);
  const bit = (a, b) => (b[0] > a[0] ? 2 : b[0] < a[0] ? 8 : b[1] > a[1] ? 4 : 1);
  path.forEach((c, i) => {
    let m = 0;
    if (i === 0) m |= 8; else m |= bit(c, path[i - 1]);
    if (i === path.length - 1) m |= 2; else m |= bit(c, path[i + 1]);
    grid[c[1] * n + c[0]] = m;
  });
  for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = pick([5, 10, 3, 6, 12, 9]);
  // 처음부터 이어져 있으면 다시 돌린다
  let rot;
  do rot = grid.map(() => rnd(4)); while (pipeConnected({ n, tiles: grid, start }, rot));
  return { n, tiles: grid, rot, start };
}

function rotcw(m, r) { for (let i = 0; i < r; i++) m = ((m << 1) & 15) | (m >> 3); return m; }
export function pipeConnected(p, rot) {
  const n = p.n, mask = i => rotcw(p.tiles[i], rot[i]), start = p.start * n;
  if (!(mask(start) & 8)) return false;
  const seen = new Set([start]), q = [start];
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
  return seen.has(end) && !!(mask(end) & 2);
}

export function makeRoom5(players, cs) {
  const games = ['shadow', 'simon', 'pendulum', 'pipe'];
  const assign = {};
  const free = new Set(games);
  for (const p of players) {
    const g = PREF[p.age].find(x => free.has(x));
    if (g) { assign[g] = p.id; free.delete(g); }
  }
  let i = 0;
  for (const g of free) { assign[g] = players[i % players.length].id; i++; }
  const chunks = shuffle(splitChunks(cs.hide.n, 4));
  const list = games.map((g, j) => {
    const owner = assign[g];
    const d = players.find(p => p.id === owner).diff;
    const params = {
      shadow: { rounds: 3, options: [3, 4, 6][d - 1] },
      simon: { len: [4, 6, 8][d - 1] },
      pendulum: { hits: 3, zone: [0.30, 0.20, 0.12][d - 1], speed: [1.0, 1.3, 1.7][d - 1] },
      pipe: makePipe([3, 4, 5][d - 1]),
    }[g];
    return { game: g, owner, params, chunk: chunks[j], done: false };
  });
  return { games: list };
}
