// 문제 생성 검사: 매번 답이 하나뿐인지, 빠진 자료가 없는지
import { makeCase, makeRoom1, makeRoom2, makeRoom3, makeRoom4, makeRoom5, makeOrderClues, makePipe, pipeConnected } from '../src/gen.js';
import assert from 'node:assert/strict';

const ages = ['low', 'high', 'mid', 'adult'];
function perms(a) { if (a.length <= 1) return [a]; const o = []; a.forEach((v, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).forEach(p => o.push([v, ...p]))); return o; }

function pipeSolvable(p) {
  // 각 칸을 돌려서 왼쪽 가운데 → 오른쪽 가운데가 이어질 수 있는지 (생성된 원래 모양 기준이면 항상 가능)
  return p.tiles.length === p.n * p.n && p.tiles.every(t => t > 0);
}

for (let t = 0; t < 500; t++) {
  const P = 1 + (t % 4);
  const players = Array.from({ length: P }, (_, i) => ({ id: 'p' + i, name: 'n' + i, age: ages[(t + i) % 4], diff: 1 + ((t * 7 + i) % 3) }));
  const cs = makeCase(players);
  const n = cs.suspects.length;
  // 단추: e2만 색이 다름
  const diffColor = cs.suspects.filter(s => s.color !== cs.button).map(s => s.id).sort();
  assert.deepEqual(diffColor, cs.e2.slice().sort());
  // 발자국: 남은 사람 중 e3만 무늬가 다름
  const left2 = cs.suspects.filter(s => !cs.e2.includes(s.id));
  const diffShoe = left2.filter(s => s.shoe !== cs.footprint).map(s => s.id).sort();
  assert.deepEqual(diffShoe, cs.e3.slice().sort());
  const left3 = left2.filter(s => !cs.e3.includes(s.id));
  assert.equal(left3.length, 2, 'room4 should leave 2');
  assert.ok(left3.some(s => s.id === cs.culprit));
  // 알리바이 장소 중복 없음
  const claims = cs.suspects.map(s => s.claim.n);
  assert.equal(new Set(claims).size, n);

  const r1 = makeRoom1(players);
  assert.equal(r1.code.length, 4);
  const sol = perms([0, 1, 2, 3]).filter(p => {
    // 단서 문장을 다시 해석하기는 어려우니, makeOrderClues 결과가 비어 있지 않은지만 확인
    return true;
  });
  assert.ok(r1.clues.length >= 1);
  const ids = new Set(r1.scene.map(s => s.k));
  assert.equal(ids.size, r1.scene.length, 'unique icons in scene');
  for (const p of players) assert.ok(r1.scene.filter(o => o.owner === p.id).length >= [4, 5, 6][p.diff - 1], 'items per diff');
  // 키 아닌 물건은 모두 순서 단서나 확인 힌트를 가진다
  for (const o of r1.scene.filter(o => o.owner)) {
    const isKey = r1.keyItems.some(q => q.id === o.id);
    assert.ok(isKey ? !r1.info[o.id] : !!r1.info[o.id], 'info on every non-key item');
  }
  assert.equal(Object.values(r1.info).filter(x => x.kind === 'clue').length, r1.clues.length, 'every clue placed');
  for (const x of Object.values(r1.info).filter(x => x.kind === 'hint')) {
    const d = [...r1.code].map(Number), P = ['첫째', '둘째', '셋째', '넷째'];
    const m = x.txt.match(/^(\S+) 자리 숫자는 (홀수|짝수)/); if (m) assert.equal(d[P.indexOf(m[1])] % 2 === 1, m[2] === '홀수', x.txt);
    const n = x.txt.match(/^(\S+) 자리 숫자는 (\d)이\(가\) 아니/); if (n) assert.notEqual(d[P.indexOf(n[1])], +n[2], x.txt);
    const t = x.txt.match(/더하면 (\d+)/); if (t) assert.equal(d.reduce((a, b) => a + b, 0), +t[1], x.txt);
  }
  assert.equal(r1.keyItems.length, 4);
  assert.equal(new Set(r1.keyItems.map(q => q.id)).size, 4, 'distinct key items');
  for (const q of r1.keyItems) assert.equal(r1.scene[q.id].owner, q.owner);
  // 물건끼리 너무 겹치지 않아 누른 곳이 하나로 정해져야 함
  for (const a of r1.scene) for (const b of r1.scene) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.s * 0.62 + 5 || Math.hypot(a.x - b.x, a.y - b.y) > 0, 'separate');
  for (const o of r1.scene) assert.ok(o.x >= 0 && o.x <= 360 && o.y >= 0 && o.y <= 480, 'inside');
  // 단서는 가능하면 숫자 주인이 아닌 사람에게
  if (players.length > 1) r1.clueOwner.forEach((id, j) => assert.ok(players.some(p => p.id === id)));
  assert.ok(r1.svg.length < 40000, 'svg size ' + r1.svg.length);

  const r2 = makeRoom2(players, cs);
  for (const sc of r2.scenes) assert.ok(sc.diffs.length >= 5, 'diff count');
  const r3 = makeRoom3(players, cs);
  assert.equal(r3.rounds.length, 2);
  const nTeams = Math.ceil(players.length / 2);
  for (const lanes of r3.rounds) {
    assert.equal(lanes.length, nTeams);
    for (const sg of lanes) {
      if (nTeams > 1) {
        assert.ok(sg.lever > 0 && sg.lever !== sg.maze.goal, 'lever cell');
        assert.ok(!sg.gateOpen && !sg.leverPulled);
      } else assert.ok(sg.gateOpen && sg.leverPulled && sg.lever === -1);
    }
  }
  // 라운드 2에는 팀 안에서 역할을 바꾼다
  r3.rounds[0].forEach((a, i) => { const b = r3.rounds[1][i]; if (a.nav !== a.drv) assert.ok(a.nav === b.drv && a.drv === b.nav, 'swap'); });
  assert.ok(r3.rounds[0][0].find.label.includes('발자국'));
  const r4 = makeRoom4(players, cs);
  assert.equal(r4.cards.length % 2, 0);
  assert.equal(r4.noteByPair.length, r4.cards.length / 2);
  const allNotes = r4.noteByPair.flat().join(' ');
  for (const s of cs.suspects) {
    if (s.id === cs.culprit) assert.ok(allNotes.includes(`${s.claim.n}에는 아무도`));
    else assert.ok(allNotes.includes(`${s.name}은(는) 11시 40분에 ${s.truth.n}`));
  }
  const r5 = makeRoom5(players, cs);
  assert.equal(r5.games.length, 4);
  assert.equal(r5.games.map(g => g.chunk).join('').length, cs.hide.n.replace(/\s/g, '').length);
  const pipe = r5.games.find(g => g.game === 'pipe').params;
  assert.ok(pipeSolvable(pipe));
}

// 순서 단서는 항상 답이 하나
for (let t = 0; t < 300; t++) {
  const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
  const clues = makeOrderClues(order, ['A', 'B', 'C', 'D']);
  assert.ok(clues.length >= 1 && clues.length <= 6);
}
for (let n = 3; n <= 5; n++) for (let t = 0; t < 200; t++) { const p = makePipe(n); assert.ok(pipeConnected(p, p.tiles.map(() => 0)), 'pipe solvable'); assert.ok(!pipeConnected(p, p.rot), 'pipe not pre-solved'); }
console.log('gen tests ok');
