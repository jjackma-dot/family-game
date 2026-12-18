// 게임 방 하나 = Durable Object 하나. 정답, 타이머, 별 계산을 모두 여기서 한다.
import { ICONS } from './hidden.js';
import { makeCase, makeRoom1, makeRoom2, makeRoom3, makeRoom4, makeRoom5, avgDiff, shuffle } from './gen.js';
import { aiStory, aiAnswer, aiHint, aiJudgeReason, aiEnding } from './ai.js';
import { ROOM_NAMES, AGE_NAMES, DIFF_NAMES } from './content.js';

const ROOM_MIN = [9, 7, 5];
const FINAL_MIN = 4;
const WRONG = [15, 30, 45];
const MISS = [3, 5, 8];
const HINT = [15, 30, 45];
const QUESTIONS = [5, 3, 2];
const TEAM = ['🟠 A팀', '🔵 B팀'];
const LOBBY_GRACE = 10 * 60000;
const AI_CAP = 80;

const PRESET_Q = {
  where: '11시 40분에 어디 있었나요?',
  noise: '자정쯤 이상한 소리를 들었나요?',
  color: '오늘 무슨 색 옷을 입었나요?',
  shoe: '신발 바닥은 무슨 무늬인가요?',
};

const FALLBACK_ROOMS = [
  '현관 홀이에요. 그림 곳곳에 물건이 숨어 있어요. 각자 내 목록의 물건을 찾아보세요!',
  '박사님의 서재예요. 감시카메라 사진 두 장을 비교하면 범인의 흔적이 보일 거예요.',
  '정원 미로예요. 두 팀이 동시에 미로를 풀어요. 서로의 레버를 당겨 줘야 둘 다 나갈 수 있어요.',
  '부엌과 식료품 창고예요. 카드 뒤에 숨은 쪽지로 거짓말쟁이를 찾아요.',
  '시계탑이에요. 톱니 네 개를 모두 맞추면 시계가 움직이고 비밀 글자가 나타나요.',
  '마지막 고발이에요. 용의자에게 질문하고, 범인과 숨긴 곳과 방법을 모두 맞춰 주세요!',
];

export class GameRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sockets = new Map(); // ws -> pid
    this.s = null;
    this.saveTimer = null;
    this.ctx.blockConcurrencyWhile(async () => {
      this.s = (await this.ctx.storage.get('state')) || null;
    });
    this.tickTimer = setInterval(() => this.tick(), 1000);
  }

  // ---------- 기본 ----------
  async fetch(req) {
    const url = new URL(req.url);
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const code = (url.searchParams.get('code') || '').toUpperCase();
    if (!this.s) this.s = this.freshState(code);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.sockets.set(server, null);
    server.addEventListener('message', (ev) => this.onMessage(server, ev.data).catch(e => this.sendTo(server, { t: 'err', msg: '서버 오류: ' + e.message })));
    server.addEventListener('close', () => this.onClose(server));
    server.addEventListener('error', () => this.onClose(server));
    return new Response(null, { status: 101, webSocket: client });
  }

  freshState(code) {
    return {
      code, phase: 'lobby', hostId: null, players: [], created: Date.now(),
      aiCalls: 0, roomIdx: -1, rooms: {}, timer: null, results: [], bonus: 0,
      ready: [], hintLv: {}, lastMiss: {}, log: [], notes: {}, story: null,
      interrog: null, picks: {}, fin: null, startedAt: null, endedAt: null,
    };
  }

  save() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.ctx.storage.put('state', this.s); }, 300);
  }

  sendTo(ws, obj) { try { ws.send(JSON.stringify(obj)); } catch { } }

  broadcast() {
    const now = Date.now();
    for (const [ws, pid] of this.sockets) if (pid) this.sendTo(ws, { t: 'state', now, v: this.viewFor(pid) });
    this.save();
  }

  toast(pids, msg, kind = 'info') {
    for (const [ws, pid] of this.sockets) if (pid && (!pids || pids.includes(pid))) this.sendTo(ws, { t: 'toast', msg, kind });
  }

  say(text, to = null) {
    this.s.log.push({ at: Date.now(), text, to });
    if (this.s.log.length > 60) this.s.log.splice(0, this.s.log.length - 60);
  }

  note(pids, text) {
    for (const pid of pids) {
      const l = (this.s.notes[pid] ||= []);
      if (!l.includes(text)) l.push(text);
    }
  }

  player(pid) { return this.s.players.find(p => p.id === pid); }
  connectedIds() { return [...new Set([...this.sockets.values()].filter(Boolean))]; }

  canAI() { return !!this.env.GEMINI_API_KEY && this.s.aiCalls < AI_CAP; }
  async ai(fn) { if (!this.canAI()) return null; this.s.aiCalls++; try { return await fn(); } catch { return null; } }

  onClose(ws) {
    const pid = this.sockets.get(ws);
    this.sockets.delete(ws);
    if (!this.s) return;
    // 화면을 내리거나 잠깐 끊겨도 자리는 그대로 둔다. 대기실에서 오래(10분) 안 돌아오면 그때 뺀다.
    const p = pid && this.player(pid);
    if (p && !this.connectedIds().includes(pid)) { p.goneAt = Date.now(); this.save(); }
    this.broadcast();
  }

  // ---------- 메시지 ----------
  async onMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (typeof m !== 'object' || !m) return;
    const s = this.s;
    if (m.t === 'join') return this.join(ws, m);
    if (m.t === 'ping') return this.onPing(ws, m);
    const pid = this.sockets.get(ws);
    if (!pid) return this.sendTo(ws, { t: 'err', msg: '먼저 입장해 주세요.' });
    const me = this.player(pid);
    if (!me) return;
    if (m.t === 'leave') {
      // 대기실에서 스스로 나가면 바로 자리를 비운다 (게임 중에는 자리를 남겨 둔다)
      if (s.phase === 'lobby') { me.goneAt = 0; this.sockets.delete(ws); s.players = s.players.filter(p => p.id !== pid); if (s.hostId === pid) s.hostId = s.players[0]?.id || null; this.save(); this.broadcast(); }
      return;
    }

    switch (m.t) {
      case 'update':
        if (s.phase !== 'lobby') return;
        this.applyProfile(me, m);
        return this.broadcast();
      case 'start':
        if (s.phase !== 'lobby' || pid !== s.hostId || s.players.length < 1) return;
        return this.startGame();
      case 'ready':
        return this.onReady(pid);
      case 'force':
        if (pid !== s.hostId) return;
        return this.advance();
      case 'hint':
        return this.onHint(pid);
      case 'endgame':
        // 게임 끝내기는 방장만
        if (pid !== s.hostId) return this.toast([pid], '게임 끝내기는 방장만 할 수 있어요.', 'bad');
        if (s.phase === 'lobby' || s.phase === 'end') return;
        return this.abortGame();
    }
    if (s.phase !== 'room' && s.phase !== 'final') return;
    const r = s.roomIdx;
    if (r === 0) return this.r1(pid, m);
    if (r === 1) return this.r2(pid, m);
    if (r === 2) return this.r3(pid, m);
    if (r === 3) return this.r4(pid, m);
    if (r === 4) return this.r5(pid, m);
    if (r === 5) return this.fin(pid, m);
  }

  // 연결 상태: 폰이 4초마다 ping을 보내고, 직전 왕복 시간(ms)을 함께 알려 준다
  onPing(ws, m) {
    this.sendTo(ws, { t: 'pong', c: m.c });
    const pid = this.sockets.get(ws);
    if (!pid) return;
    const net = (this.net ||= {});
    const before = this.netOf(pid);
    net[pid] = { at: Date.now(), rtt: Number.isFinite(m.rtt) ? Math.max(0, Math.min(60000, m.rtt)) : (net[pid]?.rtt ?? null) };
    if (this.netOf(pid) !== before) this.broadcast();
  }

  netOf(pid) {
    if (!this.connectedIds().includes(pid)) return 'off';
    const n = (this.net || {})[pid];
    if (!n) return 'ok';
    if (Date.now() - n.at > 12000) return 'weak';
    if (n.rtt === null) return 'ok';
    return n.rtt < 300 ? 'good' : n.rtt < 900 ? 'ok' : 'weak';
  }

  netSig() { return (this.s?.players || []).map(p => this.netOf(p.id)).join(','); }

  applyProfile(p, m) {
    if (typeof m.name === 'string') p.name = m.name.trim().slice(0, 8) || p.name;
    if (['low', 'high', 'mid', 'adult'].includes(m.age)) p.age = m.age;
    if ([1, 2, 3].includes(m.diff)) p.diff = m.diff;
  }

  pruneLobby(grace) {
    const s = this.s, now = Date.now(), on = this.connectedIds();
    const gone = s.players.filter(p => !on.includes(p.id) && p.goneAt && now - p.goneAt > grace);
    if (!gone.length) return false;
    s.players = s.players.filter(p => !gone.includes(p));
    if (!s.players.some(p => p.id === s.hostId)) s.hostId = (s.players.find(p => on.includes(p.id)) || s.players[0])?.id || null;
    this.broadcast();
    return true;
  }

  join(ws, m) {
    const s = this.s;
    let p = m.pid ? this.player(m.pid) : null;
    if (p) delete p.goneAt;
    // 방이 꽉 찼으면 2분 넘게 안 돌아온 사람 자리를 비운다
    if (!p && s.phase === 'lobby' && s.players.length >= 4) this.pruneLobby(2 * 60000);
    if (!p) {
      if (s.phase !== 'lobby') return this.sendTo(ws, { t: 'err', msg: '이미 시작한 방이에요. 새 방을 만들어 주세요.', fatal: true });
      if (s.players.length >= 4) return this.sendTo(ws, { t: 'err', msg: '이 방은 4명이 다 찼어요.', fatal: true });
      p = { id: crypto.randomUUID().slice(0, 8), name: '탐정', age: 'adult', diff: 2 };
      this.applyProfile(p, m);
      s.players.push(p);
      if (!s.hostId) s.hostId = p.id;
    }
    this.sockets.set(ws, p.id);
    this.sendTo(ws, { t: 'joined', pid: p.id, code: s.code });
    this.broadcast();
  }

  // ---------- 진행 ----------
  startGame() {
    const s = this.s;
    s.case = makeCase(s.players);
    s.avg = avgDiff(s.players);
    s.phase = 'intro';
    s.ready = [];
    s.startedAt = Date.now();
    const names = s.players.map(p => p.name);
    s.story = {
      intro: `${names.join(', ')} 탐정단, 어서 오세요! 저는 이 저택의 자동인형 틱톡이에요. 오늘 자정, 모리안 박사님의 발명품 '새벽 태엽'이 서재에서 사라졌어요. 보안장치가 모든 문을 잠가 버렸죠. 새벽 종이 울리기 전에 범인, 숨긴 곳, 훔친 방법을 밝혀야 정문이 열려요!`,
      suspects: s.case.suspects.map(x => `${x.role} ${x.name}입니다. 잘 부탁드려요.`),
      rooms: FALLBACK_ROOMS.slice(),
      ai: false,
    };
    this.broadcast();
    this.ai(() => aiStory(this.env, s.case, names)).then(out => {
      if (!out) return;
      s.story.intro = out.intro;
      if (Array.isArray(out.suspects) && out.suspects.length === s.case.suspects.length) s.story.suspects = out.suspects.map(String);
      s.story.rooms = out.rooms.slice(0, 6).map(String);
      s.story.ai = true;
      this.broadcast();
    });
  }

  onReady(pid) {
    const s = this.s;
    if (s.phase !== 'intro' && s.phase !== 'result') return;
    if (!s.ready.includes(pid)) s.ready.push(pid);
    const need = this.connectedIds();
    if (need.every(id => s.ready.includes(id))) return this.advance();
    this.broadcast();
  }

  advance() {
    const s = this.s;
    if (s.phase === 'intro' || s.phase === 'result') {
      s.ready = [];
      if (s.roomIdx >= 5) return;
      this.enterRoom(s.roomIdx + 1);
    }
  }

  enterRoom(i) {
    const s = this.s, cs = s.case, P = s.players;
    s.roomIdx = i;
    s.hintLv = {};
    s.lastHint = {};
    const limit = (i === 5 ? FINAL_MIN : ROOM_MIN[s.avg - 1]) * 60000;
    s.timer = { start: Date.now(), limit, endsAt: Date.now() + limit, overtime: false, otStart: 0, autoLv: 0, lastProgress: Date.now(), nudged: false };
    s.phase = i === 5 ? 'final' : 'room';
    if (i === 0) {
      s.rooms.r1 = makeRoom1(P);
    } else if (i === 1) {
      s.rooms.r2 = makeRoom2(P, cs);
    } else if (i === 2) {
      s.rooms.r3 = makeRoom3(P, cs);
    } else if (i === 3) {
      s.rooms.r4 = makeRoom4(P, cs);
    } else if (i === 4) {
      s.rooms.r5 = makeRoom5(P, cs);
    } else {
      s.interrog = { left: QUESTIONS[s.avg - 1], qa: [], hist: {} };
      s.picks = {};
      s.fin = { tries: 0, lastFeedback: null, done: false };
    }
    this.say(s.story.rooms[i] || FALLBACK_ROOMS[i]);
    this.broadcast();
  }

  progress() { const t = this.s.timer; if (t) { t.lastProgress = Date.now(); t.nudged = false; } }

  penalize(pid, kind) {
    const s = this.s, p = this.player(pid), t = s.timer;
    if (!t || !p) return;
    const now = Date.now();
    if (kind === 'miss') {
      if (now - (s.lastMiss[pid] || 0) < 3000) return;
      s.lastMiss[pid] = now;
    }
    const sec = (kind === 'miss' ? MISS : WRONG)[p.diff - 1];
    if (!t.overtime) t.endsAt -= sec * 1000;
    this.toast([pid], kind === 'miss' ? `헛손질! ${sec}초 줄었어요.` : `틀렸어요. ${sec}초 줄었어요.`, 'bad');
  }

  clearRoom() {
    const s = this.s, t = s.timer, now = Date.now();
    const left = t.endsAt - now;
    const stars = t.overtime ? 1 : (left >= t.limit * 0.4 ? 3 : 2);
    s.results[s.roomIdx] = { stars, used: Math.round((now - t.start) / 1000) };
    s.timer = null;
    s.phase = 'result';
    s.ready = [];
    this.say(`${ROOM_NAMES[s.roomIdx]} 통과! 별 ${stars}개를 받았어요.`);
    this.broadcast();
  }

  tick() {
    const s = this.s;
    if (s && s.phase === 'lobby') this.pruneLobby(LOBBY_GRACE);
    if (s && this.sockets.size) {
      const sig = this.netSig();
      if (sig !== this.lastNetSig) { const first = this.lastNetSig === undefined; this.lastNetSig = sig; if (!first) this.broadcast(); }
    }
    if (!s || !s.timer || (s.phase !== 'room' && s.phase !== 'final')) return;
    const t = s.timer, now = Date.now();
    let changed = false;
    if (!t.overtime && now >= t.endsAt) {
      t.overtime = true; t.otStart = now; t.autoLv = 0;
      this.say('시간이 다 됐어요! 연장전이에요. 1분마다 제가 조금씩 도와드릴게요.');
      changed = true;
    }
    if (t.overtime) {
      const lv = Math.floor((now - t.otStart) / 60000);
      if (lv > t.autoLv && t.autoLv < 3) {
        t.autoLv = lv;
        if (lv >= 3) { this.autoSolve(); return; }
        this.say(`틱톡의 도움: ${this.hints(s.roomIdx)[lv]}`);
        changed = true;
      }
    } else if (now - t.lastProgress > 90000 && !t.nudged) {
      t.nudged = true;
      this.say(`틱톡: ${this.hints(s.roomIdx)[0]} 막히면 힌트 버튼을 눌러도 돼요.`);
      changed = true;
    }
    const r4 = s.rooms.r4;
    if (s.roomIdx === 3 && r4 && r4.up.length === 1 && now - r4.up[0].at > 10000) { r4.up = []; changed = true; }
    if (changed) this.broadcast();
  }

  // ---------- 힌트 ----------
  hints(i) {
    const s = this.s, cs = s.case;
    const name = id => { const x = cs.suspects[id]; return `${x.role} ${x.name}`; };
    switch (i) {
      case 0: {
        const r = s.rooms.r1;
        return [
          '그림을 두 번 누르면 크게 보여요. 벽지 무늬, 가구 가장자리, 외투와 화분 뒤, 바닥 결 사이를 살펴보세요. 물건은 뒤집히거나 돌아가 있을 수 있어요.',
          '물건마다 🔑 숫자, 📜 순서 단서, 💡 확인 힌트 중 하나가 숨어 있어요. 찾은 것은 수첩에 적히니 서로 읽어 주세요.',
          `번호 앞 두 자리는 ${r.code.slice(0, 2)}예요.`,
        ];
      }
      case 1: {
        const r = s.rooms.r2;
        return [
          '사건 전 사진과 사건 후 사진을 가진 사람끼리 왼쪽 위부터 하나씩 말로 비교해 보세요.',
          '떨어진 단추 색과 용의자 옷 색 표를 가진 사람이 서로 맞춰 보세요. 단추와 옷 색이 다른 사람은 범인이 아니에요.',
          `제외할 사람: ${r.elimAnswer.map(name).join(', ')}`,
        ];
      }
      case 2: {
        const r = s.rooms.r3;
        return [
          '지도 보는 사람이 "위, 아래, 왼쪽, 오른쪽"처럼 짧게 한 번에 하나씩 알려 주세요. 🔧 레버부터 들렀다가 🚪로 가요.',
          '레버를 당기면 상대 팀 출구가 열려요. 당겼다고 큰 소리로 알려 주세요. 먼저 나간 팀은 상대 팀 지도를 보고 도와줄 수 있어요.',
          '1라운드에서 나온 발자국 무늬와 신발 표를 비교해 보세요. 무늬가 다른 사람은 범인이 아니에요.',
          r.elimAnswer.length ? `제외할 사람: ${r.elimAnswer.map(name).join(', ')}` : '이번 방은 미로만 빠져나가면 돼요. 출구는 오른쪽 아래예요.',
        ];
      }
      case 3:
        return [
          '카드를 뒤집으면 무슨 그림인지 소리 내어 말하고, 같은 그림을 가진 사람이 바로 뒤집어요.',
          '용의자들의 말과 쪽지 내용을 비교해 보세요. 쪽지와 맞지 않는 말을 한 사람이 거짓말쟁이예요.',
          `거짓말한 사람 이름의 첫 글자는 '${cs.suspects[cs.culprit].name[0]}'예요.`,
        ];
      case 4:
        return [
          '톱니 미니게임을 각자 끝내면 비밀 글자 조각이 수첩에 생겨요.',
          '글자 조각을 서로 말해 주고 이어 붙이면 장소 이름이 돼요.',
          `숨긴 곳 이름의 첫 글자는 '${cs.hide.n[0]}'예요.`,
        ];
      default:
        return [
          '범인은 단추 색과 발자국 무늬가 모두 맞고, 알리바이가 거짓인 사람이에요.',
          '숨긴 곳은 시계탑 글자 조각을, 방법은 서재 사진의 흔적을 떠올려 보세요.',
          `범인은 ${name(cs.culprit)}예요.`,
        ];
    }
  }

  async onHint(pid) {
    const s = this.s, p = this.player(pid);
    if ((s.phase !== 'room' && s.phase !== 'final') || !s.timer) return;
    const lv = Math.min(3, (s.hintLv[pid] || 0) + 1);
    if ((s.hintLv[pid] || 0) >= 3) return this.toast([pid], '이 방의 힌트는 모두 받았어요.');
    s.hintLv[pid] = lv;
    if (!s.timer.overtime) s.timer.endsAt -= HINT[p.diff - 1] * 1000;
    const base = this.hints(s.roomIdx)[lv - 1];
    let text = base;
    if (lv < 3) {
      const out = await this.ai(() => aiHint(this.env, ROOM_NAMES[s.roomIdx], base, p.age));
      if (out) text = out;
    }
    s.lastHint[pid] = { lv, text };
    this.toast([pid], `힌트 ${lv}단계 (${HINT[p.diff - 1]}초 차감)`);
    this.broadcast();
  }

  autoSolve() {
    const s = this.s, cs = s.case;
    const all = s.players.map(p => p.id);
    this.say('틱톡이 이번 단계를 대신 풀어 드렸어요. 다음 방에서 힘내요!');
    switch (s.roomIdx) {
      case 0: return this.clearRoom();
      case 1: {
        const r = s.rooms.r2;
        r.scenes.forEach(sc => sc.diffs.forEach(d => { if (!d.found) { d.found = true; if (d.evidence) this.note(sc.pair, `증거: ${d.label}`); } }));
        r.elimDone = true;
        return this.clearRoom();
      }
      case 2: {
        const r = s.rooms.r3;
        r.rounds.flat().forEach(sg => { if (!sg.done) { sg.done = true; this.note(sg.viewers, `발견: ${sg.find.label}`); } });
        r.round = r.rounds.length;
        r.elimDone = true;
        return this.clearRoom();
      }
      case 3: {
        const r = s.rooms.r4;
        r.cards.forEach(c => { if (!c.done) { c.done = true; r.matched[c.pair] = true; this.note([c.owner], `쪽지: ${r.noteByPair[c.pair].join(' ')}`); } });
        r.liarDone = true;
        return this.clearRoom();
      }
      case 4: {
        s.rooms.r5.games.forEach(g => { if (!g.done) { g.done = true; this.note([g.owner], `시계탑 글자 조각: "${g.chunk}"`); } });
        return this.clearRoom();
      }
      default:
        return this.finish(false, all);
    }
  }

  // ---------- 방 1 ----------
  r1(pid, m) {
    const s = this.s, r = s.rooms.r1;
    if (m.t === 'tap') {
      const x = +m.x, y = +m.y;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const near = r.scene.filter(o => !r.found[o.id] && Math.hypot(o.x - x, o.y - y) <= o.s * 0.62 + 5)
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
      const it = near.find(o => o.owner === pid);
      if (!it) {
        if (r.scene.some(o => r.found[o.id] && Math.hypot(o.x - x, o.y - y) <= o.s * 0.62 + 5)) return; // 이미 찾은 것
        this.penalize(pid, 'miss');
        return this.broadcast();
      }
      r.found[it.id] = true;
      this.progress();
      const key = r.keyItems.find(q => q.id === it.id);
      if (key) {
        this.note([pid], `🔑 ${key.n} → 숫자 ${key.digit}`);
        this.toast([pid], `🔑 키 물건 ${key.n}! 내 숫자는 ${key.digit}이에요. 다른 사람에게 알려 주세요.`, 'good');
      } else {
        const inf = r.info?.[it.id];
        if (inf?.kind === 'clue') { this.note([pid], `📜 순서 단서: ${inf.txt}`); this.toast([pid], `📜 ${it.n}에서 순서 단서! ${inf.txt}`, 'good'); }
        else if (inf) { this.note([pid], `💡 확인 힌트: ${inf.txt}`); this.toast([pid], `💡 ${it.n}에서 힌트! ${inf.txt}`, 'good'); }
        else this.toast([pid], `${it.n} 찾았어요!`, 'good');
      }
      return this.broadcast();
    }
    if (m.t === 'lock') {
      const code = String(m.code || '').replace(/\D/g, '');
      if (code.length !== 4) return;
      if (code === r.code) { this.progress(); this.toast(null, '딸깍! 현관 홀 자물쇠가 열렸어요.', 'good'); return this.clearRoom(); }
      const hit = [...code].filter((c, i) => c === r.code[i]).length;
      r.tries.push({ code, hit, by: this.player(pid).name });
      this.penalize(pid, 'wrong');
      this.toast(null, `${this.player(pid).name}님이 ${code}를 넣었어요. 자리까지 맞은 숫자 ${hit}개.`, hit ? '' : 'bad');
      return this.broadcast();
    }
  }

  // ---------- 방 2 ----------
  r2(pid, m) {
    const s = this.s, r = s.rooms.r2;
    if (m.t === 'spot') {
      const sc = r.scenes[m.si | 0];
      if (!sc || !sc.pair.includes(pid)) return;
      const x = +m.x, y = +m.y;
      const d = sc.diffs.find(d => !d.found && Math.hypot(d.x - x, d.y - y) <= d.r + 8);
      if (!d) {
        if (sc.diffs.some(d => d.found && Math.hypot(d.x - x, d.y - y) <= d.r + 8)) return;
        this.penalize(pid, 'miss');
        return this.broadcast();
      }
      d.found = true;
      this.progress();
      this.toast(sc.pair, `찾았어요: ${d.label}`, 'good');
      if (d.evidence) this.note(sc.pair, `증거: ${d.label}`);
      this.checkR2();
      return this.broadcast();
    }
    if (m.t === 'elim') return this.elim(pid, m, r, () => this.checkR2());
  }

  elim(pid, m, r, check) {
    if (r.elimDone || !Array.isArray(m.ids)) return;
    const ids = [...new Set(m.ids.map(Number))].sort();
    if (JSON.stringify(ids) === JSON.stringify(r.elimAnswer)) {
      r.elimDone = true;
      this.progress();
      const cs = this.s.case;
      this.say(`${ids.map(id => `${cs.suspects[id].role} ${cs.suspects[id].name}`).join(', ')}은(는) 범인이 아니에요!`);
      check();
    } else this.penalize(pid, 'wrong');
    this.broadcast();
  }

  checkR2() {
    const r = this.s.rooms.r2;
    if (r.elimDone && r.scenes.every(sc => sc.diffs.every(d => d.found))) this.clearRoom();
  }

  // ---------- 방 3 ----------
  r3(pid, m) {
    const r = this.s.rooms.r3;
    if (m.t === 'move') {
      const lanes = r.rounds[r.round];
      if (!lanes) return;
      // 걷는 사람이 나가 있으면 같은 팀(또는 먼저 나온 팀)이 대신 걸을 수 있다
      const on = this.connectedIds();
      const myLane = lanes.find(x => x.viewers.includes(pid));
      const sg = lanes.find(x => x.drv === pid && !x.done)
        || lanes.find(x => !x.done && !on.includes(x.drv) && (x === myLane || myLane?.done));
      if (!sg || sg.done) return;
      const D = { up: [0, -1, 1], right: [1, 0, 2], down: [0, 1, 4], left: [-1, 0, 8] }[m.dir];
      if (!D) return;
      const mz = sg.maze, x = sg.pos % mz.w, y = Math.floor(sg.pos / mz.w);
      if (!(mz.cells[sg.pos] & D[2])) return this.sendTo1(pid, { t: 'bump' });
      const next = (y + D[1]) * mz.w + (x + D[0]);
      if (next === mz.goal && !(sg.gateOpen && sg.leverPulled)) {
        const why = !sg.leverPulled ? '우리 팀 🔧 레버를 먼저 당겨야 나갈 수 있어요.' : '출구가 잠겨 있어요. 상대 팀이 레버를 당겨 줘야 열려요.';
        this.toast(sg.viewers, `🔒 ${why}`, 'bad');
        return this.broadcast();
      }
      sg.pos = next;
      this.progress();
      if (sg.pos === sg.lever && !sg.leverPulled) {
        sg.leverPulled = true;
        const other = lanes.find(o => o !== sg);
        if (other) {
          other.gateOpen = true;
          this.toast(sg.viewers, '🔧 레버를 당겼어요! 상대 팀 출구가 열렸어요. 큰 소리로 알려 주세요.', 'good');
          this.toast(other.viewers, `🔓 ${TEAM[sg.team]}이 레버를 당겨서 우리 출구가 열렸어요!`, 'good');
        }
      }
      if (sg.pos === mz.goal) {
        sg.done = true;
        this.note(sg.viewers, `발견: ${sg.find.label}`);
        this.toast(sg.viewers, `${TEAM[sg.team]} 탈출! ${sg.find.label}`, 'good');
        const left = lanes.filter(o => !o.done);
        if (left.length) this.toast(sg.viewers, '먼저 나왔어요. 이제 상대 팀 지도가 보여요. 길을 도와주세요!', 'good');
        else if (r.round + 1 < r.rounds.length) {
          r.round++;
          this.toast(this.s.players.map(p => p.id), `${r.round + 1}라운드! 팀 안에서 지도와 걷기를 바꿔요.`, 'good');
        } else r.round = r.rounds.length;
        this.checkR3();
      }
      return this.broadcast();
    }
    if (m.t === 'elim') return this.elim(pid, m, r, () => this.checkR3());
  }

  checkR3() {
    const r = this.s.rooms.r3;
    if (r.elimDone && r.rounds.flat().every(sg => sg.done)) this.clearRoom();
  }

  sendTo1(pid, obj) { for (const [ws, p] of this.sockets) if (p === pid) this.sendTo(ws, obj); }

  // ---------- 방 4 ----------
  r4(pid, m) {
    const r = this.s.rooms.r4;
    if (m.t === 'flip') {
      const c = r.cards[m.id | 0];
      if (!c || c.owner !== pid || c.done || r.up.length >= 2 || r.up.some(u => u.id === c.id)) return;
      r.up.push({ id: c.id, at: Date.now() });
      this.progress();
      if (r.up.length === 2) {
        const [a, b] = r.up.map(u => r.cards[u.id]);
        if (a.pair === b.pair) {
          a.done = b.done = true;
          r.matched[a.pair] = true;
          r.up = [];
          const owners = [...new Set([a.owner, b.owner])];
          this.note(owners, `쪽지: ${r.noteByPair[a.pair].join(' ')}`);
          this.toast(owners, '짝을 맞췄어요! 수첩에 쪽지가 생겼어요.', 'good');
          this.checkR4();
        } else {
          setTimeout(() => { r.up = []; this.broadcast(); }, 1400);
        }
      }
      return this.broadcast();
    }
    if (m.t === 'liar') {
      if (r.liarDone) return;
      if ((m.sid | 0) === r.liarAnswer) {
        r.liarDone = true;
        this.progress();
        const x = this.s.case.suspects[r.liarAnswer];
        this.say(`${x.role} ${x.name}의 알리바이는 거짓이었어요!`);
        this.checkR4();
      } else this.penalize(pid, 'wrong');
      return this.broadcast();
    }
  }

  checkR4() {
    const r = this.s.rooms.r4;
    if (r.liarDone && r.cards.every(c => c.done)) this.clearRoom();
  }

  // ---------- 방 5 ----------
  r5(pid, m) {
    const r = this.s.rooms.r5;
    if (m.t !== 'mg') return;
    const g = r.games.find(x => x.game === m.game && x.owner === pid);
    if (!g || g.done) return;
    if (m.ok) {
      g.done = true;
      this.progress();
      this.note([pid], `시계탑 글자 조각: "${g.chunk}"`);
      this.toast([pid], `톱니가 맞물렸어요! 글자 조각 "${g.chunk}"`, 'good');
      if (r.games.every(x => x.done)) {
        this.say('톱니 네 개가 모두 맞물려 시계가 움직여요! 글자 조각을 모으면 숨긴 곳이 보일 거예요.');
        return this.clearRoom();
      }
    } else this.penalize(pid, 'miss');
    this.broadcast();
  }

  // ---------- 마지막 고발 ----------
  async fin(pid, m) {
    const s = this.s, cs = s.case, f = s.fin;
    if (f.done) return;
    if (m.t === 'pick') {
      s.picks[pid] = {
        culprit: Number.isInteger(m.culprit) ? m.culprit : null,
        place: typeof m.place === 'string' ? m.place : null,
        method: typeof m.method === 'string' ? m.method : null,
      };
      return this.broadcast();
    }
    if (m.t === 'ask') {
      const it = s.interrog;
      const sus = cs.suspects[m.sid | 0];
      if (!sus) return;
      if (it.left <= 0) return this.toast([pid], '질문 기회를 다 썼어요.');
      if (it.busy) return this.toast([pid], '앞 질문에 답하는 중이에요.');
      let q, a = null;
      if (m.preset && PRESET_Q[m.preset]) {
        q = PRESET_Q[m.preset];
        a = this.presetAnswer(sus, m.preset);
      } else {
        q = String(m.q || '').trim().slice(0, 100);
        if (!q) return;
        if (!this.canAI()) return this.toast([pid], '지금은 자유 질문을 쓸 수 없어요. 준비된 질문을 골라 주세요.');
        it.busy = true; this.broadcast();
        const hist = (it.hist[sus.id] ||= []);
        a = await this.ai(() => aiAnswer(this.env, cs, sus, q, hist));
        it.busy = false;
        if (!a) { this.toast([pid], '대답을 듣지 못했어요. 질문 기회는 그대로예요.'); return this.broadcast(); }
        hist.push(q);
      }
      it.left--;
      it.qa.push({ sid: sus.id, by: this.player(pid).name, q, a });
      this.progress();
      return this.broadcast();
    }
    if (m.t === 'accuse') {
      const ids = this.connectedIds();
      const ps = ids.map(id => s.picks[id]);
      if (ps.some(x => !x || x.culprit === null || !x.place || !x.method)) return this.toast([pid], '모두가 세 가지를 다 골라야 해요.');
      const k = JSON.stringify(ps[0]);
      if (ps.some(x => JSON.stringify(x) !== k)) return this.toast([pid], '아직 모두의 의견이 같지 않아요.');
      const pk = ps[0];
      f.tries++;
      const ok = [pk.culprit === cs.culprit, pk.place === cs.hide.n, pk.method === cs.method.n];
      const n = ok.filter(Boolean).length;
      if (n === 3) {
        f.firstTry = f.tries === 1;
        const reason = String(m.reason || '').trim();
        if (reason) {
          let j = await this.ai(() => aiJudgeReason(this.env, cs, reason));
          if (j === null) j = this.keywordJudge(reason);
          f.reasonOk = j;
        } else f.reasonOk = false;
        return this.finish(true, ids);
      }
      f.lastFeedback = `세 가지 중 ${n}개가 맞았어요.`;
      this.penalize(pid, 'wrong');
      this.say(`틱톡: 음... ${f.lastFeedback} 다시 생각해 봐요.`);
      return this.broadcast();
    }
  }

  presetAnswer(sus, key) {
    const cs = this.s.case;
    switch (key) {
      case 'where': return `저는 11시 40분에 ${sus.claim.n}에 있었어요.`;
      case 'noise':
        if (sus.id === cs.hearer) return `자정쯤 ${cs.hide.near} 쪽에서 덜컹 하는 소리를 들었어요.`;
        if (sus.id === cs.culprit) return '소, 소리요? 아무것도 못 들었는데요.';
        return '아무 소리도 못 들었어요.';
      case 'color': return `오늘은 ${sus.color.n} 옷을 입었어요.`;
      case 'shoe': return `제 신발 바닥은 ${sus.shoe.n}예요.`;
    }
    return '잘 모르겠어요.';
  }

  keywordJudge(reason) {
    const cs = this.s.case, c = cs.suspects[cs.culprit];
    const keys = ['단추', '발자국', '알리바이', '거짓', c.claim.n, cs.button.n.replace('색', ''), cs.footprint.n.replace(' 무늬', '')];
    return keys.some(k => k && reason.includes(k));
  }

  abortGame() {
    const s = this.s, cs = s.case;
    s.picks ||= {};
    s.interrog ||= { left: 0, qa: [], hist: {} };
    s.fin ||= { tries: 0, lastFeedback: null, done: true };
    s.fin.success = false;
    s.aborted = true;
    s.timer = null;
    s.endedAt = Date.now();
    s.phase = 'end';
    const culp = cs.suspects[cs.culprit];
    s.ending = `방장이 게임을 중간에 끝냈어요. 범인은 ${culp.role} ${culp.name}였고, 새벽 태엽은 '${cs.hide.n}'에 숨겨져 있었어요. 다음엔 끝까지 함께 풀어 봐요!`;
    this.toast(null, '방장이 게임을 끝냈어요.');
    this.broadcast();
  }

  async finish(success, ids) {
    const s = this.s, cs = s.case, f = s.fin, t = s.timer, now = Date.now();
    f.done = true;
    f.success = success;
    const finalStars = success ? (t && !t.overtime ? 1 : 0) + (f.firstTry ? 1 : 0) + (f.reasonOk ? 1 : 0) : 0;
    s.results[5] = { stars: finalStars, used: t ? Math.round((now - t.start) / 1000) : 0 };
    s.timer = null;
    s.endedAt = now;
    s.phase = 'end';
    const culp = cs.suspects[cs.culprit];
    s.ending = `${success ? '정답이에요! 정문이 활짝 열렸어요.' : '틱톡이 사건을 정리해 드릴게요.'} 범인은 ${culp.role} ${culp.name}였어요. ${culp.claim.n}에 있었다고 했지만 실제로는 '${cs.method.n}' 방법으로 서재에 들어가 새벽 태엽을 '${cs.hide.n}'에 숨겼어요. ${cs.button.n} 단추와 ${cs.footprint.n} 발자국이 결정적인 단서였죠.`;
    this.broadcast();
    const names = s.players.map(p => p.name);
    const txt = await this.ai(() => aiEnding(this.env, cs, names, success));
    if (txt) s.ending = txt;
    const total = s.results.reduce((a, r) => a + (r?.stars || 0), 0);
    try {
      const rec = this.env.RECORDS.get(this.env.RECORDS.idFromName('all'));
      await rec.fetch('https://rec/add', { method: 'POST', body: JSON.stringify({ names, stars: total, seconds: Math.round((now - s.startedAt) / 1000), at: now, diffs: s.players.map(p => p.diff) }) });
    } catch { }
    this.broadcast();
  }

  // ---------- 화면별 정보 ----------
  viewFor(pid) {
    const s = this.s, me = this.player(pid);
    const conn = this.connectedIds();
    const v = {
      code: s.code, phase: s.phase, me, hostId: s.hostId, aiOn: !!this.env.GEMINI_API_KEY,
      players: s.players.map(p => ({ id: p.id, name: p.name, age: p.age, diff: p.diff, on: conn.includes(p.id), net: this.netOf(p.id), ready: s.ready.includes(p.id) })),
      roomIdx: s.roomIdx, roomName: ROOM_NAMES[s.roomIdx] || '',
      timer: s.timer ? { endsAt: s.timer.endsAt, limit: s.timer.limit, overtime: s.timer.overtime } : null,
      results: s.results, log: s.log.filter(l => !l.to || l.to.includes(pid)).slice(-6).map(l => l.text),
      notes: s.notes[pid] || [], hint: (s.lastHint || {})[pid] || null, hintLv: (s.hintLv || {})[pid] || 0,
      hintCost: me ? HINT[me.diff - 1] : 30,
    };
    if (!s.case) return v;
    const cs = s.case;
    v.story = { intro: s.story.intro };
    v.suspects = cs.suspects.map((x, i) => ({ id: x.id, name: x.name, role: x.role, line: s.story.suspects[i] }));
    const r = s.roomIdx;
    if (s.phase === 'room' || s.phase === 'result') {
      if (r === 0) v.r = this.v1(pid);
      if (r === 1) v.r = this.v2(pid);
      if (r === 2) v.r = this.v3(pid);
      if (r === 3) v.r = this.v4(pid);
      if (r === 4) v.r = this.v5(pid);
    }
    if (s.phase === 'final' || s.phase === 'end') v.r = this.vFin(pid);
    if (s.phase === 'end') {
      const total = s.results.reduce((a, x) => a + (x?.stars || 0), 0);
      v.end = { ending: s.ending, total, title: s.aborted ? '중간에 끝낸 게임' : total >= 16 ? '전설의 탐정단' : total >= 11 ? '명탐정단' : '견습 탐정단', seconds: Math.round(((s.endedAt || Date.now()) - s.startedAt) / 1000), success: s.fin?.success };
    }
    return v;
  }

  v1(pid) {
    const r = this.s.rooms.r1, me = this.player(pid);
    const keyOf = id => r.keyItems.find(q => q.id === id);
    return {
      svg: r.svg,
      found: r.scene.filter(o => r.found[o.id]).map(o => ({ x: o.x, y: o.y, s: o.s, mine: o.owner === pid })),
      list: r.scene.filter(o => o.owner === pid).map(o => {
        const kq = keyOf(o.id), f = !!r.found[o.id];
        const inf = r.info?.[o.id];
        return { pic: me.diff === 1 ? ICONS.find(i => i.k === o.k)?.d : null, label: me.diff === 3 && me.age === 'adult' ? o.r : o.n, f,
          got: !f ? null : kq ? 'key' : inf?.kind || null, digit: kq && f ? kq.digit : null, txt: f && inf ? inf.txt : null };
      }),
      board: this.s.players.map(p => ({
        name: p.name, me: p.id === pid,
        keys: r.keyItems.filter(q => q.owner === p.id).length,
        keysFound: r.keyItems.filter(q => q.owner === p.id && r.found[q.id]).length,
        clues: r.scene.filter(o => o.owner === p.id && r.found[o.id] && r.info?.[o.id]?.kind === 'clue').length,
        hints: r.scene.filter(o => o.owner === p.id && r.found[o.id] && r.info?.[o.id]?.kind === 'hint').length,
        left: r.scene.filter(o => o.owner === p.id && !r.found[o.id]).length,
      })),
      tries: r.tries.slice(-3), nClues: r.clues.length,
    };
  }

  v2(pid) {
    const r = this.s.rooms.r2, cs = this.s.case;
    const mine = r.scenes.findIndex(sc => sc.pair.includes(pid));
    const sc = r.scenes[mine];
    const mode = sc.pair.length === 1 ? 'both' : (sc.pair[0] === pid ? 'before' : 'after');
    const partner = sc.pair.find(x => x !== pid);
    return {
      si: mine, mode, partner: partner ? this.player(partner).name : null,
      before: mode !== 'after' ? sc.before : null,
      after: mode !== 'before' ? sc.after : null,
      found: sc.diffs.filter(d => d.found).map(d => ({ x: d.x, y: d.y, r: d.r })),
      counts: r.scenes.map(x => ({ found: x.diffs.filter(d => d.found).length, total: x.diffs.length, names: x.pair.map(id => this.player(id).name) })),
      colorTable: r.colorViewers.includes(pid) ? cs.suspects.map(x => ({ name: `${x.role} ${x.name}`, v: `${x.color.e} ${x.color.n}` })) : null,
      colorBy: r.colorViewers.map(id => this.player(id).name),
      elimNeed: r.elimAnswer.length, elimDone: r.elimDone,
    };
  }

  v3(pid) {
    const r = this.s.rooms.r3, cs = this.s.case;
    const nm = id => this.player(id)?.name || '';
    const lanes = r.rounds[Math.min(r.round, r.rounds.length - 1)];
    const mine = lanes.find(x => x.viewers.includes(pid));
    const other = lanes.find(x => x !== mine);
    const out = {
      round: r.round, nRounds: r.rounds.length, allDone: r.round >= r.rounds.length,
      rounds: r.rounds.map(ls => ls.map(x => ({ team: TEAM[x.team], nav: nm(x.nav), drv: nm(x.drv), done: x.done, lever: x.leverPulled, gate: x.gateOpen }))),
      shoeTable: cs.suspects.map(x => ({ name: `${x.role} ${x.name}`, v: `${x.shoe.e} ${x.shoe.n}` })),
      elimNeed: r.elimAnswer.length, elimDone: r.elimDone, role: 'none',
    };
    if (out.allDone || !mine) return out;
    let sg = mine, full;
    if (mine.done) {
      if (!other || other.done) return out;
      sg = other; out.role = 'help'; full = true;
    } else {
      out.role = mine.drv === pid && mine.nav === pid ? 'solo' : mine.drv === pid ? 'drv' : 'nav';
      full = out.role !== 'drv';
    }
    const mz = sg.maze;
    Object.assign(out, {
      team: TEAM[sg.team], nav: nm(sg.nav), drv: nm(sg.drv), drvAway: !this.connectedIds().includes(sg.drv), w: mz.w, h: mz.h, pos: sg.pos, goal: mz.goal,
      lever: sg.lever, leverPulled: sg.leverPulled, gateOpen: sg.gateOpen, twoTeams: lanes.length > 1,
      otherTeam: other ? { team: TEAM[other.team], nav: nm(other.nav), drv: nm(other.drv), lever: other.leverPulled, gate: other.gateOpen, done: other.done } : null,
    });
    if (full) out.cells = mz.cells;
    else {
      const x0 = sg.pos % mz.w, y0 = Math.floor(sg.pos / mz.w);
      out.local = {};
      for (let dy = -sg.fog; dy <= sg.fog; dy++) for (let dx = -sg.fog; dx <= sg.fog; dx++) {
        const x = x0 + dx, y = y0 + dy;
        if (x >= 0 && y >= 0 && x < mz.w && y < mz.h) out.local[y * mz.w + x] = mz.cells[y * mz.w + x];
      }
    }
    return out;
  }

  v4(pid) {
    const r = this.s.rooms.r4;
    const upIds = r.up.map(u => u.id);
    return {
      cards: r.cards.filter(c => c.owner === pid).map(c => ({ id: c.id, s: c.done || upIds.includes(c.id) ? c.s : null, done: c.done, up: upIds.includes(c.id) })),
      upBy: r.up.map(u => this.player(r.cards[u.id].owner).name),
      pairs: { done: Object.keys(r.matched).length, total: r.noteByPair.length },
      claims: r.claims.map(c => c.txt), liarDone: r.liarDone,
    };
  }

  v5(pid) {
    const r = this.s.rooms.r5;
    return {
      games: r.games.map(g => ({ game: g.game, owner: this.player(g.owner).name, mine: g.owner === pid, done: g.done, params: g.owner === pid ? g.params : null })),
    };
  }

  vFin(pid) {
    const s = this.s, cs = s.case;
    return {
      places: cs.hideOptions.map(h => h.n), methods: cs.methodOptions.map(m => m.n),
      picks: s.players.map(p => ({ name: p.name, id: p.id, pick: s.picks[p.id] || null })),
      mine: s.picks[pid] || null,
      ask: { left: s.interrog.left, busy: !!s.interrog.busy, qa: s.interrog.qa.map(x => ({ who: `${cs.suspects[x.sid].role} ${cs.suspects[x.sid].name}`, by: x.by, q: x.q, a: x.a })), presets: PRESET_Q },
      feedback: s.fin.lastFeedback, tries: s.fin.tries,
      answer: s.phase === 'end' ? { culprit: `${cs.suspects[cs.culprit].role} ${cs.suspects[cs.culprit].name}`, place: cs.hide.n, method: cs.method.n } : null,
      bonus: s.phase === 'end' ? { firstTry: !!s.fin.firstTry, reasonOk: !!s.fin.reasonOk } : null,
    };
  }
}

// 역대 기록
export class Records {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(req) {
    const url = new URL(req.url);
    let list = (await this.ctx.storage.get('list')) || [];
    if (req.method === 'POST' && url.pathname === '/add') {
      const r = await req.json();
      list.push(r);
      list.sort((a, b) => b.stars - a.stars || a.seconds - b.seconds);
      list = list.slice(0, 20);
      await this.ctx.storage.put('list', list);
      return new Response('ok');
    }
    return Response.json(list.slice(0, 10));
  }
}

export { AGE_NAMES, DIFF_NAMES, shuffle };
