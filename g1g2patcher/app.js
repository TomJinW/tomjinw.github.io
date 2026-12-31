'use strict';
// The patching page: an original ROM dropped in, patched here, downloaded as a
// ROM or a 3DS VC package. The pickers and pictures are common.js's.
(function () {
  const U = window.ChsUI;
  const { $ } = U;
  let data = null;
  // after a successful patch: { version, original, edition, bases: {edition key: patched ROM}, variant, logo }
  let current = null;
  let loading = 0;      // a ROM chosen while another loads wins

  function readme(v, e, withTransporter) {
    const lines = [`${e.title ? U.editionName(v, e) : '宝可梦 ' + v.name} 汉化 3DS VC 补丁`, ''];
    lines.push(
      `1. 在 3DS 上安装${e.vcRegion} VC《${e.vcTitle}》（Title ID ${e.titleId}）。`,
      '2. 把 luma 文件夹拷到 SD 卡根目录，和原有的 luma 文件夹合并。',
      '3. 关机，按住 SELECT 键开机进入 Luma3DS 设置，勾选 “Enable game patching”，按 START 保存。',
      '4. 正常启动 VC 游戏，标题画面之后应显示中文。删除 luma/titles 下对应的文件夹即可恢复原版。');
    if (v.region === 'jp') {
      lines.push('', '存档：VC 的存档跟随游戏本体，汉化版继续使用原来的日版存档。修改前请先用 Checkpoint 等工具备份存档。');
    } else if (!U.isGen1(v)) {
      lines.push('',
        '存档：VC 的存档跟随游戏本体，汉化版继续使用原来的英文版存档。修改前请先用 Checkpoint 等工具备份存档。',
        '想把存档换回原版游戏继续玩：先在标题画面同时按住 ←+SELECT+B 设定对应的版本，再在游戏里存一次档。',
        '联机：v1.5.0 及以后的汉化版可与英文版 VC 及其他 v1.5.0 以后的汉化版互相联机，不能与日版、韩版联机。');
    } else {
      lines.push('',
        '存档：VC 的存档跟随游戏本体，汉化版继续使用这个 VC 原来的存档。修改前请先用 Checkpoint 等工具备份存档。',
        '想把存档换回原版游戏继续玩：先在标题画面同时按住 ←+SELECT+B 设定对应的版本，再在游戏里存一次档。',
        '联机：可与国际版 VC 及基于国际版的汉化版联机，不能与日文版联机。');
      if (e.vcFiles.includes('code.ips'))
        lines.push('',
          '彩色版：code.ips 修复 VC 地图色板发白，必须和 romfs 并列放在 Title ID 文件夹里，不要打到 ROM 上；',
          'romfs/config.ini 把音频 SoundMultiSample 设为 2。本包不含 GBC 边框（face_cgb.ttp），VC 沿用原有边框。',
          '同一 Title ID 的原版和彩色版二选一：切回原版时换回原版的 ROM 和 .patch，并删除 code.ips 和 romfs/config.ini。');
    }
    if (e.beta)
      lines.push('', `${U.chsLabel(v, e)}：`, ...U.betaNotes(v).map(t => '- ' + t));
    if (withTransporter) {
      const tr = U.TRANSPORTER[v.region];
      lines.push('',
        `宝可梦虚拟传送：luma/titles/${U.TRANSPORTER_TITLE}/locale.txt 让虚拟传送以${tr.env}环境运行，`,
        `${tr.consoles}3DS 需要它，否则传到第七世代的宝可梦会被判定为地区不合法。`,
        `${tr.skip} 3DS 不需要。同一台 3DS 上虚拟传送只能设成一个地区。不再需要时删除这个文件夹即可。`);
    }
    return lines.join('\r\n') + '\r\n';
  }

  function show(state, message) {
    $('result').hidden = false;
    $('status').className = 'status ' + state;
    $('status').textContent = message;
  }

  // ---------- the edition: patch the original with its IPS, once ----------
  async function baseOf(e) {
    if (!current.bases[e.key]) {
      const base = Patcher.applyIps(current.original, await U.fetchBytes(e.ips));
      if (Patcher.md5(base) !== e.dstMd5) throw new Error('打补丁后的 ROM 校验不符，请刷新页面重试。');
      current.bases[e.key] = base;
    }
    return current.bases[e.key];
  }

  async function chooseEdition(e) {
    const token = ++loading;
    current.edition = e;
    $('btn-vc').disabled = $('btn-rom').disabled = $('btn-play').disabled = true;
    if (!current.bases[e.key]) $('out-rom').textContent = '正在打补丁…';
    try {
      await baseOf(e);
      if (token !== loading) return;
      current.variant = e.variants.some(x => x.key === current.variant) ? current.variant : e.variants[0].key;
      renderOptions();
    } catch (err) {
      show('err', '出错了：' + err.message);
    }
  }

  // ---------- options ----------
  const variantOf = key => current.edition.variants.find(x => x.key === key);

  function renderOptions() {
    const v = current.version, e = current.edition;
    U.renderEditions(v, e, chooseEdition);
    U.renderVariants(e, current.variant, key => { current.variant = key; refresh(); });
    U.renderLogo(e, current.logo);
    $('transporter-note').textContent = U.transporterNote(v);
    $('opt-transporter').hidden = false; // every VC package can take it
    $('options').hidden = false;
    $('download').hidden = false;
    const label = U.chsLabel(v, e);
    $('r-chs').textContent = label;
    $('row-chs').hidden = false;
    show('ok', `${v.name}` + (e.title ? ` → ${U.editionName(v, e)}` : '') +
      `，已打上${label}。` + (current.strippedHeader ? '（已去掉文件开头的 512 字节附加头）' : ''));
    U.showBeta(v, e);
    U.showChangelog(e);
    refresh();
  }

  // the ROM for the download button, and the one inside the VC package
  function romFor(variantKey) {
    const e = current.edition;
    return Patcher.buildRom(e, current.bases[e.key], variantKey, e.logo ? current.logo : null);
  }

  function refresh() {
    const e = current.edition;
    U.markVariant(current.variant);
    U.markLogo(current.logo);
    const variant = variantOf(current.variant);
    const rom = romFor(current.variant);
    $('btn-rom').disabled = $('btn-play').disabled = false;
    $('btn-rom').textContent = `下载汉化 ROM（${variant.romName}）`;
    const parts = [];
    if (e.variants.length > 1) parts.push(variant.label);
    if (e.logo) parts.push(`logo：${U.LOGO_NAMES[current.logo]}`);
    $('out-rom').textContent = `汉化 ROM：${variant.romName}` + (parts.length ? `（${parts.join('，')}）` : '') +
      `  MD5 ${Patcher.md5(rom)}`;
    // VC only runs the save version it was made for (US Gold/Silver MBC3, Japanese Crystal MBC30)
    const vcVariant = variantOf(e.vcVariant);
    const vcOk = current.variant === e.vcVariant;
    $('btn-vc').disabled = !vcOk;
    $('out-vc').textContent = vcOk
      ? `VC 补丁包：需要安装${e.vcRegion} VC《${e.vcTitle}》，luma/titles/${e.titleId}/` +
        (e.logo ? `，logo：${U.LOGO_NAMES[current.logo]}` : '') +
        ($('transporter').checked ? `，含虚拟传送地区设置（${U.TRANSPORTER[current.version.region].env}）` : '') + '。'
      : `3DS VC 不支持「${variant.label}」，所以没有 VC 补丁包。需要 VC 补丁包请选择「${vcVariant.label}」。`;
  }

  U.onLogo(key => {
    if (!current) return;
    current.logo = key;
    refresh();
  });
  $('transporter').addEventListener('change', () => current && refresh());

  // ---------- a ROM chosen ----------
  async function handleFile(file) {
    const token = ++loading;
    stopPlay();
    current = null;
    $('options').hidden = true;
    $('download').hidden = true;
    $('r-file').textContent = `${file.name}（${(file.size / 1024).toFixed(0)} KB）`;
    $('r-md5').textContent = '';
    $('row-chs').hidden = true;
    U.hideChangelog();
    U.showBeta(null, null);
    show('', '正在识别…');
    try {
      if (!data) data = await U.loadData();
      if (file.size > 8 * 1024 * 1024) throw new Error('文件太大，不是 Game Boy ROM。');
      const rom = new Uint8Array(await file.arrayBuffer());
      const id = Patcher.identify(rom, data.versions);
      if (token !== loading) return;
      $('r-md5').textContent = id.md5;
      if (!id.ok) { show('err', id.message); return; }
      const v = id.version;
      show('', `识别为${v.name}，正在打补丁…`);
      current = { version: v, original: id.rom, strippedHeader: id.strippedHeader, bases: {},
                  edition: v.editions[0], variant: v.editions[0].variants[0].key, logo: '00' };
      $('transporter').checked = false;
      await chooseEdition(v.editions[0]);
    } catch (e) {
      show('err', '出错了：' + e.message);
    }
  }

  // ---------- downloads ----------
  $('btn-vc').addEventListener('click', async () => {
    if (!current || current.variant !== current.edition.vcVariant) return;
    const v = current.version, e = current.edition;
    $('btn-vc').disabled = true;
    try {
      const vcFiles = {};
      for (const rel of e.vcFiles) vcFiles[rel] = await U.fetchBytes(`${e.vcDir}/${rel}`);
      const extra = {};
      const transporter = $('transporter').checked;
      if (transporter) extra[`luma/titles/${U.TRANSPORTER_TITLE}/locale.txt`] = await U.transporterLocale(v);
      const rom = romFor(e.vcVariant);
      const zip = Patcher.makeZip(Patcher.lumaFiles(e, rom, vcFiles, readme(v, e, transporter), extra));
      const name = variantOf(e.vcVariant).romName.replace(/\.gbc?$/, '');
      U.download(zip, `${name}_3ds_vc.zip`, 'application/zip');
    } catch (err) {
      show('err', '出错了：' + err.message);
    } finally {
      refresh();
    }
  });

  $('btn-rom').addEventListener('click', () => {
    if (!current) return;
    try {
      U.download(romFor(current.variant), variantOf(current.variant).romName);
    } catch (e) {
      show('err', '出错了：' + e.message);
    }
  });

  // play.html in an iframe on this page: once loaded it asks for the ROM, which is
  // posted to it (no new tab, no storage, so no size limit and no popup blocking)
  let playing = null;   // { name, rom } the iframe should get
  function stopPlay() {
    playing = null;
    $('play').hidden = true;
    $('play-frame').removeAttribute('src');
  }
  window.addEventListener('message', e => {
    const frame = $('play-frame');
    if (!playing || e.source !== frame.contentWindow || e.origin !== location.origin ||
        !e.data || e.data.type !== 'chs-play-ready') return;
    const copy = playing.rom.slice();
    frame.contentWindow.postMessage({ type: 'chs-rom', name: playing.name, rom: copy.buffer }, location.origin, [copy.buffer]);
  });
  $('btn-play').addEventListener('click', () => {
    if (!current) return;
    try {
      const variant = variantOf(current.variant);
      playing = { name: variant.romName, rom: romFor(current.variant) };
      const e = current.edition, parts = [];
      if (e.variants.length > 1) parts.push(variant.label);
      if (e.logo) parts.push(`logo：${U.LOGO_NAMES[current.logo]}`);
      $('play-rom').textContent = `正在试玩：${U.editionName(current.version, e)}，${variant.romName}` +
        (parts.length ? `（${parts.join('，')}）` : '');
    } catch (err) {
      show('err', '出错了：' + err.message);
      return;
    }
    $('play').hidden = false;
    $('play-frame').src = 'play.html?embed=' + Date.now();   // a fresh emulator each time
    $('play').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // ---------- file picker and drag and drop ----------
  $('file').addEventListener('change', e => {
    if (e.target.files[0]) handleFile(e.target.files[0]);
    e.target.value = '';
  });
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => {
    e.preventDefault();
    drop.classList.add('over');
  }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('over')));
  drop.addEventListener('drop', e => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  });
  // a file dropped anywhere else should not open in the tab
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => e.preventDefault());

  // ---------- this site itself, as a zip (files.json: made by build_patches.py) ----------
  const SITE_FOLDER = 'pokemon-chs-patcher';
  function siteReadme(count) {
    return [
      '宝可梦 第一、二世代 汉化补丁 网页（完整副本）', '',
      `这是网页 ${location.href.replace(/[^/]*$/, '')} 的全部文件（${count} 个），不含任何 ROM。`,
      `下载日期：${new Date().toLocaleDateString('zh-CN')}`, '',
      '直接双击 index.html 打开时，浏览器出于安全限制读不到补丁文件，网页无法打补丁。请用下面任一方法：', '',
      '1. 双击启动脚本（需要已安装 Python 3）：会在本机开一个只有自己能访问的服务，并自动用浏览器打开网页；',
      '   关闭弹出的终端窗口（或按 Ctrl+C）即可停止。',
      '     macOS：start-mac.command（第一次如果提示无法打开，请按住 Control 点它，选“打开”）',
      '     Windows：start-windows.bat',
      '     Linux：start-linux.sh（或在终端里运行 ./start-linux.sh）',
      '   也可以在这个文件夹里直接运行 python3 serve.py（Windows：py -3 serve.py）。',
      '   默认地址是 http://127.0.0.1:47321/ ，端口被占用时会自动换一个。', '',
      '2. 把这个文件夹里的全部文件（包括隐藏文件 .nojekyll）上传到 GitHub Pages 等静态网页空间。', '',
      'index.html：拖入原版 ROM 打补丁；bps.html：不需要原版，只下载 BPS 补丁。', '',
    ].join('\r\n');
  }
  $('btn-site').addEventListener('click', async () => {
    const btn = $('btn-site');
    btn.disabled = true;
    try {
      const list = JSON.parse(new TextDecoder().decode(await U.fetchBytes('files.json')));
      const files = [{ name: `${SITE_FOLDER}/`, data: new Uint8Array(0) }];
      const dirs = new Set();
      let done = 0;
      for (const { path: served } of list) {
        $('site-out').textContent = `正在下载… ${++done} / ${list.length}`;
        // the launchers (offline/) go to the zip's root, the scripts executable
        const path = served.replace(/^offline\//, '');
        const mode = /\.(command|sh|py)$/.test(path) ? 0o755 : 0o644;
        const parts = path.split('/');
        for (let i = 1; i < parts.length; i++) {
          const d = `${SITE_FOLDER}/${parts.slice(0, i).join('/')}/`;
          if (!dirs.has(d)) { dirs.add(d); files.push({ name: d, data: new Uint8Array(0) }); }
        }
        files.push({ name: `${SITE_FOLDER}/${path}`, // hosts such as GitHub Pages do not serve dot files (.nojekyll, empty)
          data: /(^|\/)\./.test(served) ? new Uint8Array(0) : await U.fetchBytes(served), mode });
      }
      files.splice(1, 0, { name: `${SITE_FOLDER}/说明.txt`, data: new TextEncoder().encode(siteReadme(list.length)) });
      const zip = Patcher.makeZip(files);
      U.download(zip, `${SITE_FOLDER}.zip`, 'application/zip');
      $('site-out').textContent = `已打包 ${list.length} 个文件（${(zip.length / 1048576).toFixed(1)} MB）。`;
    } catch (err) {
      $('site-out').textContent = '出错了：' + err.message;
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- when the site was last built, and its update history (SITE_UPDATES.md) ----------
  function localTime(iso) { // yyyy-mm-dd hh:mm, in the visitor's time zone
    const d = new Date(iso), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function renderUpdates() {
    if (!data.updated) return;
    $('updated').textContent = `（${localTime(data.updated)} 更新）`;
    $('updated').hidden = false;
    for (const u of data.updates) {
      const list = U.el('ul');
      for (const t of u.items) list.append(U.el('li', { textContent: t }));
      $('updates-body').append(U.el('h3', { textContent: localTime(u.time) }), list);
    }
  }
  $('updated').addEventListener('click', () => $('updates').showModal());
  $('updates-close').addEventListener('click', () => $('updates').close());
  // the dialog has no padding, so a click on itself is one on the backdrop
  $('updates').addEventListener('click', e => { if (e.target === $('updates')) $('updates').close(); });

  U.init();
  U.loadData().then(d => {
    data = d;
    U.applyJpTexts();
    U.renderRomList();
    renderUpdates();
  }).catch(() => {});

  window.ChsPatcherApp = { handleFile };
})();
