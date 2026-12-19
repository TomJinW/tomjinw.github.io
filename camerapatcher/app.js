'use strict';
// The patching page: an original ROM dropped in, patched here with the game's
// BPS patch, downloaded as a ROM. Also the games' cards and the whole site as a zip.
(function () {
  const U = window.ChsUI;
  const { $, el } = U;
  let data = null;
  let current = null;   // after a successful patch: { game, rom }
  let loading = 0;      // a ROM chosen while another loads wins

  function show(state, message) {
    $('result').hidden = false;
    $('status').className = 'status ' + state;
    $('status').textContent = message;
  }

  // ---------- a ROM chosen ----------
  async function handleFile(file) {
    const token = ++loading;
    current = null;
    $('download').hidden = true;
    $('r-file').textContent = `${file.name}（${(file.size / 1024).toFixed(0)} KB）`;
    $('r-md5').textContent = '';
    $('row-chs').hidden = true;
    show('', '正在识别…');
    try {
      if (!data) data = await U.loadData();
      if (file.size > 8 * 1024 * 1024) throw new Error('文件太大，不是 Game Boy ROM。');
      const original = new Uint8Array(await file.arrayBuffer());
      const id = Patcher.identify(original, data);
      if (token !== loading) return;
      $('r-md5').textContent = id.md5;
      if (!id.ok) { show('err', id.message); return; }
      const g = id.game;
      show('', `识别为${U.title(g)}，正在打补丁…`);
      const rom = Patcher.applyBps(id.rom, await U.fetchBytes(g.patch.file));
      if (token !== loading) return;
      if (Patcher.md5(rom) !== g.dstMd5) throw new Error('打补丁后的 ROM 校验不符，请刷新页面重试。');
      current = { game: g, rom };
      $('r-chs').textContent = g.chsVersion;
      $('row-chs').hidden = false;
      show('ok', `${U.title(g)}，已打上汉化补丁。` + (id.strippedHeader ? '（已去掉文件开头的 512 字节附加头）' : ''));
      $('btn-rom').textContent = `下载汉化 ROM（${g.romName}）`;
      $('btn-bps').textContent = `下载 BPS 补丁（${g.patch.name}）`;
      $('out-rom').textContent = `汉化 ROM：${g.romName}  MD5 ${g.dstMd5}`;
      $('download').hidden = false;
    } catch (e) {
      if (token === loading) show('err', '出错了：' + e.message);
    }
  }

  // ---------- downloads ----------
  $('btn-rom').addEventListener('click', () => {
    if (current) U.download(current.rom, current.game.romName);
  });
  $('btn-bps').addEventListener('click', async () => {
    if (!current) return;
    try {
      U.download(await U.fetchBytes(current.game.patch.file), current.game.patch.name);
    } catch (e) {
      show('err', '出错了：' + e.message);
    }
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
  const SITE_FOLDER = 'gb-chs-patcher';
  function siteReadme(count) {
    return [
      'GB口袋趣照 汉化补丁 网页（完整副本）', '',
      `这是网页 ${location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '')} 的全部文件（${count} 个），不含任何 ROM。`,
      `下载日期：${new Date().toLocaleDateString('zh-CN')}`, '',
      '直接双击 index.html 打开时，浏览器出于安全限制读不到补丁文件，网页无法打补丁。请用下面任一方法：', '',
      '1. 双击启动脚本（需要已安装 Python 3）：会在本机开一个只有自己能访问的服务，并自动用浏览器打开网页；',
      '   关闭弹出的终端窗口（或按 Ctrl+C）即可停止。',
      '     macOS：start-mac.command（第一次如果提示无法打开，请按住 Control 点它，选“打开”）',
      '     Windows：start-windows.bat',
      '     Linux：start-linux.sh（或在终端里运行 ./start-linux.sh）',
      '   也可以在这个文件夹里直接运行 python3 serve.py（Windows：py -3 serve.py）。',
      '   默认地址是 http://127.0.0.1:47322/ ，端口被占用时会自动换一个。', '',
      '2. 把这个文件夹里的全部文件（包括隐藏文件 .nojekyll）上传到 GitHub Pages 等静态网页空间。', '',
      '3. 只要补丁：patches 文件夹里的 .bps 可以直接用 Floating IPS、RomPatcher.js 等工具打。', '',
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

  // ---------- the games, the originals ----------
  U.loadData().then(d => {
    data = d;
    $('games').replaceChildren(...d.games.map(g => U.gameCard(g)));
    $('rom-list').replaceChildren(...d.games.map(g =>
      el('div', { className: 'rom' }, el('b', { textContent: U.title(g) }), U.infoList(U.romRows(g)))));
    U.renderUpdates();
  }).catch(err => { $('games').textContent = '载入失败：' + err.message; });

  window.ChsPatcherApp = { handleFile };
})();
