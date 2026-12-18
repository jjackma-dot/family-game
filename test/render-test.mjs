// 폰 화면 코드가 모든 단계의 화면 정보를 오류 없이 그리는지 확인
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
const views = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const html = readFileSync('public/index.html', 'utf8').replace(/<script[^>]*src="app.js"[^>]*><\/script>/, '');
const dom = new JSDOM(html, { url: 'http://localhost/?code=TEST', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
const errors = [];
w.addEventListener('error', e => errors.push(e.message));
let sock;
w.WebSocket = class { constructor() { sock = this; this.readyState = 1; this.sent = []; setTimeout(() => this.onopen && this.onopen(), 0); } send(x) { this.sent.push(JSON.parse(x)); } close() {} };
w.fetch = async (u) => ({ ok: true, json: async () => String(u).includes('ai-check') ? { key: true, ok: true, ms: 300 } : [] });
w.navigator.wakeLock = {};
w.confirm = () => true;
w.localStorage.setItem('fg_code', 'TEST'); w.localStorage.setItem('fg_pid_TEST', 'x');
w.eval(readFileSync('public/app.js', 'utf8'));
await new Promise(r => setTimeout(r, 10));
const lobby = { ...views[0], phase: 'lobby', roomIdx: -1, roomName: '', timer: null, results: [] };
delete lobby.story; delete lobby.suspects; delete lobby.r;
const phases = {};
for (const v of [lobby, ...views]) {
  try { sock.onmessage({ data: JSON.stringify({ t: 'state', now: Date.now(), v }) }); }
  catch (e) { errors.push(`${v.phase}/${v.roomIdx}: ${e.message}`); }
  const key = v.phase + (v.phase === 'room' ? v.roomIdx : '');
  phases[key] = (phases[key] || 0) + 1;
  if (!w.document.querySelector('#app').textContent.trim()) errors.push('empty screen ' + key);
}
// 도입 화면 넘기기
const intro = views.find(v => v.phase === 'intro');
sock.onmessage({ data: JSON.stringify({ t: 'state', now: Date.now(), v: intro }) });
const t = () => w.document.querySelector('#app').textContent;
if (!t().includes('사건의 배경')) errors.push('intro page 1');
w.document.querySelector('[data-act=ipage]').click();
if (!t().includes('게임 방식')) errors.push('intro page 2');
w.document.querySelectorAll('[data-act=ipage]')[1].click();
if (!t().includes('화면 사용법') || !w.document.querySelector('[data-act=ready]')) errors.push('intro page 3');
// 방 할 일 접기
const room = views.find(v => v.phase === 'room');
sock.onmessage({ data: JSON.stringify({ t: 'state', now: Date.now(), v: room }) });
if (!t().includes('이 방에서 할 일')) errors.push('task box');
w.document.querySelector('[data-act=fold]').click();
if (t().includes('2. ')) errors.push('fold');
// 1번 방 숨은그림찾기와 자물쇠 안내판, 다른 방 안내판
w.document.querySelector('[data-act=fold]').click();
for (let i = 0; i < 5; i++) {
  const rv = views.find(v => v.phase === 'room' && v.roomIdx === i);
  if (!rv) { errors.push('no view room' + i); continue; }
  sock.onmessage({ data: JSON.stringify({ t: 'state', now: Date.now(), v: rv }) });
  if (i === 0) {
    if (!w.document.querySelector('#hscene path')) errors.push('hidden scene');
    if (!t().includes('키 물건 4개 = 숫자 4개') || !t().includes('남은 물건')) errors.push('lock board');
  } else if (!t().includes('정답') || !t().includes('진행')) errors.push('guide room' + i);
}
// 게임 끝내기: 방장에게만 버튼
{
  const rv = views.find(v => v.phase === 'room');
  sock.onmessage({ data: JSON.stringify({ t: 'state', now: Date.now(), v: { ...rv, hostId: rv.me.id } }) });
  w.document.querySelector('nav#bottom [data-act=notes]').click();
  if (!w.document.querySelector('#drawer [data-act=endgame]')) errors.push('host end button');
  w.document.querySelector('#drawer [data-act=endgame]').click();
  if (!sock.sent.some(m => m.t === 'endgame')) errors.push('endgame not sent');
  sock.onmessage({ data: JSON.stringify({ t: 'state', now: Date.now(), v: { ...rv, hostId: 'someone-else' } }) });
  w.document.querySelector('nav#bottom [data-act=notes]').click();
  if (w.document.querySelector('#drawer [data-act=endgame]')) errors.push('non-host sees end button');
  w.document.querySelector('#drawer [data-act=notes]').click();
}
// 연결 끊김 안내
sock.onclose();
if (w.document.querySelector('#reconn').classList.contains('hidden')) errors.push('reconnect banner');
// 버튼 몇 개 눌러 보기
const last = views.find(v => v.phase === 'final');
sock.onmessage({ data: JSON.stringify({ t: 'state', now: Date.now(), v: last }) });
w.document.querySelector('[data-act=askp]').click();
w.document.querySelector('[data-act=notes]').click();
// 첫 화면 연결 점검
w.document.querySelector('[data-act=newgame]')?.click();
const final = views.find(v => v.phase === 'end');
sock.onmessage({ data: JSON.stringify({ t: 'state', now: Date.now(), v: final }) });
w.document.querySelector('[data-act=newgame]').click();
w.document.querySelector('[data-act=check]').click();
await new Promise(r => setTimeout(r, 50));
const chk = w.document.querySelector('#chkBox').textContent;
if (!chk.includes('게임 서버') || !chk.includes('사용 가능')) errors.push('check: ' + chk);
console.log('check:', chk.replace(/\s+/g, ' '));
console.log(phases, 'sent:', sock.sent.map(m => m.t).join(','));
if (errors.length) { console.log('ERRORS', [...new Set(errors)].slice(0, 10)); process.exit(1); }
console.log('render ok');
process.exit(0);
