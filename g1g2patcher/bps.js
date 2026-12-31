'use strict';
// The BPS page: no original ROM here. Pick a version, edition, save version and
// logo (with the same pictures as the patching page) and download the BPS
// patch made for that combination (patches/<id>/bps/). For the 3DS only the
// Poké Transporter's locale can come with it.
(function () {
  const U = window.ChsUI;
  const { $, el } = U;
  let data = null;
  // { version, edition, variant, logo }
  let state = null;

  function choice() {
    const e = state.edition;
    return e.bps.find(b => b.variant === state.variant && b.logo === (e.logo ? state.logo : null));
  }

  function renderVersions() {
    const box = $('version-picker');
    box.textContent = '';
    const groups = [['第一世代', v => U.isGen1(v)], ['第二世代', v => !U.isGen1(v)]];
    for (const [label, test] of groups) {
      const chips = el('div', { className: 'chips' });
      for (const v of U.released().filter(test)) {
        const b = el('button', { type: 'button', className: 'chip' + (state && state.version === v ? ' on' : ''), textContent: v.name });
        b.addEventListener('click', () => chooseVersion(v));
        chips.appendChild(b);
      }
      if (chips.children.length) box.appendChild(el('div', { className: 'chip-group' }, el('p', { className: 'muted', textContent: label }), chips));
    }
  }

  function chooseVersion(v) {
    state = { version: v, edition: v.editions[0], variant: v.editions[0].variants[0].key, logo: '00' };
    renderVersions();
    render();
  }

  function chooseEdition(e) {
    state.edition = e;
    state.variant = e.variants.some(x => x.key === state.variant) ? state.variant : e.variants[0].key;
    render();
  }

  function render() {
    const v = state.version, e = state.edition;
    U.renderEditions(v, e, chooseEdition);
    U.renderVariants(e, state.variant, key => { state.variant = key; refresh(); });
    U.renderLogo(e, state.logo);
    $('transporter-note').textContent = U.transporterNote(v);
    $('opt-transporter').hidden = false;
    U.showBeta(v, e);
    U.showChangelog(e);
    $('options').hidden = false;
    $('download').hidden = false;
    refresh();
  }

  function refresh() {
    const v = state.version, e = state.edition;
    U.markVariant(state.variant);
    U.markLogo(state.logo);
    const b = choice();
    const info = $('bps-info');
    info.textContent = '';
    const rows = [
      ['需要的原版', v.noIntro], ['原版 MD5', v.srcMd5],
      ['版本', (e.title ? U.editionName(v, e) : v.name) + (e.variants.length > 1 ? ` · ${e.variants.find(x => x.key === state.variant).label}` : '') +
        (e.logo ? ` · logo：${U.LOGO_NAMES[state.logo]}` : '')],
      ['补丁', `${b.name}（${Math.round(b.size / 1024)} KB）`], ['打完后 MD5', b.md5],
      ['汉化版本', U.chsLabel(v, e)],
    ];
    for (const [k, val] of rows)
      info.append(el('dt', { textContent: k }), el('dd', {}, /MD5/.test(k) ? el('code', { textContent: val }) : val));
    $('btn-bps').textContent = $('transporter').checked
      ? '下载 BPS 补丁 + 虚拟传送地区设置（.zip）' : `下载 BPS 补丁（${b.name}）`;
  }

  function readme(v, e, b) {
    const tr = U.TRANSPORTER[v.region];
    return [
      `${e.title ? U.editionName(v, e) : '宝可梦 ' + v.name} 汉化 BPS 补丁（${U.chsLabel(v, e)}）`, '',
      `1. 准备原版 ROM：${v.noIntro}`, `   MD5 ${v.srcMd5}`,
      `2. 用 Floating IPS、RomPatcher.js 等工具把 ${b.name} 打到原版 ROM 上。原版不对时补丁工具会拒绝。`,
      `3. 打完后的 ROM 的 MD5 应为 ${b.md5}`, '',
      `宝可梦虚拟传送：把 luma 文件夹拷到 SD 卡根目录，luma/titles/${U.TRANSPORTER_TITLE}/locale.txt 让虚拟传送以${tr.env}环境运行，`,
      `${tr.consoles}3DS 需要它，否则传到第七世代的宝可梦会被判定为地区不合法；${tr.skip} 3DS 不需要。`,
      '需要在 Luma3DS 设置中开启 “Enable game patching”。同一台 3DS 上虚拟传送只能设成一个地区。', '',
      ...(e.beta ? [`${U.chsLabel(v, e)}：`, ...U.betaNotes(v).map(t => '- ' + t), ''] : []),
    ].join('\r\n');
  }

  U.onLogo(key => {
    if (!state) return;
    state.logo = key;
    refresh();
  });
  $('transporter').addEventListener('change', () => state && refresh());

  $('btn-bps').addEventListener('click', async () => {
    if (!state) return;
    const v = state.version, e = state.edition, b = choice();
    $('btn-bps').disabled = true;
    try {
      const patch = await U.fetchBytes(b.file);
      if (!$('transporter').checked) { U.download(patch, b.name); return; }
      const zip = Patcher.makeZip([
        { name: '说明.txt', data: new TextEncoder().encode(readme(v, e, b)) },
        { name: b.name, data: patch },
        { name: 'luma/', data: new Uint8Array(0) },
        { name: 'luma/titles/', data: new Uint8Array(0) },
        { name: `luma/titles/${U.TRANSPORTER_TITLE}/`, data: new Uint8Array(0) },
        { name: `luma/titles/${U.TRANSPORTER_TITLE}/locale.txt`, data: await U.transporterLocale(v) },
      ]);
      U.download(zip, b.name.replace(/\.bps$/, '_transporter.zip'), 'application/zip');
    } catch (err) {
      alert('出错了：' + err.message);
    } finally {
      $('btn-bps').disabled = false;
    }
  });

  // ---------- all the BPS patches of this site in one zip, with a guide ----------
  function bpsDescription(v, e, b) {
    const parts = [e.title ? U.editionName(v, e) : v.name];
    if (e.variants.length > 1) parts.push(e.variants.find(x => x.key === b.variant).label);
    if (e.logo) parts.push(`logo：${U.LOGO_NAMES[b.logo]}`);
    return parts.join(' · ');
  }

  function allReadme(entries) {
    const lines = ['宝可梦 第一、二世代 汉化 BPS 补丁合集', '',
      '用法：用 Floating IPS、RomPatcher.js 等支持 BPS 的工具，把补丁打到对应的原版 ROM 上。',
      '每个文件夹对应一个原版，文件夹里的补丁都打在这个原版上。BPS 会核对原版，原版不对时补丁工具会拒绝。',
      '打完后可以核对 ROM 的 MD5。需要 3DS VC 补丁包，请在网页首页拖入原版 ROM。', ''];
    for (const { v, folder, items } of entries) {
      lines.push(`== ${folder}/  （${U.chsLabel(v, v.editions[0])}）`,
        `需要的原版：${v.noIntro}`, `原版 MD5：${v.srcMd5}`, '');
      let last = null;
      for (const { e, b } of items) {
        if (e !== last && (e.notes || []).length) {
          lines.push(`[${e.title ? U.editionName(v, e) : v.name}] ${e.notes.filter(Boolean).join(' ')}`);
          last = e;
        }
        const variant = e.variants.find(x => x.key === b.variant);
        lines.push(`  ${b.name}`);
        // the save version and logo, when the edition has a choice of them
        if (e.variants.length > 1 || e.logo)
          lines.push(`    ${bpsDescription(v, e, b)}` + (variant.note ? `。${variant.note.replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, '$1（$2）')}` : ''));
        lines.push(`    打完后 MD5：${b.md5}`);
      }
      lines.push('');
    }
    return lines.join('\r\n');
  }

  $('btn-all').addEventListener('click', async () => {
    if (!data) return;
    const btn = $('btn-all');
    btn.disabled = true;
    try {
      const entries = U.released().map(v => ({
        v, folder: v.name, items: v.editions.flatMap(e => e.bps.map(b => ({ e, b }))),
      }));
      const total = entries.reduce((n, x) => n + x.items.length, 0);
      const files = [{ name: '说明.txt', data: new TextEncoder().encode(allReadme(entries)) }];
      let done = 0;
      for (const { folder, items } of entries) {
        files.push({ name: folder + '/', data: new Uint8Array(0) });
        for (const { b } of items) {
          $('all-out').textContent = `正在下载补丁… ${++done} / ${total}`;
          files.push({ name: `${folder}/${b.name}`, data: await U.fetchBytes(b.file) });
        }
      }
      const zip = Patcher.makeZip(files);
      U.download(zip, 'pokemon_gen1_gen2_chs_bps.zip', 'application/zip');
      $('all-out').textContent = `已打包 ${total} 个补丁（${(zip.length / 1048576).toFixed(1)} MB）。`;
    } catch (err) {
      $('all-out').textContent = '出错了：' + err.message;
    } finally {
      btn.disabled = false;
    }
  });

  U.init();
  U.loadData().then(d => {
    data = d;
    U.applyJpTexts();
    renderVersions();
  }).catch(err => { $('version-picker').textContent = '载入失败：' + err.message; });

  window.ChsBpsApp = { chooseVersion: id => chooseVersion(data.versions.find(v => v.id === id)) };
})();
