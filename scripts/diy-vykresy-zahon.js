// Drawings for the raised-bed guide, generated from the same dimensions as the text.
const fs = require('node:fs');
const L = 200, W = 100, H = 40, T = 2.4, P = 7; // cm
const INK = '#2b2b2b', WOOD = '#c9a06a', POST = '#8a6238';
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="Arial,sans-serif" font-size="14" fill="${INK}"><rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>\n`;
const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${INK}" stroke-width="1"/>`;
const label = (x, y, t, extra = '') => `<text x="${x}" y="${y}" text-anchor="middle" ${extra}>${t}</text>`;
const dimH = (x1, x2, y, t) => `<path d="M${x1} ${y}H${x2}M${x1} ${y - 6}v12M${x2} ${y - 6}v12" stroke="${INK}" fill="none"/>${label((x1 + x2) / 2, y - 8, t)}`;
const dimV = (y1, y2, x, t) => `<path d="M${x} ${y1}V${y2}M${x - 6} ${y1}h12M${x - 6} ${y2}h12" stroke="${INK}" fill="none"/>${label(x - 10, (y1 + y2) / 2, t, `transform="rotate(-90 ${x - 10} ${(y1 + y2) / 2})"`)}`;
const k = 2.8, x0 = 80, y0 = 60;

// Top view. Short boards sit between the long ones, posts inside.
const t = Math.max(T * k, 7), p = P * k;
const posts = [[x0 + t, y0 + t], [x0 + L * k - t - p, y0 + t], [x0 + t, y0 + W * k - t - p], [x0 + L * k - t - p, y0 + W * k - t - p],
  [x0 + (L * k - p) / 2, y0 + t], [x0 + (L * k - p) / 2, y0 + W * k - t - p]];
fs.writeFileSync('assets/diy/zahon-podorys.svg', svg(700, 400,
  rect(x0, y0, L * k, t, WOOD) + rect(x0, y0 + W * k - t, L * k, t, WOOD)
  + rect(x0, y0 + t, t, W * k - 2 * t, WOOD) + rect(x0 + L * k - t, y0 + t, t, W * k - 2 * t, WOOD)
  // Cross tie between the middle posts, screwed to their side faces.
  + rect(x0 + (L * k) / 2 + p / 2, y0 + t, 6 * k, W * k - 2 * t, POST)
  + label(x0 + (L * k) / 2 + p / 2 + 6 * k + 62, y0 + W * k / 2 - 30, 'priečka 95,2 cm', 'font-weight="bold"')
  + posts.map(([x, y]) => rect(x, y, p, p, POST)).join('')
  + dimH(x0, x0 + L * k, y0 - 16, '200 cm') + dimV(y0, y0 + W * k, x0 - 22, '100 cm')
  + label(x0 + L * k / 4 + 10, y0 + W * k / 2, 'krátke dosky 95,2 cm · 6 stĺpikov')
  + label(350, 385, 'Pôdorys (pohľad zhora)', 'font-weight="bold"')));

const hk = 4.5, bottom = 60 + H * hk;
fs.writeFileSync('assets/diy/zahon-bokorys.svg', svg(700, 320,
  rect(x0, 60, L * k, 20 * hk, WOOD) + rect(x0, 60 + 20 * hk, L * k, 20 * hk, WOOD)
  + [x0 + t + p / 2, x0 + L * k / 2, x0 + L * k - t - p / 2].map(x => [75, 135, 165, 225].map(y => `<circle cx="${x}" cy="${y}" r="3.5" fill="${INK}"/>`).join('')).join('')
  + dimH(x0, x0 + L * k, 44, '200 cm') + dimV(60, bottom, x0 - 22, '40 cm (2 × 20)')
  + label(350, bottom + 28, 'bodky = vruty do stĺpikov')
  + label(350, 305, 'Bočný pohľad', 'font-weight="bold"')));

const layers = [[20, 'záhradná zemina s kompostom · 20 cm', '#6b4a2e'], [10, 'lístie, tráva, hrubý kompost · 10 cm', '#8f8a4a'], [10, 'konáre a drevná štiepka · 10 cm', '#b58d5a']];
let y = 40;
fs.writeFileSync('assets/diy/zahon-vrstvy.svg', svg(700, 320,
  layers.map(([h, name, fill]) => { const out = rect(x0, y, L * k, h * hk, fill) + label(x0 + L * k / 2, y + h * hk / 2 + 5, name, 'fill="#fff" font-weight="bold"'); y += h * hk; return out; }).join('')
  + `<path d="M${x0} ${y + 6}H${x0 + L * k}" stroke="${INK}" stroke-width="3" stroke-dasharray="6 5"/>`
  + label(350, y + 30, 'pletivo proti hlodavcom na dne')
  + label(350, 305, 'Vrstvy náplne (rez)', 'font-weight="bold"')));
