import './AppIcons.css';

/**
 * Ein bewegliches Teil. `move` waehlt die Geste aus AppIcons.css, `delay` staffelt sie.
 * Feste Drehungen gehoeren an ein aeusseres <g>, sonst ueberschreibt die Geste sie.
 */
export const Part = ({ move, delay = 0, origin, children }) => (
  <g className={`lm-ag lm-ag-${move}`} style={{ '--ag-delay': `${delay}ms`, transformOrigin: origin }}>{children}</g>
);
export const Line = (props) => <path fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" {...props} />;
// pathLength=1 macht die Zeichen-Geste unabhaengig von der echten Laenge.
export const Drawn = ({ delay = 0, ...props }) => <Line pathLength="1" className="lm-ag lm-ag-draw" style={{ '--ag-delay': `${delay}ms` }} {...props} />;
export const Label = (props) => <text textAnchor="middle" fontFamily="Inter, 'DM Sans', sans-serif" fontWeight="800" fill="#fff" {...props} />;
