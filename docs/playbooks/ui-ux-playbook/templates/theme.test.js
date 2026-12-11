// Contrast test for templates/theme.js (from AF-MPT tests/unit/theme.test.js). Vitest; adapt the
// import path. Add a pair here whenever you add a text / background token.
import { describe, it, expect } from 'vitest';
import { TOK, NAV } from './theme.js';

// WCAG relative luminance and contrast ratio for #rrggbb.
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('theme', () => {
  it('every text / background pair reaches 4.5:1', () => {
    const pairs = [
      ['ink', 'bg'], ['ink', 'surface'], ['muted', 'bg'], ['muted', 'surface'], ['subtle', 'bg'], ['subtle', 'surface'],
      ['accent', 'bg'], ['accent', 'surface'],
      ['plannedFg', 'plannedBg'], ['inprogFg', 'inprogBg'], ['doneFg', 'doneBg'], ['droppedFg', 'droppedBg'], ['overdueFg', 'overdueBg'],
      ['healthGreen', 'healthGreenBg'], ['healthAmber', 'healthAmberBg'], ['healthRed', 'healthRedBg'],
      ['submittedFg', 'submittedBg'], ['danger', 'surface'],
    ];
    for (const [fg, bg] of pairs) expect(ratio(TOK[fg], TOK[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    for (const fg of ['fg', 'muted', 'activeFg']) expect(ratio(NAV[fg], NAV.bg), `nav ${fg}`).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#FFFFFF', TOK.accent), 'white on primary button').toBeGreaterThanOrEqual(4.5);
  });
});
