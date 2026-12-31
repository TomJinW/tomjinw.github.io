'use strict';
// What the patching page (index.html, app.js) and the BPS page (bps.html,
// bps.js) share: versions.json, the edition / save version / logo pickers with
// their pictures, the changelogs, the original ROMs' list.
window.ChsUI = (function () {
  const $ = id => document.getElementById(id);

  function el(tag, props, ...children) {
    const n = document.createElement(tag);
    Object.assign(n, props || {});
    for (const c of children) if (c != null) n.append(c);
    return n;
  }

  const LOGO_NAMES = { '00': '精灵宝可梦', 'a0': '宝可梦' };
  const REGION_NAMES = { jp: '日版汉化', us: '美版汉化' };
  // The Poké Transporter's Luma3DS locale (luma/titles/00040000000C9C00/locale.txt,
  // "RRR LL CC SS": region, language, country, state; Luma's loadTitleLocaleConfig):
  // it has to run in the region of the VC game, so a 3DS of another region needs one.
  // The VC games themselves need none.
  const TRANSPORTER = {
    jp: { locale: 'JPN JP JP 00', env: '日版、日语', consoles: '美版、欧版、韩版、港台版或神游（国行）', skip: '日版' },
    us: { file: 'patches/transporter/locale.txt', env: '美版、英文', consoles: '日版、韩版、港台版或神游（国行）', skip: '美版、欧版' },
  };
  const TRANSPORTER_TITLE = '00040000000C9C00';
  // 日版汉化 v0.9.0 预览版
  const chsLabel = (v, e) => `${REGION_NAMES[v.region]} ${e.chsVersion}${e.beta ? ' 预览版' : ''}`;
  const isGen1 = v => ['red', 'green', 'blue', 'yellow'].includes(v.game);
  // 精灵宝可梦·绿 · 彩色（Gen2 图像）
  const editionName = (v, e) => (e.title || v.name) + (e.style && e.style !== '原版' ? ` · ${e.style}` : '');
  const transporterNote = v => {
    const tr = TRANSPORTER[v.region];
    return `让虚拟传送以${tr.env}环境运行。只有${tr.consoles}3DS 需要；${tr.skip} 3DS 不要勾选。`;
  };
  async function transporterLocale(v) {
    const tr = TRANSPORTER[v.region];
    return tr.file ? fetchBytes(tr.file) : new TextEncoder().encode(tr.locale);
  }

  let data = null; // versions.json: { changelogs, versions }
  async function loadData() {
    if (!data) {
      const r = await fetch('versions.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error('versions.json: HTTP ' + r.status);
      data = await r.json();
    }
    return data;
  }

  async function fetchBytes(path) {
    const r = await fetch(path, { cache: 'no-cache' });
    if (!r.ok) throw new Error(path + ': HTTP ' + r.status);
    return new Uint8Array(await r.arrayBuffer());
  }

  function download(bytes, name, type) {
    const url = URL.createObjectURL(new Blob([bytes], { type: type || 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // the originals this site takes: Gen 1 before Gen 2; in each, Japanese before US
  const GAME_ORDER = ['red', 'green', 'blue', 'yellow', 'gold', 'silver', 'crystal'];
  const romRank = v => (GAME_ORDER.indexOf(v.game) < 4 ? 0 : 100) + (v.region === 'jp' ? 0 : 10) + GAME_ORDER.indexOf(v.game);
  const released = () => data.versions.filter(x => x.released !== false).sort((a, b) => romRank(a) - romRank(b));

  // ---------- the edition (US-based Gen 1: several games from one original) ----------
  // v, e: the version and its edition shown; choose(edition): another one picked
  function renderEditions(v, e, choose) {
    const titles = [...new Set(v.editions.map(x => x.title))];
    $('opt-edition').hidden = v.editions.length < 2;
    if (v.editions.length < 2) return;
    $('edition-intro').textContent = isGen1(v)
      ? '所有版本都基于美版程序：可以和国际版及基于国际版的汉化版联机，不能和日文版联机，也不能直接继承日文版存档。'
      : '';
    const box = $('titles');
    box.textContent = '';
    for (const t of titles) {
      const first = v.editions.find(x => x.title === t);
      const b = el('button', { type: 'button', className: 'logo' + (t === e.title ? ' on' : '') },
        first.preview ? el('img', { src: first.preview, alt: `${t} 的标题画面` }) : null, el('div', { textContent: t }));
      b.addEventListener('click', () => {
        if (t === e.title) return;
        // keep the style if this game has it
        choose(v.editions.find(x => x.title === t && x.style === e.style) || first);
      });
      box.appendChild(b);
    }
    $('edition-note').textContent = e.notes[0] || '';
    const styles = v.editions.filter(x => x.title === e.title);
    $('opt-style').hidden = styles.length < 2;
    const sbox = $('styles');
    sbox.textContent = '';
    for (const x of styles) {
      const input = el('input', { type: 'radio', name: 'style', value: x.key, checked: x.key === e.key });
      input.addEventListener('change', () => choose(x));
      sbox.appendChild(el('label', { className: 'radio' + (x.key === e.key ? ' on' : '') }, input,
        el('span', { textContent: x.style }, el('small', { textContent: x.notes[1] || '' }))));
    }
    if (styles.length < 2) $('edition-note').textContent += ' ' + (e.notes[1] || '');
    // a picture of the selected style (the color-switchable Yellow's three palettes)
    $('style-image').hidden = !e.styleImage;
    if (e.styleImage) {
      $('style-image-img').src = e.styleImage;
      $('style-image-img').alt = `${e.style}的效果图`;
      $('style-image-caption').textContent = `${e.style}：设置画面里的「色彩」从左到右依次为日版、黑白、美版，地图配色随之切换。`;
    }
    // Golbat's Pokédex page in each style of this game: their pics and colors all differ
    const dex = styles.filter(x => x.pokedex);
    $('pokedex').hidden = dex.length < 2;
    const figs = $('pokedex-figs');
    figs.textContent = '';
    for (const x of dex) {
      const fig = el('figure', { className: x.key === e.key ? 'on' : '' },
        el('img', { src: x.pokedex, alt: `${x.style}的大嘴蝠图鉴` }), el('figcaption', { textContent: x.style }));
      fig.addEventListener('click', () => { if (x.key !== e.key) choose(x); });
      figs.appendChild(fig);
    }
    $('pokedex-note').textContent = `${e.title}的大嘴蝠图鉴，点图片也可以切换画面。`;
    $('diff-table').hidden = !isGen1(v);
    $('diff-img').dataset.src = v.game === 'yellow' ? 'previews/diff_yellow.png' : 'previews/diff_rgb.png';
    if ($('diff-table').open) $('diff-img').src = $('diff-img').dataset.src;
  }

  // ---------- save version, logo ----------
  // a note's [text](https://…) becomes a link
  function noteParts(note) {
    const p = note.split(/\[([^\]]+)\]\((https:[^)\s]+)\)/);
    return p.map((t, i) => i % 3 === 0 ? t
      : i % 3 === 1 ? el('a', { textContent: t, href: p[i + 1], target: '_blank', rel: 'noopener' }) : null);
  }
  function renderVariants(e, variantKey, onChange) {
    const box = $('variants');
    box.textContent = '';
    for (const x of e.variants) {
      const input = el('input', { type: 'radio', name: 'variant', value: x.key, checked: x.key === variantKey });
      input.addEventListener('change', () => onChange(x.key));
      box.appendChild(el('label', { className: 'radio' + (x.key === variantKey ? ' on' : '') }, input,
        el('span', { textContent: x.label }, x.note ? el('small', null, ...noteParts(x.note)) : null)));
    }
    $('opt-variant').hidden = e.variants.length < 2;
  }
  function markVariant(variantKey) {
    document.querySelectorAll('#variants .radio').forEach(n =>
      n.classList.toggle('on', n.querySelector('input').value === variantKey));
  }

  function renderLogo(e, logoKey) {
    $('opt-logo').hidden = !e.logo;
    if (e.logo) {
      $('logo-00').src = e.logo.images['00'];
      $('logo-a0').src = e.logo.images['a0'];
    }
    markLogo(logoKey);
  }
  function markLogo(logoKey) {
    document.querySelectorAll('#opt-logo .logo').forEach(b => b.classList.toggle('on', b.dataset.logo === logoKey));
  }
  function onLogo(pick) {
    document.querySelectorAll('#opt-logo .logo').forEach(b => b.addEventListener('click', () => pick(b.dataset.logo)));
  }

  // ---------- the preview release's notice (the Japanese-based translation) ----------
  // plain lines, for the page and for the packages' 说明.txt
  function betaNotes(v) {
    return [
      '游戏可以正常游玩，但可能还有没发现的问题。使用前请备份存档，游戏中也请多留几份存档。',
      `存档可以和同一版本的日版原版直接互换${v.game === 'crystal' ? '（64KB 存档版）' : ''}。`,
      v.game === 'yellow' ? '存档默认适用于日版黄 1.3（包括 3DS VC）。要拿到 1.0～1.2 版使用，请在标题画面按住 ↓+SELECT+B 切换。' : null,
      v.game === 'red' ? '有玩家反映在西尔佛公司和劲敌对战时死机，原因还在确认。打这一场之前请先存档。' : null,
      '通过虚拟传送把宝可梦传到宝可梦银行还没有完整验证，请先用不重要的宝可梦试。',
      '反馈问题时，请写明游戏和汉化版本号（在游戏的设置画面里）、使用的设备（模拟器、烧录卡型号或 3DS）、出问题的地点和操作，最好附上截图和存档。',
    ].filter(Boolean);
  }
  function showBeta(v, e) {
    const box = $('beta');
    box.hidden = !e || !e.beta;
    box.textContent = '';
    if (box.hidden) return;
    const list = el('ul');
    for (const t of betaNotes(v)) list.append(el('li', { textContent: t }));
    box.append(el('h2', { textContent: `${chsLabel(v, e)}：使用前请看` }), list);
  }

  // ---------- changelog of the edition (US-based only), collapsed ----------
  function showChangelog(e) {
    const d = $('changelog');
    d.hidden = !e.changelog;
    if (!e.changelog || d.dataset.key === e.changelog) return;
    d.open = false;
    d.dataset.key = e.changelog;
    delete d.dataset.loaded;
    $('changelog-title').textContent = `美版汉化（${data.changelogs[e.changelog]}）更新说明`;
    $('changelog-body').textContent = '载入中…';
  }
  function hideChangelog() { $('changelog').hidden = true; }

  // ---------- once, on load ----------
  function init() {
    $('changelog').addEventListener('toggle', async () => {
      const d = $('changelog');
      if (!d.open || d.dataset.loaded) return;
      const key = d.dataset.key;
      try {
        const r = await fetch(`patches/changelog/${key}.html`, { cache: 'no-cache' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const html = await r.text(); // made by build_patches.py from the changelogs, escaped
        if (d.dataset.key !== key) return; // another one chosen meanwhile
        $('changelog-body').innerHTML = html;
        d.dataset.loaded = '1';
      } catch (err) {
        $('changelog-body').textContent = '载入失败：' + err.message;
      }
    });
    $('diff-table').addEventListener('toggle', () => {
      if ($('diff-table').open && $('diff-img').src !== new URL($('diff-img').dataset.src, location.href).href)
        $('diff-img').src = $('diff-img').dataset.src;
    });
  }

  // the texts for whether the Japanese-based translation is out (site/ or site_jp/)
  function applyJpTexts() {
    const jp = data.versions.some(v => v.region === 'jp' && v.released !== false);
    document.querySelectorAll('[data-jp]').forEach(n => { n.hidden = (n.dataset.jp === 'out') !== jp; });
  }

  // the originals this site takes, by their No-Intro names
  function renderRomList() {
    const box = $('rom-list');
    if (!box) return;
    box.textContent = '';
    for (const v of released()) {
      const dl = el('dl');
      for (const [k, val] of [['大小', `${v.srcSize / 1024} KB（${v.srcSize} 字节）`], ['CRC32', v.srcCrc32],
                              ['MD5', v.srcMd5], ['SHA-1', v.srcSha1]])
        dl.append(el('dt', { textContent: k }), el('dd', {}, el('code', { textContent: val })));
      box.appendChild(el('div', { className: 'rom' }, el('b', { textContent: v.name }),
        el('code', { className: 'name', textContent: v.noIntro }), dl));
    }
  }

  return {
    $, el, LOGO_NAMES, REGION_NAMES, TRANSPORTER, TRANSPORTER_TITLE, isGen1, editionName, transporterNote,
    transporterLocale, loadData, fetchBytes, download, released, renderEditions, renderVariants, markVariant,
    renderLogo, markLogo, onLogo, chsLabel, betaNotes, showBeta, showChangelog, hideChangelog, init, applyJpTexts, renderRomList,
  };
})();
