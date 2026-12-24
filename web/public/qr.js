// A QR code for the invite link, so that a phone can join by pointing its camera at the screen.
// Bytes only, error correction level M, versions 1 to 6 (up to 106 characters).

/** Per version: data bytes and check bytes in each block, number of blocks. */
const SIZES = [[16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]];

const EXP = [], LOG = []; // the field GF(256)
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x & 128 ? (x << 1) ^ 285 : x << 1; }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

/** The Reed-Solomon check bytes for one block. */
function check(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) { const next = [...gen, 0]; gen.forEach((g, k) => { next[k + 1] ^= mul(g, EXP[i]); }); gen = next; }
  const rest = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]; if (f) gen.forEach((g, k) => { rest[i + k] ^= mul(g, f); }); }
  return rest.slice(data.length);
}

const MASKS = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2, (r, c) => ((r * c) % 2) + ((r * c) % 3), (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2];

/** How hard a pattern is to read: long runs, blocks, things that look like a corner mark, too dark or too light. */
function penalty(m) {
  const n = m.length, lines = [...m, ...m.map((_, c) => m.map((row) => row[c]))];
  let p = 0, dark = 0;
  for (const l of lines) {
    for (let i = 0, run = 1; i < n; i++, run++) if (i === n - 1 || l[i] !== l[i + 1]) { if (run >= 5) p += run - 2; run = 0; }
    p += 40 * ((l.join('').match(/(?=0000(1011101))|(?=(1011101)0000)/g) || []).length);
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { dark += m[r][c]; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3; }
  return p + 10 * Math.floor(Math.abs((dark / (n * n)) * 100 - 50) / 5);
}

/** The code as rows of 0 and 1, or null when the text is too long. */
export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)], v = SIZES.findIndex(([d, , b]) => bytes.length <= d * b - 2) + 1;
  if (!v) return null;
  const [per, ecc, blocks] = SIZES[v - 1], n = 17 + v * 4;

  // The message: mode, length, text, then padding
  let bits = `0100${bytes.length.toString(2).padStart(8, '0')}${bytes.map((b) => b.toString(2).padStart(8, '0')).join('')}0000`;
  const all = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let i = 0; all.length < per * blocks; i++) all.push(i % 2 ? 17 : 236);
  const data = Array.from({ length: blocks }, (_, i) => all.slice(i * per, (i + 1) * per)), codes = data.map((d) => check(d, ecc));
  const mix = (list) => list[0].flatMap((_, i) => list.map((b) => b[i]));
  bits = [...mix(data), ...mix(codes)].map((b) => b.toString(2).padStart(8, '0')).join('');

  // Fixed marks. -1: still free.
  const m = Array.from({ length: n }, () => Array(n).fill(-1)), square = (r, c, half, ring) => {
    for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) if (m[r + y]?.[c + x] !== undefined) m[r + y][c + x] = ring(Math.max(Math.abs(x), Math.abs(y))) ? 1 : 0;
  };
  for (const [r, c] of [[3, 3], [3, n - 4], [n - 4, 3]]) square(r, c, 4, (d) => d !== 2 && d !== 4);
  if (v > 1) square(n - 7, n - 7, 2, (d) => d !== 1);
  for (let i = 8; i < n - 8; i++) m[6][i] = m[i][6] = 1 - (i % 2);
  m[n - 8][8] = 1;
  const format = (mask) => { // level M is 00
    let rest = mask << 10;
    for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
    const f = ((mask << 10) | rest) ^ 0x5412;
    return Array.from({ length: 15 }, (_, i) => (f >> i) & 1);
  };
  const stamp = (q, f) => f.forEach((b, i) => {
    q[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = b;
    q[8][i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i] = b;
  });
  stamp(m, format(0)); // keeps the places
  const free = m.map((row) => row.map((x) => x < 0));

  // Up and down in columns of two, from the right
  let at = 0;
  for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) {
    if (c === 6) c--;
    for (let i = 0; i < n; i++) for (const x of [c, c - 1]) { const r = up ? n - 1 - i : i; if (free[r][x]) m[r][x] = bits[at++] === '1' ? 1 : 0; }
  }
  return MASKS.map((f, k) => { const q = m.map((row, r) => row.map((b, c) => (free[r][c] && !f(r, c) ? 1 - b : b))); stamp(q, format(k)); return q; }).map((q) => [penalty(q), q]).sort((a, b) => a[0] - b[0])[0][1];
}

/** The same as one SVG path, with the quiet zone around it. */
export function qrSvg(text) {
  const m = qr(text);
  if (!m) return '';
  const n = m.length + 8;
  return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code of the invite link"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path d="${m.flatMap((row, r) => row.map((b, c) => (b ? `M${c + 4} ${r + 4}h1v1h-1z` : ''))).join('')}"/></svg>`;
}
