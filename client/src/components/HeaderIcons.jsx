import { Drawn, Label, Line, Part } from './IconParts';

// Eigene Bereiche: Linien in Textfarbe, ein Farbton je Ziel (24er-Raster).
const GLYPHS = {
  today: { color: '#f59f00', art: <>
    <circle cx="12" cy="12" r="4.2" className="is-solid" />
    <Part move="spin" origin="12px 12px"><path className="is-accent" d="M12 2.500v2.200M12 19.300v2.200M2.5 12h2.200M19.3 12h2.200M5.3 5.300l1.5 1.500M17.2 17.200l1.5 1.500M5.3 18.700l1.5-1.500M17.2 6.800l1.5-1.5" /></Part>
  </> },
  schedule: { color: '#4c6ef5', art: <>
    <rect x="3" y="4" width="18" height="16.5" rx="3" /><path d="M3 9h18M9 9v11.500M15 9v11.5" />
    <Part move="hop"><rect x="4.7" y="10.8" width="2.8" height="3.6" rx=".8" className="is-solid" /></Part>
    <Part move="hop" delay={90}><rect x="10.6" y="14.8" width="2.8" height="3.9" rx=".8" className="is-solid" /></Part>
    <Part move="hop" delay={180}><rect x="16.5" y="10.8" width="2.8" height="5.4" rx=".8" className="is-solid" /></Part>
  </> },
  contacts: { color: '#12b886', art: <>
    <Part move="right" delay={80}><path d="M15.5 5.200a3.2 3.2 0 0 1 0 6M17.5 14.300c2.3.6 3.7 2.4 3.7 4.9" /></Part>
    <Part move="lift"><circle cx="9" cy="8.2" r="3.6" className="is-tint" /><circle cx="9" cy="8.2" r="3.6" />
      <path d="M2.8 19.500c0-3.6 2.5-5.7 6.2-5.700s6.2 2.1 6.2 5.700Z" className="is-tint" /><path d="M2.8 19.500c0-3.6 2.5-5.7 6.2-5.700s6.2 2.1 6.2 5.700Z" /></Part>
  </> },
  appointments: { color: '#e64980', art: <>
    <path d="M3 9.500V7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2.500Z" className="is-tint" />
    <rect x="3" y="4" width="18" height="16.5" rx="3" /><path d="M3 9.500h18M8 2.500v3.500M16 2.500v3.5" />
    <Drawn className="lm-ag lm-ag-draw is-accent" stroke={undefined} strokeWidth="2.2" d="M8.3 15l2.6 2.5 4.9-5" />
  </> },
  klausurplan: { color: '#7950f2', art: <>
    <path d="M13 3H6.500A2.5 2.5 0 0 0 4 5.500v13A2.5 2.5 0 0 0 6.5 21h9a2.5 2.5 0 0 0 2.5-2.500V16" /><path d="M7.5 8h4M7.5 12h2.500M7.5 16.500h4" />
    <Part move="scribble"><path d="M12.5 14.8 19.3 5.300l2.5 1.8-6.8 9.5-3 1.300Z" className="is-tint" /><path className="is-accent" d="M12.5 14.8 19.3 5.300l2.5 1.8-6.8 9.5-3 1.300Z" /></Part>
  </> },
  present: { color: '#15aabf', art: <>
    <rect x="3" y="4" width="18" height="12" rx="2" className="is-tint" /><path d="M2.5 4h19M4 4v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4M12 16v2.500M8 21l4-2.5 4 2.5" />
    <Drawn className="lm-ag lm-ag-draw is-accent" stroke={undefined} strokeWidth="2.2" d="M7.5 12.500l3-3.5 2.5 2 3.5-4" />
  </> },
  tools: { color: '#f76707', art: <Part move="tilt">
    <path d="M19.2 3.3a4.5 4.5 0 0 0-6.3 5.600L4 17.800a1.6 1.6 0 0 0 0 2.300l.3.3a1.6 1.6 0 0 0 2.3 0l8.9-8.900a4.5 4.5 0 0 0 5.5-6.200l-2.7 2.7-2.3-.6-.6-2.300Z" className="is-tint" />
    <path d="M19.2 3.3a4.5 4.5 0 0 0-6.3 5.600L4 17.800a1.6 1.6 0 0 0 0 2.300l.3.3a1.6 1.6 0 0 0 2.3 0l8.9-8.900a4.5 4.5 0 0 0 5.5-6.200l-2.7 2.7-2.3-.6-.6-2.300Z" />
  </Part> },
  menu: { color: '#4c6ef5', art: <>
    <Part move="right"><path d="M4.5 6.500h15" /></Part><Part move="left" delay={60}><path className="is-accent" d="M4.5 12h10" /></Part><Part move="right" delay={120}><path d="M4.5 17.500h15" /></Part>
  </> },
  // Werkzeuge im Tools-Menue
  presentify: { color: '#e64980', art: <>
    <Drawn className="lm-ag lm-ag-draw is-accent" stroke={undefined} strokeWidth="2.2" delay={80} d="M3.5 20.500c3-2.4 5 1.3 8-.4s4.5-.8 8.5.2" />
    <Part move="scribble"><path d="M5 16.8 6 12.5 15.5 3l3.8 3.8-9.5 9.500Z" className="is-tint" /><path d="M5 16.8 6 12.5 15.5 3l3.8 3.8-9.5 9.500ZM13 5.500l3.8 3.8" /></Part>
  </> },
  randomizer: { color: '#7950f2', art: <Part move="roll">
    <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" className="is-tint" /><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
    {[[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" className="is-solid" />)}
  </Part> },
  reflection: { color: '#f08c00', art: <>
    <Part move="lift"><path d="M4.8 9V7.300A1.8 1.8 0 0 1 6.6 5.500h1.800A1.8 1.8 0 0 1 10.2 7.300V9" /><rect x="1.5" y="9" width="12" height="11" rx="2.2" className="is-tint" /><rect x="1.5" y="9" width="12" height="11" rx="2.2" /><path className="is-accent" d="M1.5 13.500h12" /></Part>
    <path d="M16.3 11.500l.6 7a1.6 1.6 0 0 0 1.6 1.500h1.500a1.6 1.6 0 0 0 1.6-1.500l.6-7" />
    <Part move="tilt" delay={120}><path d="M15.3 9h7.900M18 9V7.300h2.500V9" /></Part>
  </> },
  timer: { color: '#12b886', art: <>
    <circle cx="12" cy="13.5" r="7.8" className="is-tint" /><circle cx="12" cy="13.5" r="7.8" />
    <Part move="press"><path d="M9.5 2.500h5M12 2.500v3" /></Part>
    <Part move="spin" origin="12px 13.5px"><path className="is-accent" strokeWidth="2.2" d="M12 13.500V9" /></Part><path d="M12 13.500l2.8 1.6" />
  </> },
  hangman: { color: '#4c6ef5', art: <>
    <path d="M3 21h11M6 21V3h10v2.800M6 7.5 10 3" />
    <Part move="swing" origin="16px 4px"><circle cx="16" cy="8" r="2.2" className="is-tint" /><circle className="is-accent" cx="16" cy="8" r="2.2" /><path className="is-accent" d="M16 10.200v4.800M16 11.500l-2.5 2M16 11.500l2.5 2M16 15l-2 3.200M16 15l2 3.2" /></Part>
  </> },
  qrCode: { color: '#15aabf', art: <>
    {[[3, 3, 0], [14, 3, 70], [3, 14, 140]].map(([x, y, delay]) => <Part key={delay} move="hop" delay={delay}><rect x={x} y={y} width="7" height="7" rx="1.8" /><rect x={x + 2.3} y={y + 2.3} width="2.4" height="2.4" rx=".6" className="is-solid" /></Part>)}
    <Part move="hop" delay={210}><path className="is-accent" d="M14.5 14.500h2.500v2.500M20.5 14.500v2M14.5 20.500h2M20.5 20.500h-.1" /></Part>
  </> },
  brainstorm: { color: '#fab005', art: <>
    <path d="M8.8 16.500c0-1.3-.5-2.1-1.3-2.900a6.3 6.3 0 1 1 9 0c-.8.8-1.3 1.6-1.3 2.900Z" className="is-tint" /><path d="M8.8 16.500c0-1.3-.5-2.1-1.3-2.900a6.3 6.3 0 1 1 9 0c-.8.8-1.3 1.6-1.3 2.900ZM9.5 19.300h5M10.8 21.800h2.4" />
    <Drawn className="lm-ag lm-ag-draw is-accent" stroke={undefined} strokeWidth="1.9" d="M9.5 9.800l1.7 1.7 1.6-2.5 1.7 2.2" />
    <Part move="glow"><path className="is-accent" d="M2.5 9h1M20.5 9h1M4.7 3.200l.8.700M19.3 3.200l-.8.7" /></Part>
  </> },
  shortLink: { color: '#4c6ef5', art: <>
    <Part move="link-a"><path d="M10.5 13.200a4.3 4.3 0 0 0 6.3.3l3-3a4.3 4.3 0 0 0-6.1-6.100l-1.5 1.5" /></Part>
    <Part move="link-b"><path className="is-accent" d="M13.5 10.800a4.3 4.3 0 0 0-6.3-.3l-3 3a4.3 4.3 0 0 0 6.1 6.100l1.5-1.5" /></Part>
  </> },
  bugs: { color: '#e03131', art: <Part move="walk">
    <path d="M7 10.5 3.5 8.500M6.5 14H3M7.3 17.2 4 19.500M17 10.500l3.5-2M17.5 14H21M16.7 17.200l3.3 2.300M9.5 5.5 8 3M14.5 5.5 16 3" />
    <path d="M6.8 13.500a5.2 5.2 0 0 1 10.4 0v2a5.2 5.2 0 0 1-10.4 0Z" className="is-tint" /><path d="M6.8 13.500a5.2 5.2 0 0 1 10.4 0v2a5.2 5.2 0 0 1-10.4 0ZM9 8.900a3 3 0 0 1 6 0" />
    <path className="is-accent" d="M12 10v10.5" />
  </Part> },
  smartboard: { color: '#0ca678', art: <>
    <rect x="2.5" y="4" width="19" height="13" rx="2.5" className="is-tint" /><rect x="2.5" y="4" width="19" height="13" rx="2.5" /><path d="M12 17v3.500M8 20.500h8" />
    <Drawn className="lm-ag lm-ag-draw is-accent" stroke={undefined} strokeWidth="2" d="M6 12.500c1.5-4.5 3-4.5 4 -1.500s2.5 2.5 3.5 0 2.5-2.5 4.5-2" />
  </> },
  password: { color: '#f59f00', art: <>
    <Part move="lift"><path d="M7.5 10.500V7.500a4.5 4.5 0 0 1 9 0v3" /></Part>
    <rect x="4.5" y="10.5" width="15" height="10.5" rx="2.8" className="is-tint" /><rect x="4.5" y="10.5" width="15" height="10.5" rx="2.8" /><path className="is-accent" strokeWidth="2.2" d="M12 14.500v2.5" />
  </> },
  logout: { color: '#e03131', art: <>
    <path d="M10 4H6.500A2.5 2.5 0 0 0 4 6.500v11A2.5 2.5 0 0 0 6.5 20H10" />
    <Part move="right"><path d="M9.5 12H20.500M16.5 7.8 20.7 12l-4.2 4.2" /></Part>
  </> },
};

// Fremde Apps: dieselben Kacheln wie in der Seitenleiste (40er-Raster).
const TILES = {
  onenote: { tile: ['#b558e6', '#6a148f'], art: <>
    {[[8, '#f3d9fa', 0], [16.5, '#e0a8f5', 70], [25, '#c77be8', 140]].map(([y, fill, delay]) => <Part key={y} move="right" delay={delay}><rect x="24" y={y} width="11" height="7.5" rx="1.5" fill={fill} /></Part>)}
    <rect x="5.5" y="7" width="23" height="26.5" rx="3.5" fill="#fff" /><Drawn d="M12 27V13.500L22 27V13.5" stroke="#7719aa" strokeWidth="3.6" />
  </> },
  idoceo: { tile: ['#2a9bff', '#0549f5'], art: <>
    <Label x="20" y="21" fontSize="19">iD</Label>
    <Part move="tilt"><g transform="rotate(30 15.5 29)"><rect x="13.8" y="23.5" width="3.6" height="11" rx="1" fill="#fff" /></g></Part>
    <Part move="tilt" delay={90}><g transform="rotate(60 24.5 30)"><rect x="22.7" y="24.5" width="3.6" height="11" rx="1" fill="#cfe4ff" /></g></Part>
  </> },
  notion: { tile: ['#ffffff', '#f1f1ef'], light: true, art: <Part move="lift">
    <path d="M7 9.5 27 7.5 33 12V32.500L12 34 7 28Z" fill="#fff" stroke="#111" strokeWidth="2.4" strokeLinejoin="round" /><path d="M7 9.5 12.5 13.8 33 12.3" fill="none" stroke="#111" strokeWidth="2.4" strokeLinejoin="round" />
    <Drawn d="M17.5 28.500V18.500L27.5 28V17.5" stroke="#111" strokeWidth="3" delay={80} />
  </Part> },
  miro: { tile: ['#ffe14a', '#ffc400'], art: <>
    {[0, 1, 2].map((i) => <Part key={i} move="hop" delay={i * 80}><path d={`M${10 + i * 8} 7.5 l5 8.5 -5.5 17`} fill="none" stroke="#1c1c1e" strokeWidth="5" strokeLinejoin="round" /></Part>)}
  </> },
  webuntis: { tile: ['#2f9bf0', '#075fae'], art: <Drawn d="M6.5 11.5 13 29 20 14.5 27 29 33.5 11.5" strokeWidth="4.6" /> },
  logineo: { tile: ['#6b707b', '#3b3f49'], art: <>
    <Line d="M12.5 7.500V22.500H26" strokeWidth="5" />
    {[['#12a14b', 7], ['#fff', 16.5], ['#ef2b2d', 26]].map(([fill, x], i) => <Part key={x} move="hop" delay={i * 90}><rect x={x} y="28.5" width="7.5" height="4.8" rx="1.3" fill={fill} /></Part>)}
  </> },
};

export function HeaderIcon({ name }) {
  const tile = TILES[name];
  if (tile) return <span className={`lm-head-icon lm-app-tile${tile.light ? ' is-light' : ''}`} style={{ '--tile-a': tile.tile[0], '--tile-b': tile.tile[1] }} aria-hidden="true"><svg viewBox="0 0 40 40" focusable="false">{tile.art}</svg></span>;
  const glyph = GLYPHS[name];
  return <span className="lm-head-icon" style={{ '--glyph': glyph.color }} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" focusable="false">{glyph.art}</svg></span>;
}
