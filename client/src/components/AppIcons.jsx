import { appIconKey } from '../lib/appIconKey';
import { Drawn, Label, Line, Part } from './IconParts';

const clickTeach = (grade) => <>
  <Part move="hop"><path d="M20 5 27 17H13Z" fill="#ff3b30" /></Part>
  <Part move="tilt" delay={90}><path d="M5.5 7H16L10.8 16.5Z" fill="#fff" /></Part>
  <Part move="tilt" delay={160}><path d="M24 7H34.500L29.2 16.500Z" fill="#fff" /></Part>
  <Label x="20" y="33" fontSize="13">{grade}</Label>
</>;
const vamos = (volume) => <>
  <Part move="sway" delay={60} origin="18px 31px"><path d="M15.5 30C6 27 4 18 7.5 11 14 14 17 21 15.5 30Z" fill="#8fd6f2" /></Part>
  <Part move="sway" delay={120} origin="18px 31px"><path d="M20.5 30C30 27 32 18 28.5 11 22 14 19 21 20.5 30Z" fill="#8fd6f2" /></Part>
  <Part move="lift"><path d="M18 5C24 12 24 23 18 31 12 23 12 12 18 5Z" fill="#fff" /></Part>
  <Part move="hop" delay={180}><circle cx="30" cy="29.5" r="7.5" fill="#ffc83d" /><Label x="30" y="33.7" fontSize="12" fill="#0b3d59">{volume}</Label></Part>
</>;

// tile: Verlauf der Kachel, light: Kachel braucht auf hellem Grund einen Rand.
const ICONS = {
  'school-home': { tile: ['#ffffff', '#ffffff'], light: true, image: '/assets/icons/Logo_ESG_ohne_Schrift.svg' },
  linguacode: { tile: ['#ffa62b', '#e8590c'], art: <>
    <Part move="hop"><path d="M10 7H30A5 5 0 0 1 35 12V23A5 5 0 0 1 30 28H19L11.5 34V28H10A5 5 0 0 1 5 23V12A5 5 0 0 1 10 7Z" fill="#fff" /></Part>
    <Part move="left" delay={120}><Line d="M15 13 10.5 17.5 15 22" stroke="#d9480f" /></Part>
    <Part move="right" delay={120}><Line d="M25 13 29.5 17.5 25 22" stroke="#d9480f" /></Part>
    <Line d="M21.5 12 18.5 23" stroke="#ffa62b" />
  </> },
  ucs: { tile: ['#31b6f2', '#0b6fb8'], art: <>
    {[[20, 5, 0], [12, 18.5, 90], [28, 18.5, 180]].map(([x, y, delay]) => <Part key={delay} move="hop" delay={delay}>
      <path d={`M${x} ${y} l7 4 -7 4 -7 -4Z`} fill="#fff" />
      <path d={`M${x - 7} ${y + 4} l7 4 v8 l-7 -4Z`} fill="#bfe6fb" />
      <path d={`M${x + 7} ${y + 4} l-7 4 v8 l7 -4Z`} fill="#7cc8ee" />
    </Part>)}
  </> },
  'esg-tech-help': { tile: ['#ff8a5c', '#d6336c'], art: <>
    <Part move="spin"><circle cx="20" cy="20" r="10.5" fill="none" stroke="#fff" strokeWidth="6.5" />
      <circle cx="20" cy="20" r="10.5" fill="none" stroke="#c2255c" strokeWidth="6.5" pathLength="8" strokeDasharray="1 1" strokeDashoffset=".5" /></Part>
  </> },
  anton: { tile: ['#ffffff', '#f1f3f5'], light: true, art: <>
    <Part move="blink"><circle cx="12.5" cy="14" r="3.6" fill="#111" /><circle cx="27.5" cy="14" r="3.6" fill="#111" /></Part>
    <Part move="grin" delay={100} origin="20px 24px"><Line d="M8.5 24C12.5 33 27.5 33 31.5 24" stroke="#111" strokeWidth="4" /></Part>
  </> },
  'click-and-teach-5-6': { tile: ['#23395d', '#0b1526'], art: clickTeach('5/6') },
  'click-and-teach-7-8': { tile: ['#23395d', '#0b1526'], art: clickTeach('7/8') },
  'click-and-teach-9-10': { tile: ['#23395d', '#0b1526'], art: clickTeach('9/10') },
  'vamos-1': { tile: ['#1586b5', '#0a4d70'], art: vamos(1) },
  'vamos-2': { tile: ['#1586b5', '#0a4d70'], art: vamos(2) },
  taskcards: { tile: ['#5b4bff', '#27b4f5'], art: <>
    <Line d="M20 15V20M9.5 25V20H30.500V25M20 20V25" strokeWidth="2.2" />
    <rect x="12" y="6" width="16" height="9.5" rx="2.5" fill="#fff" />
    {[5.5, 16, 26.5].map((x, i) => <Part key={x} move="hop" delay={i * 90}><rect x={x} y="24.5" width="8" height="8.5" rx="2.2" fill="#fff" /></Part>)}
  </> },
  quizlet: { tile: ['#6272ff', '#3442d9'], art: <>
    <g transform="rotate(-10 20 20)"><rect x="8" y="7" width="22" height="25" rx="4" fill="#a8b1ff" /></g>
    <Part move="flip"><rect x="10" y="7.5" width="22" height="25" rx="4" fill="#fff" />
      <circle cx="21" cy="19.5" r="5.8" fill="none" stroke="#3f4ff0" strokeWidth="3.2" /><Line d="M22.5 21.5 27 26.5" stroke="#3f4ff0" strokeWidth="3.2" /></Part>
  </> },
  eduki: { tile: ['#3ad6cf', '#0e9f9b'], art: <Drawn d="M10.5 20.500H29.500A9.5 9.5 0 1 0 26.5 27.5" strokeWidth="5" /> },
  kahoot: { tile: ['#6a2bd9', '#36069c'], art: <>
    <Line d="M10 9V31M22 9.5 11.5 20 22 30.5" strokeWidth="5.5" strokeLinecap="butt" strokeLinejoin="miter" />
    <Part move="hop"><path d="M26 8.5 34 7.5 31.5 24H28Z" fill="#fff" /><circle cx="29.8" cy="29" r="3" fill="#fff" /></Part>
  </> },
  'kahoot-play': { tile: ['#6a2bd9', '#36069c'], art: <>
    <Part move="hop"><path d="M12.5 7 18.5 17.500H6.500Z" fill="#ff4b5c" /></Part>
    <Part move="hop" delay={80}><path d="M27.5 6 33.5 12 27.5 18 21.5 12Z" fill="#45a3ff" /></Part>
    <Part move="hop" delay={160}><circle cx="12.5" cy="27.5" r="5.5" fill="#ffc83d" /></Part>
    <Part move="hop" delay={240}><rect x="22.3" y="22.3" width="10.4" height="10.4" rx="1.2" fill="#4cd964" /></Part>
  </> },
  classroomscreen: { tile: ['#ffffff', '#f0fae4'], light: true, art: <>
    <Part move="spin" origin="20px 20px"><Line d="M29.5 11.500A12.7 12.7 0 1 0 29.5 28.5" stroke="#8bd837" strokeWidth="4.5" /></Part>
    <Part move="grin" delay={120} origin="20px 20px"><Line d="M15 20.500C17 25 23.5 25 25.5 20.5" stroke="#087f5b" strokeWidth="4" /></Part>
  </> },
  'plesk-esg': { tile: ['#52677d', '#26374a'], art: <>
    <Line d="M14.5 27V9H21A5.7 5.7 0 0 1 21 20.500H14.5" strokeWidth="4.2" />
    <Part move="cursor"><rect x="12.5" y="30.5" width="15" height="3.5" rx="1" fill="#53bce6" /></Part>
  </> },
  'netcologne-ticket': { tile: ['#2f9bff', '#0b3f9e'], art: <g transform="rotate(-14 20 20)">
    <path d="M7 11H25V29H7A2 2 0 0 1 5 27V23.500A3.5 3.5 0 0 0 5 16.500V13A2 2 0 0 1 7 11Z" fill="#fff" />
    <Line d="M11 17H20M11 22.500H17" stroke="#2f7fe0" strokeWidth="2.6" />
    <Part move="tear" origin="26px 29px"><path d="M26.5 11H33A2 2 0 0 1 35 13V16.500A3.5 3.5 0 0 0 35 23.500V27A2 2 0 0 1 33 29H26.500Z" fill="#ffc83d" /></Part>
  </g> },
  tafino: { tile: ['#ffffff', '#f3f4f6'], light: true, art: <>
    <Part move="right"><g transform="rotate(-4 26 17)"><rect x="19" y="6" width="14" height="22" rx="1.5" fill="#e4002b" stroke="#141414" strokeWidth="1.8" /></g></Part>
    <Part move="left"><g transform="rotate(-6 14 23)"><rect x="6.5" y="12" width="14" height="22" rx="1.5" fill="#0a67b2" stroke="#141414" strokeWidth="1.8" /></g></Part>
    <Part move="hop" delay={90}><g transform="rotate(-5 20 20)"><rect x="16.5" y="12.5" width="7" height="15" rx="1" fill="#ffc700" stroke="#141414" strokeWidth="1.8" /></g></Part>
  </> },
  excalidraw: { tile: ['#8b84ff', '#5148d6'], art: <>
    <Part move="tilt"><g transform="rotate(45 20 18)"><rect x="16.5" y="4" width="7" height="28" rx="1.8" fill="#cfccff" /><path d="M16.5 10H20M16.5 15H21M16.5 20H20M16.5 25H21" stroke="#5148d6" strokeWidth="1.5" /></g></Part>
    <Part move="scribble"><g transform="rotate(-45 20 18)"><path d="M16.5 5.500A1.5 1.5 0 0 1 18 4H22A1.5 1.5 0 0 1 23.5 5.500V26L20 33 16.5 26Z" fill="#fff" /><path d="M18.7 30.4 20 33 21.3 30.400Z" fill="#2b2490" /></g></Part>
    <Drawn d="M9 35C14 32.5 17 37 22 34.500S28 34 30 35" strokeWidth="2" stroke="#ffd8a8" delay={150} />
  </> },
  codi: { tile: ['#33384a', '#11131c'], art: <>
    <Part move="left"><Line d="M13.5 12 6 20 13.5 28" stroke="#4cc9f0" strokeWidth="3.6" /></Part>
    <Part move="right"><Line d="M26.5 12 34 20 26.5 28" stroke="#ff6bb5" strokeWidth="3.6" /></Part>
    <Part move="hop" delay={80}><path d="M22.5 7 14.5 21.500H19.500L17.5 33 25.5 18.500H20.500Z" fill="#ffd43b" /></Part>
  </> },
  'inf-tools': { tile: ['#4c6ef5', '#2b2f9e'], art: <>
    {[['1', 12.5, 18.5, 0], ['0', 27.5, 18.5, 90], ['0', 12.5, 34, 180], ['1', 27.5, 34, 270]].map(([digit, x, y, delay]) => <Part key={delay} move="flip" delay={delay}>
      <rect x={x - 6.5} y={y - 12.5} width="13" height="13.5" rx="3" fill={digit === '1' ? '#fff' : '#91a7ff'} /><Label x={x} y={y - 1.5} fontSize="12" fill="#2b2f9e">{digit}</Label>
    </Part>)}
  </> },
  greenfoot: { tile: ['#69db7c', '#2b8a3e'], art: <Part move="stomp" origin="20px 34px"><g transform="rotate(12 20 20)" fill="#fff">
    <path d="M13 17C17 14 26 14 27 19 27.5 23 24.5 25 24.5 29 24.5 33 22.5 35.5 19.5 35.5 16 35.5 14.5 32 14.5 28 14.5 24 11 20 13 17Z" />
    <ellipse cx="12.8" cy="9.5" rx="3.3" ry="4" /><circle cx="19" cy="8.5" r="2.5" /><circle cx="24" cy="9.7" r="2.1" /><circle cx="28" cy="12.3" r="1.8" />
  </g></Part> },
  bluej: { tile: ['#74c0fc', '#1864ab'], art: <Part move="lift">
    <path d="M4.5 30 14 21C14 13 19 8.5 25 8.500L28 5 28.5 9.500C31 10.5 32 12.5 32 14.500L36.5 16.5 32 18C31.5 26 25 31 17 30L10.5 34Z" fill="#fff" />
    <circle cx="27.5" cy="14" r="1.7" fill="#0b3d6b" /><path d="M32 14.5 36.5 16.5 32 18Z" fill="#ffc83d" />
    <Part move="flap" origin="24px 19px"><path d="M25 18C24 25 17 27 11 26 13 20 18 16 25 18Z" fill="#339af0" /></Part>
  </Part> },
  xlogo: { tile: ['#ffe066', '#f08c00'], art: <>
    <Drawn d="M5 34H27" stroke="#fff" strokeWidth="2.6" delay={120} />
    <Part move="walk">
      <g fill="#2f9e44"><circle cx="33" cy="17" r="4.3" /><ellipse cx="12.5" cy="27" rx="3" ry="4" /><ellipse cx="25.5" cy="27" rx="3" ry="4" /><path d="M8 23 3.5 25 7.5 20Z" /></g>
      <path d="M6.5 24C6.5 14 12 9 19 9S31.5 14 31.5 24Z" fill="#1b6e30" />
      <path d="M19 12 24 15.5 22.5 21H15.500L14 15.500Z" fill="#8ce99a" /><circle cx="34.3" cy="16" r="1" fill="#fff" />
    </Part>
  </> },
  'mathe-tafel': { tile: ['#c98b4b', '#8a5423'], art: <>
    <rect x="4.5" y="6" width="31" height="25" rx="2" fill="#1f6b4a" />
    <Line d="M8.5 25.500H31.500M13 10V28" stroke="#9bd3b8" strokeWidth="1.4" />
    <Drawn d="M9.5 12.500C13 29 20 29 22 20S28 9 31.5 12" strokeWidth="2.6" stroke="#fff" delay={60} />
    <Part move="scribble"><rect x="23" y="31.7" width="9" height="3.2" rx="1.5" fill="#fff" /></Part>
  </> },
};

export function AppIcon({ app }) {
  const icon = ICONS[appIconKey(app)];
  if (!icon) return <span className="lm-app-tile is-initials"><span className="lm-ag lm-ag-hop">{app.iconText || app.name.slice(0, 2).toUpperCase()}</span></span>;
  return <span className={`lm-app-tile${icon.light ? ' is-light' : ''}`} style={{ '--tile-a': icon.tile[0], '--tile-b': icon.tile[1] }}>
    {icon.image
      ? <img src={icon.image} alt="" draggable={false} className="lm-ag lm-ag-sway" />
      : <svg viewBox="0 0 40 40" focusable="false">{icon.art}</svg>}
  </span>;
}
