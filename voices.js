
const L2MV = (() => {
  const LANES = ["kick", "snare", "chat", "ohat", "perc", "clap", "cymbal", "lowperc"];
  const M808 = [205.3, 304.4, 369.6, 522.7, 540, 800];
  const GMV = {
    35: [{ o: "sine", f: [110, 40], sw: .12, d: .55, g: 1 }, { n: "lowpass", f: 900, d: .02, g: .35 }],
    36: [{ o: "sine", f: [150, 48], sw: .08, d: .38, g: 1 }, { n: "highpass", f: 2500, d: .012, g: .25 }],
    37: [{ o: "triangle", f: [1650, 1500], d: .04, g: .45 }, { n: "bandpass", f: 3200, q: 3, d: .03, g: .7 }],
    38: [{ o: "triangle", f: [200, 170], sw: .08, d: .12, g: .55 }, { n: "bandpass", f: 2200, q: .7, d: .22, g: .8 }],
    39: [{ n: "bandpass", f: 1200, q: 2, d: .012, g: .9, at: [0, .011, .022] }, { n: "bandpass", f: 1100, q: 1.5, d: .16, g: .7, at: [.03] }],
    40: [{ o: "square", f: [260, 210], sw: .04, d: .06, g: .25 }, { n: "highpass", f: 2800, d: .14, g: .9 }],
    41: [{ o: "sine", f: [105, 78], sw: .3, d: .45, g: .9 }],
    42: [{ n: "highpass", f: 8000, d: .045, g: .7 }],
    43: [{ o: "sine", f: [135, 100], sw: .25, d: .4, g: .9 }],
    44: [{ n: "bandpass", f: 9000, q: 1.2, d: .07, g: .6 }],
    45: [{ o: "sine", f: [165, 125], sw: .2, d: .35, g: .9 }],
    46: [{ n: "highpass", f: 7000, d: .42, g: .6 }],
    49: [{ n: "highpass", f: 4200, d: 1.4, g: .6 }, { n: "bandpass", f: 6500, q: .8, d: .3, g: .3 }],
    51: [{ n: "bandpass", f: 7000, q: 2, d: .8, g: .35 }, { o: "square", f: [527, 527], d: .9, g: .07, hp: 3000 },
         { o: "square", f: [797, 797], d: .9, g: .07, hp: 3000 }],
    54: [{ n: "highpass", f: 9000, d: .2, g: .5, at: [0, .025] }, { o: "square", f: [5300, 5300], d: .12, g: .04, hp: 4000 }],
    56: [{ o: "square", f: [562, 562], d: .3, g: .25, bp: 700 }, { o: "square", f: [845, 845], d: .3, g: .25, bp: 700 }],
    61: [{ o: "sine", f: [300, 260], sw: .05, d: .14, g: .8 }],
    62: [{ o: "sine", f: [380, 340], sw: .03, d: .07, g: .8 }, { n: "bandpass", f: 1800, q: 2, d: .02, g: .3 }],
    64: [{ o: "sine", f: [210, 190], sw: .08, d: .28, g: .85 }],
    70: [{ n: "highpass", f: 6500, d: .06, g: .55 }],
    75: [{ o: "sine", f: [2500, 2450], d: .06, g: .6 }],
    81: [{ o: "sine", f: [4200, 4200], d: 1.1, g: .18 }, { o: "sine", f: [6200, 6200], d: .8, g: .07 }],
  };
  const GM_LANE = { kick: 36, snare: 38, chat: 42, ohat: 46, perc: 37, clap: 39, cymbal: 49, lowperc: 45 };
  const SETS = {
    synth: { name: "Synth", fix: true, title: "the page's own per-lane voices", v: {
      kick:    [{ o: "sine", f: [150, 45], sw: .35, d: .35, g: 1 }],
      snare:   [{ n: "highpass", f: 1500, d: .18, g: 1 }, { o: "sine", f: [200, 180], sw: .08, d: .18, st: .08, g: 1 }],
      chat:    [{ n: "highpass", f: 7000, d: .05, g: 1 }],
      ohat:    [{ n: "highpass", f: 7000, d: .35, g: 1 }],
      perc:    [{ o: "sine", f: [520, 480], sw: .12, d: .12, g: 1 }],
      clap:    [{ n: "bandpass", f: 1200, d: .2, g: 1 }],
      cymbal:  [{ n: "highpass", f: 4000, d: 1.2, g: 1 }],
      lowperc: [{ o: "sine", f: [180, 110], sw: .3, d: .3, g: 1 }],
    } },
    gm: { name: "GM", fix: true, byNote: true, title: "a synthesized voice per GM note: a GM kit's own notes, else the GM kit's", n: GMV },
    808: { name: "808", title: "808-style: a long sub kick, a tuned snare, six-square metal hats, a rim, the clap's bursts", v: {
      kick:    [{ o: "sine", f: [130, 49], sw: .06, d: .9, g: 1 }, { n: "highpass", f: 3000, d: .006, g: .18 }],
      snare:   [{ o: "sine", f: [238, 180], sw: .03, d: .14, g: .55 }, { o: "sine", f: [476, 330], sw: .02, d: .08, g: .3 }, { n: "highpass", f: 1800, d: .18, g: .5 }],
      chat:    [{ m: M808, d: .05, g: .8, bp: 10000, q2: 1 }],
      ohat:    [{ m: M808, d: .45, g: .42, bp: 10000, q2: 1 }],
      perc:    [{ o: "triangle", f: [1700, 1700], d: .025, g: 1, hp: 600 }, { o: "triangle", f: [480, 480], d: .02, g: .8 }, { n: "bandpass", f: 2500, q: 2, d: .01, g: .6 }],
      clap:    [{ n: "bandpass", f: 1000, q: 1.2, d: .01, g: .85, at: [0, .010, .020, .031] }, { n: "bandpass", f: 1000, q: 1.2, d: .25, g: .6, at: [.04] }],
      cymbal:  [{ m: M808, d: 1.6, g: .35, bp: 8000, q2: .8 }, { n: "highpass", f: 6000, d: 1.0, g: .15 }],
      lowperc: [{ o: "sine", f: [110, 92], sw: .2, d: .5, g: .9 }, { n: "lowpass", f: 1200, d: .02, g: .1 }],
    } },
    909: { name: "909", title: "909-style: a punchy kick with a click, a bright noisy snare, noise hats, a metallic ride", v: {
      kick:    [{ o: "sine", f: [300, 52], sw: .04, d: .42, g: 1 }, { o: "triangle", f: [180, 52], sw: .03, d: .06, g: .35 }, { n: "bandpass", f: 4000, q: .8, d: .008, g: .45 }],
      snare:   [{ o: "triangle", f: [330, 185], sw: .02, d: .09, g: .45 }, { o: "triangle", f: [180, 160], sw: .03, d: .12, g: .4 }, { n: "highpass", f: 2500, d: .22, g: .75 }],
      chat:    [{ n: "highpass", f: 9000, d: .04, g: 1 }, { m: M808.map(f => f * 1.6), d: .03, g: .12, hp: 7000 }],
      ohat:    [{ n: "highpass", f: 8000, d: .32, g: .55 }, { m: M808.map(f => f * 1.6), d: .3, g: .12, hp: 7000 }],
      perc:    [{ o: "square", f: [880, 880], d: .02, g: .7, bp: 1700 }, { n: "bandpass", f: 3000, q: 3, d: .015, g: .8 }],
      clap:    [{ n: "bandpass", f: 1300, q: 1.5, d: .009, g: .85, at: [0, .008, .016, .024] }, { n: "bandpass", f: 1300, q: 1.5, d: .18, g: .6, at: [.032] }],
      cymbal:  [{ m: M808.map(f => f * 2.1), d: 1.2, g: .25, bp: 6000, q2: 1.5 }, { n: "bandpass", f: 7500, q: 1.5, d: 1.0, g: .25 }],
      lowperc: [{ o: "sine", f: [150, 105], sw: .15, d: .32, g: .9 }, { n: "lowpass", f: 800, d: .03, g: .15 }],
    } },
    fm: { name: "FM", title: "FM / electro: an FM kick and toms, ring-y metal hats, a zap for Perc", v: {
      kick:    [{ o: "sine", f: [150, 45], sw: .05, d: .38, g: 1, fm: { r: 1.5, i: 300, d: .03 } }],
      snare:   [{ o: "sine", f: [220, 200], d: .12, g: .5, fm: { r: 2.7, i: 600, d: .08 } }, { n: "highpass", f: 3000, d: .1, g: .45 }],
      chat:    [{ o: "square", f: [3200, 3200], d: .04, g: .8, fm: { r: 1.41, i: 4000, d: .04 }, hp: 6000 }],
      ohat:    [{ o: "square", f: [3200, 3200], d: .3, g: .6, fm: { r: 1.41, i: 4000, d: .3 }, hp: 6000 }],
      perc:    [{ o: "sine", f: [1200, 900], sw: .04, d: .08, g: .5, fm: { r: 3.5, i: 900, d: .05 } }],
      clap:    [{ n: "bandpass", f: 1600, q: 1.4, d: .01, g: .8, at: [0, .009, .018] }, { n: "bandpass", f: 1600, q: 1.4, d: .15, g: .55, at: [.027] }],
      cymbal:  [{ o: "square", f: [1047, 1047], d: 1.0, g: .45, fm: { r: 1.48, i: 3000, d: 1.0 }, hp: 4000 }],
      lowperc: [{ o: "sine", f: [220, 90], sw: .12, d: .3, g: .9, fm: { r: .5, i: 120, d: .1 } }],
    } },
    lofi: { name: "Lo-fi", title: "lo-fi / tape: dull, short, saturated, a little wobble and 6-bit grit", bus: { lp: 3800, crush: 6, sat: .5, wob: .025 }, v: {
      kick:    [{ o: "sine", f: [95, 50], sw: .09, d: .35, g: .55 }, { o: "triangle", f: [190, 60], sw: .02, d: .03, g: .25 }],
      snare:   [{ o: "triangle", f: [210, 190], d: .08, g: .5 }, { n: "bandpass", f: 1500, q: .6, d: .16, g: .8 }],
      chat:    [{ n: "bandpass", f: 6000, q: .9, d: .035, g: .9 }],
      ohat:    [{ n: "bandpass", f: 6000, q: .9, d: .25, g: .7 }],
      perc:    [{ o: "triangle", f: [420, 380], d: .06, g: .22 }],
      clap:    [{ n: "bandpass", f: 900, q: 1, d: .012, g: .5, at: [0, .012, .024] }, { n: "bandpass", f: 900, q: 1, d: .14, g: .38, at: [.036] }],
      cymbal:  [{ n: "bandpass", f: 5000, q: .7, d: .7, g: .35 }],
      lowperc: [{ o: "sine", f: [140, 110], sw: .1, d: .25, g: .6 }],
    } },
    minimal: { name: "Minimal", title: "minimal / micro: a tight sine kick, snaps, ticks, blips, a bell ride", v: {
      kick:    [{ o: "sine", f: [90, 52], sw: .03, d: .22, g: 1.4 }, { o: "sine", f: [2000, 2000], d: .003, g: .4 }],
      snare:   [{ n: "bandpass", f: 3500, q: 1.5, d: .05, g: 1.4 }, { o: "triangle", f: [400, 380], d: .03, g: .6 }],
      chat:    [{ n: "highpass", f: 10000, d: .018, g: .9 }],
      ohat:    [{ n: "highpass", f: 9000, d: .12, g: .7 }],
      perc:    [{ o: "sine", f: [1300, 1250], d: .03, g: .9 }],
      clap:    [{ n: "bandpass", f: 1800, q: 2, d: .008, g: 1.4, at: [0, .007, .014] }, { n: "bandpass", f: 1800, q: 2, d: .07, g: .9, at: [.021] }],
      cymbal:  [{ o: "sine", f: [3400, 3400], d: .5, g: .2 }, { o: "sine", f: [5100, 5100], d: .4, g: .12 }, { n: "highpass", f: 9000, d: .3, g: .2 }],
      lowperc: [{ o: "sine", f: [200, 180], d: .1, g: 1.2 }],
    } },
  };
  const ORDER = ["synth", "gm", "808", "909", "fm", "lofi", "minimal", "clicks"];
  const CLICK = { kick: 220, snare: 440, chat: 1760, ohat: 1320, perc: 660, clap: 520, cymbal: 2400, lowperc: 330 };
  const label = id => id === "clicks" ? "Clicks" : SETS[id].name;
  const title = id => id === "clicks" ? "one blip per lane; Shape doesn't act on it" : SETS[id].title;
  const CTL = {
    dec:   { name: "Decay", min: -100, max: 100, page: 10, say: "shorter ↔ longer tails", fmt: v => Math.round(100 * 4 ** (v / 100)) + " %" },
    tone:  { name: "Tone",  min: -100, max: 100, page: 10, say: "darker ↔ brighter",      fmt: v => v === 0 ? "0" : (v > 0 ? "+" : "−") + Math.abs(v) },
    tune:  { name: "Tune",  min: -12,  max: 12,  page: 12, say: "semitones, drums only",  fmt: v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + " st" },
    drive: { name: "Drive", min: 0,    max: 100, page: 10, say: "clean ↔ saturated",      fmt: v => v + " %" },
  };
  const CENTRE = { dec: 0, tone: 0, tune: 0, drive: 0 };
  const CHOKE = { ohat: ["chat", "ohat"] };
  const clampCtl = (k, v) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.max(CTL[k].min, Math.min(CTL[k].max, v)) : CENTRE[k]; };
  const readSound = s => ORDER.includes(s) ? s : "synth";
  function readCtl(text) {
    let j = null; try { j = JSON.parse(text); } catch (e) { j = null; }
    const out = {};
    if (!j || typeof j !== "object" || Array.isArray(j)) return out;
    for (const id of Object.keys(SETS)) {
      const c = j[id]; if (!c || typeof c !== "object") continue;
      const v = {}; for (const k of Object.keys(CENTRE)) v[k] = k in c ? clampCtl(k, c[k]) : CENTRE[k];
      if (!isCentre(v)) out[id] = v;
    }
    return out;
  }
  const isCentre = c => Object.keys(CENTRE).every(k => (c[k] || 0) === CENTRE[k]) && !c.lvl;
  const clampLvl = v => { v = Math.round(2 * Number(v)) / 2; return Number.isFinite(v) ? Math.max(-12, Math.min(12, v)) : 0; };
  const ctlOf = (all, id) => ({ ...CENTRE, ...((all && all[id]) || {}) });
  function readLanes(text) {
    let j = null; try { j = JSON.parse(text); } catch (e) { j = null; }
    const out = {};
    if (!j || typeof j !== "object" || Array.isArray(j)) return out;
    for (const id of Object.keys(SETS)) {
      const s = j[id]; if (!s || typeof s !== "object" || Array.isArray(s)) continue;
      for (const lane of LANES) {
        const c = s[lane]; if (!c || typeof c !== "object" || Array.isArray(c)) continue;
        const v = {}; for (const k of Object.keys(CENTRE)) v[k] = k in c ? clampCtl(k, c[k]) : CENTRE[k];
        if ("lvl" in c && clampLvl(c.lvl)) v.lvl = clampLvl(c.lvl);
        if (!isCentre(v)) (out[id] = out[id] || {})[lane] = v;
      }
    }
    return out;
  }
  const laneOf = (all, id, lane) => ({ ...CENTRE, ...((all && all[id] && all[id][lane]) || {}) });
  const effOf = (c, l) => ({ dec: c.dec + l.dec, tone: c.tone + l.tone, tune: c.tune + l.tune, drive: [l.drive, c.drive], ...(l.lvl ? { lvl: l.lvl } : {}) });
  const SPACE = { min: -36, max: -6, sizes: [.6, .9, 1.3], size: .9 };
  const clampSize = v => { v = Number(v); return Number.isFinite(v) && v > 0 ? SPACE.sizes.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a) : SPACE.size; };
  function readSpace(text) {
    let j = null; try { j = JSON.parse(text); } catch (e) { j = null; }
    const out = {};
    if (!j || typeof j !== "object" || Array.isArray(j)) return out;
    for (const id of Object.keys(SETS)) {
      const c = j[id]; if (!c || typeof c !== "object" || Array.isArray(c) || c.amt == null || c.amt === "") continue;
      const a = Math.round(Number(c.amt)); if (!Number.isFinite(a)) continue;
      out[id] = { amt: Math.max(SPACE.min, Math.min(SPACE.max, a)), size: clampSize(c.size) };
    }
    return out;
  }
  const IRS = {};
  function roomIR(ctx, size) {
    const sr = ctx.sampleRate, key = sr + ":" + size; if (IRS[key]) return IRS[key];
    const pre = Math.round(.01 * sr), n = pre + Math.round(Math.min(3, size * 1.1) * sr), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    let s = 987654321, y = 0, e = 0;
    for (let i = pre; i < n; i++) { const t = (i - pre) / sr; s = (s * 1103515245 + 12345) >>> 0; const x = (s / 2 ** 32) * 2 - 1;
      const a = .85 - .6 * Math.min(1, t / size); y += a * (x - y);
      d[i] = y * 10 ** (-3 * t / size) * Math.min(1, t / .003); e += d[i] * d[i]; }
    const g = 1 / Math.sqrt(e || 1); for (let i = 0; i < n; i++) d[i] *= g;
    return (IRS[key] = b);
  }
  const partsOf = (id, lane, note) => { const s = SETS[id]; return s.byNote ? s.n[note] || s.n[note == null ? GM_LANE[lane] : 38] : s.v[lane]; };
  function tailOf(id, lane, c, note, l) {
    const dec = 4 ** (((c || CENTRE).dec + ((l || CENTRE).dec || 0)) / 100);
    let end = 0;
    for (const p of partsOf(id, lane, note)) for (const dt of p.at || [0]) end = Math.max(end, dt + (p.st != null ? p.st : p.d * dec));
    return end;
  }

  function engine(ctx, opts = {}) {
    const E = { ctx, set: "synth", c: { ...CENTRE }, vol: 1, choke: true, lat: 0, last: {}, busFor: {} };
    const sr = ctx.sampleRate;
    E.noise = opts.noise || (() => { const b = ctx.createBuffer(1, sr * 2, sr), d = b.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1; return b; })();
    E.shelf = ctx.createBiquadFilter(); E.shelf.type = "highshelf"; E.shelf.frequency.value = 3500;
    E.shaper = ctx.createWaveShaper();
    E.makeup = ctx.createGain();
    E.lim = ctx.createDynamicsCompressor();
    const limSet = l => { l.threshold.value = -1; l.knee.value = 0; l.ratio.value = 20; l.attack.value = .002; l.release.value = .08; };
    limSet(E.lim);
    E.trim = ctx.createGain(); E.trim.gain.value = (10 ** (-(1 - 1 / 20) / 20)) ** .6;
    E.out = ctx.createGain();
    E.clip = ctx.createWaveShaper();
    { const n = 4097, cv = new Float32Array(n), c = 10 ** (-.5 / 20); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; cv[i] = Math.max(-c, Math.min(c, x)); } E.clip.curve = cv; }
    E.shelf.connect(E.shaper); E.shaper.connect(E.makeup); E.makeup.connect(E.lim); E.lim.connect(E.trim); E.trim.connect(E.out); E.out.connect(E.clip);
    E.clip.connect(opts.dest || ctx.destination);
    if (!opts.noLat && typeof OfflineAudioContext !== "undefined") {
      const oc = new OfflineAudioContext(1, Math.round(sr * .05), sr), b = oc.createBuffer(1, 1, sr);
      b.getChannelData(0)[0] = .1;
      const s = oc.createBufferSource(), l = oc.createDynamicsCompressor(); limSet(l); s.buffer = b; s.connect(l); l.connect(oc.destination); s.start(0);
      E.latReady = oc.startRendering().then(r => { const d = r.getChannelData(0); let k = 0; for (let i = 1; i < d.length; i++) if (Math.abs(d[i]) > Math.abs(d[k])) k = i; E.lat = k / sr; return E.lat; }).catch(() => 0);
    }
    const drive = (ws, mk, d) => {
      if (d <= 0) { ws.curve = null; ws.oversample = "none"; mk.gain.value = 1; return; }
      const k = 1 + 9 * d / 100, n = 2048, cv = new Float32Array(n), t = Math.tanh(k);
      for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; cv[i] = Math.tanh(k * x) / t; }
      ws.curve = cv; ws.oversample = "2x"; mk.gain.value = (t / k) ** .6;
    };
    E.lc = {};
    E.pre = ctx.createGain(); E.preTo = null;
    E.strip = {};
    for (const lane of LANES) {
      const S = { in: ctx.createGain(), sh: ctx.createBiquadFilter(), ws: ctx.createWaveShaper(), mk: ctx.createGain(), d: -1 };
      S.sh.type = "highshelf"; S.sh.frequency.value = 3500; S.sh.gain.value = 0;
      S.in.connect(S.sh); S.sh.connect(S.ws); S.ws.connect(S.mk); S.mk.connect(E.pre);
      E.strip[lane] = S;
    }
    E.route = () => { const to = E.bus(E.set); if (to !== E.preTo) { if (E.preTo) E.pre.disconnect(); E.pre.connect(to); E.preTo = to; } };
    E.space = null; E.spOn = false; E.convs = {}; E.spTo = null;
    const space = () => {
      const sp = E.space, on = !!(sp && sp.amt > -60 && sp.size > 0 && SETS[E.set]);
      if (!on) { if (E.spOn) { E.makeup.disconnect(E.spSend); E.spOn = false; } return; }
      if (!E.spSend) E.spSend = ctx.createGain();
      let cv = E.convs[sp.size];
      if (!cv) { cv = E.convs[sp.size] = ctx.createConvolver(); cv.normalize = false; cv.buffer = roomIR(ctx, sp.size); cv.connect(E.lim); }
      if (E.spTo !== cv) { if (E.spTo) E.spSend.disconnect(E.spTo); E.spSend.connect(cv); E.spTo = cv; }
      E.spSend.gain.value = 10 ** (sp.amt / 20);
      if (!E.spOn) { E.makeup.connect(E.spSend); E.spOn = true; }
    };
    E.apply = () => {
      const c = E.c;
      E.shelf.gain.value = 6 * c.tone / 100;
      drive(E.shaper, E.makeup, c.drive);
      E.route();
      for (const lane of LANES) {
        const S = E.strip[lane], l = { ...CENTRE, ...(E.lc[lane] || {}) };
        S.sh.gain.value = 6 * l.tone / 100;
        if (S.d !== l.drive) { S.d = l.drive; drive(S.ws, S.mk, l.drive); }
      }
      space();
      E.out.gain.value = E.vol;
    };
    E.setVol = v => { E.vol = v; E.out.gain.value = v; };
    E.bus = id => {
      const s = SETS[id]; if (!s || !s.bus) return E.shelf;
      if (E.busFor[id]) return E.busFor[id];
      const b = s.bus, lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = b.lp; lp.Q.value = .5;
      const sh = ctx.createWaveShaper(), n = 4096, cv = new Float32Array(n), L = 2 ** (b.crush - 1), ks = 1 + 4 * b.sat, ts = Math.tanh(ks);
      for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; cv[i] = Math.round(Math.tanh(ks * x) / ts * L) / L; }
      sh.curve = cv; lp.connect(sh); sh.connect(E.shelf);
      return (E.busFor[id] = lp);
    };
    E.hit = (lane, t, vel = 100, note) => {
      t = Math.max(t - E.lat, ctx.currentTime);
      const lv = (E.lc[lane] || {}).lvl, v = lv ? (vel / 127) ** 2 * 10 ** (lv / 20) : (vel / 127) ** 2, id = E.set;
      if (id === "clicks" || !SETS[id]) {
        const g = ctx.createGain(), o = ctx.createOscillator(); g.connect(E.makeup); o.frequency.value = CLICK[lane] || 440; o.connect(g);
        g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .03); o.start(t); o.stop(t + .08); return;
      }
      const s = SETS[id], c = effOf(E.c, { ...CENTRE, ...(E.lc[lane] || {}) }), dec = 4 ** (c.dec / 100), toneM = 2 ** (c.tone / 100), fmax = Math.min(18000, sr / 2 - 100);
      let tuneR = 2 ** (c.tune / 12); if (s.bus && s.bus.wob) tuneR *= 1 + (Math.random() - .5) * s.bus.wob;
      E.route();
      const hg = ctx.createGain(); hg.connect(E.strip[lane] ? E.strip[lane].in : E.bus(id));
      if (E.choke) for (const [from, prev] of Object.entries(E.last)) {
        const by = CHOKE[from] || [from];
        if (by.includes(lane) && prev.end > t && prev.t < t) {
          prev.g.gain.setValueAtTime(1, t); prev.g.gain.linearRampToValueAtTime(0, t + .005);
          for (const [n, at] of prev.src) if (at > t + .006) try { n.stop(t + .006); } catch (e) { }
          prev.end = t + .006;
        }
      }
      let end = t;
      const src = [], fq = f => Math.min(fmax, Math.max(30, f * toneM));
      for (const p of partsOf(id, lane, note)) for (const dt of p.at || [0]) {
        const t0 = t + dt, d = p.d * dec, g = ctx.createGain();
        g.gain.setValueAtTime(v * p.g, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + d); g.connect(hg);
        let out = g;
        for (const [key, type] of [["bp", "bandpass"], ["hp", "highpass"], ["lp", "lowpass"]]) if (p[key]) {
          const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = fq(p[key]); if (p.q2) f.Q.value = p.q2; f.connect(out); out = f;
        }
        const stopAt = t0 + (p.st != null ? p.st : d) + .05; end = Math.max(end, stopAt);
        const osc = (type, f0, f1, sw) => {
          const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0 * tuneR, t0);
          if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1 * tuneR, t0 + (sw || d));
          o.connect(out); o.start(t0); o.stop(stopAt); src.push([o, stopAt]); return o;
        };
        if (p.m) for (const f of p.m) osc("square", f, f);
        else if (p.o) {
          const o = osc(p.o, p.f[0], p.f[1], p.sw);
          if (p.fm) {
            const m = ctx.createOscillator(), mg = ctx.createGain(); m.frequency.value = p.f[0] * tuneR * p.fm.r;
            mg.gain.setValueAtTime(p.fm.i * tuneR, t0); mg.gain.exponentialRampToValueAtTime(1, t0 + p.fm.d * dec);
            m.connect(mg); mg.connect(o.frequency); m.start(t0); m.stop(stopAt); src.push([m, stopAt]);
          }
        } else {
          const n = ctx.createBufferSource(); n.buffer = E.noise; n.loop = true;
          const f = ctx.createBiquadFilter(); f.type = p.n; f.frequency.value = fq(p.f); if (p.q) f.Q.value = p.q;
          n.connect(f); f.connect(out); n.start(t0, s.fix ? 0 : Math.random() * 1.5); n.stop(stopAt); src.push([n, stopAt]);
        }
      }
      E.last[lane] = { g: hg, t, end, src };
    };
    E.apply();
    return E;
  }
  return { LANES, GMV, GM_LANE, SETS, ORDER, CLICK, CTL, CENTRE, CHOKE, SPACE, label, title, clampCtl, clampLvl, readSound, readCtl, readLanes, readSpace, laneOf, effOf, isCentre, ctlOf, partsOf, tailOf, roomIR, engine };
})();
