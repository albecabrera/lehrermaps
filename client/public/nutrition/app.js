import { MEALS, scaled, todayKey, totalsFor, validAmount } from './model.js';

const storageKey = 'lehrermaps-nutrition-diary-v1';
const $ = (selector) => document.querySelector(selector);
const searchForm = $('#search-form');
const searchStatus = $('#search-status');
const results = $('#results');
const more = $('#more');
const selectedBox = $('#selected');
const day = $('#day');
let selected = null;
let products = [];
let query = '';
let page = 1;
let entries = [];

try {
  const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(stored)) entries = stored.filter((entry) =>
    entry && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && validAmount(entry.amount) !== null
    && MEALS.some(([key]) => key === entry.meal) && typeof entry.product?.name === 'string');
} catch { searchStatus.textContent = 'Gespeicherte Einträge konnten nicht geladen werden.'; }

function node(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function format(value, digits = 1) {
  return Number(value).toLocaleString('de-DE', { maximumFractionDigits: digits });
}

function nutritionLine(product) {
  const value = (key, unit) => product[key] == null ? '–' : `${format(product[key])} ${unit}`;
  return `${value('kcal', 'kcal')} · Fett ${value('fat', 'g')} · KH ${value('carbs', 'g')} · Eiweiß ${value('protein', 'g')} / 100 g oder ml`;
}

function selectProduct(product) {
  selected = product;
  $('#selected-name').textContent = product.name;
  $('#selected-values').textContent = nutritionLine(product);
  selectedBox.classList.remove('hidden');
  selectedBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  $('#amount').focus();
}

function renderResults() {
  results.replaceChildren();
  for (const product of products) {
    const button = node('button', 'result');
    button.type = 'button';
    button.append(node('strong', '', product.name));
    if (product.brand || product.quantity) button.append(node('span', '', [product.brand, product.quantity].filter(Boolean).join(' · ')));
    button.append(node('span', '', nutritionLine(product)));
    button.addEventListener('click', () => selectProduct(product));
    results.append(button);
  }
}

async function search(nextPage = 1) {
  searchStatus.textContent = 'Produkte werden geladen …';
  searchForm.querySelector('button').disabled = true;
  more.disabled = true;
  try {
    const response = await fetch(`/api/nutrition/search?q=${encodeURIComponent(query)}&page=${nextPage}`);
    const data = await response.json();
    if (!response.ok) {
      const delay = response.headers.get('Retry-After');
      throw new Error(response.status === 429
        ? `Bitte ${delay || 'einige'} Sekunden warten und erneut suchen.`
        : 'Die Produktsuche ist gerade nicht verfügbar. Bitte später erneut versuchen.');
    }
    page = nextPage;
    products = nextPage === 1 ? data.products : [...products, ...data.products];
    renderResults();
    more.classList.toggle('hidden', !data.hasMore);
    searchStatus.textContent = products.length ? `${products.length} Produkte angezeigt.` : 'Keine Produkte gefunden. Du kannst ein Produkt manuell eintragen.';
  } catch (error) {
    searchStatus.textContent = error.message;
  } finally {
    searchForm.querySelector('button').disabled = false;
    more.disabled = false;
  }
}

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  query = $('#query').value.trim();
  if (query.length < 2) return;
  products = [];
  results.replaceChildren();
  more.classList.add('hidden');
  search(1);
});
more.addEventListener('click', () => search(page + 1));

$('#manual-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const name = String(data.get('name')).trim();
  if (!name) return;
  const nutrient = (key) => data.get(key) === '' ? null : Number(data.get(key));
  selectProduct({
    code: `manual:${Date.now()}`,
    name,
    brand: '', quantity: '', source: 'manual',
    kcal: nutrient('kcal'), fat: nutrient('fat'), carbs: nutrient('carbs'), protein: nutrient('protein'),
  });
  form.reset();
});

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(entries)); return true; }
  catch { searchStatus.textContent = 'Speichern fehlgeschlagen: Browser-Speicher ist nicht verfügbar.'; return false; }
}

$('#add-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const amount = validAmount($('#amount').value);
  if (!selected || amount === null) return;
  const entry = {
    id: crypto.randomUUID(), date: day.value, meal: $('#meal').value,
    amount, unit: $('#unit').value, product: selected,
  };
  entries.push(entry);
  if (!save()) { entries.pop(); return; }
  selected = null;
  selectedBox.classList.add('hidden');
  renderDiary();
});

function renderDiary() {
  const current = entries.filter((entry) => entry.date === day.value);
  const { total, incomplete } = totalsFor(current);
  const labels = [['kcal', 'Kalorien', 'kcal'], ['fat', 'Fett', 'g'], ['carbs', 'Kohlenhydrate', 'g'], ['protein', 'Eiweiß', 'g']];
  $('#totals').replaceChildren(...labels.map(([key, label, unit]) => {
    const card = node('div', 'total');
    card.append(node('strong', '', `${incomplete[key] ? '≥ ' : ''}${format(total[key], key === 'kcal' ? 0 : 1)} ${unit}`));
    card.append(node('span', '', label));
    return card;
  }));
  const diary = $('#diary');
  diary.replaceChildren();
  if (!current.length) diary.append(node('p', 'muted', 'Für diesen Tag sind noch keine Mahlzeiten erfasst.'));
  for (const [key, title] of MEALS) {
    const group = current.filter((entry) => entry.meal === key);
    if (!group.length) continue;
    const section = node('section', 'meal-group');
    section.append(node('h3', '', title));
    for (const entry of group) {
      const row = node('div', 'entry');
      const details = node('div');
      details.append(node('div', 'entry-name', entry.product?.name || 'Unbekanntes Produkt'));
      const calories = scaled(entry.product?.kcal, entry.amount);
      details.append(node('div', 'entry-meta', `${format(entry.amount)} ${entry.unit === 'ml' ? 'ml' : 'g'} · ${calories === null ? 'kcal unbekannt' : `${format(calories, 0)} kcal`}`));
      const remove = node('button', 'remove', 'Entfernen');
      remove.type = 'button';
      remove.setAttribute('aria-label', `${entry.product?.name || 'Produkt'} entfernen`);
      remove.addEventListener('click', () => {
        const previous = entries;
        entries = entries.filter((item) => item.id !== entry.id);
        if (!save()) entries = previous;
        renderDiary();
      });
      row.append(details, remove);
      section.append(row);
    }
    diary.append(section);
  }
}

day.value = todayKey();
day.addEventListener('change', renderDiary);
renderDiary();
