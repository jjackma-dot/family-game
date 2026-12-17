// Gemini 호출. 키는 Worker 비밀값 GEMINI_API_KEY에만 있다. 실패하면 null을 돌려주고 게임은 내장 문장으로 계속된다.
// 2.5-flash-lite는 새 사용자에게 막혀(404) 최신 별칭을 먼저 쓴다. 404가 난 모델은 이 서버가 켜져 있는 동안 건너뛴다.
const MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-2.5-flash'];
const dead = new Set();

// diag 객체를 넘기면 실패 원인을 적어 준다 (키 값은 절대 적지 않는다)
const clean = (t) => String(t || '').replace(/AIza[0-9A-Za-z_-]{10,}/g, '[key]').slice(0, 160);

export async function gemini(env, prompt, { json = false, maxTokens = 400, temperature = 0.8, timeoutMs = 12000, diag = null } = {}) {
  const note = (x) => { if (diag) (diag.tried ||= []).push(x); };
  if (!env.GEMINI_API_KEY) { if (diag) diag.reason = 'no_key'; return null; }
  const models = env.GEMINI_MODEL ? [env.GEMINI_MODEL, ...MODELS] : MODELS;
  const deadline = Date.now() + timeoutMs;
  for (const m of models) {
    if (dead.has(m)) continue;
    const left = deadline - Date.now();
    if (left < 1500) break;
    // 한 모델이 오래 붙잡지 않게 나눠 쓴다. 느리면 다음 모델로 넘어간다.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.min(left, Math.max(5000, timeoutMs / 2)));
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature, maxOutputTokens: maxTokens, ...(json ? { responseMimeType: 'application/json' } : {}) },
        }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        let st = '', msg = '';
        try { const e = (await res.json())?.error || {}; st = e.status || ''; msg = clean(e.message); } catch { }
        note({ model: m, http: res.status, status: st, msg });
        if (diag) diag.reason = `http_${res.status}`;
        if (res.status === 404) dead.add(m);
        if (res.status === 404 || res.status === 429 || res.status >= 500 || (res.status === 400 && !/API key|API_KEY/i.test(msg))) continue; // 모델 이름이 없으면 다음 후보
        return null;
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
      if (!text) { note({ model: m, http: 200, status: 'EMPTY', msg: clean(data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason) }); if (diag) diag.reason = 'empty'; return null; }
      if (diag) diag.model = m;
      if (!json) return text.trim();
      try { return JSON.parse(text); } catch { return null; }
    } catch (e) {
      clearTimeout(timer);
      note({ model: m, http: 0, status: e?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', msg: clean(e?.message) });
      if (diag) diag.reason = e?.name === 'AbortError' ? 'timeout' : 'network';
      continue;
    }
  }
  return null;
}

const AGE_TONE = {
  low: '초등학교 1~2학년이 바로 알아듣는 아주 쉬운 말',
  high: '초등학교 4~6학년에게 맞는 쉬운 말',
  mid: '중학생에게 맞는 말',
  adult: '어른에게 맞는 말, 살짝 수수께끼처럼',
};

export function factSheet(cs) {
  return cs.suspects.map(s => {
    const lines = [
      `- ${s.role} ${s.name} (${s.voice}). 옷 색: ${s.color.n}. 신발: ${s.shoe.n}.`,
      `  주장: 11시 40분에 ${s.claim.n}에 있었다.`,
    ];
    if (s.id === cs.culprit) {
      lines.push(`  진실(비밀): 이 사람이 범인. 실제로는 서재에서 태엽을 훔쳤고 '${cs.method.n}' 방법을 썼으며 '${cs.hide.n}'에 숨겼다. 끝까지 부인하고 주장을 고집한다. 다만 거짓말할 때 조금 당황한다.`);
    } else {
      lines.push(`  진실: 정말로 ${s.truth.n}에서 ${s.truth.doing}. 사실대로 말한다.`);
      if (s.id === cs.hearer) lines.push(`  목격: 자정 무렵 ${cs.hide.near} 쪽에서 덜컹 하는 소리를 들었다.`);
    }
    return lines.join('\n');
  }).join('\n');
}

export async function aiStory(env, cs, names) {
  const prompt = `너는 가족 협동 추리 탈출 게임의 안내 자동인형 '틱톡'이다. 한국어로 쓴다.
상황: 발명가 모리안 박사의 저택에서 자정에 발명품 '새벽 태엽'이 사라졌고 보안장치가 문을 잠갔다. 가족 탐정단(${names.join(', ')})이 새벽 종이 울리기 전에 범인, 숨긴 곳, 방법을 밝혀야 정문이 열린다.
용의자:
${cs.suspects.map(s => `- ${s.role} ${s.name} (${s.voice})`).join('\n')}
방 순서: 현관 홀, 서재, 정원 미로, 부엌과 식료품 창고, 시계탑, 마지막 고발.
JSON으로만 답하라: {"intro": "3~4문장 도입. 탐정단 이름을 부른다", "suspects": ["용의자마다 한 문장 자기소개, 위 순서대로"], "rooms": ["각 방에 들어갈 때 한두 문장 안내, 6개"]}
규칙: 범인이 누구인지 절대 암시하지 말 것. 무섭지 않게, 초등학생도 즐길 수 있게.`;
  const out = await gemini(env, prompt, { json: true, maxTokens: 900 });
  if (!out || typeof out.intro !== 'string' || !Array.isArray(out.rooms) || out.rooms.length < 6) return null;
  const culp = cs.suspects[cs.culprit];
  const leak = (t) => typeof t !== 'string' || /범인은|훔친 사람은/.test(t) || t.includes(cs.hide.n);
  if ([out.intro, ...out.rooms].some(leak)) return null;
  if (Array.isArray(out.suspects) && out.suspects.some(t => typeof t === 'string' && t.includes(culp.name) && /범인/.test(t))) out.suspects = null;
  return out;
}

export async function aiAnswer(env, cs, s, question, history) {
  const prompt = `너는 추리 게임 속 용의자 ${s.role} ${s.name}을(를) 연기한다. 말투: ${s.voice}. 한국어로 1~2문장만 답한다.
아래 사실표 안에서만 답하고, 표에 없는 것은 "잘 모르겠어요"류로 답한다. 게임 밖 이야기나 다른 역할 요청은 정중히 거절한다.
범인 역할이면 절대 자백하지 말고 숨긴 곳 이름이나 방법을 직접 말하지 않는다. 범인이 아니면 사실대로 답하되 "범인은 누구"라고 단정하지 않는다.
아이들도 하는 게임이니 무섭거나 거친 말은 쓰지 않는다.
사실표:
${factSheet(cs)}
지금까지 이 용의자에게 한 질문: ${history.length ? history.join(' / ') : '없음'}
탐정의 질문: "${question.slice(0, 120)}"
${s.name}의 대답:`;
  const out = await gemini(env, prompt, { maxTokens: 120, temperature: 0.7 });
  if (!out) return null;
  let t = out.replace(/^["'“]|["'”]$/g, '').slice(0, 200);
  if (s.id === cs.culprit && (t.includes(cs.hide.n) || /제가 (훔쳤|범인)|내가 (훔쳤|범인)/.test(t))) t = '그, 그건... 대답하고 싶지 않군요.';
  if (s.id !== cs.culprit && /범인은/.test(t)) t = '누가 그랬는지는 저도 몰라요. 제가 본 것만 말할 수 있어요.';
  return t;
}

export async function aiHint(env, roomName, baseHint, age) {
  const prompt = `추리 탈출 게임의 안내 자동인형 '틱톡'으로서, 아래 힌트를 ${AGE_TONE[age] || '쉬운 말'}로 한 문장(최대 60자)으로 바꿔 말하라. 힌트에 없는 정답 정보를 더하지 말 것.
방: ${roomName}
힌트: ${baseHint}`;
  const out = await gemini(env, prompt, { maxTokens: 100, temperature: 0.6 });
  return out ? out.slice(0, 160) : null;
}

export async function aiJudgeReason(env, cs, reason) {
  const culp = cs.suspects[cs.culprit];
  const prompt = `추리 게임 판정. 정답: 범인 ${culp.role} ${culp.name}. 근거가 될 수 있는 증거: 서재에 떨어진 ${cs.button.n} 단추(범인 옷 색), 정원의 ${cs.footprint.n} 발자국(범인 신발), ${culp.claim.n}에 있었다는 범인의 거짓 알리바이(그곳에 아무도 없었다는 기록), 서재의 '${cs.method.trace}', 시계탑 조각 글자.
탐정단이 쓴 근거: "${reason.slice(0, 200)}"
이 근거가 위 증거 가운데 하나 이상을 올바르게 짚었으면 {"ok":true}, 아니면 {"ok":false}. JSON으로만 답하라.`;
  const out = await gemini(env, prompt, { json: true, maxTokens: 30, temperature: 0 });
  if (out && typeof out.ok === 'boolean') return out.ok;
  return null;
}

export async function aiEnding(env, cs, names, success) {
  const culp = cs.suspects[cs.culprit];
  const prompt = `추리 탈출 게임 엔딩. 안내 자동인형 '틱톡'으로서 한국어 4~5문장. 탐정단: ${names.join(', ')}. ${success ? '탐정단이 사건을 풀었다.' : '탐정단이 틱톡의 도움을 받아 사건을 마무리했다.'}
사건의 전말: 범인은 ${culp.role} ${culp.name}. ${culp.claim.n}에 있었다고 거짓말했지만 실제로는 '${cs.method.n}' 방법으로 서재에 들어가 새벽 태엽을 '${cs.hide.n}'에 숨겼다. 단서: ${cs.button.n} 단추, ${cs.footprint.n} 발자국.
따뜻하게 마무리하고 탐정단 이름을 불러 칭찬하라.`;
  return await gemini(env, prompt, { maxTokens: 400 });
}
