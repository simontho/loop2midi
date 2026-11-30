
export const VERSION = 1;
export const STEP = 120;
export const MAX_STEPS = 64;
export const N_LANES = 8;
export const N_KITS = 4;
export const TITLE_MAX = 40;
export const ROW_MAX = 255;
const F_NOTES = 1, F_TICKS = 2, F_MATCH = 4, F_TITLE = 8, F_RESERVED = 0xF0;

export const ERR = {
  cut: "This link looks cut short. Ask for it again.",
  newer: "This link was made by a newer loop2midi. Reload the page, or ask for the link again.",
  bad: "This isn't a loop2midi share link.",
};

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

export function encode(pattern, opts = {}) {
  const o = [], u8 = v => o.push(v & 255), u16 = v => o.push(v & 255, v >> 8 & 255);
  const { usq, steps, notes } = pattern, kit = opts.kit | 0, single = opts.single ? 1 : 0;
  if (!(Number.isInteger(usq) && usq > 0 && usq < 1 << 24)) throw new Error("tempo out of range");
  if (!(Number.isInteger(steps) && steps >= 1 && steps <= MAX_STEPS)) throw new Error("steps out of range");
  if (kit < 0 || kit >= N_KITS) throw new Error("no such kit");
  const seen = new Set();
  for (const [s, slot, vel, off] of notes) {
    if (!(s >= 0 && s < steps && slot >= 0 && slot < N_LANES)) throw new Error("note outside the pattern");
    if (!(vel >= 1 && vel <= 127)) throw new Error("velocity out of range");
    if (!(off >= -128 && off <= 127)) throw new Error("a note moved more than 128 ticks");
    if (s * STEP + off < 0 && s !== 0) throw new Error("a note before the pattern");
    if (seen.has(slot * 256 + s)) throw new Error("two notes on one step of a lane");
    seen.add(slot * 256 + s);
  }
  const title = utf8(clipUtf8(opts.title || ""));
  const ticks = notes.some(n => n[3] !== 0);
  const m = opts.match || null;
  let row = null;
  if (m) {
    row = utf8(m.row.map(v => String(v).replace(/[\t\r\n]/g, " ")).join("\t"));
    if (row.length > ROW_MAX) throw new Error("the loop's settings are too long for a link");
  }
  u8(VERSION); u8(F_NOTES | (ticks ? F_TICKS : 0) | (m ? F_MATCH : 0) | (title.length ? F_TITLE : 0)); u8(kit); u8(single);
  o.push(usq & 255, usq >> 8 & 255, usq >> 16 & 255);
  u8(steps); u8(Math.max(0, Math.min(255, Math.round((pattern.swing ?? 50) * 2))));
  let mask = 0;
  for (const n of notes) mask |= 1 << n[1];
  u8(mask);
  for (let l = 0; l < N_LANES; l++) {
    if (!(mask >> l & 1)) continue;
    const hits = notes.filter(n => n[1] === l).sort((x, y) => x[0] - y[0]);
    const bm = new Array(Math.ceil(steps / 8)).fill(0);
    for (const n of hits) bm[n[0] >> 3] |= 1 << (n[0] & 7);
    o.push(...bm, ...hits.map(n => n[2]));
    if (ticks) o.push(...hits.map(n => n[3] & 255));
  }
  if (title.length) { u8(title.length); o.push(...title); }
  if (m) {
    const h = typeof m.hash === "string" ? m.hash.match(/../g).map(x => parseInt(x, 16)) : [...m.hash];
    if (h.length < 8 || h.slice(0, 8).some(x => !(x >= 0 && x <= 255))) throw new Error("bad file fingerprint");
    o.push(...h.slice(0, 8));
    o.push(m.size & 255, m.size >>> 8 & 255, m.size >>> 16 & 255, m.size >>> 24 & 255);
    u8(m.mutes | 0); u8(row.length); o.push(...row);
  }
  u16(crc16(o));
  return b64u(o);
}

export function decode(s) {
  try { return decodeV1(s); } catch (e) { return { error: ERR.bad }; }
}
function decodeV1(s) {
  if (typeof s !== "string") return { error: ERR.bad };
  s = s.trim();
  const at = s.indexOf("#s=");
  if (at >= 0) s = s.slice(at + 3); else if (s.startsWith("s=")) s = s.slice(2);
  if (!s) return { error: ERR.bad };
  const b = unb64u(s);
  if (!b) return { error: s.length % 4 === 1 ? ERR.cut : ERR.bad };
  if (b.length < 3 || crc16(b, b.length - 2) !== (b[b.length - 2] | b[b.length - 1] << 8)) return { error: ERR.cut };
  const end = b.length - 2;
  let p = 0;
  const need = k => { if (p + k > end) throw new RangeError("short"); };
  const u8 = () => { need(1); return b[p++]; };
  try {
    const version = u8();
    if (version > VERSION) return { error: ERR.newer };
    if (version !== VERSION) return { error: ERR.bad };
    const fl = u8();
    if (fl & F_RESERVED) return { error: ERR.newer };
    if (!(fl & F_NOTES)) return { error: ERR.bad };
    const kit = u8(), layout = u8();
    if (kit >= N_KITS) return { error: ERR.newer };
    if (layout > 1) return { error: ERR.bad };
    need(3); const usq = b[p] | b[p + 1] << 8 | b[p + 2] << 16; p += 3;
    const steps = u8(), swing = u8() / 2, mask = u8();
    if (!usq || steps < 1 || steps > MAX_STEPS) return { error: ERR.bad };
    const nb = Math.ceil(steps / 8), notes = [];
    for (let l = 0; l < N_LANES; l++) {
      if (!(mask >> l & 1)) continue;
      need(nb);
      const hits = [];
      for (let k = 0; k < nb * 8; k++) if (b[p + (k >> 3)] >> (k & 7) & 1) { if (k >= steps) return { error: ERR.bad }; hits.push(k); }
      p += nb;
      need(hits.length);
      const vel = hits.map((_, i) => b[p + i]); p += hits.length;
      if (!hits.length || vel.some(v => v < 1 || v > 127)) return { error: ERR.bad };
      let off = hits.map(() => 0);
      if (fl & F_TICKS) { need(hits.length); off = hits.map((_, i) => (b[p + i] << 24) >> 24); p += hits.length; }
      if (hits.some((k, i) => k > 0 && k * STEP + off[i] < 0)) return { error: ERR.bad };
      hits.forEach((k, i) => notes.push([k, l, vel[i], off[i]]));
    }
    if ((fl & F_TICKS) && notes.every(n => n[3] === 0)) return { error: ERR.bad };
    notes.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    let title = "";
    if (fl & F_TITLE) {
      const n = u8();
      if (n < 1 || n > TITLE_MAX) return { error: ERR.bad };
      need(n); title = new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(p, p + n)); p += n;
    }
    let match = null;
    if (fl & F_MATCH) {
      need(8); const hash = hex(b.subarray(p, p + 8)); p += 8;
      need(4); const size = (b[p] | b[p + 1] << 8 | b[p + 2] << 16 | b[p + 3] << 24) >>> 0; p += 4;
      const mutes = u8(), n = u8();
      need(n); const row = new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(p, p + n)); p += n;
      if (/[\r\n]/.test(row)) return { error: ERR.bad };
      match = { hash, size, mutes, row: row.split("\t") };
    }
    if (p !== end) return { error: ERR.bad };
    return { ok: true, version, kit, single: layout === 1, usq, bpm: bpmOf(usq), steps, swing, notes, title, match };
  } catch (e) {
    return { error: e instanceof RangeError ? ERR.cut : ERR.bad };
  }
}

export function smfNotes(d, kitNotes, muted = 0) {
  const out = [];
  for (const [s, slot, vel, off] of d.notes) if (!(muted >> slot & 1)) out.push(s, slot, kitNotes[slot], vel, off);
  return out;
}
