'use strict';
// The BPS page: no original ROM here. Pick a game and download its BPS patch,
// or all of them in one zip with a guide.
(function () {
  const U = window.ChsUI;
  const { $, el } = U;
  let data = null;
  let game = null;

  function rows(g) {
    return [['需要的原版', g.noIntro], ['原版 MD5', g.srcMd5], ['原版 CRC32', g.srcCrc32],
      ['补丁', `${g.patch.name}（${U.kb(g.patch.size)}）`], ['打完后 MD5', g.dstMd5], ['打完后 CRC32', g.dstCrc32],
      ['建议文件名', g.romName], ['汉化版本', g.chsVersion]];
  }

  function renderPicker() {
    $('game-picker').replaceChildren(...data.games.map(g => {
      const b = el('button', { type: 'button', className: 'chip' + (g === game ? ' on' : ''), textContent: U.title(g) });
      b.addEventListener('click', () => choose(g));
      return b;
    }));
  }

  function choose(g) {
    game = g;
    renderPicker();
    $('bps-info').replaceChildren(U.infoList(rows(g)));
    $('btn-bps').textContent = `下载 BPS 补丁（${g.patch.name}）`;
    $('game-card').replaceChildren(U.gameCard(g));
    $('download').hidden = false;
  }

  $('btn-bps').addEventListener('click', async () => {
    if (!game) return;
    $('btn-bps').disabled = true;
    try {
      U.download(await U.fetchBytes(game.patch.file), game.patch.name);
    } catch (err) {
      alert('出错了：' + err.message);
    } finally {
      $('btn-bps').disabled = false;
    }
  });

  function allReadme() {
    const lines = ['GB口袋趣照 汉化 BPS 补丁合集', '',
      '用法：用 Floating IPS、RomPatcher.js 等支持 BPS 的工具，把补丁打到对应的日版原版 ROM 上。',
      'BPS 会核对原版，原版不对时补丁工具会拒绝。打完后可以核对 ROM 的 MD5。', ''];
    for (const g of data.games) {
      lines.push(`== ${g.patch.name}  ${U.title(g)}，汉化版本 ${g.chsVersion}`);
      for (const [k, v] of rows(g).slice(0, 2).concat(rows(g).slice(4, 7))) lines.push(`${k}：${v}`);
      for (const t of g.notes) lines.push(`- ${t}`);
      lines.push('');
    }
    return lines.join('\r\n');
  }

  $('btn-all').addEventListener('click', async () => {
    if (!data) return;
    const btn = $('btn-all');
    btn.disabled = true;
    try {
      const files = [{ name: '说明.txt', data: new TextEncoder().encode(allReadme()) }];
      let done = 0;
      for (const g of data.games) {
        $('all-out').textContent = `正在下载补丁… ${++done} / ${data.games.length}`;
        files.push({ name: g.patch.name, data: await U.fetchBytes(g.patch.file) });
      }
      const zip = Patcher.makeZip(files);
      U.download(zip, 'gb_chs_bps.zip', 'application/zip');
      $('all-out').textContent = `已打包 ${data.games.length} 个补丁（${U.kb(zip.length)}）。`;
    } catch (err) {
      $('all-out').textContent = '出错了：' + err.message;
    } finally {
      btn.disabled = false;
    }
  });

  U.loadData().then(d => {
    data = d;
    renderPicker();
    const want = data.games.find(g => g.id === location.hash.slice(1));
    if (want) choose(want);
  }).catch(err => { $('game-picker').textContent = '载入失败：' + err.message; });
})();
