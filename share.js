
export const VERSION = 2;
export const STEP = 120;
export const MAX_STEPS = 64;
export const N_LANES = 8;
export const N_KITS = 4;
export const TITLE_MAX = 40;
export const ROW_MAX = 255;
export const DENSITY_MAX = 100, DYN_MAX = 150, LEVEL_MAX = 93;
export const LINK_MAX = 1000;
const F_NOTES = 1, F_TICKS = 2, F_MATCH = 4, F_TITLE = 8, F_RESERVED = 0xF0;

export const ERR = {
  cut: "This link looks cut short. Ask for it again.",
  newer: "This link was made by a newer loop2midi. Reload the page, or ask for the link again.",
  bad: "This isn't a loop2midi share link.",
};
export const TOO_LONG = "this pattern needs a link over 1,000 characters";

const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const IDX = (() => { const t = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) t[ALPHA.charCodeAt(i)] = i; return t; })();
export function b64u(b) {
  let s = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0), k = Math.min(3, b.length - i);
    s += ALPHA[n >> 18 & 63] + ALPHA[n >> 12 & 63] + (k > 1 ? ALPHA[n >> 6 & 63] : "") + (k > 2 ? ALPHA[n & 63] : "");
  }
  return s;
}
export function unb64u(s) {
  if (typeof s !== "string" || s.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor(s.length * 3 / 4));
  let o = 0, acc = 0, bits = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i), v = c < 128 ? IDX[c] : -1;
    if (v < 0) return null;
    acc = (acc << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; acc &= (1 << bits) - 1; }
  }
  if (acc !== 0) return null;
  return out;
}
export function crc16(b, n = b.length) {
  let c = 0xFFFF;
  for (let i = 0; i < n; i++) {
    c ^= b[i] << 8;
    for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF;
  }
  return c;
}
const utf8 = s => new TextEncoder().encode(s);
export function clipUtf8(s, max = TITLE_MAX) {
  let out = "", n = 0;
  for (const ch of String(s ?? "")) { const k = utf8(ch).length; if (n + k > max) break; out += ch; n += k; }
  return out;
}
export const hex = b => [...b].map(x => x.toString(16).padStart(2, "0")).join("");

export const usqOf = bpm => Math.trunc(60e6 / bpm);
export const bpmOf = usq => 60e6 / usq;
function rint(x) { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r; }

export function notesOf(coreNotes, bpm) {
  const tickMs = 60000 / bpm / 480;
  return coreNotes.map(([s, slot, , vel, tick, ms]) =>
    [s, slot, vel, s === 0 && tick === 0 && ms < 0 ? rint(ms / tickMs) : tick - s * STEP]);
}

export function shapeLevels(row, f) {
  const on = row.filter(v => v > 0).sort((x, y) => x - y);
  if (!on.length) return row.map(() => 0);
  const med = on[on.length >> 1];
  return row.map(v => v > 0 ? Math.max(1, Math.min(LEVEL_MAX, Math.floor(med + f * (v - med) + 0.5))) : 0);
}
export const velocity = level => 40 + Math.floor(level * 87 / 93);

function tailOf(opts) {
  const title = utf8(clipUtf8(opts.title || ""));
  const m = opts.match || null;
  let row = null, h = null;
  if (m) {
    row = utf8(m.row.map(v => String(v).replace(/[\t\r\n]/g, " ")).join("\t"));
    if (row.length > ROW_MAX) throw new Error("the loop's settings are too long for a link");
  }
  return { title, m, row, flags: (m ? F_MATCH : 0) | (title.length ? F_TITLE : 0),
    push(o) {
      if (title.length) o.push(title.length, ...title);
      if (m) {
        h = typeof m.hash === "string" ? m.hash.match(/../g).map(x => parseInt(x, 16)) : [...m.hash];
        if (h.length < 8 || h.slice(0, 8).some(x => !(x >= 0 && x <= 255))) throw new Error("bad file fingerprint");
        o.push(...h.slice(0, 8));
        o.push(m.size & 255, m.size >>> 8 & 255, m.size >>> 16 & 255, m.size >>> 24 & 255);
        o.push((m.mutes | 0) & 255, row.length, ...row);
      }
    } };
}
function checkHead(usq, steps, kit) {
  if (!(Number.isInteger(usq) && usq > 0 && usq < 1 << 24)) throw new Error("tempo out of range");
  if (!(Number.isInteger(steps) && steps >= 1 && steps <= MAX_STEPS)) throw new Error("steps out of range");
  if (kit < 0 || kit >= N_KITS) throw new Error("no such kit");
}
const swingByte = sw => Math.max(0, Math.min(255, Math.round((sw ?? 50) * 2)));

export function encode(share, opts = {}) {
  const o = [];
  const { usq, steps, cands, density, dyn } = share, kit = opts.kit | 0, single = opts.single ? 1 : 0;
  checkHead(usq, steps, kit);
  if (!(Number.isInteger(density) && density >= 0 && density <= DENSITY_MAX)) throw new Error("Density must be a whole number from 0 to 100 for a link");
  if (!(Number.isInteger(dyn) && dyn >= 0 && dyn <= DYN_MAX)) throw new Error("Dynamics must be a whole number from 0 to 150 for a link");
  const seen = new Set();
  for (const [s, slot, dmin, level, off] of cands) {
    if (!(Number.isInteger(s) && s >= 0 && s < steps && Number.isInteger(slot) && slot >= 0 && slot < N_LANES)) throw new Error("note outside the pattern");
    if (!(Number.isInteger(dmin) && dmin >= 0 && dmin <= DENSITY_MAX)) throw new Error("Density out of range");
    if (!(Number.isInteger(level) && level >= 1 && level <= LEVEL_MAX)) throw new Error("level out of range");
    if (!(Number.isInteger(off) && off >= -128 && off <= 127)) throw new Error("a note moved more than 128 ticks");
    if (s * STEP + off < 0 && s !== 0) throw new Error("a note before the pattern");
    if (seen.has(slot * 256 + s)) throw new Error("two notes on one step of a lane");
    seen.add(slot * 256 + s);
  }
  const tail = tailOf(opts), ticks = cands.some(c => c[4] !== 0);
  o.push(2, F_NOTES | (ticks ? F_TICKS : 0) | tail.flags, kit, single);
  o.push(usq & 255, usq >> 8 & 255, usq >> 16 & 255, steps, swingByte(share.swing), density, dyn);
  let mask = 0;
  for (const c of cands) mask |= 1 << c[1];
  o.push(mask);
  for (let l = 0; l < N_LANES; l++) {
    if (!(mask >> l & 1)) continue;
    const cs = cands.filter(c => c[1] === l).sort((x, y) => x[0] - y[0]);
    const bm = new Array(Math.ceil(steps / 8)).fill(0);
    for (const c of cs) bm[c[0] >> 3] |= 1 << (c[0] & 7);
    o.push(...bm);
    for (const c of cs) { o.push(c[2], c[3]); if (ticks) o.push(c[4] & 255); }
  }
  tail.push(o);
  const c = crc16(o);
  o.push(c & 255, c >> 8);
  const code = b64u(o);
  if (String(opts.base ?? "").length + 3 + code.length > LINK_MAX) throw new Error(TOO_LONG);
  return code;
}

export function encodeV1(pattern, opts = {}) {
  const o = [];
  const { usq, steps, notes } = pattern, kit = opts.kit | 0, single = opts.single ? 1 : 0;
  checkHead(usq, steps, kit);
  const seen = new Set();
  for (const [s, slot, vel, off] of notes) {
    if (!(s >= 0 && s < steps && slot >= 0 && slot < N_LANES)) throw new Error("note outside the pattern");
    if (!(vel >= 1 && vel <= 127)) throw new Error("velocity out of range");
    if (!(off >= -128 && off <= 127)) throw new Error("a note moved more than 128 ticks");
    if (s * STEP + off < 0 && s !== 0) throw new Error("a note before the pattern");
    if (seen.has(slot * 256 + s)) throw new Error("two notes on one step of a lane");
    seen.add(slot * 256 + s);
  }
  const tail = tailOf(opts), ticks = notes.some(n => n[3] !== 0);
  o.push(1, F_NOTES | (ticks ? F_TICKS : 0) | tail.flags, kit, single);
  o.push(usq & 255, usq >> 8 & 255, usq >> 16 & 255, steps, swingByte(pattern.swing));
  let mask = 0;
  for (const n of notes) mask |= 1 << n[1];
  o.push(mask);
  for (let l = 0; l < N_LANES; l++) {
    if (!(mask >> l & 1)) continue;
    const hits = notes.filter(n => n[1] === l).sort((x, y) => x[0] - y[0]);
    const bm = new Array(Math.ceil(steps / 8)).fill(0);
    for (const n of hits) bm[n[0] >> 3] |= 1 << (n[0] & 7);
    o.push(...bm, ...hits.map(n => n[2] & 255));
    if (ticks) o.push(...hits.map(n => n[3] & 255));
  }
  tail.push(o);
  const c = crc16(o);
  o.push(c & 255, c >> 8);
  return b64u(o);
}

export function decode(s) {
  try { return decodeAny(s); } catch (e) { return { error: ERR.bad }; }
}
function decodeAny(s) {
  if (typeof s !== "string") return { error: ERR.bad };
  s = s.trim();
  const at = s.indexOf("#s=");
  if (at >= 0) s = s.slice(at + 3); else if (s.startsWith("s=")) s = s.slice(2);
  if (!s) return { error: ERR.bad };
  const b = unb64u(s);
  if (!b) return { error: s.length % 4 === 1 ? ERR.cut : ERR.bad };
  if (b.length < 3 || crc16(b, b.length - 2) !== (b[b.length - 2] | b[b.length - 1] << 8)) return { error: ERR.cut };
  const r = { b, end: b.length - 2, p: 0, chars: s.length,
    need(k) { if (r.p + k > r.end) throw new RangeError("short"); },
    u8() { r.need(1); return b[r.p++]; } };
  try {
    const version = r.u8();
    if (version === 1) return bodyV1(r);
    if (version === 2) return bodyV2(r);
    return { error: version > VERSION ? ERR.newer : ERR.bad };
  } catch (e) {
    return { error: e instanceof RangeError ? ERR.cut : ERR.bad };
  }
}
function head(r) {
  const fl = r.u8();
  if (fl & F_RESERVED) return { error: ERR.newer };
  if (!(fl & F_NOTES)) return { error: ERR.bad };
  const kit = r.u8(), layout = r.u8();
  if (kit >= N_KITS) return { error: ERR.newer };
  if (layout > 1) return { error: ERR.bad };
  r.need(3); const usq = r.b[r.p] | r.b[r.p + 1] << 8 | r.b[r.p + 2] << 16; r.p += 3;
  const steps = r.u8(), swing = r.u8() / 2;
  return { fl, kit, layout, usq, steps, swing, bad: !usq || steps < 1 || steps > MAX_STEPS };
}
function bitmap(r, steps) {
  const nb = Math.ceil(steps / 8), hits = [];
  r.need(nb);
  for (let k = 0; k < nb * 8; k++) if (r.b[r.p + (k >> 3)] >> (k & 7) & 1) { if (k >= steps) return null; hits.push(k); }
  r.p += nb;
  return hits;
}
function tail(r, fl) {
  const b = r.b;
  let title = "";
  if (fl & F_TITLE) {
    const n = r.u8();
    if (n < 1 || n > TITLE_MAX) return { error: ERR.bad };
    r.need(n); title = new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(r.p, r.p + n)); r.p += n;
  }
  let match = null;
  if (fl & F_MATCH) {
    r.need(8); const hash = hex(b.subarray(r.p, r.p + 8)); r.p += 8;
    r.need(4); const size = (b[r.p] | b[r.p + 1] << 8 | b[r.p + 2] << 16 | b[r.p + 3] << 24) >>> 0; r.p += 4;
    const mutes = r.u8(), n = r.u8();
    r.need(n); const row = new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(r.p, r.p + n)); r.p += n;
    if (/[\r\n]/.test(row)) return { error: ERR.bad };
    match = { hash, size, mutes, row: row.split("\t") };
  }
  if (r.p !== r.end) return { error: ERR.bad };
  return { title, match };
}
function bodyV1(r) {
  const h = head(r);
  if (h.error) return h;
  const { fl, steps } = h, mask = r.u8(), notes = [];
  if (h.bad) return { error: ERR.bad };
  for (let l = 0; l < N_LANES; l++) {
    if (!(mask >> l & 1)) continue;
    const hits = bitmap(r, steps);
    if (!hits) return { error: ERR.bad };
    r.need(hits.length);
    const vel = hits.map((_, i) => r.b[r.p + i]); r.p += hits.length;
    if (!hits.length || vel.some(v => v < 1 || v > 127)) return { error: ERR.bad };
    let off = hits.map(() => 0);
    if (fl & F_TICKS) { r.need(hits.length); off = hits.map((_, i) => (r.b[r.p + i] << 24) >> 24); r.p += hits.length; }
    if (hits.some((k, i) => k > 0 && k * STEP + off[i] < 0)) return { error: ERR.bad };
    hits.forEach((k, i) => notes.push([k, l, vel[i], off[i]]));
  }
  if ((fl & F_TICKS) && notes.every(n => n[3] === 0)) return { error: ERR.bad };
  notes.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const t = tail(r, fl);
  if (t.error) return t;
  return { ok: true, version: 1, kit: h.kit, single: h.layout === 1, usq: h.usq, bpm: bpmOf(h.usq), steps, swing: h.swing, notes,
           title: t.title, match: t.match };
}
function bodyV2(r) {
  if (r.chars + 3 > LINK_MAX) return { error: ERR.bad };
  const h = head(r);
  if (h.error) return h;
  const { fl, steps } = h, density = r.u8(), dyn = r.u8(), mask = r.u8(), cands = [];
  if (h.bad || density > DENSITY_MAX || dyn > DYN_MAX) return { error: ERR.bad };
  for (let l = 0; l < N_LANES; l++) {
    if (!(mask >> l & 1)) continue;
    const ks = bitmap(r, steps);
    if (!ks || !ks.length) return { error: ERR.bad };
    const per = fl & F_TICKS ? 3 : 2;
    r.need(ks.length * per);
    for (const k of ks) {
      const dmin = r.b[r.p], level = r.b[r.p + 1], off = per === 3 ? (r.b[r.p + 2] << 24) >> 24 : 0;
      r.p += per;
      if (dmin > DENSITY_MAX || level < 1 || level > LEVEL_MAX) return { error: ERR.bad };
      if (k > 0 && k * STEP + off < 0) return { error: ERR.bad };
      cands.push([k, l, dmin, level, off]);
    }
  }
  if ((fl & F_TICKS) && cands.every(c => c[4] === 0)) return { error: ERR.bad };
  cands.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const t = tail(r, fl);
  if (t.error) return t;
  const d = { ok: true, version: 2, kit: h.kit, single: h.layout === 1, usq: h.usq, bpm: bpmOf(h.usq), steps, swing: h.swing,
              density, dyn, cands, notes: null, title: t.title, match: t.match };
  d.notes = notesAt(d);
  return d;
}

export function notesAt(d, density = d.density, dyn = d.dyn) {
  if (!d.cands) return d.notes;
  const lv = Array.from({ length: N_LANES }, () => new Array(d.steps).fill(0));
  const off = Array.from({ length: N_LANES }, () => new Array(d.steps).fill(0));
  for (const [s, slot, dmin, level, o] of d.cands) if (dmin <= density) { lv[slot][s] = level; off[slot][s] = o; }
  const shaped = lv.map(row => dyn !== 100 ? shapeLevels(row, dyn / 100) : row);
  const out = [];
  for (let s = 0; s < d.steps; s++) for (let l = 0; l < N_LANES; l++) if (shaped[l][s] > 0) out.push([s, l, velocity(shaped[l][s]), off[l][s]]);
  return out;
}
export function smfNotes(d, kitNotes, muted = 0, notes = d.notes) {
  const out = [];
  for (const [s, slot, vel, off] of notes) if (!(muted >> slot & 1)) out.push(s, slot, kitNotes[slot], vel, off);
  return out;
}
