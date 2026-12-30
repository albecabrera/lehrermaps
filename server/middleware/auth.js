import teacherAuth from '../lib/teacherAuth.js';

export default async function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : req.query.token;
  if (!token) return res.status(401).json({ error: 'Nicht autorisiert' });
  try {
    req.user = await teacherAuth.verify(token);
    if (req.user?.role !== 'lehrer') return res.status(401).json({ error: 'Token ungültig oder nicht autorisiert' });
    next();
  } catch {
    res.status(401).json({ error: 'Token ungültig oder abgelaufen' });
  }
}

export function teacherOnly(req, res, next) {
  if (req.user?.role !== 'lehrer') return res.status(403).json({ error: 'Nur für Lehrkräfte' });
  return next();
}
