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
w.fetch = async () => ({ json: async () => [] });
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
// 버튼 몇 개 눌러 보기
const last = views.find(v => v.phase === 'final');
sock.onmessage({ data: JSON.stringify({ t: 'state', now: Date.now(), v: last }) });
w.document.querySelector('[data-act=askp]').click();
w.document.querySelector('[data-act=notes]').click();
console.log(phases, 'sent:', sock.sent.map(m => m.t).join(','));
if (errors.length) { console.log('ERRORS', [...new Set(errors)].slice(0, 10)); process.exit(1); }
console.log('render ok');
process.exit(0);
