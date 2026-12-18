// 서버 방 로직을 실제 Durable Object 없이 돌려 보는 전체 게임 시뮬레이션
import { GameRoom } from '../src/room.js';
globalThis.WebSocketPair = class {};
import { writeFileSync } from 'node:fs';
const CAP = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function game(profiles, opts = {}) {
  const ctx = { storage: { get: async () => null, put: async () => {} }, blockConcurrencyWhile: f => f() };
  const room = new GameRoom(ctx, {});
  clearInterval(room.tickTimer);
  await sleep(0);
  room.s = room.freshState('TEST');
  const socks = profiles.map((p, i) => ({ i, msgs: [], send(x) { this.msgs.push(JSON.parse(x)); } }));
  for (const [i, ws] of socks.entries()) { room.sockets.set(ws, null); await room.onMessage(ws, JSON.stringify({ t: 'join', ...profiles[i] })); }
  const S = room.s;
  const pidOf = ws => room.sockets.get(ws);
  const wsOf = pid => socks.find(w => pidOf(w) === pid);
  const send = (pidOrWs, m) => room.onMessage(typeof pidOrWs === 'string' ? wsOf(pidOrWs) : pidOrWs, JSON.stringify(m));
  const views = () => { for (const w of socks) { const v = room.viewFor(pidOf(w)); if (CAP.length < 1500) CAP.push(JSON.parse(JSON.stringify(v))); } };
  const lastState = w => [...w.msgs].reverse().find(m => m.t === 'state').v;
  // 연결 상태: ping 전에는 보통, 빠른 ping은 좋음, 느린 ping은 약함
  await send(socks[0], { t: 'ping', c: 1, rtt: 50 });
  if (len => 0, room.viewFor(pidOf(socks[0])).players[0].net !== 'good') throw new Error('net good');
  if (socks.length > 1) {
    await send(socks[1], { t: 'ping', c: 1, rtt: 2000 });
    if (room.viewFor(pidOf(socks[0])).players[1].net !== 'weak') throw new Error('net weak');
    if (!socks[0].msgs.some(m => m.t === 'pong')) throw new Error('no pong');
  }
  // 화면을 내렸다 돌아오기: 소켓이 끊겨도 자리는 그대로, 같은 pid로 다시 들어오면 같은 사람
  const rejoin = async (idx) => {
    const old = socks[idx], pid = pidOf(old);
    room.onClose(old);
    if (!S.players.some(p => p.id === pid)) throw new Error('seat lost on close in ' + S.phase);
    const nw = { i: idx, msgs: [], send(x) { this.msgs.push(JSON.parse(x)); } };
    room.sockets.set(nw, null);
    await room.onMessage(nw, JSON.stringify({ t: 'join', pid }));
    if (pidOf(nw) !== pid) throw new Error('rejoin got new pid');
    const st = nw.msgs.find(m => m.t === 'state');
    if (!st || st.v.phase !== S.phase) throw new Error('no state after rejoin');
    if (nw.msgs.some(m => m.t === 'err')) throw new Error('err on rejoin');
    socks[idx] = nw;
  };
  if (socks.length > 1) {
    await rejoin(1);
    // 오래 안 돌아온 사람만 대기실에서 빠진다
    const pid1 = pidOf(socks[1]);
    room.onClose(socks[1]);
    room.tick();
    if (!S.players.some(p => p.id === pid1)) throw new Error('pruned too early');
    S.players.find(p => p.id === pid1).goneAt = Date.now() - 11 * 60000;
    room.tick();
    if (S.players.some(p => p.id === pid1)) throw new Error('not pruned after grace');
    // 다시 들어오면 새 자리
    const nw = { i: 1, msgs: [], send(x) { this.msgs.push(JSON.parse(x)); } };
    room.sockets.set(nw, null);
    await room.onMessage(nw, JSON.stringify({ t: 'join', pid: pid1, ...profiles[1] }));
    if (!pidOf(nw) || nw.msgs.some(m => m.t === 'err')) throw new Error('rejoin after prune');
    socks[1] = nw;
  }
  await send(socks[0], { t: 'start' });
  if (S.phase !== 'intro') throw new Error('no intro');
  if (opts.abort) {
    if (socks.length > 1) { await send(socks[1], { t: 'endgame' }); if (S.phase === 'end') throw new Error('non-host ended'); }
    await send(socks[0], { t: 'endgame' });
    if (S.phase !== 'end' || !S.aborted) throw new Error('host end failed');
    const v = room.viewFor(pidOf(socks[0]));
    if (!v.end || !v.r.answer) throw new Error('end view after abort');
    return { aborted: true };
  }
  views();
  const readyAll = async () => { for (const w of socks) await send(w, { t: 'ready' }); };
  const cs = S.case;
  const leak = (v) => {
    const txt = JSON.stringify(v);
    if (v.phase !== 'end' && txt.includes('"culprit":' + cs.culprit + ',') && !txt.includes('"picks"')) throw new Error('culprit leak');
  };
  await readyAll();
  // 방 1
  if (S.phase !== 'room' || S.roomIdx !== 0) throw new Error('room1 not entered');
  views();
  for (const w of socks) leak(lastState(w));
  if (opts.auto) {
    S.timer.endsAt = Date.now() - 1; room.tick();
    for (let k = 1; k <= 3; k++) { S.timer.otStart = Date.now() - k * 60000 - 10; room.tick(); }
    if (S.phase !== 'result') throw new Error('autoSolve r1 failed');
  } else {
    // 방 안에서 끊겼다 돌아오기
    await rejoin(0);
    if (S.phase !== 'room' || S.roomIdx !== 0) throw new Error('kicked from room');
    const r = S.rooms.r1;
    // 다른 사람 물건 누르기 = 헛손질
    const other = r.scene.find(x => x.owner && x.owner !== pidOf(socks[0]));
    if (other) { const before = S.timer.endsAt; await send(socks[0], { t: 'tap', x: other.x, y: other.y }); if (S.timer.endsAt >= before) throw new Error('miss not penalized'); }
    for (const it of r.scene.filter(x => x.owner)) await send(it.owner, { t: 'tap', x: it.x, y: it.y });
    if (r.scene.some(x => x.owner && !r.found[x.id])) throw new Error('item not found by tap');
    for (const k of r.keyItems) if (!(S.notes[k.owner] || []).some(n => n.includes(String(k.digit)))) throw new Error('digit note missing');
    for (const c of r.clues) if (!Object.values(S.notes).flat().some(n => n.includes(c))) throw new Error('clue note missing');
    await send(socks[1 % socks.length], { t: 'lock', code: '0000' === r.code ? '1111' : '0000' });
    await send(socks[0], { t: 'lock', code: r.code });
  }
  if (S.phase !== 'result') throw new Error('r1 not cleared');
  views(); await readyAll();
  // 방 2
  views();
  { const r = S.rooms.r2;
    for (const w of socks) { const v = lastState(w).r; if (!v.before && !v.after) throw new Error('no photo'); }
    for (const [si, sc] of r.scenes.entries()) for (const d of sc.diffs) await send(sc.pair[0], { t: 'spot', si, x: d.x + 3, y: d.y - 3 });
    if (S.phase !== 'room') throw new Error('r2 cleared before elim');
    await send(socks[0], { t: 'elim', ids: [cs.culprit] });
    await send(socks[0], { t: 'elim', ids: r.elimAnswer });
  }
  if (S.phase !== 'result') throw new Error('r2 not cleared');
  if (!Object.values(S.notes).flat().some(n => n.includes('단추'))) throw new Error('button evidence note missing');
  views(); await readyAll();
  // 방 3
  { const r = S.rooms.r3;
    const bfs = (mz, from, to) => {
      const w = mz.w, prev = { [from]: -1 }, q = [from];
      while (q.length) { const c = q.shift(); for (const [b, dx, dy] of [[1,0,-1],[2,1,0],[4,0,1],[8,-1,0]]) if (mz.cells[c] & b) { const n = c + dy * w + dx; if (!(n in prev)) { prev[n] = c; q.push(n); } } }
      const path = []; for (let c = to; c !== from; c = prev[c]) path.unshift(c); return path;
    };
    const walk = async (sg, path) => { const w = sg.maze.w; for (const n of path) { const d = n - sg.pos; const dir = d === 1 ? 'right' : d === -1 ? 'left' : d === w ? 'down' : 'up'; await send(sg.drv, { t: 'move', dir }); } };
    for (const [k, lanes] of r.rounds.entries()) {
      if (r.round !== k) throw new Error('round order ' + r.round + ' ' + k);
      views();
      if (lanes.length > 1) {
        // 레버 없이 출구 앞까지 가면 막혀야 한다
        const a = lanes[0], mzA = a.maze;
        const toGoal = bfs(mzA, a.pos, mzA.goal);
        await walk(a, toGoal.slice(0, -1));
        await walk(a, toGoal.slice(-1));
        if (a.pos === mzA.goal || a.done) throw new Error('exited without levers');
        // 걷는 사람 연결이 끊기면 지도 담당이 대신 걷는다
        if (k === 1) {
          const b = lanes[1];
          if (b.nav !== b.drv) {
            const ws = [...room.sockets.entries()].find(([, p]) => p === b.drv)[0];
            room.sockets.set(ws, null);
            const p0 = b.pos, mz = b.maze, dir = (mz.cells[p0] & 2) ? 'right' : 'down';
            await send(b.nav, { t: 'move', dir });
            if (b.pos === p0) throw new Error('nav could not walk for away walker');
            room.sockets.set(ws, b.drv);
          }
        }
        // 각 팀 레버 당기기
        for (const sg of lanes) { await walk(sg, bfs(sg.maze, sg.pos, sg.lever)); if (!sg.leverPulled) throw new Error('lever not pulled'); }
        if (!lanes.every(sg => sg.gateOpen)) throw new Error('gate not opened');
        if (k === 0) { const v = lastState(socks.find(w => true)).r; if (!v.rounds) throw new Error('no rounds view'); }
      }
      await walk(lanes[0], bfs(lanes[0].maze, lanes[0].pos, lanes[0].maze.goal));
      if (!lanes[0].done) throw new Error('lane 0 not done');
      if (lanes.length > 1) { views(); await walk(lanes[1], bfs(lanes[1].maze, lanes[1].pos, lanes[1].maze.goal)); }
      if (!lanes.every(sg => sg.done)) throw new Error('round not done');
      // 라운드 2는 역할이 바뀐다
      if (k === 1 && r.rounds[0][0].nav === r.rounds[1][0].nav && r.rounds[0][0].nav !== r.rounds[0][0].drv) throw new Error('roles not swapped');
    }
    if (!r.elimDone) await send(socks[0], { t: 'elim', ids: r.elimAnswer });
  }
  if (S.phase !== 'result') throw new Error('r3 not cleared');
  views(); await readyAll();
  // 방 4
  { const r = S.rooms.r4;
    const byPair = {};
    r.cards.forEach(c => (byPair[c.pair] ||= []).push(c));
    for (const cards of Object.values(byPair)) { await send(cards[0].owner, { t: 'flip', id: cards[0].id }); views(); await send(cards[1].owner, { t: 'flip', id: cards[1].id }); }
    const liarNote = Object.values(S.notes).flat().some(n => n.includes('아무도 없었어요'));
    if (!liarNote) throw new Error('liar note missing');
    const wrong = cs.suspects.find(x => x.id !== cs.culprit).id;
    await send(socks[0], { t: 'liar', sid: wrong });
    await send(socks[0], { t: 'liar', sid: cs.culprit });
  }
  if (S.phase !== 'result') throw new Error('r4 not cleared');
  views(); await readyAll();
  // 방 5
  views();
  { const r = S.rooms.r5;
    for (const g of r.games) { await send(g.owner, { t: 'mg', game: g.game, ok: false }); await send(g.owner, { t: 'mg', game: g.game, ok: true }); }
    const chunks = r.games.map(g => g.chunk).join('');
    if ([...chunks].sort().join('') !== [...cs.hide.n.replace(/\s/g, '')].sort().join('')) throw new Error('chunks wrong');
  }
  if (S.phase !== 'result') throw new Error('r5 not cleared');
  views(); await readyAll();
  // 마지막
  if (S.phase !== 'final') throw new Error('final not entered');
  views();
  await send(socks[0], { t: 'ask', sid: 0, preset: 'where' });
  await send(socks[0], { t: 'ask', sid: cs.hearer, preset: 'noise' });
  await send(socks[0], { t: 'ask', sid: 0, q: '자유 질문' }); // AI 없음 → 거절
  for (const w of socks) await send(w, { t: 'pick', culprit: cs.culprit, place: cs.hideOptions.find(h => h.n !== cs.hide.n).n, method: cs.method.n });
  await send(socks[0], { t: 'accuse', reason: '' });
  if (S.phase !== 'final' || S.fin.tries !== 1) throw new Error('wrong accuse not handled');
  for (const w of socks) await send(w, { t: 'pick', culprit: cs.culprit, place: cs.hide.n, method: cs.method.n });
  await send(socks[0], { t: 'accuse', reason: '단추 색과 발자국이 맞아요' });
  await sleep(20);
  if (S.phase !== 'end') throw new Error('not ended');
  views();
  const v = lastState(socks[0]);
  return { total: v.end.total, title: v.end.title, results: S.results.map(r => r.stars).join(''), q: S.interrog.qa.length };
}

const fam = [
  { name: '아빠', age: 'adult', diff: 3 }, { name: '첫째', age: 'mid', diff: 2 },
  { name: '둘째', age: 'high', diff: 2 }, { name: '막내', age: 'low', diff: 1 },
];
const runs = [];
for (let i = 0; i < 40; i++) runs.push(await game(fam));
for (let i = 0; i < 20; i++) runs.push(await game(fam.slice(0, 1 + (i % 4)).map(p => ({ ...p, diff: 1 + (i % 3) }))));
console.log(runs.slice(0, 3), 'auto:', await game(fam, { auto: true }).catch(e => 'ERR ' + e.message));
console.log("abort:", JSON.stringify(await game(fam, { abort: true })));
if (process.env.CAPTURE) writeFileSync(process.env.CAPTURE, JSON.stringify(CAP));
console.log('sim ok', runs.length);
process.exit(0);
