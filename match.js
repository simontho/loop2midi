const L2MM = (() => {
  const LANES = ["kick", "snare", "chat", "ohat", "perc", "clap", "cymbal", "lowperc"];
  const LB = {
    kick:    { core: [30, 160],    fp: [30, 6000],   pitch: [28, 250],  win: .6,  fit: ["dec", "tune", "tone"] },
    snare:   { core: [150, 5000],  fp: [100, 16000], pitch: [120, 400], win: .4,  fit: ["dec", "tone", "tune"] },
    chat:    { core: [5000, 16000], fp: [2000, 18000],                  win: .25, fit: ["dec", "tone"] },
    ohat:    { core: [5000, 16000], fp: [2000, 18000],                  win: .6,  fit: ["dec", "tone"] },
    perc:    { core: [300, 5000],  fp: [150, 16000], pitch: [200, 4000], win: .3, fit: ["dec", "tone", "tune"] },
    clap:    { core: [500, 5000],  fp: [200, 12000],                    win: .4,  fit: ["dec", "tone"] },
    cymbal:  { core: [3000, 16000], fp: [1500, 18000],                  win: .9,  fit: ["dec", "tone"] },
    lowperc: { core: [60, 500],    fp: [40, 6000],   pitch: [60, 500],  win: .6,  fit: ["dec", "tune", "tone"] },
  };
  const NB = 16, FB = Array.from({ length: NB }, (_, b) => 40 * (16000 / 40) ** (b / (NB - 1)));
  const SEG = [0, 8, 20, 40, 70, 110, 170, 250, 400];
  const FLOOR = -45, TONE_COST = .5, DRIVE_LANES = ["kick", "lowperc"], LOW_LANES = ["kick", "lowperc"];
  const DRIVE_LOW_DB = 1, DRIVE_MAX = 40;
  const CAP = { dec: [-100, 60], tone: [-50, 50], tune: [-7, 7] };
  const LANE_SPREAD = 6, KICK_GATE = 14, ATTACK_MS = 15;
  const LVL = [-12, 12];
  const SETS = ["synth", "gm", "808", "909", "fm", "lofi", "minimal"];
  const oct = (a, b) => Math.log2(a[1] / a[0]) && Math.max(0, Math.log2(Math.min(a[1], b[1]) / Math.max(a[0], b[0])));
  const overlaps = (a, b) => oct(LB[a].core, LB[b].core) >= .5;
  const overlapsOrSame = (a, b) => a === b || overlaps(a, b);

  function biquad(type, f, q, sr) {
    const w = 2 * Math.PI * Math.min(f, sr * .45) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
    let b0, b1, b2; const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
    if (type === "lp") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
    else if (type === "hp") { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  }
  function filt(x, k) { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const [b0, b1, b2, a1, a2] = k;
    for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
  function band(x, lo, hi, sr) {
    let y = x;
    if (lo > 20) { const k = biquad("hp", lo, .7071, sr); y = filt(filt(y, k), k); }
    if (hi < sr * .45) { const k = biquad("lp", hi, .7071, sr); y = filt(filt(y, k), k); }
    return y;
  }
  function envMs(y, sr) {
    const h = Math.round(sr / 1000), n = Math.floor(y.length / h), w = 2 * h, e = new Float32Array(n);
    const cs = new Float64Array(y.length + 1); for (let i = 0; i < y.length; i++) cs[i + 1] = cs[i] + y[i] * y[i];
    for (let j = 0; j < n; j++) { const a = Math.max(0, j * h - w), b = Math.min(y.length, j * h + w); e[j] = (cs[b] - cs[a]) / Math.max(1, b - a); }
    return e;
  }
  const dB = e => 10 * Math.log10(e + 1e-14);
  function fftMag(x, N) {
    const re = new Float64Array(N), im = new Float64Array(N), L = x.length;
    for (let i = 0; i < L; i++) re[i] = x[i] * (.5 - .5 * Math.cos(2 * Math.PI * i / (L - 1)));
    for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < N; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
    const m = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) m[i] = re[i] * re[i] + im[i] * im[i]; return m;
  }
  const median = xs => { const o = xs.filter(Number.isFinite).sort((a, b) => a - b); return o.length ? (o.length % 2 ? o[o.length >> 1] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2) : NaN; };

  function prep(x, sr, wrap) {
    const pre = Math.round(sr * .5), post = Math.round(sr * 1), n = x.length, y = new Float32Array(pre + n + post);
    if (!wrap) { y.set(x, pre); return { x: y, sr, off: pre, n }; }
    for (let i = 0; i < y.length; i++) y[i] = x[((i - pre) % n + n) % n];
    return { x: y, sr, off: pre, n };
  }
  const cache = new WeakMap();
  function bandEnv(P, lo, hi) {
    let c = cache.get(P); if (!c) cache.set(P, c = {});
    const key = lo + ":" + hi; if (!c[key]) c[key] = Array.from(envMs(band(P.x, lo, hi, P.sr), P.sr), dB);
    return c[key];
  }
  function bandEnvBP(P, fc) {
    let c = cache.get(P); if (!c) cache.set(P, c = {});
    const key = "bp" + fc; if (!c[key]) { const k = biquad("bp", fc, 2.6, P.sr); c[key] = envMs(filt(filt(P.x, k), k), P.sr); }
    return c[key];
  }
  function onsetOf(P, lane, tMs) {
    const e = bandEnv(P, ...LB[lane].core), a = Math.max(0, Math.round(tMs - 10)), b = Math.min(e.length - 1, Math.round(tMs + 25));
    let k = a; for (let j = a; j <= b; j++) if (e[j] > e[k]) k = j;
    let o = k; while (o > a && e[o - 1] > e[k] - 12) o--;
    return { o, pk: k, peak: e[k] };
  }
  const bgOf = (e, o) => { let s = 0, n = 0; for (let j = Math.max(0, o - 12); j < o - 4; j++) { s += e[j]; n++; } return n ? s / n : 0; };
  function Cof(lane, fp, ref) {
    const L = LB[lane]; let sw = 0, sl = 0;
    for (let b = 0; b < NB; b++) if (FB[b] >= L.fp[0] && FB[b] <= L.fp[1]) for (let s = 0; s < 3; s++) {
      const v = fp[b][s]; if (!Number.isFinite(v) || (ref && !Number.isFinite(ref[b][s]))) continue;
      const e = 10 ** (v / 10); sw += e; sl += e * Math.log2(FB[b]); }
    return sw > 0 ? sl / sw : NaN;
  }
  function hitFeatures(P, lane, o, w, mask, wfp) {
    const L = LB[lane], sr = P.sr, f = {}; wfp = wfp == null ? w : wfp;
    const fp = [];
    for (let b = 0; b < NB; b++) {
      const e = bandEnvBP(P, FB[b]), row = [];
      for (let s = 0; s + 1 < SEG.length; s++) {
        if (SEG[s + 1] > wfp + 2 || (mask && mask(b, s))) { row.push(NaN); continue; }
        let acc = 0, n = 0; for (let j = o + SEG[s]; j < o + SEG[s + 1]; j++) { acc += e[j]; n++; }
        row.push(dB(Math.max(0, acc / n - bgOf(e, o))));
      }
      fp.push(row);
    }
    let mx = -Infinity; for (let b = 0; b < NB; b++) if (FB[b] >= L.fp[0] && FB[b] <= L.fp[1]) for (const v of fp[b]) if (v > mx) mx = v;
    f.fp = fp.map(r => r.map(v => Number.isFinite(v) ? Math.max(FLOOR, v - mx) : NaN));
    f.C = Cof(lane, f.fp);
    const eD = bandEnv(P, ...L.core), end = Math.min(o + Math.round(w), eD.length - 1);
    const eL = eD.map(v => 10 ** (v / 10)), bg = bgOf(eL, o), e = eL.map(v => dB(Math.max(0, v - bg)));
    let pk = o; for (let j = o; j <= Math.min(end, o + 40); j++) if (e[j] > e[pk]) pk = j;
    let floorV = Infinity; for (let j = pk; j <= end; j++) floorV = Math.min(floorV, e[j]);
    const xs = [], ys = [];
    for (let j = pk; j <= end; j++) { if (e[j] < e[pk] - 30 || (j > pk + 4 && e[j] < floorV + 4)) break; xs.push((j - pk) / 1000); ys.push(e[j]); }
    if (xs.length >= 6) { const mx_ = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
      let nu = 0, de = 0; for (let i = 0; i < xs.length; i++) { nu += (xs[i] - mx_) * (ys[i] - my); de += (xs[i] - mx_) ** 2; }
      const sl_ = nu / de; f.T = sl_ < -1 ? Math.min(6, 60 / -sl_) : 6; }
    else f.T = NaN;
    f.Tpts = xs.length;
    if (L.pitch) {
      const a = Math.round((o + 12) * sr / 1000), len = Math.round(.085 * sr);
      const seg = P.x.subarray(a, a + len), N = 16384, m = fftMag(seg, N), hz = sr / N;
      const k0 = Math.ceil(L.pitch[0] / hz), k1 = Math.floor(L.pitch[1] / hz);
      let k = k0; for (let j = k0; j <= k1; j++) if (m[j] > m[k]) k = j;
      const med = median(Array.from(m.subarray(k0, k1 + 1)));
      const peaky = k > k0 + 2 && k < k1 - 2 && m[k] > med * 10 ** .6 && m[k] >= m[k - 1] && m[k] >= m[k + 1];
      const y0 = Math.log(m[k - 1] + 1e-20), y1 = Math.log(m[k] + 1e-20), y2 = Math.log(m[k + 1] + 1e-20), d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1);
      f.P = peaky ? (k + (Number.isFinite(d) ? Math.max(-.5, Math.min(.5, d)) : 0)) * hz : NaN;
      const sum = (lo, hi) => { let s = 0; for (let j = Math.ceil(lo / hz); j <= Math.min(N / 2 - 1, Math.floor(hi / hz)); j++) s += m[j]; return s; };
      f.H = peaky ? dB(sum(1.7 * f.P, 5.5 * f.P)) - dB(sum(.7 * f.P, 1.4 * f.P)) : NaN;
    }
    return f;
  }
  function combine(fs) {
    const out = { n: fs.length };
    for (const k of ["T", "C", "P", "H"]) out[k] = median(fs.map(f => f[k]));
    if (Number.isFinite(out.P)) { const ok = fs.filter(f => Number.isFinite(f.P) && Math.abs(12 * Math.log2(f.P / out.P)) <= 1).length;
      if (ok < Math.max(1, fs.length / 2)) { out.P = NaN; out.H = NaN; } }
    out.fp = Array.from({ length: NB }, (_, b) => Array.from({ length: SEG.length - 1 }, (_, s) => median(fs.map(f => f.fp[b][s]))));
    return out;
  }

  function loopHits(a, rows, durS, thr = .5) {
    const six = 60 / a.tempo.value / 4, n = rows.kick.rel.length, N = a.bars.value * 16, loopLen = Math.min(durS, N * six);
    const bar1 = a.phase.value * six + ((a.offset_ms && a.offset_ms.value) || 0) / 1000, cyc = Math.max(1, Math.round(N / n));
    const hits = [];
    for (const lane of LANES) { const r = rows[lane]; if (!r || !r.rel) continue;
      r.rel.forEach((v, k) => { if (v >= thr) for (let c = 0; c < cyc; c++) {
        const t = ((bar1 + (k + c * n) * six + ((r.timing_ms && r.timing_ms[k]) || 0) / 1000) % loopLen + loopLen) % loopLen;
        hits.push({ lane, k, c, t, rel: v }); } }); }
    return { hits: hits.sort((p, q) => p.t - q.t), loopLen, six };
  }
  function measureLoop(x, sr, a, rows, opts = {}) {
    const { hits, loopLen } = loopHits(a, rows, x.length / sr, opts.thr);
    const xs = x.subarray(0, Math.round(loopLen * sr)), P = prep(xs, sr, true), L = loopLen * 1000;
    const wrapD = d => ((d % L) + L * 1.5) % L - L / 2;
    const inB = (b, r) => FB[b] >= r[0] / 2 ** .27 && FB[b] <= r[1] * 2 ** .27;
    const out = {};
    for (const lane of LANES) {
      const own = hits.filter(h => h.lane === lane); if (!own.length) continue;
      const T = [], Tall = [], F = [], Fall = [];
      for (const h of own) {
        const tMs = h.t * 1000, others = hits.filter(g => g !== h).map(g => ({ g, dt: wrapD(g.t * 1000 - tMs) }));
        const coreNear = others.filter(({ g }) => overlapsOrSame(lane, g.lane));
        const coreClean = !coreNear.some(({ dt }) => dt > -20 && dt < 20);
        const fpClean = !others.some(({ g, dt }) => g.lane !== lane && dt > -20 && dt < 40 && oct(LB[lane].fp, LB[g.lane].core) >= .5);
        const wCore = Math.min(LB[lane].win * 1000, ...coreNear.filter(({ dt }) => dt >= 20).map(({ dt }) => dt - 3));
        const wSelf = Math.min(LB[lane].win * 1000, ...others.filter(({ g, dt }) => g.lane === lane && dt >= 20).map(({ dt }) => dt - 3));
        const near = others.filter(({ g, dt }) => g.lane !== lane && dt > -20 && dt < wSelf);
        const mask = (b, s) => near.some(({ g, dt }) => inB(b, LB[g.lane].core) && SEG[s + 1] > dt - 5);
        const { o } = onsetOf(P, lane, P.off / sr * 1000 + tMs);
        const f = hitFeatures(P, lane, o, wCore, mask, wSelf); f.w = wCore; f.wfp = wSelf;
        Tall.push(f); if (coreClean) T.push(f); Fall.push(f); if (fpClean) F.push(f);
      }
      const tU = T.length ? T : Tall, fU = F.length >= 2 ? F : Fall;
      const c = combine(fU), ct = combine(tU);
      const spread = fU.length >= 3 ? median(fU.map(f => dist(lane, f, c))) : NaN;
      out[lane] = { ...c, T: ct.T, P: ct.P, H: ct.H, C: Cof(lane, c.fp), n: own.length, all: own.length, clean: T.length, fpClean: F.length,
        w: median(tU.map(f => f.w)), wfp: median(fU.map(f => f.wfp)), spread, spreadN: fU.length };
    }
    return out;
  }

  let NOISE = null;
  function noiseFor(oc) {
    if (NOISE && NOISE.sampleRate === oc.sampleRate) return NOISE;
    const sr = oc.sampleRate, b = oc.createBuffer(1, sr * 2, sr), d = b.getChannelData(0); let s = 12345;
    for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) >>> 0; d[i] = (s / 2 ** 32) * 2 - 1; }
    return (NOISE = b);
  }
  function seeded(fn) {
    const r = Math.random; let z = 987654321;
    Math.random = () => { z = (z * 1664525 + 1013904223) >>> 0; return z / 4294967296; };
    try { return fn(); } finally { Math.random = r; }
  }
  const yieldNow = () => new Promise(r => {
    if (typeof MessageChannel === "undefined") return setTimeout(r, 0);
    const ch = new MessageChannel(); ch.port1.onmessage = () => { ch.port1.close(); r(); }; ch.port2.postMessage(0);
  });
  let RENDERS = 0, RENDER_MS = 0, RENDER = null;
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  async function renderHit(V, sr, set, lane, ctl, lc, vel = 100, len = 1.0, space = null) {
    RENDERS++; const t0 = now(); let y;
    if (RENDER) y = await RENDER({ sr, set, lane, ctl: { ...V.CENTRE, ...ctl }, lc: lc || {}, vel, len, space, at: .05 });
    else {
      const oc = new OfflineAudioContext(1, Math.round(sr * len), sr);
      const E = V.engine(oc, { noise: noiseFor(oc), noLat: true });
      E.set = set; E.c = { ...V.CENTRE, ...ctl }; E.lc = lc || {}; E.space = space; E.apply();
      seeded(() => E.hit(lane, .05, vel, set === "gm" ? V.GM_LANE[lane] : undefined));
      y = (await oc.startRendering()).getChannelData(0);
    }
    RENDER_MS += now() - t0; await yieldNow();
    return y;
  }
  async function measureSynth(V, sr, set, lane, ctl, lc, w, wfp, ref, space) {
    const x = await renderHit(V, sr, set, lane, ctl, lc, 100, Math.max(.8, Math.max(w, wfp || 0) / 1000 + .2), space);
    const P = prep(x, sr, false), { o } = onsetOf(P, lane, P.off / sr * 1000 + 50);
    const f = hitFeatures(P, lane, o, w, null, wfp);
    if (ref) f.C = Cof(lane, f.fp, ref);
    const a = Math.round(o * sr / 1000), b = a + Math.round(.2 * sr), ms = y => { let s = 0; for (let i = a; i < b; i++) s += y[i] * y[i]; return dB(s / (b - a)); };
    f.lv = ms(P.x); if (LOW_LANES.includes(lane)) f.low = ms(band(P.x, 0, 150, sr));
    { let s = 0; const e = a + Math.round(ATTACK_MS / 1000 * sr); for (let i = a; i < e; i++) s += P.x[i] * P.x[i]; f.at = dB(s / (e - a)); }
    return f;
  }
  function dist(lane, A, B) {
    const L = LB[lane]; let s = 0, n = 0;
    for (let b = 0; b < NB; b++) { if (FB[b] < L.fp[0] || FB[b] > L.fp[1]) continue;
      for (let t = 0; t < SEG.length - 1; t++) { const x = A.fp[b][t], y = B.fp[b][t];
        if (!Number.isFinite(x) || !Number.isFinite(y) || (x <= FLOOR + .01 && y <= FLOOR + .01)) continue; s += Math.abs(x - y); n++; } }
    return n ? s / n : NaN;
  }
  function distEarly(lane, A, B) { return dist(lane, { fp: A.fp.map(r => r.map((v, s) => s < 4 ? v : NaN)) }, B); }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const alive = opts => { if (opts.alive && !opts.alive()) throw new Error("aborted"); };
  async function fitLane(V, sr, set, lane, M, opts = {}) {
    const fit = LB[lane].fit, at = async v => { alive(opts); return measureSynth(V, sr, set, lane, {}, { [lane]: { drive: 0, ...v } }, M.w, M.wfp, M.fp); };
    let v = { dec: 0, tone: 0, tune: 0, drive: 0 };
    const f0 = await at(v), d0 = dist(lane, M, f0);
    if (M.spread > LANE_SPREAD) return { v, f: f0, d: d0, d0, f0, kept: true, exit: "hits differ", dAt: 0, dLv: 0 };
    let f = f0;
    const lowOk = fc => !(f0.low > -200) || fc.low - fc.lv >= f0.low - f0.lv - DRIVE_LOW_DB;
    const mapDT = async () => {
      for (let it = 0; it < 2; it++) {
        const nv = { ...v };
        if (fit.includes("dec") && Number.isFinite(M.T) && Number.isFinite(f.T)) nv.dec = Math.round(clamp(v.dec + 100 * Math.log(M.T / f.T) / Math.log(4), ...CAP.dec));
        if (fit.includes("tune") && M.P > 0 && f.P > 0) nv.tune = Math.round(clamp(v.tune + 12 * Math.log2(M.P / f.P), ...CAP.tune));
        if (nv.dec === v.dec && nv.tune === v.tune) break;
        f = await at(nv); v = nv;
      }
    };
    await mapDT();
    if (fit.includes("tone") && opts.tone !== "off") {
      const cost = (t, d) => d + TONE_COST * Math.abs(t) / 100;
      let best = { t: v.tone, d: distEarly(lane, M, f), f };
      for (const st of [80, 40, 20, 10]) for (const t of [best.t - st, best.t + st]) {
        const tt = clamp(t, ...CAP.tone); if (tt === best.t) continue;
        const fc = await at({ ...v, tone: tt }), dc = distEarly(lane, M, fc);
        if (cost(tt, dc) < cost(best.t, best.d) - .02) best = { t: tt, d: dc, f: fc };
      }
      v = { ...v, tone: best.t }; f = best.f;
      await mapDT();
    }
    if (DRIVE_LANES.includes(lane) && M.H > f.H + 3) {
      const dNow = dist(lane, M, f); let best = null;
      for (const dr of [20, 40].filter(d => d <= DRIVE_MAX)) { const fc = await at({ ...v, drive: dr });
        if (!lowOk(fc)) continue;
        if (Number.isFinite(fc.H) && (!best || Math.abs(fc.H - M.H) < Math.abs(best.f.H - M.H))) best = { dr, f: fc }; }
      if (best && dist(lane, M, best.f) <= dNow + .3) { v = { ...v, drive: best.dr }; f = best.f; await mapDT(); }
    }
    let out = { v, f, d: dist(lane, M, f) };
    if (!(out.d <= d0)) out = { v: { dec: 0, tone: 0, tune: 0, drive: 0 }, f: f0, d: d0, kept: true };
    out.lvl = clamp(Math.round(2 * (f0.at - out.f.at)) / 2, ...LVL);
    return { ...out, d0, f0, dLv: out.f.lv - f0.lv + out.lvl, dAt: out.f.at - f0.at + out.lvl, dLow: f0.low > -200 ? out.f.low - f0.low : undefined };
  }
  function gate(M, P) {
    const kickD = P && P.lanes.kick ? P.lanes.kick.d : NaN;
    const why = !M.kick ? "nokick" : !(kickD <= KICK_GATE) ? "far" : "";
    return { pass: !why, why, kickD, fitD: P ? P.d : NaN, gain: P ? P.d0 - P.d : NaN, exits: Object.keys(M).filter(l => P && P.lanes[l] && P.lanes[l].exit) };
  }
  async function match(V, sr, M, opts = {}) {
    const sets = opts.sets || SETS, have = opts.have || {};
    const lanes = Object.keys(M), wt = l => Math.sqrt(M[l].n);
    const t0 = now(), r0 = RENDERS, rm0 = RENDER_MS;
    const score = async (set, o) => { const L = {}; let s = 0, s0 = 0, ws = 0;
      for (const lane of lanes) { L[lane] = await fitLane(V, sr, set, lane, M[lane], o); s += wt(lane) * L[lane].d; s0 += wt(lane) * L[lane].d0; ws += wt(lane); }
      return { lanes: L, d: s / ws, d0: s0 / ws }; };
    const per = { ...have }, todo = sets.filter(s => !per[s]);
    if (todo.length > 1) {
      for (const set of todo) per[set] = await score(set, { ...opts, tone: "off" });
      for (const set of todo.slice().sort((a, b) => per[a].d - per[b].d).slice(0, opts.keep || 3)) per[set] = { ...(await score(set, opts)), toned: true };
    } else for (const set of todo) per[set] = { ...(await score(set, opts)), toned: true };
    const all = Object.keys(per), rank = all.slice().sort((a, b) => per[a].d - per[b].d), set = opts.pick && per[opts.pick] ? opts.pick : rank[0];
    const { global, lanes: lc } = split(M, per[set]);
    return { set, rank, per, global, lanes: lc, gate: gate(M, per[set]), ms: now() - t0, renders: RENDERS - r0, renderMs: RENDER_MS - rm0 };
  }
  function split(M, P) {
    const lanes = Object.keys(M), eff = Object.fromEntries(lanes.map(l => [l, P.lanes[l].v]));
    const G = { dec: 0, tone: 0, tune: 0, drive: 0 };
    for (const k of ["dec", "tone"]) G[k] = clamp(Math.round(median(lanes.filter(l => LB[l].fit.includes(k)).map(l => eff[l][k])) || 0), -100, 100);
    const lc = {};
    for (const l of lanes) { const v = eff[l], o = { dec: clamp(v.dec - G.dec, -100, 100), tone: clamp(v.tone - G.tone, -100, 100), tune: clamp(v.tune, -12, 12), drive: v.drive || 0 };
      if (P.lanes[l].lvl) o.lvl = P.lanes[l].lvl;
      if (o.dec || o.tone || o.tune || o.drive || o.lvl) lc[l] = o; }
    return { global: G, lanes: lc };
  }
  const HINT_LEAD = .5;
  function hintOf(M, R, playing) {
    const [a, b] = R.rank; if (!a || !b || a === playing) return null;
    const lead = R.per[b].d - R.per[a].d;
    return lead >= HINT_LEAD && gate(M, R.per[a]).pass ? { set: a, lead } : null;
  }

  const velOf = h => 40 + Math.floor(Math.min(1, h.rel) * 87);
  async function renderPattern(V, sr, a, rows, durS, set, global, lanes, space, thr) {
    const { hits, loopLen } = loopHits(a, rows, durS, thr), n = Math.round(loopLen * sr);
    const oc = new OfflineAudioContext(1, n + sr * 3, sr), E = V.engine(oc, { noise: noiseFor(oc), noLat: true });
    E.set = set; E.c = { ...V.CENTRE, ...global }; E.lc = lanes || {}; E.space = space || null; E.apply();
    seeded(() => { for (const h of hits) E.hit(h.lane, h.t, velOf(h), set === "gm" ? V.GM_LANE[h.lane] : undefined); });
    RENDERS++; const t0 = now();
    const y = (await oc.startRendering()).getChannelData(0); RENDER_MS += now() - t0;
    const x = new Float32Array(n); for (let i = 0; i < y.length; i++) x[i % n] += y[i];
    return x;
  }
  const SPACE_AMT = [-36, -30, -24, -18, -12], SPACE_SIZE = [.6, .9, 1.3], SPACE_GAIN = .25, SPACE_RANGE = [-36, -12];
  async function fitSpace(V, sr, M, R, opts = {}) {
    const t0 = now(), r0 = RENDERS, P = R.per[R.set];
    const lanes = Object.keys(M).filter(l => P.lanes[l] && !P.lanes[l].exit), wt = l => Math.sqrt(M[l].n);
    const at = async sp => { let s = 0, ws = 0; const per = {};
      for (const l of lanes) { alive(opts); const f = await measureSynth(V, sr, R.set, l, R.global, R.lanes, M[l].w, M[l].wfp, M[l].fp, sp);
        per[l] = dist(l, M[l], f); s += wt(l) * per[l]; ws += wt(l); }
      return { d: ws ? s / ws : NaN, per }; };
    const r00 = await at(null), d0 = r00.d; let best = { sp: null, d: d0, per: r00.per };
    const tryAll = async list => { for (const sp of list) { const r = await at(sp); if (r.d < best.d) best = { sp, d: r.d, per: r.per }; } };
    await tryAll(SPACE_SIZE.flatMap(size => SPACE_AMT.map(amt => ({ size, amt }))));
    if (best.sp) { const { size, amt } = best.sp; await tryAll([amt - 3, amt + 3].filter(v => v >= SPACE_RANGE[0] && v <= SPACE_RANGE[1]).map(v => ({ size, amt: v }))); }
    const keep = best.sp && best.d <= d0 - SPACE_GAIN;
    return { space: keep ? best.sp : null, d0, d: keep ? best.d : d0, per0: r00.per, per: keep ? best.per : r00.per, tried: { sp: best.sp, d: best.d }, ms: now() - t0, renders: RENDERS - r0 };
  }

  function mono(buf) {
    const x = new Float32Array(buf.length);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) x[i] += d[i] / buf.numberOfChannels; }
    return x;
  }
  return { LANES, LB, FB, SEG, SETS, CAP, DRIVE_MAX, LANE_SPREAD, KICK_GATE, ATTACK_MS, LVL, SPACE_GAIN, SPACE_AMT, SPACE_SIZE, HINT_LEAD,
    loopHits, measureLoop, measureSynth, renderHit, renderPattern, dist, distEarly, Cof, fitLane, match, split, gate, hintOf, fitSpace,
    prep, onsetOf, hitFeatures, combine, noiseFor, mono, median,
    useRender: fn => { RENDER = fn; }, renders: () => RENDERS };
})();
if (typeof module !== "undefined") module.exports = L2MM;
