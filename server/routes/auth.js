import { Router } from 'express';
import teacherAuth from '../lib/teacherAuth.js';
import authMiddleware from '../middleware/auth.js';

const router = Router();
router.use((req, res, next) => { if (req.path === '/login' || req.path === '/auth/password') res.set('Cache-Control', 'no-store'); next(); });

const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
function loginLimit(req, res, next) {
  const key = `${req.ip}:${req.path}`;
  const now = Date.now();
  for (const [oldKey, item] of attempts) if (now - item.started >= WINDOW_MS) attempts.delete(oldKey);
  if (attempts.size > 10000) return res.status(429).json({ error: 'Bitte später erneut versuchen.' });
  const item = attempts.get(key);
  if (item && now - item.started < WINDOW_MS && item.count >= MAX_ATTEMPTS) {
    res.set('Retry-After', String(Math.ceil((WINDOW_MS - (now - item.started)) / 1000)));
    return res.status(429).json({ error: 'Zu viele Anmeldeversuche. Bitte später erneut versuchen.' });
  }
  req.loginAttemptKey = key;
  return next();
}
function failedLogin(req) {
  const now = Date.now(); const current = attempts.get(req.loginAttemptKey);
  attempts.set(req.loginAttemptKey, !current || now - current.started >= WINDOW_MS ? { started: now, count: 1 } : { ...current, count: current.count + 1 });
}
function successfulLogin(req) { attempts.delete(req.loginAttemptKey); }

router.post('/login', loginLimit, async (req, res) => {
  try {
    const token = await teacherAuth.login(req.body?.password);
    if (!token) { failedLogin(req); return res.status(401).json({ error: 'Falsches Passwort' }); }
    successfulLogin(req); res.json({ token });
  } catch (error) { res.status(error.status || 500).json({ error: error.status ? error.message : 'Anmeldung fehlgeschlagen.' }); }
});
router.post('/auth/password', authMiddleware, loginLimit, async (req, res) => {
  try { const token = await teacherAuth.change(req.user, req.body); successfulLogin(req); res.json({ token }); }
  catch (error) { failedLogin(req); res.status(error.status || 500).json({ error: error.status ? error.message : 'Passwortänderung fehlgeschlagen.' }); }
});
export default router;
