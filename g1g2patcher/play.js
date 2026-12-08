// Play a ROM in the browser with EmulatorJS (gambatte core, files in emulatorjs/).
// A ROM comes from a dropped file, or, embedded in the patching page as
// play.html?embed=…, from that page: it posts the ROM it made once asked.
(() => {
  'use strict';
  const U = window.ChsUI, $ = U.$;
  let started = false;

  function show(cls, text) {
    $('status').className = 'status ' + cls;
    $('status').textContent = text;
  }

  // a supported original rather than a translated ROM: say so, but still run it
  async function originalName(rom) {
    try {
      const md5 = Patcher.md5(rom);
      const data = await U.loadData();
      const v = data.versions.find(x => x.srcMd5 === md5);
      return v ? v.name : null;
    } catch (e) {
      return null;
    }
  }

  async function start(name, rom) {
    if (started) { show('err', '模拟器已经在运行。要换一个 ROM，请刷新本页。'); return; }
    if (rom.length < 0x8000 || rom.length > 8 * 1024 * 1024) { show('err', '这不是 Game Boy ROM。'); return; }
    started = true;
    $('drop').hidden = true;
    $('now').hidden = false;
    const orig = await originalName(rom);
    show(orig ? 'err' : 'ok', orig
      ? `${name}：这是原版 ROM（${orig}），不是汉化版。要试玩汉化版，请先在首页打补丁。`
      : `${name}：点击画面中的开始按钮运行。`);
    const base = name.replace(/\.[^.]*$/, '') || 'game';
    const ext = /\.gbc$/i.test(name) || rom[0x143] & 0x80 ? '.gbc' : '.gb';
    Object.assign(window, {
      EJS_player: '#game',
      EJS_core: 'gambatte',
      EJS_pathtodata: 'emulatorjs/data/',
      EJS_gameUrl: new File([rom], base + ext),
      EJS_gameName: base,             // saves and settings are kept per game name
      EJS_language: 'zh-CN',
      EJS_backgroundColor: '#000',
      // black-and-white games coloured as a GBC would (its built-in palette, else SGB)
      // and the save RAM written to the browser every 30 s (EmulatorJS's default: 5 min)
      EJS_defaultOptions: { gambatte_gb_colorization: 'auto', 'save-save-interval': '30' },
    });
    const s = document.createElement('script');
    s.src = 'emulatorjs/data/loader.js';
    document.body.appendChild(s);
  }

  async function startFile(file) {
    if (file.size > 8 * 1024 * 1024) { show('err', '文件太大，不是 Game Boy ROM。'); $('now').hidden = false; return; }
    start(file.name, new Uint8Array(await file.arrayBuffer()));
  }

  $('file').addEventListener('change', e => e.target.files[0] && startFile(e.target.files[0]));
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => e.dataTransfer.files[0] && startFile(e.dataTransfer.files[0]));

  // embedded in the patching page
  if (document.documentElement.classList.contains('embed') && window.parent !== window) {
    window.addEventListener('message', e => {
      if (e.source !== window.parent || e.origin !== location.origin || !e.data || e.data.type !== 'chs-rom') return;
      start(e.data.name, new Uint8Array(e.data.rom));
    });
    window.parent.postMessage({ type: 'chs-play-ready' }, location.origin);
  }
})();
