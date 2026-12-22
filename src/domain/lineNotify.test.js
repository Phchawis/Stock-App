import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { onRequest as notify } from '../../functions/api/admin/line_notify.js';
import { onRequest as middleware } from '../../functions/api/_middleware.js';

// A stand-in for D1 that knows only the statements this endpoint runs.
function fakeDb() {
  const db = { sentOn: null, log: [], lots: [{ name: 'X', lot: 'L1', expiry: '2026-12-23', qty: 1, unit: 'Box', days_left: 1 }] };
  db.prepare = (sql) => {
    let args = [];
    const st = {
      bind: (...a) => { args = a; return st; },
      all: async () => ({ results: db.lots }),
      first: async () => (/COUNT/.test(sql) ? { n: db.log.filter(l => l === 'LINE_BLOCKED').length } : null),
      run: async () => {
        if (/INTO app_settings/.test(sql)) { const won = db.sentOn !== args[1]; db.sentOn = args[1]; return { meta: { changes: won ? 1 : 0 } }; }
        if (/DELETE FROM app_settings/.test(sql)) db.sentOn = null;
        if (/INTO activity_log/.test(sql)) db.log.push(args[5]);
        return { meta: { changes: 1 } };
      },
    };
    return st;
  };
  return db;
}
const at = (bangkok) => vi.setSystemTime(new Date(`${bangkok}:00+07:00`));
let env, line;
const call = (method = 'GET', auth = null) => notify({
  env, data: auth ? { auth } : {}, request: new Request('https://x.test/api/admin/line_notify', { method }),
});

beforeEach(() => {
  vi.useFakeTimers();
  env = { DB: fakeDb(), LINE_CHANNEL_ACCESS_TOKEN: 't', LINE_GROUP_ID: 'g' };
  line = vi.fn(async () => new Response('{}'));
  vi.stubGlobal('fetch', line);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('LINE expiry alert', () => {
  it('refuses the open link outside the morning window', async () => {
    for (const t of ['2026-12-22T02:55', '2026-12-22T07:29', '2026-12-22T09:01', '2026-12-22T18:03']) {
      at(t);
      expect((await call()).status).toBe(403);
    }
    expect(line).not.toHaveBeenCalled();
    expect(env.DB.log).toEqual(Array(4).fill('LINE_BLOCKED'));
  });
  it('sends once in the morning, and again the next day', async () => {
    at('2026-12-23T08:00');
    expect((await call()).status).toBe(200);
    await call();
    expect(line).toHaveBeenCalledTimes(1);
    at('2026-12-24T08:00');
    await call();
    expect(line).toHaveBeenCalledTimes(2);
  });
  it('can retry the same morning after LINE fails', async () => {
    at('2026-12-23T08:00');
    line.mockImplementationOnce(async () => new Response('down', { status: 500 }));
    expect((await call()).status).toBe(500);
    expect((await call()).status).toBe(200);
    expect(env.DB.log).toEqual(['LINE_FAILED', 'LINE_SENT_AUTO']);
  });
  it('lets a signed-in user send at any time without using up the daily send', async () => {
    at('2026-12-23T07:45');
    expect((await call('POST', { username: 'u', role: 'technician' })).status).toBe(200);
    at('2026-12-23T08:00');
    await call();
    expect(line).toHaveBeenCalledTimes(2);
    expect(env.DB.log).toEqual(['LINE_SENT_MANUAL', 'LINE_SENT_AUTO']);
  });
  it('stops logging refused calls after 50 in a day', async () => {
    at('2026-12-22T03:00');
    for (let i = 0; i < 60; i++) await call();
    expect(env.DB.log).toHaveLength(50);
  });
  it('without a session only GET gets past the middleware', async () => {
    const through = async (method) => (await middleware({
      env, data: {}, next: () => new Response('ok'), request: new Request('https://x.test/api/admin/line_notify', { method }),
    })).status;
    expect(await through('GET')).toBe(200);
    expect(await through('POST')).toBe(401);
    expect(await through('HEAD')).toBe(401);
  });
});
