// Last-Line Deduper: keep the last copy of every distinct line, in order.
// One forward byte pass packs short lines exactly (<=8 bytes in two int32
// words plus length) and hashes longer lines with two independent 32-bit
// hashes. One backward pass probes an open-addressing table and compacts
// kept lines in place, so output order is last-occurrence order.
const fs = process.getBuiltinModule("node:fs");
const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = fs.readdirSync(inDir)[0];
const buf = fs.readFileSync(inDir + "/" + name);
const n = buf.length;

let cap = n >> 3;
if (cap < 1024) cap = 1024;
if (cap > 1048576) cap = 1048576;
let starts = new Int32Array(cap);
let kA = new Int32Array(cap);
let kB = new Int32Array(cap);
let kC = new Int32Array(cap);
let lines = 0;
let start = 0;
let pA = 0;
let pB = 0;
let len = 0;
let h1 = 0;
let h2 = 0;

for (let i = 0; i < n; i++) {
  const b = buf[i];
  if (b === 10) {
    if (lines === cap) {
      cap *= 2;
      const s2 = new Int32Array(cap); s2.set(starts); starts = s2;
      const a2 = new Int32Array(cap); a2.set(kA); kA = a2;
      const b2 = new Int32Array(cap); b2.set(kB); kB = b2;
      const c2 = new Int32Array(cap); c2.set(kC); kC = c2;
    }
    starts[lines] = start;
    if (len <= 8) {
      kA[lines] = pA;
      kB[lines] = pB;
      kC[lines] = len;
    } else {
      kA[lines] = h1;
      kB[lines] = h2 ^ len;
      kC[lines] = -1;
    }
    lines++;
    start = i + 1;
    pA = 0;
    pB = 0;
    len = 0;
  } else if (len < 8) {
    if (len < 4) pA = (pA << 8) | b;
    else pB = (pB << 8) | b;
    len++;
  } else if (len === 8) {
    h1 = 0x811c9dc5 | 0;
    h2 = 5381;
    for (let j = start; j < i; j++) {
      const c = buf[j];
      h1 = Math.imul(h1 ^ c, 0x01000193);
      h2 = Math.imul(h2, 33) ^ c;
    }
    h1 = Math.imul(h1 ^ b, 0x01000193);
    h2 = Math.imul(h2, 33) ^ b;
    len++;
  } else {
    h1 = Math.imul(h1 ^ b, 0x01000193);
    h2 = Math.imul(h2, 33) ^ b;
    len++;
  }
}

let size = 1024;
while (size < lines) size <<= 1;
let mask = size - 1;
let table = new Int32Array(size * 3);
let used = new Uint8Array(size);
let usedCount = 0;
let w = n;

for (let li = lines - 1; li >= 0; li--) {
  const a = kA[li];
  const b = kB[li];
  const c = kC[li];
  let idx = Math.imul(a ^ b ^ c, 2654435761) & mask;
  let dup = false;
  for (;;) {
    const at = idx * 3;
    if (!used[idx]) {
      used[idx] = 1;
      table[at] = a;
      table[at + 1] = b;
      table[at + 2] = c;
      usedCount++;
      break;
    }
    if (table[at] === a && table[at + 1] === b && table[at + 2] === c) {
      dup = true;
      break;
    }
    idx = (idx + 1) & mask;
  }
  if (!dup) {
    const s = starts[li];
    const e = li + 1 < lines ? starts[li + 1] : n;
    const L = e - s;
    w -= L;
    if (w !== s) {
      if (L > 256) buf.copy(buf, w, s, e);
      else for (let j = e - 1, k = w + L - 1; j >= s; j--, k--) buf[k] = buf[j];
    }
    if (usedCount * 2 > size) {
      const old = table;
      const oldUsed = used;
      size <<= 1;
      mask = size - 1;
      table = new Int32Array(size * 3);
      used = new Uint8Array(size);
      for (let j = 0; j < oldUsed.length; j++) {
        if (!oldUsed[j]) continue;
        const a2 = old[j * 3];
        const b2 = old[j * 3 + 1];
        const c2 = old[j * 3 + 2];
        let at = Math.imul(a2 ^ b2 ^ c2, 2654435761) & mask;
        while (used[at]) at = (at + 1) & mask;
        used[at] = 1;
        table[at * 3] = a2;
        table[at * 3 + 1] = b2;
        table[at * 3 + 2] = c2;
      }
    }
  }
}

fs.writeFileSync(outDir + "/" + name.slice(0, -3) + ".out", buf.subarray(w));
process.exit(0);
