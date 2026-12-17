// 1번 방 숨은그림찾기: 현관 홀 그림을 SVG로 그리고 물건을 선 그림으로 숨긴다.
// 물건 그림은 24×24 칸 안의 선(path)이다. r은 어른용 수수께끼.
export const ICONS = [
  { k: 'key', n: '열쇠', r: '문과 짝꿍인 작은 쇠붙이', d: 'M3 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M11 12h10M17 12v3M20 12v4' },
  { k: 'umbrella', n: '우산', r: '비 오는 날 머리 위에 피는 꽃', d: 'M2 12a10 9 0 0 1 20 0zM12 12v7a2 2 0 0 1-4 0M12 3V2' },
  { k: 'spoon', n: '숟가락', r: '국물을 떠서 입까지 나르는 작은 배', d: 'M12 2c3 0 4 3 4 5s-2 5-4 5-4-3-4-5 1-5 4-5zM12 12v10' },
  { k: 'fish', n: '물고기', r: '눈을 뜨고 자는 헤엄쟁이', d: 'M3 12c4-6 11-6 14 0-3 6-10 6-14 0zM17 12l5-4v8zM6.5 11a1 1 0 1 0 2 0a1 1 0 1 0-2 0' },
  { k: 'bell', n: '종', r: '흔들면 땡그랑 우는 쇠 모자', d: 'M6 17c1-2 1-5 1-8a5 5 0 0 1 10 0c0 3 0 6 1 8zM4 17h16M10 20a2 2 0 0 0 4 0' },
  { k: 'moon', n: '초승달', r: '밤하늘에 걸린 손톱 자국', d: 'M15 3a9 9 0 1 0 6 13A7 7 0 0 1 15 3z' },
  { k: 'star', n: '별', r: '밤에만 켜지는 하늘의 꼬마전구', d: 'M12 2l3 7 7 .5-5.5 4.5 2 7.5-6.5-4-6.5 4 2-7.5L2 9.5 9 9z' },
  { k: 'heart', n: '하트', r: '좋아한다는 말을 그림으로 그린 것', d: 'M12 20S3 14 3 8.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 9 2.5C21 14 12 20 12 20z' },
  { k: 'cup', n: '찻잔', r: '귀가 하나 달린 따뜻한 그릇', d: 'M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2.5 2.5 0 0 1 0 5h-2M8 3v3M11 2v4M14 3v3' },
  { k: 'hat', n: '모자', r: '신사의 머리 위에 앉은 굴뚝', d: 'M3 18h18M7 18V8a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v10M7 14h10' },
  { k: 'boot', n: '장화', r: '웅덩이를 무서워하지 않는 신발', d: 'M7 3h6v11l6 2.5V20H7zM7 17h12' },
  { k: 'mushroom', n: '버섯', r: '비 온 뒤 숲에서 솟는 우산', d: 'M3 12a9 7 0 0 1 18 0zM9 12v6a3 3 0 0 0 6 0v-6M8 8h.1M15 7h.1' },
  { k: 'leaf', n: '나뭇잎', r: '가을이면 옷을 갈아입고 떨어지는 것', d: 'M4 20C4 9 10 4 20 4c0 10-5 16-16 16zM4 20L14 10' },
  { k: 'bird', n: '새', r: '노래하며 하늘을 걷는 것', d: 'M3 13c3 0 4-5 8-5 3 0 4 2 4 2l5-1-3 3c0 5-5 8-11 7l3-3c-3 0-5-1-6-3z' },
  { k: 'apple', n: '사과', r: '뉴턴의 머리에 떨어졌다는 과일', d: 'M12 7c-3-2-8-1-8 5 0 5 3 9 5 9 1 0 2-1 3-1s2 1 3 1c2 0 5-4 5-9 0-6-5-7-8-5zM12 7c0-2 1-4 3-5' },
  { k: 'glasses', n: '안경', r: '코 위에 앉은 두 개의 창문', d: 'M2 13a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M15 13a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M9 12c1-1 5-1 6 0' },
  { k: 'scissors', n: '가위', r: '두 개의 칼날이 사이좋게 일하는 것', d: 'M3.5 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M15.5 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M7.5 16L16 3M16.5 16L8 3' },
  { k: 'pencil', n: '연필', r: '쓸수록 키가 작아지는 나무 막대', d: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4M5 15l4 4' },
  { k: 'icecream', n: '아이스크림', r: '여름에 빨리 먹지 않으면 우는 간식', d: 'M7 10a5 5 0 0 1 10 0zM7 10l5 12 5-12' },
  { k: 'sock', n: '양말', r: '빨래하면 꼭 한 짝이 사라지는 것', d: 'M9 2h6v10l3 4a3 3 0 0 1-5 3l-5-6V2zM9 6h6' },
  { k: 'envelope', n: '편지 봉투', r: '말을 담아 우체국으로 떠나는 종이 집', d: 'M3 6h18v12H3zM3 6l9 7 9-7' },
  { k: 'anchor', n: '닻', r: '배를 붙잡아 두는 무거운 갈고리', d: 'M10 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 6v15M8 10h8M4 14c0 4 4 7 8 7s8-3 8-7' },
  { k: 'carrot', n: '당근', r: '토끼가 가장 좋아하는 주황 뿌리', d: 'M14 6L4 20l14-10c2-2 1-5-4-4zM15 6l2-4M16 7l4-2M17 8l4 1' },
  { k: 'candle', n: '양초', r: '키가 줄어들수록 밝게 빛나는 것', d: 'M9 9h6v12H9zM12 9V7M12 2c2 2 2 4 0 5-2-1-2-3 0-5z' },
  { k: 'ring', n: '반지', r: '손가락에 끼우는 반짝이는 약속', d: 'M6 15a6 6 0 1 0 12 0a6 6 0 1 0-12 0M9 6l3-3 3 3-3 3z' },
  { k: 'feather', n: '깃털', r: '새가 남기고 간 펜', d: 'M20 3C11 3 6 9 6 16l-3 5M6 16c7 0 12-6 14-13M8 13l5-1M10 10l5-1' },
  { k: 'crown', n: '왕관', r: '임금님 머리 위에서 반짝이는 것', d: 'M3 18L2 7l5 4 5-7 5 7 5-4-1 11zM3 21h18' },
  { k: 'butterfly', n: '나비', r: '애벌레가 꿈꾸던 날개', d: 'M12 7v12M12 10C9 4 3 4 3 9s5 5 9 2M12 10c3-6 9-6 9-1s-5 5-9 2M12 13c-3 0-6 2-5 5s4 1 5-2M12 13c3 0 6 2 5 5s-4 1-5-2' },
  { k: 'bulb', n: '전구', r: '좋은 생각이 나면 머리 위에 켜지는 것', d: 'M9 17c0-3-4-5-4-9a7 7 0 0 1 14 0c0 4-4 6-4 9zM9 20h6M10 23h4' },
  { k: 'bone', n: '뼈다귀', r: '강아지가 땅에 묻어 두는 보물', d: 'M6 8a2 2 0 1 1 2-3 2 2 0 1 1 3 2l6 6a2 2 0 1 1 2 3 2 2 0 1 1-2 3 2 2 0 1 1-3-2l-6-6a2 2 0 1 1-2-3z' },
  { k: 'kite', n: '연', r: '줄에 매달려 하늘을 나는 종이', d: 'M12 2l7 8-7 8-7-8zM5 10h14M12 2v16M12 18c-1 2 1 3 0 5' },
  { k: 'teapot', n: '주전자', r: '코로 차를 따르는 그릇', d: 'M6 10h11v5a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4zM6 12L2 9M17 11c3 0 4 2 3 4h-3M9 10V8h5v2M11 8V6' },
];

// 난이도별 숨김 정도: 크기, 선 굵기, 진하기, 돌림 각도, 가림 확률
export const HIDE = [
  { s: 40, w: 2.0, o: 0.9, rot: 20, flip: false, cover: 0 },
  { s: 31, w: 1.7, o: 0.62, rot: 70, flip: false, cover: 0.45 },
  { s: 24, w: 1.5, o: 0.46, rot: 180, flip: true, cover: 0.6 },
];

const R = (n) => Math.floor(Math.random() * n);
const between = (a, b) => a + Math.random() * (b - a);
const f1 = (v) => Math.round(v * 10) / 10;

const PALETTES = [
  { wall: '#6b5876', wallInk: '#3f3048', wallHi: '#8d7899', floor: '#7a5a3e', floorInk: '#4c3522', wood: '#6a4a30', woodInk: '#3b2616', rug: '#7d3f43', rugInk: '#4a2024', green: '#4f6b45', greenInk: '#2c4026', metal: '#8a8a7a' },
  { wall: '#4f6a72', wallInk: '#2c4047', wallHi: '#6f8b93', floor: '#86643f', floorInk: '#55391f', wood: '#5d4130', woodInk: '#33221a', rug: '#6e5a2c', rugInk: '#433516', green: '#5a7448', greenInk: '#334628', metal: '#9a9486' },
  { wall: '#77624a', wallInk: '#4a3a29', wallHi: '#957f64', floor: '#5f4a3c', floorInk: '#3a2b21', wood: '#4d3a2e', woodInk: '#2a1d16', rug: '#3f5a6e', rugInk: '#233a49', green: '#55713f', greenInk: '#2f4523', metal: '#a09a8a' },
];

const W = 360, H = 480, FLOOR = 300;

// 벽지 무늬 한 칸
function wallMotif(p, kind) {
  const ink = p.wallInk, hi = p.wallHi;
  if (kind === 0) return `<path d="M15 2l5 8-5 8-5-8z" fill="none" stroke="${ink}" stroke-width="1.2" opacity=".55"/><circle cx="0" cy="20" r="2" fill="${hi}" opacity=".5"/><circle cx="30" cy="20" r="2" fill="${hi}" opacity=".5"/>`;
  if (kind === 1) return `<path d="M5 5c5-5 15 5 20 0M5 20c5 5 15-5 20 0" fill="none" stroke="${ink}" stroke-width="1.2" opacity=".5"/><circle cx="15" cy="12.5" r="2.5" fill="none" stroke="${hi}" opacity=".6"/>`;
  if (kind === 2) return `<path d="M15 3c-4 4-4 8 0 10 4-2 4-6 0-10zM15 13v9M10 18c2 0 4 1 5 4M20 18c-2 0-4 1-5 4" fill="none" stroke="${ink}" stroke-width="1.1" opacity=".55"/>`;
  return `<path d="M0 12.5h30M7 0v25M22 0v25" stroke="${ink}" stroke-width="1" opacity=".4"/><circle cx="15" cy="12.5" r="3" fill="none" stroke="${hi}" stroke-width="1.1" opacity=".55"/>`;
}

// 가구 하나: 그림 문자열과 사각 영역
function door(p, x) {
  const w = 86, top = 96;
  const g = `<g><rect x="${x - 8}" y="${top - 8}" width="${w + 16}" height="${FLOOR - top + 8}" fill="${p.woodInk}"/>
    <path d="M${x} ${FLOOR}V${top + 40}a${w / 2} 40 0 0 1 ${w} 0V${FLOOR}z" fill="${p.wood}" stroke="${p.woodInk}" stroke-width="2"/>
    <rect x="${x + 10}" y="${top + 52}" width="${w / 2 - 15}" height="70" rx="3" fill="none" stroke="${p.woodInk}" stroke-width="1.6"/>
    <rect x="${x + w / 2 + 5}" y="${top + 52}" width="${w / 2 - 15}" height="70" rx="3" fill="none" stroke="${p.woodInk}" stroke-width="1.6"/>
    <rect x="${x + 10}" y="${top + 132}" width="${w - 20}" height="58" rx="3" fill="none" stroke="${p.woodInk}" stroke-width="1.6"/>
    <path d="M${x + 12} ${top + 38}a${w / 2 - 12} 30 0 0 1 ${w - 24} 0z" fill="${p.wallHi}" opacity=".5" stroke="${p.woodInk}"/>
    <path d="M${x + w / 2} ${top + 10}v28M${x + 20} ${top + 30}l${w / 2 - 20} 8M${x + w - 20} ${top + 30}l${-(w / 2 - 20)} 8" stroke="${p.woodInk}" stroke-width="1.2"/>
    <circle cx="${x + w - 12}" cy="${top + 128}" r="4" fill="${p.metal}" stroke="${p.woodInk}"/></g>`;
  return { g, box: [x - 8, top - 8, x + w + 8, FLOOR] };
}

function stairs(p, left) {
  let g = '<g>';
  const n = 7, sw = 22;
  for (let i = 0; i < n; i++) {
    const y = FLOOR + 10 - i * 30, x0 = left ? 0 : W - (i + 1) * sw - 60;
    const x1 = left ? (i + 1) * sw + 60 : W;
    g += `<rect x="${Math.min(x0, x1)}" y="${y - 30}" width="${Math.abs(x1 - x0)}" height="30" fill="${p.wood}" stroke="${p.woodInk}" stroke-width="1.5"/>`;
    g += `<path d="M${Math.min(x0, x1) + 4} ${y - 22}h${Math.abs(x1 - x0) - 8}" stroke="${p.woodInk}" stroke-width=".8" opacity=".6"/>`;
  }
  g += '</g>';
  const bx = left ? [0, FLOOR - 200, n * sw + 60, FLOOR + 10] : [W - n * sw - 60, FLOOR - 200, W, FLOOR + 10];
  return { g, box: bx };
}

// 앞에 그려서 물건을 가리는 것: 난간
function banister(p, left) {
  let g = '<g>';
  const n = 7, sw = 22;
  const xs = [];
  for (let i = 0; i <= n; i++) xs.push(left ? i * sw + 40 : W - i * sw - 40);
  const ys = xs.map((_, i) => FLOOR - 20 - i * 30);
  for (let i = 0; i <= n; i++) g += `<rect x="${xs[i] - 3}" y="${ys[i] - 40}" width="6" height="48" fill="${p.wood}" stroke="${p.woodInk}"/>`;
  g += `<path d="M${xs[0]} ${ys[0] - 42}L${xs[n]} ${ys[n] - 42}" stroke="${p.woodInk}" stroke-width="9" stroke-linecap="round"/>`;
  g += `<path d="M${xs[0]} ${ys[0] - 42}L${xs[n]} ${ys[n] - 42}" stroke="${p.wood}" stroke-width="5" stroke-linecap="round"/>`;
  g += `<rect x="${xs[0] - 8}" y="${ys[0] - 60}" width="16" height="66" fill="${p.wood}" stroke="${p.woodInk}" stroke-width="1.5"/><circle cx="${xs[0]}" cy="${ys[0] - 64}" r="8" fill="${p.wood}" stroke="${p.woodInk}"/>`;
  g += '</g>';
  const x0 = Math.min(xs[0], xs[n]) - 8, x1 = Math.max(xs[0], xs[n]) + 8;
  return { g, box: [x0, ys[n] - 50, x1, ys[0] + 8], posts: xs.map((x, i) => [x, ys[i] - 16]) };
}

function cabinet(p, x) {
  const w = 104, h = 64, y = FLOOR - h + 26;
  const g = `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${p.wood}" stroke="${p.woodInk}" stroke-width="2"/>
    <rect x="${x - 4}" y="${y - 6}" width="${w + 8}" height="8" rx="2" fill="${p.woodInk}"/>
    <path d="M${x + w / 2} ${y + 6}v${h - 12}" stroke="${p.woodInk}" stroke-width="1.5"/>
    ${[0, 1].map(i => `<path d="M${x + 8 + i * w / 2} ${y + 12}h${w / 2 - 16}M${x + 8 + i * w / 2} ${y + 22}h${w / 2 - 16}M${x + 8 + i * w / 2} ${y + 32}h${w / 2 - 16}M${x + 8 + i * w / 2} ${y + 42}h${w / 2 - 16}" stroke="${p.woodInk}" stroke-width=".9" opacity=".7"/>`).join('')}
    <circle cx="${x + w / 2 - 6}" cy="${y + h / 2}" r="2.5" fill="${p.metal}"/><circle cx="${x + w / 2 + 6}" cy="${y + h / 2}" r="2.5" fill="${p.metal}"/></g>`;
  return { g, box: [x - 4, y - 6, x + w + 4, y + h] };
}

function clock(p, x, y) {
  let ticks = '';
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ticks += `M${f1(x + Math.sin(a) * 17)} ${f1(y - Math.cos(a) * 17)}L${f1(x + Math.sin(a) * 21)} ${f1(y - Math.cos(a) * 21)}`;
  }
  const g = `<g><circle cx="${x}" cy="${y}" r="27" fill="${p.wood}" stroke="${p.woodInk}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="23" fill="${p.wallHi}" opacity=".8"/>
    <path d="${ticks}" stroke="${p.woodInk}" stroke-width="1.5"/><path d="M${x} ${y}l${R(10) - 5} -13M${x} ${y}l10 ${R(10) - 3}" stroke="${p.woodInk}" stroke-width="2" stroke-linecap="round"/>
    <path d="M${x} ${y + 27}v40" stroke="${p.woodInk}" stroke-width="1.5"/><circle cx="${x}" cy="${y + 72}" r="7" fill="${p.metal}" stroke="${p.woodInk}"/></g>`;
  return { g, box: [x - 27, y - 27, x + 27, y + 80] };
}

function frame(p, x, y) {
  const w = 70, h = 54;
  const g = `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${p.woodInk}"/><rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 12}" fill="${p.wallHi}"/>
    <path d="M${x + 6} ${y + h - 14}l14-16 10 10 12-18 22 24" fill="none" stroke="${p.greenInk}" stroke-width="1.6"/>
    <circle cx="${x + w - 18}" cy="${y + 16}" r="4" fill="none" stroke="${p.woodInk}"/><path d="M${x + 8} ${y + h - 10}h${w - 16}" stroke="${p.greenInk}" opacity=".6"/></g>`;
  return { g, box: [x, y, x + w, y + h] };
}

function coatRack(p, x) {
  const top = 120;
  const g = `<g><path d="M${x} ${top}v${FLOOR - top + 20}M${x - 18} ${FLOOR + 20}h36" stroke="${p.woodInk}" stroke-width="5" stroke-linecap="round"/>
    <path d="M${x} ${top + 10}l-16-8M${x} ${top + 10}l16-8M${x} ${top + 22}l-14 6M${x} ${top + 22}l14 6" stroke="${p.woodInk}" stroke-width="3" stroke-linecap="round"/></g>`;
  return { g, box: [x - 20, top - 6, x + 20, FLOOR + 22] };
}

// 앞에 걸린 외투: 물건을 가린다
function coat(p, x, y, color, ink, dir) {
  const g = `<g><path d="M${x} ${y}c${dir * 10} 4 ${dir * 22} 10 ${dir * 24} 26l4 74c-10 6-30 6-40 0l4-74c2-16 4-22 8-26z" fill="${color}" stroke="${ink}" stroke-width="1.6"/>
    <path d="M${x + dir * 4} ${y + 12}l${dir * 2} 80M${x - dir * 2} ${y + 40}h${dir * 10}" stroke="${ink}" stroke-width="1" opacity=".7"/>
    <circle cx="${x + dir * 9}" cy="${y + 50}" r="1.8" fill="${ink}"/><circle cx="${x + dir * 9}" cy="${y + 64}" r="1.8" fill="${ink}"/></g>`;
  return { g, box: dir > 0 ? [x - 12, y, x + 28, y + 104] : [x - 28, y, x + 12, y + 104] };
}

function plant(p, x) {
  const base = FLOOR + 70;
  let leaves = '';
  for (let i = 0; i < 9; i++) {
    const a = -1.2 + i * 0.3, len = 60 + R(40);
    const ex = x + Math.sin(a) * len, ey = base - 30 - Math.cos(a) * len;
    leaves += `<path d="M${x} ${base - 30}Q${f1(x + Math.sin(a) * len * 0.3 - 12)} ${f1(base - 30 - len * 0.6)} ${f1(ex)} ${f1(ey)}Q${f1(x + Math.sin(a) * len * 0.6 + 10)} ${f1(base - 30 - len * 0.3)} ${x} ${base - 30}z" fill="${p.green}" stroke="${p.greenInk}" stroke-width="1.2"/>`;
  }
  const g = `<g>${leaves}<path d="M${x - 24} ${base - 32}h48l-6 40h-36z" fill="${p.rug}" stroke="${p.rugInk}" stroke-width="1.6"/><path d="M${x - 22} ${base - 20}h44" stroke="${p.rugInk}" opacity=".6"/></g>`;
  return { g, box: [x - 60, base - 140, x + 60, base + 8] };
}

function umbrellaStand(p, x) {
  const y = FLOOR + 40;
  const g = `<g><path d="M${x - 8} ${y - 40}l-10-40M${x + 4} ${y - 40}l6-46M${x + 10} ${y - 40}l14-34" stroke="${p.woodInk}" stroke-width="3" stroke-linecap="round"/>
    <path d="M${x - 18} ${y - 82}c-4 4-2 8 2 8M${x + 10} ${y - 86}c4-4 8-2 8 2" fill="none" stroke="${p.woodInk}" stroke-width="2.5"/>
    <rect x="${x - 18}" y="${y - 42}" width="36" height="48" rx="4" fill="${p.metal}" stroke="${p.woodInk}" stroke-width="1.6"/>
    <path d="M${x - 18} ${y - 30}h36M${x - 18} ${y - 6}h36" stroke="${p.woodInk}" opacity=".6"/></g>`;
  return { g, box: [x - 20, y - 88, x + 26, y + 8] };
}

function lamp(p, x) {
  const g = `<g><path d="M${x} 0v34" stroke="${p.wallInk}" stroke-width="1.5"/><path d="M${x - 26} 58l8-24h36l8 24z" fill="${p.wallHi}" stroke="${p.wallInk}" stroke-width="1.6"/>
    <path d="M${x - 20} 46h40" stroke="${p.wallInk}" opacity=".6"/><circle cx="${x}" cy="62" r="5" fill="#e8d9a0" opacity=".8"/></g>`;
  return { g, box: [x - 26, 0, x + 26, 68] };
}

function rug(p, cx, cy) {
  const rx = 120, ry = 44;
  let fr = '';
  for (let a = 0; a < Math.PI * 2; a += 0.16) fr += `M${f1(cx + Math.cos(a) * rx)} ${f1(cy + Math.sin(a) * ry)}L${f1(cx + Math.cos(a) * (rx + 7))} ${f1(cy + Math.sin(a) * (ry + 4))}`;
  const g = `<g><path d="${fr}" stroke="${p.rugInk}" stroke-width="1.2"/><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${p.rug}" stroke="${p.rugInk}" stroke-width="2"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx - 14}" ry="${ry - 8}" fill="none" stroke="${p.rugInk}" stroke-width="1.4" stroke-dasharray="6 4"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx - 40}" ry="${ry - 20}" fill="none" stroke="${p.wallHi}" stroke-width="1.2" opacity=".5"/>
    <path d="M${cx - 30} ${cy}c10-10 20 10 30 0s20 10 30 0M${cx - 50} ${cy + 14}c10-6 20 6 30 0M${cx + 20} ${cy - 14}c10-6 20 6 30 0" fill="none" stroke="${p.rugInk}" stroke-width="1.2" opacity=".8"/></g>`;
  return { g, box: [cx - rx, cy - ry, cx + rx, cy + ry] };
}

// 물건 하나의 SVG
export function iconSvg(o) {
  const ic = ICONS.find(i => i.k === o.k);
  const sc = o.s / 24;
  const tf = `translate(${o.x} ${o.y}) rotate(${o.rot}) scale(${o.flip ? -sc : sc} ${sc}) translate(-12 -12)`;
  // 밝은 선을 아래에 깔아 어두운 곳에서도 아주 사라지지는 않게 한다
  return `<g transform="${tf}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${ic.d}" stroke="${o.lite}" stroke-width="${f1(o.w + 1.2)}" opacity="${f1(o.o * 0.45)}"/><path d="${ic.d}" stroke="${o.ink}" stroke-width="${f1(o.w)}" opacity="${o.o}"/></g>`;
}

function inBox(x, y, b, pad = 0) { return x >= b[0] - pad && x <= b[2] + pad && y >= b[1] - pad && y <= b[3] + pad; }

// objs: [{ k, diff, owner }] → 그림과 각 물건의 자리
export function makeHall(objs) {
  const p = PALETTES[R(PALETTES.length)];
  const stairLeft = Math.random() < 0.5;
  const motif = R(4);
  const back = [], front = [];
  const st = stairs(p, stairLeft); back.push(st);
  const doorX = stairLeft ? 200 + R(30) : 70 + R(30);
  back.push(door(p, doorX));
  const sideX = stairLeft ? 20 : W - 20; // 계단 반대쪽 벽
  const otherSide = stairLeft ? [W - 70, W - 20] : [20, 70];
  back.push(clock(p, stairLeft ? 170 : 190, 60 + R(20)));
  back.push(frame(p, stairLeft ? 290 - R(10) : 4 + R(10), 120 + R(30)));
  back.push(lamp(p, stairLeft ? 110 + R(30) : 230 + R(30)));
  back.push(cabinet(p, stairLeft ? W - 112 : 8));
  back.push(rug(p, 180 + R(30) - 15, 410 + R(20)));
  const rack = coatRack(p, stairLeft ? doorX - 30 : doorX + 116); back.push(rack);
  const bn = banister(p, stairLeft); front.push(bn);
  front.push(coat(p, rack.box[0] + 20, 122, p.rug, p.rugInk, -1));
  front.push(coat(p, rack.box[0] + 20, 128, p.wallHi, p.wallInk, 1));
  front.push(plant(p, otherSide[0] + R(20)));
  front.push(umbrellaStand(p, stairLeft ? doorX - 70 + R(10) : doorX + 160 - R(10)));
  void sideX;

  // 바닥 판자
  let planks = '';
  for (let y = FLOOR + 14; y < H; y += 18) {
    planks += `M0 ${y}H${W}`;
    const off = R(60);
    for (let x = off; x < W; x += 70 + R(40)) planks += `M${x} ${y - 18}v18`;
  }
  // 바닥 나뭇결
  let grain = '';
  for (let i = 0; i < 26; i++) { const x = R(W), y = FLOOR + 6 + R(H - FLOOR - 10); grain += `M${x} ${y}q10 -3 22 0`; }

  // 물건 자리 정하기
  const placed = [];
  const occluders = front.map(f => f.box);
  const allBoxes = [...back, ...front].map(b => b.box);
  for (const ob of objs) {
    const h = HIDE[ob.diff - 1];
    const s = h.s + R(5) - 2;
    let best = null, bestD = -1;
    const wantCover = Math.random() < h.cover;
    for (let t = 0; t < 80; t++) {
      let x, y;
      if (wantCover && t < 50) {
        const b = occluders[R(occluders.length)];
        // 가리는 물건의 가장자리에 반쯤 걸치게
        const side = R(4);
        x = side === 0 ? b[0] + s * 0.15 : side === 1 ? b[2] - s * 0.15 : between(b[0] + s / 2, b[2] - s / 2);
        y = side === 2 ? b[1] + s * 0.15 : side === 3 ? b[3] - s * 0.15 : between(b[1] + s / 2, b[3] - s / 2);
      } else {
        x = between(s, W - s); y = between(s + 10, H - s);
        // 쉬운 물건은 앞 가구에 너무 많이 가리지 않게
        if (!wantCover && occluders.some(b => inBox(x, y, b, -s * 0.2)) && t < 60) continue;
      }
      if (x < s / 2 || y < s / 2 || x > W - s / 2 || y > H - s / 2) continue;
      // 가리는 것 안쪽 깊이 들어가 안 보이면 안 됨
      if (occluders.some(b => inBox(x, y, b, -s * 0.5))) continue;
      let d = Infinity;
      for (const q of placed) d = Math.min(d, Math.hypot(q.x - x, q.y - y) - (q.s + s) / 2);
      if (d > bestD) { bestD = d; best = { x, y }; }
      if (d > 8) break;
    }
    // 어디에 놓였는지에 따라 같은 계열 색으로 숨긴다
    const onFloor = best.y > FLOOR + 10;
    const onWood = allBoxes.slice(0, 2).some(b => inBox(best.x, best.y, b)) || inBox(best.x, best.y, back[5].box);
    const onRug = inBox(best.x, best.y, back[6].box, -10);
    const ink = onRug ? p.rugInk : onWood ? p.woodInk : onFloor ? p.floorInk : p.wallInk;
    const lite = onRug || !(onWood || onFloor) ? p.wallHi : p.metal;
    placed.push({
      ...ob, x: Math.round(best.x), y: Math.round(best.y), s,
      rot: R(h.rot * 2 + 1) - h.rot, flip: h.flip && Math.random() < 0.5,
      w: h.w, o: h.o, ink, lite,
    });
  }

  const pat = `<pattern id="wp" width="30" height="25" patternUnits="userSpaceOnUse">${wallMotif(p, motif)}</pattern>`;
  const svg = `<defs>${pat}</defs><rect width="${W}" height="${FLOOR}" fill="${p.wall}"/><rect width="${W}" height="${FLOOR}" fill="url(#wp)"/>
    <rect y="${FLOOR - 6}" width="${W}" height="12" fill="${p.woodInk}"/><rect y="${FLOOR + 6}" width="${W}" height="${H - FLOOR - 6}" fill="${p.floor}"/>
    <path d="${planks}" stroke="${p.floorInk}" stroke-width="1.3"/><path d="${grain}" fill="none" stroke="${p.floorInk}" stroke-width=".9" opacity=".6"/>
    ${back.map(b => b.g).join('')}${placed.map(iconSvg).join('')}${front.map(b => b.g).join('')}`;
  return { svg, placed };
}
