import { getCookie, SESSION_COOKIE, withSessionCookies, json, logActivity } from './_lib.js';

export async function onRequestPost(context) {
  const { env, request } = context;
  try {
    const token = getCookie(request, SESSION_COOKIE);
    if (token) {
      // Logout is a public endpoint, so the session is looked up here to know
      // whose sign-out to record.
      const s = await env.DB.prepare(
        'SELECT s.username, s.role, u.name FROM sessions s LEFT JOIN users u ON u.username = s.username WHERE s.token = ?'
      ).bind(token).first();
      await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
      if (s) await logActivity(context, { category: 'AUTH', action: 'LOGOUT', who: { username: s.username, name: s.name, role: s.role } });
    }
    return withSessionCookies(json({ success: true }), request, { clear: true });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}
