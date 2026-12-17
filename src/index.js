import { GameRoom, Records } from './room.js';
export { GameRoom, Records };

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // 헷갈리는 I, O 제외

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/new') {
      let code = '';
      for (let i = 0; i < 4; i++) code += LETTERS[Math.floor(Math.random() * LETTERS.length)];
      return Response.json({ code });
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
