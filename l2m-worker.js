import createL2M from "./l2m_web.js";
import { createEngine } from "./l2m-engine.js";

const ready = createEngine(createL2M);

self.onmessage = async ev => {
  const { id, op, args } = ev.data;
  try {
    const e = await ready;
    const value = e[op](...args);
    const transfer = value && value.mid instanceof Uint8Array ? [value.mid.buffer] : value instanceof Uint8Array ? [value.buffer] : [];
    self.postMessage({ id, ok: true, value }, transfer);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
};
