// Game Boy 汉化补丁：MD5、CRC-32、BPS、ROM 识别、zip（仅存储）
// 纯前端，也可在 node 里 require
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Patcher = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- MD5 (RFC 1321) ----------
  const K = new Int32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];

  function md5(bytes) {
    const n = bytes.length;
    const total = ((n + 8) >>> 6 << 6) + 64;
    const buf = new Uint8Array(total);
    buf.set(bytes);
    buf[n] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(total - 8, (n << 3) >>> 0, true);
    dv.setUint32(total - 4, Math.floor(n / 0x20000000), true);
    let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
    const M = new Int32Array(16);
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) M[i] = dv.getInt32(off + i * 4, true);
      let a = a0, b = b0, c = c0, d = d0;
      for (let i = 0; i < 64; i++) {
        let f, g;
        if (i < 16) { f = (b & c) | (~b & d); g = i; }
        else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) & 15; }
        else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) & 15; }
        else { f = c ^ (b | ~d); g = (7 * i) & 15; }
        const s = S[(i >> 4) * 4 + (i & 3)];
        const x = (a + f + K[i] + M[g]) | 0;
        a = d; d = c; c = b;
        b = (b + ((x << s) | (x >>> (32 - s)))) | 0;
      }
      a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
    }
    let hex = '';
    for (const w of [a0, b0, c0, d0])
      for (let i = 0; i < 4; i++) hex += ((w >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
    return hex;
  }

  // ---------- CRC-32 (zip, BPS) ----------
  const CRC32_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    CRC32_TABLE[i] = c >>> 0;
  }
  function crc32(bytes, start = 0, end = bytes.length) {
    let c = 0xffffffff;
    for (let i = start; i < end; i++) c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  const hex8 = n => n.toString(16).toUpperCase().padStart(8, '0');

  // ---------- BPS (byuu's format; Floating IPS makes them) ----------
  // checks the patch, the source and the result by their CRC-32s
  function applyBps(src, bps) {
    const tag = String.fromCharCode(...bps.subarray(0, 4));
    if (tag !== 'BPS1') throw new Error('不是 BPS 补丁');
    const dv = new DataView(bps.buffer, bps.byteOffset, bps.byteLength);
    const end = bps.length - 12;
    const srcCrc = dv.getUint32(end, true), dstCrc = dv.getUint32(end + 4, true), patchCrc = dv.getUint32(end + 8, true);
    if (crc32(bps, 0, bps.length - 4) !== patchCrc) throw new Error('补丁文件损坏（CRC 不符），请刷新页面重试。');
    let p = 4;
    function num() {
      let n = 0, s = 1;
      for (;;) {
        const x = bps[p++];
        n += (x & 0x7f) * s;
        if (x & 0x80) return n;
        s *= 128;
        n += s;
      }
    }
    const srcSize = num(), dstSize = num(), metaSize = num();
    p += metaSize;
    if (srcSize !== src.length || crc32(src) !== srcCrc) throw new Error('原版 ROM 与补丁不符。');
    const out = new Uint8Array(dstSize);
    let o = 0, so = 0, to = 0;
    while (p < end) {
      const d = num(), cmd = d % 4, n = Math.floor(d / 4) + 1;
      if (o + n > dstSize) throw new Error('补丁数据越界');
      if (cmd === 0) { out.set(src.subarray(o, o + n), o); }
      else if (cmd === 1) { out.set(bps.subarray(p, p + n), o); p += n; }
      else {
        const r = num(), rel = (r & 1 ? -1 : 1) * Math.floor(r / 2);
        if (cmd === 2) { so += rel; out.set(src.subarray(so, so + n), o); so += n; }
        else { to += rel; for (let i = 0; i < n; i++) out[o + i] = out[to + i]; to += n; }
      }
      o += n;
    }
    if (o !== dstSize || crc32(out) !== dstCrc) throw new Error('打补丁后的 ROM 校验不符，请刷新页面重试。');
    return out;
  }

  // ---------- Game Boy header ----------
  function readHeader(rom) {
    if (rom.length < 0x150) return null;
    let title = '';
    for (let i = 0x134; i < 0x143; i++) {
      const c = rom[i];
      if (c < 0x20 || c >= 0x7f) break;
      title += String.fromCharCode(c);
    }
    return { title, version: rom[0x14c] };
  }

  // the games by their header titles: what a dump that is not the original is
  const FAMILIES = [
    { game: 'korokoro', test: t => /KORO2 KIRBY/.test(t),
      jpName: '日版《コロコロカービィ》' },
    { game: 'korokoro', test: t => /KIRBY/.test(t), other: '这是海外版《Kirby Tilt \'n\' Tumble》。本汉化基于日版《コロコロカービィ》，请使用日版 ROM。' },
    { game: 'camera', test: t => /^POCKETCAMERA/.test(t), jpName: '日版《ポケットカメラ》' },
    { game: 'camera', test: t => /^GAMEBOYCAMERA/.test(t), other: '这是英文版 Game Boy Camera。本汉化基于日版《ポケットカメラ》Rev A（No-Intro 的 Rev 1），请使用日版 ROM。' },
  ];

  // data: versions.json; returns { ok: true, game, rom, md5 } or { ok: false, message, md5 }
  function identify(rom, data) {
    const tries = [rom];
    if (rom.length % 0x4000 === 0x200) tries.push(rom.subarray(0x200)); // a copier header
    for (const r of tries) {
      const sum = md5(r);
      const g = data.games.find(x => x.srcMd5 === sum);
      if (g) return { ok: true, game: g, rom: r, md5: sum, strippedHeader: r !== rom };
    }
    const sum = md5(rom);
    const fail = message => ({ ok: false, md5: sum, message });
    const done = data.games.find(x => x.dstMd5 === sum);
    if (done) return fail(`这已经是${done.name}的汉化版了（汉化版本 ${done.chsVersion}），不用再打补丁。`);
    const known = data.known.find(x => x.md5 === sum);
    if (known) return fail(known.message);
    const h = readHeader(rom);
    const f = h && FAMILIES.find(x => x.test(h.title));
    // a game whose translation this site does not offer (yet)
    const out = (data.unreleased || []).find(x => x.md5.includes(sum) || (f && x.id === f.game));
    if (out) return fail(`这是${out.name}（${out.nameJa}）。本站暂不提供${out.name}的汉化补丁。`);
    const names = data.games.map(x => `${x.name}（${x.nameJa}）`).join('或');
    if (!f) return fail(`无法识别：这不是${names}的日版 ROM。`);
    if (f.other) return fail(f.other);
    const g = data.games.find(x => x.id === f.game);
    if (g.id === 'camera' && h.version !== g.srcVersion)
      return fail(`这是${f.jpName}的 Rev ${h.version}。本汉化只支持 Rev A（No-Intro 的 Rev 1，ROM 头 $14C = $01）。`);
    return fail(`ROM 头显示为${f.jpName}，但内容和正版 ROM 不一致（可能被修改过、打过其他补丁，或者 dump 不完整）。` +
      `需要的是 ${g.noIntro}，MD5 ${g.srcMd5}。`);
  }

  // ---------- zip (stored, UTF-8 names) ----------
  // files: [{ name, data, mode (unix permissions, optional) }]
  function makeZip(files, date = new Date()) {
    const enc = new TextEncoder();
    const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
    const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    const parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = f.data;
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 10, true);
      lh.setUint16(6, 0x0800, true); // UTF-8 names
      lh.setUint16(8, 0, true);      // stored
      lh.setUint16(10, dosTime, true);
      lh.setUint16(12, dosDate, true);
      lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true);
      lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 0x031e, true); // made by: Unix
      ch.setUint16(6, 10, true);
      ch.setUint16(8, 0x0800, true);
      ch.setUint16(12, dosTime, true);
      ch.setUint16(14, dosDate, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true);
      ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true);
      ch.setUint32(38, (f.name.endsWith('/') ? 0o40755 : 0o100000 | (f.mode || 0o644)) << 16 >>> 0, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cdSize = central.reduce((s, x) => s + x.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    const all = parts.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
    let p = 0;
    for (const x of all) { out.set(x, p); p += x.length; }
    return out;
  }

  return { md5, crc32, hex8, applyBps, readHeader, identify, makeZip };
});
