
export const LANES = ["kick", "snare", "chat", "ohat", "perc", "clap", "cymbal", "lowperc"];
export const MAX_SECONDS = 30;

export async function createEngine(factory, opts = {}) {
  const M = await factory(opts);
  const str = p => M.UTF8ToString(p);
  const withStr = (s, fn) => { const p = M.stringToNewUTF8(s); try { return fn(p); } finally { M._free(p); } };
  const json = p => { const j = JSON.parse(str(p)); if (j && j.error) throw new Error(j.error); return j; };

  function decode(bytes, name) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const p = M._malloc(b.length || 1);
    try {
      M.HEAPU8.set(b, p);
      return withStr(name, np => json(M._l2m_decode(p, b.length, np)));
    } finally { M._free(p); }
  }
  const pinText = pins => Object.entries(pins || {}).map(([k, v]) => `${k}=${v}`).join("\n");
  const analyseDecoded = (name, pins) => withStr(name, np => withStr(pinText(pins), pp => str(M._l2m_analyse(np, pp))));

  function midBytes(single, repeat = 1) {
    const n = M._l2m_smf(single ? 1 : 0, repeat);
    if (!n) throw new Error("smf failed");
    const p = M._l2m_out();
    return M.HEAPU8.slice(p, p + n);
  }

  return {
    kits: () => json(M._l2m_kits()),
    analyse(bytes, name, pins, maxSeconds = MAX_SECONDS) {
      const info = decode(bytes, name);
      if (info.seconds > maxSeconds) return { info, text: null };
      const text = analyseDecoded(name, pins);
      if (text.startsWith('{"error"')) throw new Error(JSON.parse(text).error);
      return { info, text };
    },
    batchItem(bytes, name, pins, spec, layout) {
      const r = this.analyse(bytes, name, pins);
      if (r.text === null) return { ...r, pattern: null, mid: null };
      const pattern = withStr(spec, sp => json(M._l2m_pattern(sp)));
      return { ...r, pattern, mid: midBytes(layout === "single") };
    },
    mid(args, repeat = 1) { return this.midNotes(args, repeat).mid; },
    midNotes({ levels, timing, steps, bpm, swing, swing_found, kit, feel, dyn, layout }, repeat = 1) {
      const n = LANES.length * steps;
      const lp = M._malloc(4 * n), tp = M._malloc(8 * n);
      try {
        LANES.forEach((s, l) => {
          for (let k = 0; k < steps; k++) {
            M.HEAP32[(lp >> 2) + l * steps + k] = (levels[s] && levels[s][k]) | 0;
            M.HEAPF64[(tp >> 3) + l * steps + k] = +((timing && timing[s] && timing[s][k]) || 0);
          }
        });
        M._l2m_levels_notes(lp, tp, steps, bpm, swing, swing_found ?? swing, kit, feel, dyn);
      } finally { M._free(lp); M._free(tp); }
      const notes = JSON.parse(str(M._l2m_notes_json()));
      return { mid: midBytes(layout === "single", repeat), notes };
    },
    excerpt(pcm, sr) {
      const x = pcm instanceof Float32Array ? pcm : Float32Array.from(pcm);
      const p = M._malloc(4 * x.length || 4);
      try {
        M.HEAPF32.set(x, p >> 2);
        return json(M._l2m_excerpt(p, x.length, sr));
      } finally { M._free(p); }
    },
    excerptLocked(pcm, sr, { bpm, bars, start, rotate }) {
      const x = pcm instanceof Float32Array ? pcm : Float32Array.from(pcm);
      const p = M._malloc(4 * x.length || 4);
      try {
        M.HEAPF32.set(x, p >> 2);
        return json(M._l2m_excerpt_locked(p, x.length, sr, bpm, bars, start, rotate));
      } finally { M._free(p); }
    },
    notesMid({ notes, steps, usq, layout }, repeat = 1) {
      const n = notes.length / 5, p = M._malloc(4 * notes.length || 4);
      try {
        notes.forEach((v, k) => { M.HEAP32[(p >> 2) + k] = v | 0; });
        const size = M._l2m_notes_smf(p, n, steps, usq, layout === "single" ? 1 : 0, repeat);
        if (!size) throw new Error("smf failed");
        const q = M._l2m_out();
        return M.HEAPU8.slice(q, q + size);
      } finally { M._free(p); }
    },
  };
}
