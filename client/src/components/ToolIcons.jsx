import { Part } from './IconParts';

/**
 * Symbole innerhalb der Unterrichtswerkzeuge (24er-Raster): Linien in Textfarbe,
 * dazu ein Farbton. INK folgt in Presentify der gerade gewaehlten Zeichenfarbe.
 */
const INK = 'var(--presentify-ink, #4c6ef5)';
const BLUE = '#4c6ef5', TEAL = '#12b886', RED = '#f03e3e', AMBER = '#f59f00', VIOLET = '#7950f2', PINK = '#e64980', CYAN = '#15aabf';
// Linie, die sich beim Ueberfahren selbst zeichnet.
const Trace = ({ delay = 0, ...props }) => <path pathLength="1" className="lm-ag lm-ag-draw is-accent" style={{ '--ag-delay': `${delay}ms` }} {...props} />;
const Dot = (props) => <circle r="1.35" className="is-solid" {...props} />;
const EYE = 'M2.5 12S6 5.500 12 5.500 21.5 12 21.5 12 18 18.500 12 18.500 2.5 12 2.5 12Z';
const BULB = 'M9 17c0-2.200-3-3.600-3-7.300a6 6 0 0 1 12 0c0 3.700-3 5.100-3 7.300Z';
const SHEET = 'M3 5.500A2.500 2.500 0 0 1 5.500 3h13A2.500 2.500 0 0 1 21 5.500v8a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 13.500Z';
const DOC = 'M5 4.500A1.500 1.500 0 0 1 6.500 3H16l3 3v13.500a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19.500Z';
const expandArt = <><Part move="link-a"><path d="M15 4h5v5M20 4l-6 6" className="is-accent" /></Part><Part move="link-b"><path d="M9 20H4v-5M4 20l6-6" /></Part></>;

const ICONS = {
  // Zeichnen
  pen: [INK, <><Trace d="M3.500 20.500c3-2.500 4.500 1 7.500 0s3-2 6-1" /><Part move="scribble"><path className="is-tint" d="M6 16.500 7 12.500 16.500 3l4 4L11 16.500Z" /><path d="M6 17l1-4.500L16.500 3l4 4L11 16.500ZM14 5.500l4 4" /></Part></>],
  highlighter: [INK, <><path className="is-accent" strokeWidth="3.500" strokeOpacity=".55" d="M4 20.500h15" /><Part move="scribble"><path className="is-tint" d="m8.500 9.500 6-6 5 5-6 6Z" /><path d="m8.500 9.500 6-6 5 5-6 6ZM8.500 9.500 7 14l2 2 4.500-1.500M7 14l-2.500 3h3.500l1-1" /></Part></>],
  arrow: [INK, <Part move="link-a"><path d="M4 20 19 5" /><path className="is-accent" strokeWidth="2.300" d="M9.500 4.500h10v10" /></Part>],
  connect: [INK, <><Trace d="M8.500 15.500l7-7" /><Part move="link-b"><circle cx="6" cy="18" r="3" className="is-tint" /><circle cx="6" cy="18" r="3" /></Part><Part move="link-a"><circle cx="18" cy="6" r="3" className="is-tint" /><circle cx="18" cy="6" r="3" /></Part></>],
  line: [INK, <><Trace strokeWidth="2.200" d="M6 18 18 6" /><circle cx="4.800" cy="19.200" r="1.700" /><circle cx="19.200" cy="4.800" r="1.700" /></>],
  eraser: [PINK, <><path d="M11 20.500h9.500" /><Part move="scribble"><path className="is-tint" d="M3.800 14.200 9 9l6.500 6.500-4.800 4.800H7.500l-3.700-3.700a1.700 1.700 0 0 1 0-2.400Z" /><path d="M3.800 14.200 13.300 4.700a1.700 1.700 0 0 1 2.400 0l4.100 4.100a1.700 1.700 0 0 1 0 2.400l-9.100 9.100H7.500l-3.700-3.700a1.700 1.700 0 0 1 0-2.400ZM9 9l6.500 6.500" /></Part></>],
  rectangle: [INK, <><rect x="3" y="5" width="18" height="14" rx="2.500" className="is-tint" /><rect x="3" y="5" width="18" height="14" rx="2.500" pathLength="1" className="lm-ag lm-ag-draw" /><Part move="hop"><Dot cx="21" cy="19" r="2" /></Part></>],
  ellipse: [INK, <><circle cx="12" cy="12" r="8.500" className="is-tint" /><circle cx="12" cy="12" r="8.500" pathLength="1" className="lm-ag lm-ag-draw" /><Part move="hop"><Dot cx="18" cy="18" r="2" /></Part></>],
  text: [INK, <><path d="M4.500 7V4.500h11V7M10 4.500V19M7.500 19h5" /><Part move="cursor"><path className="is-accent" strokeWidth="2" d="M19 9.500v9.500M17.300 8.500q1.700 0 1.700 1.500 0-1.500 1.700-1.500M17.300 20q1.700 0 1.700-1.500 0 1.500 1.700 1.500" /></Part></>],
  select: [CYAN, <><path strokeDasharray="2.600 2.800" d="M9 19H4V4h15v5" /><Part move="tilt" origin="11px 11px"><path className="is-tint" d="m10 10 11 4-4.800 2.200L14 21Z" /><path d="m10 10 11 4-4.800 2.200L14 21Z" /></Part></>],
  hand: [TEAL, <><Part move="glow"><path className="is-accent" d="M10.500 1.800v1.700M5.300 4l1.200 1.200M15.700 4l-1.200 1.200" /></Part><Part move="press"><path className="is-tint" d="M9 14V7.500a1.500 1.500 0 0 1 3 0v4.500l5 1a2.500 2.500 0 0 1 2 2.600c0 3.400-1.700 5.900-5.400 5.900-3.100 0-4.200-1.300-5.500-3.400L5.300 14.500a1.500 1.500 0 0 1 2.400-1.700Z" /><path d="M9 14V7.500a1.500 1.500 0 0 1 3 0v4.500l5 1a2.500 2.500 0 0 1 2 2.600c0 3.400-1.700 5.900-5.400 5.900-3.100 0-4.200-1.300-5.500-3.400L5.300 14.500a1.500 1.500 0 0 1 2.400-1.700Z" /></Part></>],
  colors: [PINK, <><Part move="spin" origin="10.500px 13px"><path d="m10.500 6 1.800 5.200 5.200 1.800-5.200 1.800-1.800 5.200-1.800-5.200L3.500 13l5.200-1.800Z" fill="#7950f2" fillOpacity=".3" /></Part><Part move="glow"><circle cx="18.500" cy="5.500" r="2" fill="#f59f00" stroke="none" /></Part><Part move="glow" delay={120}><circle cx="19.500" cy="18.500" r="1.600" fill="#12b886" stroke="none" /></Part><Part move="glow" delay={200}><Dot cx="5" cy="5.500" r="1.400" /></Part></>],

  // Praesentieren
  board: [BLUE, <><path className="is-tint" d={SHEET} /><path d={SHEET} /><path d="M12 16v2.500M8 21l4-2.500 4 2.500" /><Trace d="M7 11.500c1.500-4 3-4 4 0s2.500 2 6-3.500" /></>],
  smartboard: [BLUE, <><path className="is-tint" d={SHEET} /><path d={SHEET} /><path d="M12 16v4M7.500 20.500h9" /><Part move="hop"><path className="is-solid" d="m10 6.500 5 3-5 3Z" /></Part></>],
  halo: [AMBER, <><Part move="glow"><circle cx="9.500" cy="9.500" r="7" className="is-tint" /><circle cx="9.500" cy="9.500" r="7" className="is-accent" /></Part><Part move="press"><path d="m9.500 9.500 11 4-4.800 2.200-2.200 4.800Z" fill="currentColor" fillOpacity=".15" /></Part></>],
  spotlight: [AMBER, <><Part move="glow"><path className="is-tint" d="M10 9.500 3.500 18.500h13L14 8Z" /><ellipse cx="10" cy="18.500" rx="6.500" ry="2.200" className="is-accent" /></Part><Part move="sway" origin="17px 4px"><path d="m9.300 7.500 5.600-4.500 3.300 4-5.400 4.500a2.600 2.600 0 0 1-3.500-4ZM16.500 5l3.500-2.500" /></Part></>],
  mask: [VIOLET, <><path d="M3 4h18M5 4v16h14V4M8 16.500h8" /><Part move="lift"><path className="is-tint" d="M5 4h14v9H5Z" /><path className="is-accent" d="M5 13h14M12 13v2" /></Part></>],
  camera: [CYAN, <><path className="is-tint" d="M3 9a2 2 0 0 1 2-2h2.500L9 4.500h6L16.500 7H19a2 2 0 0 1 2 2v8.500a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /><path d="M3 9a2 2 0 0 1 2-2h2.500L9 4.500h6L16.500 7H19a2 2 0 0 1 2 2v8.500a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /><circle cx="12" cy="13" r="3.700" /><Part move="glow"><Dot cx="12" cy="13" r="1.600" /></Part></>],
  zoom: [CYAN, <Part move="tilt" origin="12px 12px"><circle cx="10" cy="10" r="6.500" className="is-tint" /><circle cx="10" cy="10" r="6.500" /><path strokeWidth="2.300" d="m15 15 5.500 5.500" /><path className="is-accent" strokeWidth="2" d="M10 7.200v5.600M7.200 10h5.600" /></Part>],
  undo: [BLUE, <Part move="left"><path d="M4 10h10a5.500 5.500 0 0 1 0 11H9" /><path className="is-accent" strokeWidth="2.200" d="M8.500 5 3.500 10l5 5" /></Part>],
  redo: [BLUE, <Part move="right"><path d="M20 10H10a5.500 5.500 0 0 0 0 11h5" /><path className="is-accent" strokeWidth="2.200" d="m15.500 5 5 5-5 5" /></Part>],
  group: [TEAL, <><rect x="2.500" y="2.500" width="19" height="19" rx="3.500" strokeDasharray="2.800 2.800" className="is-accent" /><Part move="link-a"><rect x="6" y="11" width="7" height="7" rx="1.800" /></Part><Part move="link-b"><circle cx="14.500" cy="9.500" r="3.700" className="is-tint" /><circle cx="14.500" cy="9.500" r="3.700" /></Part></>],
  ungroup: [AMBER, <><Part move="link-b"><rect x="3" y="12" width="9" height="9" rx="2" /></Part><Part move="link-a"><circle cx="16.500" cy="7.500" r="4.500" className="is-tint" /><circle cx="16.500" cy="7.500" r="4.500" /></Part><path className="is-accent" d="M5 8V5.500A1.500 1.500 0 0 1 6.500 4H8M19 16v2.500a1.500 1.500 0 0 1-1.500 1.500H16" /></>],
  disconnect: [RED, <><Part move="link-b"><path d="m9 11-4.200 4.200a3.300 3.300 0 0 0 4.500 4.500L13 16" /></Part><Part move="link-a"><path d="m15 13 4.200-4.200a3.300 3.300 0 0 0-4.500-4.500L11 8" /></Part><path className="is-accent" strokeWidth="2" d="M4 4.500 6.500 7M20 19.500 17.500 17" /></>],
  trash: [RED, <><path className="is-tint" d="M5.500 7.500h13l-1 12a1.800 1.800 0 0 1-1.800 1.500H8.300a1.800 1.800 0 0 1-1.800-1.500Z" /><path d="M5.500 7.500h13l-1 12a1.800 1.800 0 0 1-1.800 1.500H8.300a1.800 1.800 0 0 1-1.800-1.500ZM10 11.500v5.500M14 11.500v5.500" /><Part move="stomp"><path className="is-accent" d="M3.500 6.500h17M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></Part></>],
  save: [TEAL, <><path className="is-tint" d="M4 5.500A1.500 1.500 0 0 1 5.500 4H16l4 4v10.500a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18.500Z" /><path d="M4 5.500A1.500 1.500 0 0 1 5.500 4H16l4 4v10.500a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18.500ZM8 4v4.500h7V4" /><Part move="lift"><path className="is-accent" d="M8 20v-6h8v6" /></Part></>],
  image: [TEAL, <><rect x="3" y="4" width="18" height="16" rx="3" /><Part move="lift"><circle cx="8.500" cy="9" r="1.800" fill={AMBER} stroke="none" /></Part><path className="is-tint" d="m3.500 17.500 5-4.500 3.500 3 4-4.500 4.500 4.500v2.500a1.500 1.500 0 0 1-1.500 1.500H5Z" /><path d="m3.500 17.500 5-4.500 3.500 3 4-4.500 4.500 4.500" /></>],
  settings: [VIOLET, <><path d="M3 7h5M13 7h8M3 17h8M16 17h5" /><Part move="right"><circle cx="10.500" cy="7" r="2.500" className="is-tint" /><circle cx="10.500" cy="7" r="2.500" className="is-accent" /></Part><Part move="left"><circle cx="13.500" cy="17" r="2.500" className="is-tint" /><circle cx="13.500" cy="17" r="2.500" className="is-accent" /></Part></>],
  help: [CYAN, <><circle cx="12" cy="12" r="9" className="is-tint" /><circle cx="12" cy="12" r="9" /><Part move="tilt" origin="12px 12px"><path className="is-accent" strokeWidth="2" d="M9.300 9.300a2.800 2.800 0 1 1 4.300 2.400c-1 .7-1.600 1.200-1.600 2.300" /><Dot cx="12" cy="17" r="1.200" /></Part></>],
  mirror: [CYAN, <><path strokeDasharray="2.500 2.500" d="M12 3v18" /><Part move="flip"><path d="M9 7v10H3.500Z" /><path className="is-tint" d="M15 7v10h5.500Z" /><path className="is-accent" d="M15 7v10h5.500Z" /></Part></>],
  lock: [AMBER, <><Part move="lift"><path d="M8 11V7.500a4 4 0 0 1 8 0V11" /></Part><rect x="5" y="11" width="14" height="10" rx="2.500" className="is-tint" /><rect x="5" y="11" width="14" height="10" rx="2.500" /><Dot cx="12" cy="16" r="1.500" /></>],
  expand: [BLUE, expandArt],
  shrink: [BLUE, <><Part move="link-b"><path className="is-accent" d="M14 5v5h5M14 10l6-6" /></Part><Part move="link-a"><path d="M10 19v-5H5M10 14l-6 6" /></Part></>],
  resize: [CYAN, <Part move="tilt"><path d="M4 9V4h5M4 4l16 16" /><path className="is-accent" d="M20 15v5h-5" /></Part>],

  // Bedienung
  close: [RED, <Part move="flip"><path strokeWidth="2.100" d="m6 6 12 12M18 6 6 18" /></Part>],
  plus: [TEAL, <Part move="spin" origin="12px 12px"><path className="is-accent" strokeWidth="2.300" d="M12 5v14M5 12h14" /></Part>],
  minus: [BLUE, <Part move="press"><path strokeWidth="2.300" d="M5 12h14" /></Part>],
  collapse: [BLUE, <Part move="press"><path strokeWidth="2.100" d="m6 9 6 6 6-6" /></Part>],
  check: [TEAL, <Trace strokeWidth="2.400" d="m4.500 12.500 5 5 10-11" />],
  grip: ['currentColor', [6, 12, 18].map((y) => [9, 15].map((x) => <Dot key={`${x}-${y}`} cx={x} cy={y} r="1.500" />))],
  refresh: [TEAL, <Part move="spin" origin="12px 12px"><path d="M4.500 13.500a7.700 7.700 0 0 0 14 2.500M19.500 10.500a7.700 7.700 0 0 0-14-2.500" /><path className="is-accent" strokeWidth="2.100" d="M5.500 3.500V8H10M18.500 20.500V16H14" /></Part>],
  back: [BLUE, <Part move="left"><path d="M20 12H4.500" /><path className="is-accent" strokeWidth="2.200" d="m10.500 6-6 6 6 6" /></Part>],
  edit: [AMBER, <><path d="M12 20.500h8.500" /><Part move="scribble"><path className="is-tint" d="m4 16 11.500-11.500 4 4L8 20H4Z" /><path d="m4 16 11.500-11.500 4 4L8 20H4ZM13 7l4 4" /></Part></>],
  eye: [BLUE, <><path className="is-tint" d={EYE} /><path d={EYE} /><Part move="blink"><circle cx="12" cy="12" r="3" className="is-solid" /></Part></>],
  eyeOff: [BLUE, <><path className="is-tint" d={EYE} /><path d={EYE} /><circle cx="12" cy="12" r="3" /><Trace strokeWidth="2.200" d="M4 20 20 4" /></>],
  none: [RED, <><circle cx="12" cy="12" r="8.500" /><Trace strokeWidth="2" d="m6 18 12-12" /></>],

  // Zufall
  dice: [VIOLET, <Part move="roll"><rect x="4" y="4" width="16" height="16" rx="4" className="is-tint" /><rect x="4" y="4" width="16" height="16" rx="4" /><Dot cx="8.600" cy="8.600" /><Dot cx="15.400" cy="8.600" /><Dot cx="12" cy="12" /><Dot cx="8.600" cy="15.400" /><Dot cx="15.400" cy="15.400" /></Part>],
  person: [BLUE, <Part move="lift"><circle cx="12" cy="8" r="4" className="is-tint" /><circle cx="12" cy="8" r="4" /><path className="is-tint" d="M4.500 20.500c0-4 3-6.300 7.500-6.300s7.500 2.300 7.500 6.300Z" /><path d="M4.500 20.500c0-4 3-6.300 7.500-6.300s7.500 2.300 7.500 6.300Z" /></Part>],
  groups: [TEAL, <><Part move="left"><circle cx="5.500" cy="9.500" r="2.300" /><path d="M1.800 18c0-2.500 1.300-4 3.700-4" /></Part><Part move="right"><circle cx="18.500" cy="9.500" r="2.300" /><path d="M22.200 18c0-2.500-1.300-4-3.700-4" /></Part><Part move="lift"><circle cx="12" cy="8" r="3" className="is-tint" /><circle cx="12" cy="8" r="3" /><path className="is-tint" d="M7 19.500c0-3.500 1.800-5.300 5-5.300s5 1.800 5 5.300Z" /><path d="M7 19.500c0-3.500 1.800-5.300 5-5.300s5 1.800 5 5.300Z" /></Part></>],
  shuffle: [VIOLET, <><Part move="right"><path d="M3 17h3.500c5 0 5.500-10 10.500-10h3.500M17.500 4l3 3-3 3" /></Part><Part move="right" delay={90}><path className="is-accent" d="M3 7h3.500c1.800 0 3 1.200 4 2.900M13.300 14.200c1 1.600 2.100 2.800 3.700 2.800h3.500M17.500 14l3 3-3 3" /></Part></>],
  table: [TEAL, <><path className="is-tint" d={DOC} /><path d={DOC} /><Part move="press"><path className="is-accent" strokeWidth="2" d="M12 8.500v7M9 13l3 3 3-3" /></Part></>],

  // Zeit
  clock: [BLUE, <><circle cx="12" cy="12" r="9" className="is-tint" /><circle cx="12" cy="12" r="9" /><Part move="spin" origin="12px 12px"><path className="is-accent" strokeWidth="2" d="M12 6.500V12l3.500 2" /></Part></>],
  hourglass: [AMBER, <Part move="spin" origin="12px 12px"><path className="is-tint" d="M7.500 7.500h9L12 12ZM7.500 20.500c0-3 2-4 4.500-6 2.500 2 4.500 3 4.500 6Z" /><path d="M6 3.500h12M6 20.500h12M7.500 3.500C7.500 8 10.500 9.500 12 12c-1.500 2.500-4.500 4-4.500 8.500M16.500 3.500C16.500 8 13.500 9.500 12 12c1.500 2.500 4.500 4 4.500 8.500" /></Part>],
  play: [TEAL, <Part move="right"><path className="is-tint" d="M7 5.500v13a1 1 0 0 0 1.500.9l10.700-6.500a1 1 0 0 0 0-1.800L8.500 4.600A1 1 0 0 0 7 5.500Z" /><path d="M7 5.500v13a1 1 0 0 0 1.500.9l10.700-6.500a1 1 0 0 0 0-1.800L8.500 4.600A1 1 0 0 0 7 5.500Z" /></Part>],
  pause: [AMBER, <><Part move="hop"><rect x="6" y="5" width="4" height="14" rx="1.500" className="is-tint" /><rect x="6" y="5" width="4" height="14" rx="1.500" /></Part><Part move="hop" delay={90}><rect x="14" y="5" width="4" height="14" rx="1.500" className="is-tint" /><rect x="14" y="5" width="4" height="14" rx="1.500" /></Part></>],

  // Hangman
  teacher: [VIOLET, <><Part move="lift"><path className="is-tint" d="m12 4 10 4.500-10 4.500L2 8.500Z" /><path d="m12 4 10 4.500-10 4.500L2 8.500Z" /></Part><path d="M6 10.500v5c3.500 3 8.500 3 12 0v-5" /><Part move="swing" origin="21px 9px"><path className="is-accent" strokeWidth="2" d="M21 9v6.500" /></Part></>],
  bulb: [AMBER, <><Part move="glow"><path className="is-tint" d={BULB} /></Part><path d={BULB} /><path className="is-accent" d="M9.500 20.500h5" /></>],
  trophy: [AMBER, <Part move="hop"><path className="is-tint" d="M7 4h10v5a5 5 0 0 1-10 0Z" /><path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 5.500H3.500C3.500 9 5 10.500 7.500 11M17 5.500h3.500c0 3.500-1.500 5-4 5.500M12 14v4M8 20.500h8M9.500 20.500c0-1.500 1-2.500 2.500-2.500s2.500 1 2.500 2.500" /></Part>],
  sad: [BLUE, <Part move="sway"><circle cx="12" cy="12" r="9" className="is-tint" /><circle cx="12" cy="12" r="9" /><Dot cx="9" cy="10" /><Dot cx="15" cy="10" /><path className="is-accent" strokeWidth="2" d="M8.500 16.500c1.800-2.200 5.200-2.200 7 0" /></Part>],
  heart: [RED, <Part move="grin"><path className="is-tint" d="M12 20.500C5 15.500 3 12.500 3 9a4.700 4.700 0 0 1 9-2 4.700 4.700 0 0 1 9 2c0 3.500-2 6.500-9 11.500Z" /><path d="M12 20.500C5 15.500 3 12.500 3 9a4.700 4.700 0 0 1 9-2 4.700 4.700 0 0 1 9 2c0 3.500-2 6.500-9 11.500Z" /></Part>],
};

/** `plain` uebernimmt die Schriftfarbe, z. B. auf gefuellten Knoepfen. */
export default function ToolIcon({ name, plain = false }) {
  const [color, art] = ICONS[name];
  return <span className="lm-head-icon lm-tool-icon" style={{ '--glyph': plain ? 'currentColor' : color }} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" focusable="false">{art}</svg></span>;
}
