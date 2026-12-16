// Nine themes: two plain (White, Black), four gradients, three scenes (Snow, Beach, Forest).
// Every colour pairing here is checked by the contrast test in the repo's build notes.
const T = (o) => o;

export const THEMES = [
  T({
    id: 'white', name: 'White', group: 'Classic', dark: false,
    bg: ['#FFFFFF', '#F2F4F9'], sheet: '#FFFFFF',
    surface: ['#FFFFFF', 0.92], ink: '#11141A', muted: '#566070',
    accent: '#2563EB', accentInk: '#FFFFFF',
    me: ['#2563EB', '#2563EB'], meInk: '#FFFFFF', them: '#E8EBF2', themInk: '#11141A',
    ring: ['#2563EB', '#A855F7'],
  }),
  T({
    id: 'black', name: 'Black', group: 'Classic', dark: true,
    bg: ['#000000', '#0A0A0F'], sheet: '#14141A',
    surface: ['#17171F', 0.94], ink: '#F5F6FA', muted: '#A3A9B7',
    accent: '#6AA5FF', accentInk: '#04101F',
    me: ['#1F6FEB', '#1F6FEB'], meInk: '#FFFFFF', them: '#26262E', themInk: '#F5F6FA',
    ring: ['#6AA5FF', '#C084FC'],
  }),
  T({
    id: 'sunset', name: 'Sunset', group: 'Gradients', dark: false,
    bg: ['#FFE5C7', '#FFBFAA', '#F4A0BC'], sheet: '#FFF7F1',
    surface: ['#FFF9F4', 0.8], ink: '#2B1420', muted: '#582F3F',
    accent: '#C42A66', accentInk: '#FFFFFF',
    me: ['#D2402B', '#B8246A'], meInk: '#FFFFFF', them: '#FFF3EA', themInk: '#2B1420',
    ring: ['#FF9A3C', '#E0307A'],
  }),
  T({
    id: 'bubblegum', name: 'Bubblegum', group: 'Gradients', dark: false,
    bg: ['#FFE4F2', '#F1D8FF', '#D8E4FF'], sheet: '#FFF6FB',
    surface: ['#FFFFFF', 0.76], ink: '#2A1633', muted: '#62497A',
    accent: '#7B2FE0', accentInk: '#FFFFFF',
    me: ['#7B2FE0', '#C02A98'], meInk: '#FFFFFF', them: '#FFFFFF', themInk: '#2A1633',
    ring: ['#FF5FAE', '#8B5CF6'],
  }),
  T({
    id: 'ocean', name: 'Ocean', group: 'Gradients', dark: true,
    bg: ['#04192C', '#08304F', '#0B4A66'], sheet: '#0C3050',
    surface: ['#06243D', 0.7], ink: '#EEF9FF', muted: '#C4DDEB',
    accent: '#5FDCEF', accentInk: '#062A3A',
    me: ['#1670AD', '#2650C9'], meInk: '#FFFFFF', them: '#0B3A5C', themInk: '#EEF9FF',
    ring: ['#5FDCEF', '#4D8DFF'],
  }),
  T({
    id: 'aurora', name: 'Aurora', group: 'Gradients', dark: true,
    bg: ['#0A1C28', '#12404F', '#3F2C85'], sheet: '#14293D',
    surface: ['#0A1C28', 0.7], ink: '#F2F7FF', muted: '#B3C4DB',
    accent: '#7DF0C0', accentInk: '#04251A',
    me: ['#14805F', '#5236C4'], meInk: '#FFFFFF', them: '#1B3347', themInk: '#F2F7FF',
    ring: ['#7DF0C0', '#A78BFA'],
  }),
  T({
    id: 'snow', name: 'Snow', group: 'Scenes', dark: true, fx: 'snow',
    bg: ['#0B1A2E', '#14325A', '#2C568A'], sheet: '#12284A',
    surface: ['#0B1A2E', 0.72], ink: '#F3F8FF', muted: '#D0DEEF',
    accent: '#BFE3FF', accentInk: '#0B2240',
    me: ['#E6F1FF', '#BFDDFF'], meInk: '#0B2240', them: '#1B3558', themInk: '#F3F8FF',
    ring: ['#FFFFFF', '#8EC5FF'],
  }),
  T({
    id: 'beach', name: 'Beach', group: 'Scenes', dark: false, fx: 'beach',
    bg: ['#8FD8EA', '#CDEFF2', '#F7E7BE', '#EDCD92'], sheet: '#FFF9EA',
    surface: ['#FFFFFF', 0.74], ink: '#0E3A44', muted: '#2D525C',
    accent: '#0B7683', accentInk: '#FFFFFF',
    me: ['#0B7C8A', '#0A5F86'], meInk: '#FFFFFF', them: '#FFF8E6', themInk: '#0E3A44',
    ring: ['#FF8A5B', '#FFC857'],
  }),
  T({
    id: 'forest', name: 'Forest', group: 'Scenes', dark: true, fx: 'forest',
    bg: ['#0A1D14', '#102E22', '#164330'], sheet: '#11301F',
    surface: ['#0A1D14', 0.7], ink: '#E9F6EB', muted: '#A9CBB3',
    accent: '#8EE6A8', accentInk: '#052113',
    me: ['#9AEBB2', '#74D693'], meInk: '#052113', them: '#1B3A2A', themInk: '#E9F6EB',
    ring: ['#D4F57A', '#4ADE80'],
  }),
];

const KEY = 'crew.theme';
export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

export function savedThemeId() {
  try { return localStorage.getItem(KEY) || 'white'; } catch { return 'white'; }
}

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const grad = (stops, angle = 170) => (stops.length === 1 ? stops[0] : `linear-gradient(${angle}deg, ${stops.join(', ')})`);

export function themeVars(t) {
  const [sr, sg, sb] = rgb(t.surface[0]);
  return {
    '--bg': grad(t.bg, 170),
    '--bg-top': t.bg[0],
    '--sheet': t.sheet,
    '--sheet-rgb': rgb(t.sheet).join(', '),
    '--heart': t.dark ? '#FF7A93' : '#D6143F',
    '--danger': t.dark ? '#FF8A9C' : '#C0152F',
    '--surface': `rgba(${sr}, ${sg}, ${sb}, ${t.surface[1]})`,
    '--ink': t.ink,
    '--ink-rgb': rgb(t.ink).join(', '),
    '--muted': t.muted,
    '--accent': t.accent,
    '--accent-ink': t.accentInk,
    '--me': grad(t.me, 135),
    '--me-ink': t.meInk,
    '--them': t.them,
    '--them-ink': t.themInk,
    '--ring': grad(t.ring, 135),
    '--scheme': t.dark ? 'dark' : 'light',
  };
}

export function applyTheme(id, { save = true } = {}) {
  const t = themeById(id);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeVars(t))) root.style.setProperty(k, v);
  root.dataset.theme = t.id;
  root.style.colorScheme = t.dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.bg[0]);
  if (save) { try { localStorage.setItem(KEY, t.id); } catch { /* ignore */ } }
  document.dispatchEvent(new CustomEvent('crew-theme', { detail: t }));
  return t;
}
