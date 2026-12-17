import { GameRoom, Records } from './room.js';
import { gemini } from './ai.js';
export { GameRoom, Records };

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // 헷갈리는 I, O 제외

// Gemini 점검 결과는 5분 동안 재사용해 무료 한도를 아낀다
let aiCache = null;
async function aiCheck(env) {
  if (!env.GEMINI_API_KEY) return { key: false, ok: false, reason: 'no_key' };
  // 성공은 5분, 실패는 30초 동안 결과를 재사용
  if (aiCache && Date.now() - aiCache.at < (aiCache.res.ok ? 5 * 60000 : 30000)) return aiCache.res;
  const t0 = Date.now();
  const diag = {};
  const out = await gemini(env, '"네"라고 한 단어로만 답하세요.', { maxTokens: 20, temperature: 0, timeoutMs: 15000, diag });
  const res = { key: true, ok: !!out, ms: Date.now() - t0, reason: out ? 'ok' : (diag.reason || 'unknown'), model: diag.model || null, list: diag.list || null, models: diag.models || [], tried: diag.tried || [] };
  aiCache = { at: Date.now(), res };
  return res;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/new') {
      let code = '';
      for (let i = 0; i < 4; i++) code += LETTERS[Math.floor(Math.random() * LETTERS.length)];
      return Response.json({ code });
    }
    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, at: Date.now() }, { headers: { 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/api/ai-check') {
      return Response.json(await aiCheck(env), { headers: { 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/api/records') {
      const stub = env.RECORDS.get(env.RECORDS.idFromName('all'));
      return stub.fetch('https://rec/list');
    }
    if (url.pathname === '/ws') {
      const code = (url.searchParams.get('code') || '').toUpperCase();
      if (!/^[A-Z]{4}$/.test(code)) return new Response('bad code', { status: 400 });
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      return stub.fetch(req);
    }
    return env.ASSETS.fetch(req);
  },
};
