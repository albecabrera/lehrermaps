import { Router } from 'express';

const router = Router();
const cache = new Map();
const pending = new Map();
const CACHE_MS = 6 * 60 * 60 * 1000;
const SEARCH_INTERVAL_MS = 6100;
let nextSearchAt = 0;

const numberOrNull = (value) => {
  const number = Number(value);
  return value === null || value === undefined || value === '' || !Number.isFinite(number) || number < 0
    ? null : number;
};

export function normalizeProduct(product) {
  const name = String(product?.product_name_de || product?.product_name || '').trim();
  const code = String(product?.code || '').trim();
  if (!name || !code) return null;
  const nutrients = product.nutriments || {};
  const energy = numberOrNull(nutrients['energy-kcal_100g']);
  const kilojoules = numberOrNull(nutrients['energy-kj_100g']);
  return {
    code,
    name,
    brand: String(product.brands || '').trim(),
    quantity: String(product.quantity || '').trim(),
    kcal: energy ?? (kilojoules === null ? null : Math.round(kilojoules / 4.184)),
    fat: numberOrNull(nutrients.fat_100g),
    carbs: numberOrNull(nutrients.carbohydrates_100g),
    protein: numberOrNull(nutrients.proteins_100g),
    source: 'Open Food Facts',
  };
}

export function searchUrl(query, page = 1) {
  const url = new URL('https://world.openfoodfacts.org/cgi/search.pl');
  url.search = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    action: 'process',
    json: '1',
    page: String(page),
    page_size: '20',
    fields: 'code,product_name,product_name_de,brands,quantity,nutriments',
    tagtype_0: 'countries',
    tag_contains_0: 'contains',
    tag_0: 'germany',
  }).toString();
  return url;
}

router.get('/search', async (req, res) => {
  const query = String(req.query.q || '').trim();
  const page = Number(req.query.page || 1);
  if (query.length < 2 || query.length > 80 || !Number.isInteger(page) || page < 1 || page > 50) {
    return res.status(400).json({ error: 'Enter 2–80 characters and a valid page.' });
  }
  const key = `${query.toLocaleLowerCase('de-DE')}:${page}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return res.json(hit.value);
  if (pending.has(key)) {
    try { return res.json(await pending.get(key)); }
    catch { return res.status(502).json({ error: 'Product search is temporarily unavailable.' }); }
  }
  // OFF permits at most 10 search requests per minute per server IP. A global
  // interval limits this process to fewer than that, including concurrent users.
  const now = Date.now();
  if (now < nextSearchAt) {
    res.set('Retry-After', String(Math.ceil((nextSearchAt - now) / 1000)));
    return res.status(429).json({ error: 'Please wait a few seconds before searching again.' });
  }
  nextSearchAt = now + SEARCH_INTERVAL_MS;
  const request = (async () => {
    const response = await fetch(searchUrl(query, page), {
      headers: { 'User-Agent': 'LehrerMaps-Nutrition/1.0 (https://lehrermaps.albertocabrera.de)' },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Open Food Facts returned ${response.status}`);
    const data = await response.json();
    const value = {
      products: (Array.isArray(data.products) ? data.products : [])
        .map(normalizeProduct).filter(Boolean),
      page,
      hasMore: page < 50 && page * 20 < Number(data.count || 0),
    };
    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(key, { value, expires: Date.now() + CACHE_MS });
    return value;
  })();
  pending.set(key, request);
  try { return res.json(await request); }
  catch (error) {
    console.error('[nutrition] product search failed', error);
    return res.status(502).json({ error: 'Product search is temporarily unavailable.' });
  } finally { pending.delete(key); }
});

export default router;
