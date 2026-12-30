import { Router } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import auth from '../middleware/auth.js';
import { ContactsVault, contactsKey } from '../lib/contacts.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export function createContactsRouter({ vaultFactory, sourceDirectory = path.join(root, 'private-contact-uploads') } = {}) {
  const router = Router();
  let vault;
  router.use((req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', Pragma: 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    // Never accept a credential or unlock capability in a URL.
    if (!req.headers.authorization?.startsWith('Bearer ')) return res.status(401).json({ error: 'Nicht autorisiert' });
    return auth(req, res, next);
  });
  router.use((req, res, next) => {
    try {
      vault ||= vaultFactory ? vaultFactory() : new ContactsVault({ directory: process.env.CONTACTS_STORAGE_DIR || path.join(root, 'storage/private/contacts'), key: contactsKey() });
      req.contactSession = req.headers.authorization.slice(7);
      next();
    } catch { res.status(503).json({ error: 'Kontakte sind noch nicht sicher konfiguriert.' }); }
  });
  const attempt = (operation) => async (req, res) => {
    try { res.json(await vault[operation](req.body?.code, req.contactSession)); }
    catch (error) { if (error.status === 429) res.set('Retry-After', String(vault.status().retryAfter || 900)); res.status(error.status || 503).json({ error: error.status ? error.message : 'Kontaktzugriff ist vorübergehend nicht möglich.' }); }
  };
  router.get('/status', (req, res) => res.json(vault.status()));
  router.post('/setup', attempt('setup'));
  router.post('/unlock', attempt('unlock'));
  router.post('/lock', (req, res) => { vault.lock(req.headers['x-contacts-unlock'], req.contactSession); res.json({ ok: true }); });
  router.use((req, res, next) => vault.authorized(req.headers['x-contacts-unlock'], req.contactSession) ? next() : res.status(423).json({ error: 'Kontakte sind gesperrt. Bitte den Zugangscode eingeben.' }));
  router.get('/', (req, res) => {
    try { res.json({ records: vault.read(), sources: [1, 2] }); }
    catch { res.status(503).json({ error: 'Kontaktdaten können nicht entschlüsselt werden.' }); }
  });
  router.put('/', (req, res) => {
    try { vault.save(req.body?.records); res.json({ ok: true }); }
    catch (error) { res.status(error.status || 503).json({ error: error.status ? error.message : 'Kontakte konnten nicht gespeichert werden.' }); }
  });
  router.get('/sources/:id', (req, res) => {
    const filenames = { '1': 'IMG_3570.jpeg', '2': 'IMG_3571.jpeg' };
    const name = filenames[req.params.id];
    if (!name) return res.status(404).json({ error: 'Quelle nicht gefunden' });
    res.type('image/jpeg').sendFile(path.join(sourceDirectory, name), (error) => {
      if (error && !res.headersSent) res.status(404).json({ error: 'Quelle nicht verfügbar' });
    });
  });
  return router;
}
export default createContactsRouter();
