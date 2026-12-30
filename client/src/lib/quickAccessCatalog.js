export const QUICK_ACCESS_CATEGORIES = Object.freeze([
  { id: 'ucs', label: 'UCS', icon: '🔐', protected: true, description: 'UCS-Zugangsdaten und vorbereitete Karteikarten.' },
  { id: 'anton', label: 'ANTON', icon: '🟢', protected: true, description: 'Zugänge, QR-Codes und Informationsblätter.' },
  { id: 'swimming', label: 'Schwimmen', icon: '🏊', protected: false, description: 'Aufgangsgruppen und Schwimmorganisation.' },
  { id: 'ipad', label: 'iPad-Koffer', icon: '📱', protected: true, description: 'PIN-Codes der Jahrgangsstationen.' },
]);

export function categoryFor(id) { return QUICK_ACCESS_CATEGORIES.find((category) => category.id === id); }

export function filterQuickAccessItems(items, query = '', filter = 'all') {
  const needle = query.trim().toLocaleLowerCase();
  return items.filter((item) => {
    if (filter === 'favorites' && !item.is_favorite) return false;
    if (filter !== 'all' && filter !== 'favorites' && item.category !== filter) return false;
    return !needle || [item.title, item.category, item.description, item.school_class, item.school_year, ...(item.tags || [])].join(' ').toLocaleLowerCase().includes(needle);
  });
}

export function filterQuickAccessPins(pins, query = '', filter = 'all') {
  if (filter !== 'all' && filter !== 'ipad') return [];
  const needle = query.trim().toLocaleLowerCase();
  return pins.filter((pin) => !needle || ['ipad', 'ipad-koffer', pin.station_name, pin.school_year_group, pin.notes].join(' ').toLocaleLowerCase().includes(needle));
}
