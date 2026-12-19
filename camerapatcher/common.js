'use strict';
// What the patching page (index.html, app.js) and the BPS page (bps.html,
// bps.js) share: versions.json, downloads, the games' cards, the update history.
window.ChsUI = (function () {
  const $ = id => document.getElementById(id);

  function el(tag, props, ...children) {
    const n = document.createElement(tag);
    Object.assign(n, props || {});
    for (const c of children) if (c != null) n.append(c);
    return n;
  }

  let data = null; // versions.json: { updated, updates, games, known }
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

  const kb = n => `${Math.round(n / 1024)} KB`;
  const title = g => `${g.name}（${g.nameJa}）`;

  // a definition list of [key, value]; values of MD5 / CRC32 / SHA-1 / names in <code>
  function infoList(rows) {
    const dl = el('dl', { className: 'info' });
    for (const [k, v] of rows)
      dl.append(el('dt', { textContent: k }),
        el('dd', {}, /MD5|CRC32|SHA-1|文件名|No-Intro/.test(k) ? el('code', { textContent: v }) : v));
    return dl;
  }

  // a game's card: screenshots (original | Chinese), what it is, its notes
  function gameCard(g, extra) {
    const shots = el('div', { className: 'shots' });
    for (const src of g.previews)
      shots.append(el('img', { src, alt: `${g.name}的画面`, loading: 'lazy' }));
    const notes = el('ul');
    for (const t of g.notes) notes.append(el('li', { textContent: t }));
    return el('div', { className: 'game' },
      el('h3', { textContent: title(g) }),
      g.previews.length ? shots : null,
      g.previews.length ? el('p', { className: 'muted', textContent: '左：日文原版　右：汉化版' }) : null,
      el('p', { className: 'muted', textContent: `${g.platform}。汉化版本 ${g.chsVersion}。` }),
      notes, extra || null);
  }

  // the originals this site takes, by their No-Intro names
  function romRows(g) {
    return [['No-Intro', g.noIntro], ['大小', `${g.srcSize / 1024} KB（${g.srcSize} 字节）`],
      ['CRC32', g.srcCrc32], ['MD5', g.srcMd5], ['SHA-1', g.srcSha1]];
  }

  // ---------- when the site was last built, and its update history (SITE_UPDATES.md) ----------
  function localTime(iso) { // yyyy-mm-dd hh:mm, in the visitor's time zone
    const d = new Date(iso), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function renderUpdates() {
    if (!data.updated || !$('updated')) return;
    $('updated').textContent = `（${localTime(data.updated)} 更新）`;
    $('updated').hidden = false;
    for (const u of data.updates) {
      const list = el('ul');
      for (const t of u.items) list.append(el('li', { textContent: t }));
      $('updates-body').append(el('h3', { textContent: localTime(u.time) }), list);
    }
    $('updated').addEventListener('click', () => $('updates').showModal());
    $('updates-close').addEventListener('click', () => $('updates').close());
    // the dialog has no padding, so a click on itself is one on the backdrop
    $('updates').addEventListener('click', e => { if (e.target === $('updates')) $('updates').close(); });
  }

  return { $, el, loadData, fetchBytes, download, kb, title, infoList, gameCard, romRows, renderUpdates };
})();
