export const MEALS = [
  ['breakfast', 'Frühstück'],
  ['lunch', 'Mittagessen'],
  ['dinner', 'Abendessen'],
  ['snack', 'Snack'],
];

export function todayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function validAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 1 && amount <= 10000 ? amount : null;
}

export function scaled(value, amount) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number * amount / 100 : null;
}

export function totalsFor(entries) {
  const total = { kcal: 0, fat: 0, carbs: 0, protein: 0 };
  const incomplete = { kcal: false, fat: false, carbs: false, protein: false };
  for (const entry of entries) {
    for (const key of Object.keys(total)) {
      const value = scaled(entry.product?.[key], entry.amount);
      if (value === null) incomplete[key] = true;
      else total[key] += value;
    }
  }
  return { total, incomplete };
}
