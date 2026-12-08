// 宝可梦第一、二世代汉化补丁：MD5、IPS、ROM 头识别、存档版本、logo 与竞技场校验、zip（仅存储）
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

  // ---------- CRC-32 (zip) ----------
  const CRC32_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    CRC32_TABLE[i] = c >>> 0;
  }
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // ---------- IPS ----------
  function applyIps(src, ips) {
    const tag = String.fromCharCode(...ips.subarray(0, 5));
    if (tag !== 'PATCH') throw new Error('不是 IPS 补丁');
    let size = src.length, p = 5, truncate = -1;
    const records = [];
    for (;;) {
      if (p + 3 > ips.length) throw new Error('IPS 补丁不完整');
      const off = (ips[p] << 16) | (ips[p + 1] << 8) | ips[p + 2];
      p += 3;
      if (off === 0x454f46) break;
      let len = (ips[p] << 8) | ips[p + 1];
      p += 2;
      if (len === 0) {
        len = (ips[p] << 8) | ips[p + 1];
        records.push([off, len, -1, ips[p + 2]]);
        p += 3;
      } else {
        records.push([off, len, p]);
        p += len;
      }
      size = Math.max(size, off + len);
    }
    if (p + 3 <= ips.length) truncate = (ips[p] << 16) | (ips[p + 1] << 8) | ips[p + 2];
    const out = new Uint8Array(size);
    out.set(src);
    for (const [off, len, at, fill] of records) {
      if (at < 0) out.fill(fill, off, off + len);
      else out.set(ips.subarray(at, at + len), off);
    }
    return truncate >= 0 ? out.slice(0, truncate) : out;
  }

  // ---------- Game Boy header ----------
  function headerChecksum(rom) {
    let x = 0;
    for (let i = 0x134; i <= 0x14c; i++) x = (x - rom[i] - 1) & 0xff;
    return x;
  }
  function globalChecksum(rom) {
    let s = 0;
    for (let i = 0; i < rom.length; i++) if (i !== 0x14e && i !== 0x14f) s = (s + rom[i]) & 0xffff;
    return s;
  }
  function setGlobalChecksum(rom) {
    const g = globalChecksum(rom);
    rom[0x14e] = g >> 8;
    rom[0x14f] = g & 0xff;
  }
  // a copy with another SRAM size ($149: 3 = 32 KB / MBC3, 5 = 64 KB / MBC30);
  // the header checksum ($14D) and the global checksum ($14E) fixed
  function withRamSize(rom, ramSize) {
    const out = rom.slice();
    out[0x149] = ramSize;
    out[0x14d] = headerChecksum(out);
    setGlobalChecksum(out);
    return out;
  }

  // ---------- Pokémon Stadium 2 checksums (pret tools/stadium.c) ----------
  // Stadium 2 identifies a Gold/Silver/Crystal cartridge by data at the end of
  // the ROM: "N64PS3" and the 16-bit sum of every half bank (with a CRC), and in
  // English Crystal also a "base" block before it (which banks match the
  // original). Any change to the ROM (like the logo byte) needs them redone,
  // and then the global checksum.
  const ROM_SIZE = 0x200000, BANK_SIZE = 0x4000, NUM_BANKS = 128;
  const N64PS3 = [0x4e, 0x36, 0x34, 0x50, 0x53, 0x33];
  const N64PS3_HEADER = 8, N64PS3_DATA = NUM_BANKS * 2 * 2, N64PS3_TOTAL = N64PS3_HEADER + N64PS3_DATA;
  const N64PS3_OFF = ROM_SIZE - N64PS3_TOTAL;
  const BASE10 = [0x62, 0x61, 0x73, 0x65, 1, 0];
  const BASE_HEADER = 8, BASE_DATA = NUM_BANKS / 8, BASE_TOTAL = BASE_HEADER + BASE_DATA;
  const BASE_OFF = N64PS3_OFF - BASE_TOTAL;
  const CRC_POLY = 0xc387, CRC_INIT = 0xfefe, CRC_INIT_BASE = 0xacde;
  // CRCs of the banks of English Crystal 1.0 (crystal_base0.bin)
  const BASE0_CRCS = [38480, 32825, 11663, 55130, 44112, 23893, 59723, 39046, 10822, 46508, 50131, 31172, 52821, 43358, 61304, 39760, 33466, 34582, 22677, 44339, 20208, 58420, 50465, 49073, 45906, 42135, 51844, 54261, 15481, 46618, 44571, 62228, 179, 31754, 4120, 32619, 7423, 5551, 16504, 58483, 2076, 19357, 12284, 55760, 11450, 52620, 76, 30524, 61504, 13701, 63780, 28629, 50660, 55576, 4648, 7302, 8640, 30707, 25094, 272, 5423, 3956, 52959, 48126, 58242, 23573, 64845, 38220, 53977, 51759, 5297, 40239, 5932, 59916, 20141, 24651, 1625, 62661, 16744, 53585, 22727, 39359, 30675, 52716, 25013, 6728, 54804, 32688, 37333, 33066, 33066, 33458, 56546, 36967, 28083, 15815, 56504, 41422, 39969, 18979, 46351, 25574, 59274, 37432, 25677, 7126, 46518, 6841, 40199, 51273, 27026, 4298, 17491, 41889, 23064, 45024, 32555, 64568, 64568, 47768, 23275, 64568, 64568, 64568, 64568, 61357, 28035, 64568];
  const CRC16_TABLE = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    let rem = 0;
    for (let y = 0, c = i; y < 8; y++, c >>= 1) rem = (rem >> 1) ^ (((rem ^ c) & 1) ? CRC_POLY : 0);
    CRC16_TABLE[i] = rem;
  }
  function sum16(init, d, off, n) { let s = init; for (let i = 0; i < n; i++) s = (s + d[off + i]) & 0xffff; return s; }
  function crc16(init, d, off, n) { let c = init; for (let i = 0; i < n; i++) c = (c >> 8) ^ CRC16_TABLE[(c & 0xff) ^ d[off + i]]; return c; }
  function setBE(d, off, v) { d[off] = v >> 8; d[off + 1] = v & 0xff; }

  // in place; withBase: English Crystal (the "base" block too)
  function stadium(d, withBase) {
    if (d.length !== ROM_SIZE) throw new Error('竞技场校验只适用于 2MB 的金银水晶 ROM');
    d[0x14e] = 0; d[0x14f] = 0;
    if (withBase) {
      if (d[BASE_OFF + 5] !== 0) throw new Error('不支持欧版水晶的竞技场校验');
      d.fill(0, BASE_OFF, BASE_OFF + BASE_TOTAL);
      d.set(BASE10, BASE_OFF);
      for (let i = 0; i < BASE_DATA; i++) {
        let bits = 0;
        for (let j = 0; j < 8; j++) {
          const bank = i * 8 + j;
          if (crc16(CRC_INIT, d, bank * BANK_SIZE, BANK_SIZE) === BASE0_CRCS[bank]) bits |= 1 << j;
        }
        d[BASE_OFF + BASE_HEADER + i] = bits;
      }
      setBE(d, BASE_OFF + BASE_HEADER - 2, crc16(CRC_INIT_BASE, d, BASE_OFF, BASE_TOTAL));
    }
    d.fill(0, N64PS3_OFF, N64PS3_OFF + N64PS3_TOTAL);
    d.set(N64PS3, N64PS3_OFF);
    for (let i = 0; i < NUM_BANKS * 2; i++)
      setBE(d, N64PS3_OFF + N64PS3_HEADER + i * 2, sum16(CRC_INIT, d, i * BANK_SIZE / 2, BANK_SIZE / 2));
    setBE(d, N64PS3_OFF + N64PS3_HEADER - 2, crc16(CRC_INIT, d, N64PS3_OFF + N64PS3_HEADER, N64PS3_DATA));
    setBE(d, 0x14e, sum16(0, d, 0, ROM_SIZE));
  }

  // ---------- logo (US-based Gold/Silver/Crystal) ----------
  // The byte at $3FFF picks the title screen logo: $00 精灵宝可梦, $A0 宝可梦.
  const LOGO_ADDR = 0x3fff;
  const LOGOS = { '00': 0x00, 'a0': 0xa0 };
  // a copy with logo key ('00' or 'a0'); the Stadium data and the global checksum redone
  function withLogo(rom, key, crystal) {
    const out = rom.slice();
    if (out[LOGO_ADDR] !== 0x00 && out[LOGO_ADDR] !== 0xa0) throw new Error('这个 ROM 没有 logo 开关');
    out[LOGO_ADDR] = LOGOS[key];
    stadium(out, crystal);
    return out;
  }

  // ---------- the ROM the player gets ----------
  // edition: from versions.json; base: its patched ROM; logo: '00', 'a0' or null
  function buildRom(edition, base, variantKey, logo) {
    const variant = edition.variants.find(x => x.key === variantKey);
    if (!variant) throw new Error('没有这个存档版本：' + variantKey);
    let rom = variant.ramSize != null ? withRamSize(base, variant.ramSize) : base.slice();
    if (md5(rom) !== variant.md5) throw new Error('生成的 ROM 校验不符（' + variant.romName + '）');
    if (logo && logo !== '00') {
      if (!edition.logo) throw new Error('这个版本不能改 logo');
      rom = withLogo(rom, logo, edition.logo.crystal);
    }
    return rom;
  }

  // ---------- identifying a ROM ----------
  const GAMES = [
    // title, game, its name, gen, the version (0x14C) taken: Japanese / US (null: none)
    { title: 'POKEMON RED', game: 'red', name: '红', gen: 1, jp: 1, us: 0 },
    { title: 'POKEMON GREEN', game: 'green', name: '绿', gen: 1, jp: 1, us: null },
    { title: 'POKEMON BLUE', game: 'blue', name: '蓝', gen: 1, jp: 0, us: 0 },
    { title: 'POKEMON YELLOW', game: 'yellow', name: '黄', gen: 1, jp: 3, us: 0 },
    { title: 'POKEMON_GLD', game: 'gold', name: '金', gen: 2, jp: 1, us: 0 },
    { title: 'POKEMON_SLV', game: 'silver', name: '银', gen: 2, jp: 1, us: 0 },
    { title: 'PM_CRYSTAL', game: 'crystal', name: '水晶', gen: 2, jp: 0, us: 1 },
  ];
  // the last letter of a CGB game code
  const REGIONS = { J: '日版', E: '美版', P: '欧版', D: '德版', F: '法版', I: '意大利版', S: '西班牙版', K: '韩版', C: '汉化版' };
  function readHeader(rom) {
    if (rom.length < 0x150) return null;
    let title = '';
    for (let i = 0x134; i < 0x144; i++) {
      const c = rom[i];
      if (c < 0x20 || c >= 0x7f) break;
      title += String.fromCharCode(c);
    }
    // the CGB game code (Gold: POKEMON_GLD + AAUJ; Crystal: PM_CRYSTAL, a 0, then BXTJ)
    const code = String.fromCharCode(...rom.subarray(0x13f, 0x143));
    return { title, code, region: rom[0x14a], version: rom[0x14c] };
  }
  const ver = v => '1.' + v;

  // the Japanese-based translation is not out yet (versions.json: released false)
  const JP_NOT_OUT = '日版汉化暂未推出，暂时不支持日版 ROM。';

  // versions: versions.json; returns { ok: true, version, rom, md5 } or { ok: false, message, md5 }
  function identify(rom, versions) {
    const tries = [rom];
    if (rom.length % 0x4000 === 0x200) tries.push(rom.subarray(0x200)); // a copier header
    for (const r of tries) {
      const sum = md5(r);
      const v = versions.find(x => x.srcMd5 === sum);
      if (v && v.released === false) return { ok: false, md5: sum, message: `这是${v.name}。${JP_NOT_OUT}` };
      if (v) return { ok: true, version: v, rom: r, md5: sum, strippedHeader: r !== rom };
    }
    const sum = md5(rom);
    const fail = message => ({ ok: false, md5: sum, message });
    const h = readHeader(rom);
    const g = h && GAMES.find(x => h.title.startsWith(x.title));
    if (!g) return fail('无法识别：这不是红、绿、蓝、黄、金、银、水晶的 ROM。');
    // the originals this game is taken from, as named in versions.json
    const taken = versions.filter(x => x.game === g.game && x.released !== false).map(x => x.name).join('、');
    let region;
    if (g.gen === 1) region = h.region === 0 ? 'jp' : 'overseas';
    else region = /^[A-Z0-9]{3}J$/.test(h.code) ? 'jp' : /^[A-Z0-9]{3}E$/.test(h.code) ? 'us' : 'other';
    if (g.gen === 2 && h.code.endsWith('C'))
      return fail(`这已经是汉化版 ROM 了。请使用未修改的原版 ROM（${taken}）。`);
    if (region === 'jp' && !versions.some(x => x.game === g.game && x.region === 'jp' && x.released !== false))
      return fail(`这是日版${g.name}的 ROM。${JP_NOT_OUT}`);
    if (region === 'overseas')
      // English, French, German, Italian and Spanish Red/Blue/Yellow share the header
      return fail(`这是${g.name}的海外版 ROM（${h.title}），但不是美版（英文版）原版：可能是欧洲其他语言版本、` +
        `修改过的 ROM 或者 dump 不完整。本汉化只支持${taken}。`);
    if (region === 'other') {
      const r = REGIONS[h.code.slice(-1)] || '其他地区版';
      return fail(`这是${g.name}的${r} ROM（${h.title.slice(0, g.title.length)} ${h.code}）。本汉化只支持${taken}。`);
    }
    const label = `${region === 'jp' ? '日版' : '美版'}${g.name}`;
    if (h.version !== g[region])
      return fail(`这是${label} ${ver(h.version)}。本汉化只支持${taken}。`);
    return fail(`ROM 头显示为${label}` + (g.game === 'blue' ? '' : ` ${ver(h.version)}`) +
      '，但内容和正版 ROM 不一致（可能被修改过、打过其他补丁，或者 dump 不完整）。');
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

  // the files of the Luma3DS package: vcFiles maps paths in the title folder to
  // their bytes; extra: more files (path from the zip root → bytes)
  // the Poké Transporter's base title ID (Luma reads luma/titles/<base title ID>/locale.txt)
  const TRANSPORTER_TITLE = '00040000000C9C00';
  function lumaFiles(v, rom, vcFiles, readme, extra) {
    const files = [];
    const dirs = new Set();
    const add = (name, data) => {
      const parts = name.split('/');
      for (let i = 1; i < parts.length; i++) {
        const d = parts.slice(0, i).join('/') + '/';
        if (!dirs.has(d)) { dirs.add(d); files.push({ name: d, data: new Uint8Array(0) }); }
      }
      files.push({ name, data });
    };
    if (readme) add('说明.txt', new TextEncoder().encode(readme));
    const dir = `luma/titles/${v.titleId}/`;
    for (const [rel, data] of Object.entries(vcFiles)) add(dir + rel, data);
    add(dir + `romfs/rom/${v.vcRom}`, rom);
    for (const [name, data] of Object.entries(extra || {})) add(name, data);
    return files;
  }

  return {
    md5, crc32, applyIps, identify, readHeader, withRamSize, stadium, withLogo, buildRom,
    makeZip, lumaFiles, TRANSPORTER_TITLE,
  };
});
