// Reads MP3: where each frame begins and how long it lasts. Nothing is decoded here. A listener's browser does that.
const BR = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] }, RATE = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
export const PIECE = 3; // seconds in a piece of sound
const LEAD = 4; // frames before a piece that go along with it, because a frame can lean on the ones before it
// The frame that begins at `i`, or null.
export function frame(b, i) {
  if (i + 4 > b.length || b[i] !== 255 || (b[i + 1] & 0xe0) !== 0xe0) return null; const ver = b[i + 1] >> 3 & 3, layer = b[i + 1] >> 1 & 3, br = b[i + 2] >> 4, sr = b[i + 2] >> 2 & 3; if (ver === 1 || layer !== 1 || br === 0 || br === 15 || sr === 3) return null;
  const rate = RATE[ver][sr], one = ver === 3, kbps = BR[one ? 1 : 2][br]; return { size: Math.floor((one ? 144000 : 72000) * kbps / rate) + (b[i + 2] >> 1 & 1), rate, count: one ? 1152 : 576, mono: b[i + 3] >> 6 === 3, ver };
}
const next = (b, i) => { for (; i + 4 <= b.length; i++) { const f = frame(b, i); if (!f) continue; if (i + f.size + 4 > b.length) return { i, f, last: true }; const g = frame(b, i + f.size); if (g && g.rate === f.rate && g.ver === f.ver) return { i, f }; } return null; };
const tagged = b => b.length > 10 && b.toString('latin1', 0, 3) === 'ID3' ? 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | b[9] & 127) : 0;
// Title and artist, if the file says so.
export function names(b) {
  const end = Math.min(tagged(b), b.length), o = {}; if (!end) return o; const v = b[3], text = d => { const e = d[0], x = d.subarray(1); let s; if (e === 1 || e === 2) { const be = e === 2 || x[0] === 254; const y = Buffer.from(x.subarray(e === 1 ? 2 : 0, e === 1 ? 2 + (x.length - 2 & ~1) : x.length & ~1)); s = (be ? y.swap16() : y).toString('utf16le'); } else s = x.toString(e === 3 ? 'utf8' : 'latin1'); return s.split('\0')[0].trim().slice(0, 100); };
  if (v < 3) return o; for (let i = 10; i + 10 < end;) { const id = b.toString('latin1', i, i + 4), n = v === 4 ? (b[i + 4] & 127) << 21 | (b[i + 5] & 127) << 14 | (b[i + 6] & 127) << 7 | b[i + 7] & 127 : b.readUInt32BE(i + 4); if (!/^[A-Z0-9]{4}$/.test(id) || n < 1 || i + 10 + n > end) break; if (id === 'TIT2') o.title = text(b.subarray(i + 10, i + 10 + n)); if (id === 'TPE1') o.artist = text(b.subarray(i + 10, i + 10 + n)); i += 10 + n; } return o;
}
// A whole file: how long it is, and where each piece lies. { secs, rate, kbps, pieces: [[from, end, lead ms, at ms, ms]] }, or null if it is not MP3.
export function scan(b) {
  let i = tagged(b), n = 0, lost = 0, rate = 0, count = 0; const at = []; for (;;) { const x = next(b, i); if (!x) { lost += b.length - i; break; } lost += x.i - i; if (!rate) { rate = x.f.rate; count = x.f.count; } if (x.f.rate !== rate || x.i + x.f.size > b.length) { i = x.i + 1; lost++; if (x.last) break; continue; } if (!n++) { const s = b.toString('latin1', x.i, x.i + Math.min(x.f.size, 200)); if (/Xing|Info|VBRI/.test(s)) { i = x.i + x.f.size; continue; } } at.push(x.i); i = x.i + x.f.size; if (x.last && !frame(b, i)) { lost += b.length - i; break; } }
  if (at.length < 40 || lost > b.length * .1 + 200000) return null; const ms = count / rate * 1000, per = Math.max(1, Math.round(PIECE * 1000 / ms)), end = k => k < at.length ? at[k] : Math.min(b.length, at.at(-1) + frame(b, at.at(-1)).size), pieces = []; for (let k = 0; k < at.length; k += per) { const p = Math.max(0, k - LEAD), e = Math.min(at.length, k + per); pieces.push([at[p], end(e), +((k - p) * ms).toFixed(4), +(k * ms).toFixed(4), +((e - k) * ms).toFixed(4)]); }
  return { secs: at.length * ms / 1000, rate, kbps: Math.round(b.length * 8 / (at.length * ms)), pieces };
}
// Cuts a stream that never ends into pieces, as it comes in.
export class Cutter {
  constructor(give) { Object.assign(this, { give, b: Buffer.alloc(0), lead: [], now: [], ms: 0, lost: 0, rate: 0 }); }
  push(d) {
    this.b = this.b.length ? Buffer.concat([this.b, d]) : d; for (;;) { const x = next(this.b, 0); if (!x) { const keep = Math.min(3, this.b.length); this.lost += this.b.length - keep; this.b = this.b.subarray(this.b.length - keep); return; } if (x.last) { this.lost += x.i; this.b = this.b.subarray(x.i); return; } this.lost = x.i ? this.lost + x.i : 0; if (x.f.rate !== this.rate) { this.rate = x.f.rate; this.lead = []; this.now = []; this.ms = 0; }
      const one = x.f.count / x.f.rate * 1000; this.now.push(Buffer.from(this.b.subarray(x.i, x.i + x.f.size))); this.ms += one; this.b = this.b.subarray(x.i + x.f.size); if (this.ms >= PIECE * 1000 - one / 2) { this.give({ data: Buffer.concat([...this.lead, ...this.now]), lead: this.lead.length * one, ms: this.ms, rate: this.rate }); this.lead = this.now.slice(-LEAD); this.now = []; this.ms = 0; } }
  }
}
