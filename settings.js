'use strict';

const SETTINGS_KEY = 'tabSwitcherSettings';

// Back to a fresh install: delete settings and everything stored locally
// (previews, preview index, "setup done"), open the setup and close this tab.
// Done here rather than in the background, so it works even if the background
// is busy or still running older code. Keyboard shortcuts can't be reset by
// an extension and are left as they are.
async function resetExtension() {
  await chrome.storage.sync.remove(SETTINGS_KEY);
  await chrome.storage.local.clear();
  localStorage.clear();
  // Let the background drop its in-memory copies too (fine if it doesn't answer).
  chrome.runtime.sendMessage({ action: 'resetState' }).catch(() => {});
  const me = await new Promise(resolve => chrome.tabs.getCurrent(resolve));
  await chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html'), ...(me ? { index: me.index + 1, windowId: me.windowId } : {}) });
  if (me) chrome.tabs.remove(me.id);
  else window.close();
}
const DEFAULTS = {
  switcherStyle: 'classic',
  searchStyle: 'classic',
  bookmarkStyle: 'classic',
  maxTabs: 'auto',
  showPreviews: true,
  showHints: true,
  previewScale: 100,
  translucent: false,
  panelOpacity: 75,
  dim: 'medium',
  corners: 'medium',
  animations: true,
  previewRefresh: 30,
  hideInternalPages: false,
  theme: 'system',
  highlightColor: '#3b82f6',
  tabTitleLayout: 'header',
  searchHotkey: 'F2',
  directSearch: true,
  bookmarksHotkey: 'F4',
  directBookmarks: true,
  searchCustom: false,   // true: tab search uses its own "search_…" look instead of the Tab Switcher's
  bookmarkCustom: false,
  modifier: 'Alt' // key held for the switcher; follows the browser shortcut, see loadShortcuts()
};
// Radio groups and toggles: the input's name / id is the setting's name.
const CHOICES = ['switcherStyle', 'searchStyle', 'bookmarkStyle', 'theme', 'highlightColor', 'corners', 'dim', 'tabTitleLayout', 'previewRefresh'];
const TOGGLES = ['showHints', 'translucent', 'animations', 'showPreviews', 'hideInternalPages', 'directSearch', 'directBookmarks'];
// What tab search and bookmark search can have their own version of. Stored as "search_corners", "bookmark_corners", …
const LOOK = ['highlightColor', 'corners', 'dim', 'translucent', 'panelOpacity', 'previewScale'];
const PREFIXES = ['', 'search_', 'bookmark_'];
const HOTKEYS = ['F1', 'F2', 'F3', 'F4', 'F6', 'F7', 'F8', 'F9', 'F10', 'F12'];

const $ = id => document.getElementById(id);
let settings = { ...DEFAULTS };
let statusTimer = null;

// The settings a page uses: the Tab Switcher's, with its own look on top when set to Custom.
function lookOf(prefix) {
  if (!prefix || !settings[prefix.slice(0, -1) + 'Custom']) return settings;
  const own = LOOK.filter(k => settings[prefix + k] !== undefined).map(k => [k, settings[prefix + k]]);
  return { ...settings, ...Object.fromEntries(own) };
}

// The Custom rows are copies of the Tab Switcher's own rows.
function addLookRows() {
  document.querySelectorAll('[data-look]').forEach(group => {
    const prefix = group.dataset.look + '_';
    for (const key of LOOK) {
      const row = document.querySelector(`[name="${key}"], #${key}`).closest('.row').cloneNode(true);
      row.dataset.custom = prefix;
      row.querySelectorAll('[name]').forEach(e => { e.name = prefix + e.name; });
      [row, ...row.querySelectorAll('[id]')].forEach(e => { if (e.id) e.id = prefix + e.id; });
      if (key === 'previewScale') {
        row.querySelector('.name').textContent = 'Size';
        row.querySelector('small').textContent = 'Card size in Classic, window size in the other styles';
      }
      group.append(row);
    }
  });
}

function fillHotkeySelect(select) {
  for (const key of HOTKEYS) {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = key;
    select.append(opt);
  }
}

function applyLook() {
  localStorage.theme = settings.theme; // for theme.js
  const dark = settings.theme === 'dark' ||
    (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.setProperty('--accent', settings.highlightColor);
  document.documentElement.style.setProperty('--knob', settings.highlightColor === '#e5e5e5' ? '#222' : '#fff');
  document.querySelectorAll('[data-capture="button"]').forEach(b => { b.disabled = !settings.showPreviews; });
  renderPreviews(dark);
}

// ---------------------------------------------------------------- live preview

const rects = (fill, ...list) => list.map(([x, y, w, h, r = 1]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`).join('');
const shot = body => `<svg viewBox="0 0 150 94" preserveAspectRatio="xMidYMin slice">${body}</svg>`;
// Example tabs: title, icon color, drawn page
const TABS = [
  ['Lisbon in four days', '#b8553a', '<path fill="#f1ede4" d="M0 0h150v94H0z"/><path fill="#e9b17c" d="M0 0h150v44H0z"/><circle cx="112" cy="18" r="8" fill="#fbe6bd"/><path d="M0 44V30l14-8 14 8v-6l16-8 16 8v10l18-9 18 9v-4l14-7 14 7v14z" fill="#b8553a"/>' + rects('#3a332b', [12, 54, 70, 6]) + rects('#bdb4a5', [12, 68, 124, 3], [12, 75, 116, 3], [12, 82, 90, 3])],
  ['Inbox (12) – Mail', '#2f7fb8', '<path fill="#fff" d="M0 0h150v94H0z"/>' + rects('#2f7fb8', [0, 0, 150, 13, 0], [5, 20, 22, 7, 2]) + rects('#8fbcdc', [38, 4, 66, 5, 2]) + rects('#b9c6d0', [6, 33, 18, 3], [6, 41, 14, 3], [6, 49, 17, 3]) + [60, 48, 64, 40, 58, 50].map((w, i) => rects(['#c33d2a', '#3f8f76', '#d9772e'][i % 3], [39, 19 + i * 12, 5, 5, 2.5]) + rects('#3a444c', [48, 20 + i * 12, 22, 3]) + rects('#c3ccd3', [76, 20 + i * 12, w, 3])).join('')],
  ['Weeknight pasta', '#d9772e', '<path fill="#fbf6ea" d="M0 0h150v94H0z"/><path fill="#5d7a4e" d="M0 0h150v54H0z"/><circle cx="75" cy="28" r="23" fill="#f7f2e6"/><circle cx="75" cy="28" r="16" fill="#e8b23f"/><path d="M63 28c4-9 20-9 24 0M65 34c5-7 16-6 20-1M67 21c5 5 12 4 16 0" fill="none" stroke="#c98d22" stroke-width="1.600"/><g fill="#c33d2a"><circle cx="70" cy="27" r="3.400"/><circle cx="80" cy="33" r="3.400"/><circle cx="80" cy="22" r="2.600"/></g>' + rects('#3a332b', [12, 62, 60, 6]) + rects('#cdc3ae', [12, 75, 122, 3], [12, 82, 96, 3])],
  ['Week 32 board', '#3f8f76', '<path fill="#e6efeb" d="M0 0h150v94H0z"/>' + rects('#3f8f76', [0, 0, 150, 12, 0]) + rects('#d2e0da', [7, 18, 42, 70, 3], [54, 18, 42, 70, 3], [101, 18, 42, 70, 3]) + rects('#fff', [10, 27, 36, 16, 2], [10, 46, 36, 12, 2], [10, 61, 36, 16, 2], [57, 27, 36, 20, 2], [57, 50, 36, 14, 2], [104, 27, 36, 14, 2]) + rects('#d9772e', [13, 30, 12, 3], [60, 53, 12, 3], [107, 30, 12, 3])],
  ['Weekly report', '#4a9a7c', '<path fill="#182420" d="M0 0h150v94H0z"/><path d="M10 66 30 54l18 6 20-20 20 8 18-22 34-6v58H10z" fill="#27493d"/><path d="M10 66 30 54l18 6 20-20 20 8 18-22 34-6" fill="none" stroke="#6fc3a0" stroke-width="2"/>'],
  ['Week planner', '#2f7fb8', '<path fill="#fff" d="M0 0h150v94H0z"/><path d="M8 20h134M35 20v68M62 20v68M89 20v68M116 20v68" stroke="#e3e7ea"/>' + rects('#3a444c', [8, 8, 44, 5]) + rects('#f0c987', [10, 26, 23, 18, 2], [64, 54, 23, 22, 2]) + rects('#a9cbe6', [37, 38, 23, 26, 2], [118, 48, 23, 18, 2]) + rects('#e8b3a4', [91, 32, 23, 30, 2])],
  ['Night drive – Music', '#c4517a', '<path fill="#241a24" d="M0 0h150v94H0z"/>' + rects('#c4517a', [12, 12, 42, 42, 3]) + '<circle cx="33" cy="33" r="13" fill="#f0b48a"/>' + rects('#eadfe6', [62, 20, 58, 7], [62, 33, 36, 4]) + rects('#6d5868', [12, 64, 120, 3], [12, 72, 104, 3], [12, 80, 112, 3])],
  ['Trail map – Outdoors', '#5c8a3e', '<path fill="#dfe6cc" d="M0 0h150v94H0z"/><path d="M0 60q40-30 70-6t80-20v60H0z" fill="#c3d3a4"/><path d="M95 0q-6 30 14 42t41 8V0z" fill="#9cc4d6"/><path d="M14 80q20-30 44-26t40 2 30-30" fill="none" stroke="#c9502f" stroke-width="2.500" stroke-dasharray="4 3"/>'],
  ['switcher.js – Editor', '#7a7f8a', '<path fill="#1c1f24" d="M0 0h150v94H0z"/><path fill="#15171b" d="M0 0h30v94H0z"/>' + rects('#d9954e', [38, 12, 26, 4], [46, 28, 30, 4], [46, 60, 20, 4]) + rects('#7f9cc0', [68, 12, 40, 4], [46, 20, 52, 4], [54, 36, 60, 4], [54, 44, 38, 4]) + rects('#8fae7c', [80, 28, 34, 4], [70, 60, 46, 4], [54, 52, 50, 4])],
  ['How bridges work', '#b03a30', '<path fill="#f4f4f4" d="M0 0h150v94H0z"/>' + rects('#8fb4cc', [8, 8, 96, 56, 3]) + '<path d="M8 50h96v14H8z" fill="#4c7690"/><path d="M8 46h96M34 24v30M78 24v30M8 44Q22 42 34 24q22 34 44 0 12 18 26 20" fill="none" stroke="#a83b2c" stroke-width="2"/>' + rects('#33383d', [8, 70, 70, 5]) + rects('#c9cfd4', [112, 8, 30, 17, 2], [112, 30, 30, 17, 2], [112, 52, 30, 17, 2])]
];
const FOLDER = '<svg viewBox="0 0 16 16" fill="none" stroke="#d9a23f" stroke-width="1.2" stroke-linejoin="round"><path d="M1.5 4.500a1 1 0 0 1 1-1H6L7.500 5h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z"/></svg>';
// Example bookmarks: title, icon color ('' = folder), address or count, location
const BOOKMARKS = [
  ['Work', '', '5 bookmarks', 'Bookmarks bar'], ['Launch checklist', '#2f6fb8', 'docs.example.com', 'Bookmarks bar / Work'],
  ['Sprint board', '#3f8f76', 'planner.example.io', 'Bookmarks bar / Work'], ['Inbox', '#2f7fb8', 'mail.example.com', 'Bookmarks bar / Work'],
  ['Q3 report', '#4a9a7c', 'analytics.example.com', 'Bookmarks bar / Work'], ['Team calendar', '#b8553a', 'calendar.example.com', 'Bookmarks bar / Work'],
  ['Workouts', '', '2 bookmarks', 'Bookmarks bar'], ['Running plan', '#d9772e', 'maps.example.org', 'Bookmarks bar / Workouts']
];

const REPORTS = [['Q3 report', '#4a9a7c'], ['Q2 report', '#4a9a7c'], ['Yearly report', '#c4517a']];

function renderPreviews(dark) {
  const style = settings.switcherStyle;
  const icon = color => color ? `<i style="background:${color}"></i>` : FOLDER;
  const card = (sel, head, body, attr = '') => `<div class="pv-card${sel ? ' sel' : ''}"${attr}><div class="pv-head">${head}</div>${body}</div>`;
  const page = t => `<div class="pv-thumb">${shot(t[2])}</div>`;
  const caption = (title, sub) => `<div class="pv-cap">${title}<small>${sub}</small></div>`;
  const hints = (list, end = '') => '<div class="pv-hints">' + list.map(([k, label]) => `<span><kbd>${k}</kbd>${label}</span>`).join('') + (end && `<em>${end}</em>`) + '</div>';
  const search = (text, right) => `<div class="pv-search"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="7" cy="7" r="4.500"/><path d="m10.500 10.500 3.500 3.500"/></svg><span>${text}</span>${right}</div>`;
  const cards = (cols, html) => `<div class="pv-cards" style="--cols:${cols}">${html}</div>`;

  // Hotkeys come from storage: only ever show ones we offer.
  const key = name => HOTKEYS.includes(settings[name]) ? settings[name] : DEFAULTS[name];
  const searchKey = key('searchHotkey');
  const bookmarksKey = key('bookmarksHotkey');
  document.querySelectorAll('[data-hotkey]').forEach(k => { k.textContent = key(k.dataset.hotkey); });

  const rows = settings.maxTabs === 'auto3' ? 3 : settings.maxTabs === 'auto2' ? 2 : 1;
  const cols = rows === 2 ? 5 : 4;
  const switcherHints = hints([['Release', 'switch'], ['Tab', 'next'], [rows > 1 && style !== 'stack' ? '← ↑ → ↓' : '← →', 'move'], [searchKey, 'search'], ['Del', 'close'], ['Esc', 'cancel']]);
  let switcher;
  if (style === 'stack') {
    switcher = TABS.slice(1, 7).map((t, d) => card(!d, `${icon(t[1])}<span>${t[0]}</span>${d ? '' : `<small>2 / ${TABS.length}</small>`}`, d ? '' : page(t), ` style="--d:${d}"`)).join('');
  } else {
    const tabs = TABS.slice(0, rows * cols);
    switcher = cards(cols, tabs.map((t, i) => card(i === 1, `${icon(t[1])}<span>${t[0]}</span>`, page(t))).join(''));
    if (style === 'classic') switcher += caption(TABS[1][0], `mail.example.com · 2 / ${tabs.length}`);
  }
  switcher += switcherHints;
  const found = [TABS[2], TABS[3], TABS[4], TABS[5]];
  const week = t => `<mark>Week</mark>${t[0].slice(4)}`;
  const line = (state, color, title, right = '') => `<div class="pv-line ${state}">${icon(color)}<span>${title}</span>${right && `<small>${right}</small>`}</div>`;
  const group = (name, folder) => `<div class="pv-group">${folder ? FOLDER : ''}${name}</div>`;
  const moveOpen = [['↑ ↓', 'move'], ['Enter', 'open']];
  const hosts = ['recipes.example.com', 'planner.example.io', 'analytics.example.com', 'calendar.example.com'];

  const searchPanels = {
    classic: () => search('week', '4 tabs <b>All windows</b>') +
      cards(4, found.map((t, i) => card(i === 1, `${icon(t[1])}<span>${week(t)}</span>`, page(t))).join('')) +
      caption('Week 32 board', 'In window 2 · planner.example.io · 2 / 4') +
      hints([['← ↑ → ↓', 'move'], ['Enter', 'open'], [bookmarksKey, 'bookmarks'], ['Esc', 'close']]),
    split: () => search('week', '4 tabs <b>All windows</b>') +
      `<div class="pv-split"><div class="pv-list">${found.map((t, i) => line(i === 1 ? 'sel' : '', t[1], `${week(t)}<small>${hosts[i]}</small>`, i % 2 ? 'Window 2' : '')).join('')}</div>` +
      card(false, `${icon(found[1][1])}<span>${found[1][0]}</span><small>${hosts[1]} · in window 2</small>`, page(found[1])) + '</div>' +
      hints([...moveOpen, [bookmarksKey, 'bookmarks'], ['Esc', 'close']], '2 / 4'),
    list: () => search('week', '4 tabs <b>All windows</b>') + '<div class="pv-list">' +
      group('This window') + [0, 2].map(i => line(i ? '' : 'sel', found[i][1], week(found[i]), hosts[i])).join('') +
      group('Window 2') + [1, 3].map(i => line('', found[i][1], week(found[i]), hosts[i])).join('') + '</div>' +
      hints([...moveOpen, [bookmarksKey, 'bookmarks'], ['Esc', 'close']], '1 / 4')
  };

  const inFolder = name => BOOKMARKS.filter(b => b[3].endsWith(name));
  const entry = (state, b) => line(state, b[1], b[0], b[1] ? '' : `${parseInt(b[2], 10)} ›`);
  const report = title => title.replace(/report/, '<mark>report</mark>');
  const bookmarkPanels = {
    classic: () => search('/wo<s>rk/</s><kbd>Tab</kbd>', '8 results <b>wo</b>') +
      cards(4, BOOKMARKS.map((b, i) => card(!i, `${icon(b[1])}<span>${b[0]}</span>`,
        `<div class="pv-tile">${b[1] ? `<i style="background:${b[1]}">${b[0][0]}</i>` : FOLDER}<span>${b[2]}</span><span>${b[3]}</span></div>`)).join('')) +
      caption('Work', 'Folder · 5 bookmarks · Bookmarks bar · 1 / 8') +
      hints([['← ↑ → ↓', 'move'], ['Tab', 'open “Work”'], [searchKey, 'tabs'], ['Esc', 'close']]),
    columns: () => search('/Bookmarks bar/Work/', '6 results <b>Work</b>') + '<div class="pv-columns">' +
      [inFolder('bar').map((b, i) => entry(i ? '' : 'path', b)),
        [entry('sel', ['Reports', '', '3']), ...inFolder('Work').map(b => entry('', b))],
        REPORTS.map(b => entry('', b))].map(list => `<div class="pv-list">${list.join('')}</div>`).join('') + '</div>' +
      hints([['↑ ↓', 'move'], ['→', 'open folder'], ['←', 'back'], ['Enter', 'open'], ['Esc', 'close']], 'Bookmarks bar › Work'),
    folders: () => search('report', '4 results <b>Bookmarks</b>') + '<div class="pv-list">' +
      group('Bookmarks bar › Work › Reports', true) + REPORTS.map((b, i) => line(i ? '' : 'sel', b[1], report(b[0]), 'analytics.example.com')).join('') +
      group('Bookmarks bar › News', true) + line('', '#2f7fb8', report('Weather report'), 'weather.example.com') + '</div>' +
      hints([...moveOpen, [searchKey, 'tabs'], ['Esc', 'close']], '1 / 4')
  };
  const styles = { general: style, 'tab-search': settings.searchStyle, 'bookmark-search': settings.bookmarkStyle };
  const panels = {
    general: switcher,
    'tab-search': searchPanels[settings.searchStyle](),
    'bookmark-search': bookmarkPanels[settings.bookmarkStyle]()
  };
  document.querySelectorAll('[data-classic]').forEach(e => { e.hidden = settings[e.dataset.classic] !== 'classic'; });
  document.querySelectorAll('[data-columns]').forEach(e => { e.hidden = settings.bookmarkStyle !== 'columns'; });

  const over = style === 'arc' && rows === 1 && settings.tabTitleLayout !== 'footer';
  document.querySelectorAll('.win').forEach(win => {
    const main = win.dataset.preview === 'general';
    const look = lookOf({ 'tab-search': 'search_', 'bookmark-search': 'bookmark_' }[win.dataset.preview]);
    win.style.setProperty('--accent', look.highlightColor);
    win.className = ['win', dark ? 'dark' : 'light', 'dim-' + look.dim, 'corners-' + look.corners,
      `style-${styles[win.dataset.preview]}`, main ? `rows-${rows}` : styles[win.dataset.preview] !== 'classic' && 'flat', main && over && 'titles-over',
      look.translucent && 'translucent', settings.showHints === false && 'no-hints',
      settings.tabTitleLayout === 'footer' && 'title-below', !settings.showPreviews && 'no-shots'].filter(Boolean).join(' ');
    win.style.setProperty('--alpha', look.translucent ? look.panelOpacity / 100 : 1);
    if (win._panel === panels[win.dataset.preview]) return; // same content: the classes above did it
    win._panel = panels[win.dataset.preview];
    win.innerHTML = '<div class="pv-bar"><u></u><u></u><u></u><span>fieldnotes.example/lisbon-in-four-days</span></div>' +
      '<div class="pv-page"><b>Lisbon in four days</b><p>Start early in Alfama, before the trams fill up. The light comes over the river first and works its way uphill, street by street.</p><p>Follow the 28 line on foot instead of riding it. You will pass the same viewpoints, with time to stop at each one, and coffee is never more than a corner away.</p><p>Spend the second day in Belém. Go to the tower first, then walk back along the water while the queues move the other way.</p><p>Keep the last afternoon free. The ferry to Cacilhas takes ten minutes, and the view back over the city is the best one there is.</p></div>' +
      `<div class="pv-panel${document.documentElement.classList.contains('ready') ? ' swap' : ''}">${panels[win.dataset.preview]}</div>`;
  });

  for (const p of PREFIXES) {
    const look = lookOf(p);
    $(p + 'opacityRow').classList.toggle('disabled', !look.translucent);
    $(p + 'panelOpacity').disabled = !look.translucent;
  }
  document.querySelectorAll('[data-custom]').forEach(row => { row.hidden = !settings[row.dataset.custom.slice(0, -1) + 'Custom']; });
  $('maxTabsDesc').textContent = style === 'stack'
    ? 'Stack has no rows: it holds your 12 most recent tabs, or the number you pick'
    : 'Most recent first, from all windows. As many as fit your screen';
}

function choose(name, value) {
  document.querySelectorAll(`input[name="${name}"]`).forEach(i => { i.checked = i.value === String(value); });
}

function render() {
  const known = (name, value) => [...document.querySelectorAll(`input[name="${name}"]`)].some(i => i.value === String(value));
  for (const name of CHOICES) {
    if (!known(name, settings[name])) settings[name] = DEFAULTS[name];
    choose(name, settings[name]);
  }
  for (const id of TOGGLES) $(id).checked = !!settings[id];
  const number = !known('maxTabs', settings.maxTabs);
  choose('maxTabs', number ? 'number' : settings.maxTabs);
  $('maxTabsNumberBox').hidden = !number;
  $('maxTabsNumber').value = number ? String(settings.maxTabs) : '10';
  for (const p of PREFIXES) {
    const look = lookOf(p);
    if (p) {
      choose(p.slice(0, -1) + 'Custom', !!settings[p.slice(0, -1) + 'Custom']);
      for (const name of ['highlightColor', 'corners', 'dim']) choose(p + name, look[name]);
      $(p + 'translucent').checked = !!look.translucent;
    }
    for (const id of ['panelOpacity', 'previewScale']) {
      $(p + id).value = look[id];
      $(p + id + 'Value').textContent = `${look[id]}%`;
    }
  }
  $('searchHotkey').value = settings.searchHotkey;
  $('bookmarksHotkey').value = settings.bookmarksHotkey;
  applyLook();
}

function flash(text) {
  $('status').textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('status').textContent = ''; }, 1800);
}

// Split and Stack show previews large: say so when the saved ones are too small for that.
async function updateNotices() {
  const r = await chrome.runtime.sendMessage({ action: 'lowShots' }).catch(() => null);
  const count = (r && r.count) || 0;
  document.querySelectorAll('[data-notice]').forEach(n => {
    n.hidden = !count || !settings.showPreviews || settings[n.dataset.notice] !== n.dataset.style;
    n.querySelector('[data-notice-title]').textContent = lowText(count);
  });
  return count;
}

const lowText = count => count === 1 ? '1 preview is low quality' : `${count} previews are low quality`;

async function clearPreviews() {
  const r = await chrome.runtime.sendMessage({ action: 'clearShots' }).catch(() => null);
  flash(r && r.ok ? 'Previews cleared' : 'Could not clear');
  updateNotices();
}

// Just picked Split or Stack: ask what to do with the small previews.
async function askAboutPreviews(style) {
  const dialog = $('lowDialog');
  const count = await updateNotices();
  if (!count || !settings.showPreviews || dialog.open) return;
  $('lowTitle').textContent = lowText(count);
  $('lowStyle').textContent = style;
  dialog.returnValue = '';
  dialog.showModal();
}

// Stored settings, with anything not offered any more replaced.
function adopt(stored) {
  settings = { ...DEFAULTS, ...stored };
  delete settings.tabSwitcherHotkey; // obsolete key from v0.1
  // 16 / 20 were removed: anything not offered any more becomes Auto.
  if (!['auto', 'auto2', 'auto3', '4', '6', '8', '10', '12'].includes(String(settings.maxTabs))) settings.maxTabs = 'auto';
  if (!HOTKEYS.includes(settings.searchHotkey)) settings.searchHotkey = DEFAULTS.searchHotkey;
  if (!HOTKEYS.includes(settings.bookmarksHotkey)) settings.bookmarksHotkey = DEFAULTS.bookmarksHotkey;
}

async function save(patch) {
  settings = { ...settings, ...patch };
  applyLook();
  updateNotices();
  try {
    await chrome.storage.sync.set({ [SETTINGS_KEY]: settings });
    flash('Saved');
  } catch (err) {
    flash('Could not save');
    console.error(err);
  }
}

// Chrome's shortcuts page refuses Ctrl+Tab, but the page's own (undocumented) API accepts it.
// Extensions can't call it, so the user pastes this into that page's console.
const CTRL_TAB_OFF = 'Replaces Chrome’s own Ctrl+Tab. Chrome only allows it through a one-time manual step';
const CTRL_TAB_CODE = [['toggle-tab-switcher', 'Ctrl+Tab'], ['toggle-tab-switcher-reverse', 'Ctrl+Shift+Tab']]
  .map(([commandName, keybinding]) => `chrome.developerPrivate.updateExtensionCommand(${JSON.stringify({ extensionId: chrome.runtime.id, commandName, keybinding })});`).join('\n');

let ctrlTabOn = false;

// The steps to turn it on, or to revert it when it's on.
function showCtrlTabSteps(open) {
  $('ctrlTabSteps').hidden = !open || ctrlTabOn;
  $('ctrlTabRevert').hidden = !open || !ctrlTabOn;
  $('ctrlTabBtn').setAttribute('aria-expanded', String(open));
  $('ctrlTabBtn').setAttribute('aria-controls', ctrlTabOn ? 'ctrlTabRevert' : 'ctrlTabSteps');
  $('ctrlTabBtn').textContent = open ? 'Hide steps' : ctrlTabOn ? 'Revert' : 'Show steps';
}

async function loadShortcuts() {
  try {
    const commands = await chrome.commands.getAll();
    const byName = Object.fromEntries(commands.map(c => [c.name, c.shortcut || '']));
    const keycaps = (id, name) => {
      $(id).replaceChildren(...(byName[name] ? byName[name].split('+') : ['Not set']).map(key => {
        const kbd = document.createElement('kbd');
        kbd.textContent = key;
        return kbd;
      }));
    };
    keycaps('shortcutForward', 'toggle-tab-switcher');
    keycaps('shortcutBackward', 'toggle-tab-switcher-reverse');
    keycaps('shortcutSearch', 'search-mode');
    keycaps('shortcutBookmarks', 'bookmarks-mode');

    const keys = (byName['toggle-tab-switcher'] || 'Alt+Q').split('+');
    const tap = keys[keys.length - 1];
    document.querySelectorAll('[data-mod]').forEach(e => { e.textContent = keys[0]; });
    document.querySelectorAll('[data-tap]').forEach(e => { e.textContent = tap; });
    $('tapKey').hidden = tap === 'Tab'; // Tab is listed right next to it
    // Either one: the steps to revert stay until both are changed.
    const on = byName['toggle-tab-switcher'] === 'Ctrl+Tab' || byName['toggle-tab-switcher-reverse'] === 'Ctrl+Shift+Tab';
    if (on !== ctrlTabOn) {
      ctrlTabOn = on;
      $('ctrlTabDesc').textContent = on ? 'On. Revert to go back to Alt+Q and Chrome’s own Ctrl+Tab' : CTRL_TAB_OFF;
      showCtrlTabSteps(false);
    }
    // Pages load the switcher early when this key goes down.
    const modifier = keys[0] === 'Ctrl' ? 'Control' : 'Alt';
    if (modifier !== settings.modifier) save({ modifier });
  } catch (_) { /* ignore */ }
}

function openShortcutsPage() {
  const isEdge = navigator.userAgent.includes('Edg/');
  chrome.tabs.create({ url: isEdge ? 'edge://extensions/shortcuts' : 'chrome://extensions/shortcuts' });
}

// Only the user can let an extension run on file:// pages, on its details page.
function openDetailsPage() {
  const isEdge = navigator.userAgent.includes('Edg/');
  chrome.tabs.create({ url: `${isEdge ? 'edge' : 'chrome'}://extensions/?id=${chrome.runtime.id}` });
}

async function loadFileAccess() {
  const on = await chrome.extension.isAllowedFileSchemeAccess();
  $('fileAccessOn').hidden = !on;
  $('fileAccessBtn').hidden = on;
  if (on) $('fileAccessDesc').textContent = 'PDFs and other files opened from your computer';
}

document.addEventListener('DOMContentLoaded', async () => {
  addLookRows();
  fillHotkeySelect($('searchHotkey'));
  fillHotkeySelect($('bookmarksHotkey'));

  // Sidebar navigation
  const nav = document.querySelectorAll('.rail [data-section]');
  nav.forEach(item => item.addEventListener('click', () => {
    nav.forEach(i => {
      i.classList.toggle('on', i === item);
      if (i === item) i.setAttribute('aria-current', 'page'); else i.removeAttribute('aria-current');
    });
    document.querySelectorAll('.section').forEach(s => {
      s.classList.toggle('active', s.id === item.dataset.section);
      s.classList.toggle('enter', s.id === item.dataset.section); // fades in, but not when the page opens
    });
    scrollTo(0, 0);
  }));

  // The "Change" buttons and the shortcut keys themselves (Alt+Q, …) open the browser's shortcuts page.
  document.querySelectorAll('[data-open-shortcuts]').forEach(btn => btn.addEventListener('click', openShortcutsPage));

  $('fileAccessBtn').addEventListener('click', openDetailsPage);

  // Ctrl+Tab (on a Mac, Chrome names the keys differently and this isn't tested: not offered)
  $('ctrlTabRow').hidden = navigator.platform.startsWith('Mac');
  $('ctrlTabCode').textContent = CTRL_TAB_CODE;
  $('ctrlTabBtn').addEventListener('click', () => showCtrlTabSteps($('ctrlTabBtn').getAttribute('aria-expanded') !== 'true'));
  $('ctrlTabCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(CTRL_TAB_CODE); $('ctrlTabCopy').textContent = 'Copied'; }
    catch (_) { getSelection().selectAllChildren($('ctrlTabCode')); $('ctrlTabCopy').textContent = 'Press Ctrl+C'; }
    setTimeout(() => { $('ctrlTabCopy').textContent = 'Copy the code'; }, 2000);
  });

  // Load
  try {
    const stored = (await chrome.storage.sync.get(SETTINGS_KEY))[SETTINGS_KEY] || {};
    adopt(stored);
    if (stored.maxTabs !== undefined && stored.maxTabs !== settings.maxTabs) chrome.storage.sync.set({ [SETTINGS_KEY]: settings }).catch(() => {});
  } catch (_) { /* defaults */ }
  try {
    render();
    await Promise.all([loadShortcuts(), loadFileAccess()]);
  } finally {
    document.body.offsetWidth; // settle the styles first, so showing the page doesn't animate them
    document.documentElement.classList.add('ready');
  }

  // Changed in the setup or another Settings tab: follow, so saving here doesn't undo it.
  chrome.storage.sync.onChanged.addListener(changes => {
    if (!changes[SETTINGS_KEY]) return;
    adopt(changes[SETTINGS_KEY].newValue);
    render();
    updateNotices();
  });

  // Auto-save on change
  for (const name of CHOICES) {
    document.querySelectorAll(`input[name="${name}"]`).forEach(i => i.addEventListener('change', () =>
      save({ [name]: name === 'previewRefresh' ? Number(i.value) : i.value })));
  }
  for (const [name, value, label] of [['switcherStyle', 'stack', 'Stack'], ['searchStyle', 'split', 'Split']]) {
    document.querySelector(`input[name="${name}"][value="${value}"]`).addEventListener('change', () => askAboutPreviews(label));
  }
  for (const id of TOGGLES) $(id).addEventListener('change', e => save({ [id]: e.target.checked }));
  document.querySelectorAll('input[name="maxTabs"]').forEach(i => i.addEventListener('change', () => {
    $('maxTabsNumberBox').hidden = i.value !== 'number';
    save({ maxTabs: i.value === 'number' ? $('maxTabsNumber').value : i.value });
  }));
  $('maxTabsNumber').addEventListener('change', e => save({ maxTabs: e.target.value }));
  for (const p of PREFIXES) {
    $(p + 'panelOpacity').addEventListener('input', e => {
      $(p + 'panelOpacityValue').textContent = `${e.target.value}%`;
      e.target.closest('.section').querySelector('.win').style.setProperty('--alpha', e.target.value / 100); // live preview while dragging
    });
    $(p + 'previewScale').addEventListener('input', e => { $(p + 'previewScaleValue').textContent = `${e.target.value}%`; });
    for (const id of ['panelOpacity', 'previewScale']) $(p + id).addEventListener('change', e => save({ [p + id]: Number(e.target.value) }));
    if (!p) continue;
    for (const name of ['highlightColor', 'corners', 'dim']) {
      document.querySelectorAll(`input[name="${p + name}"]`).forEach(i => i.addEventListener('change', () => save({ [p + name]: i.value })));
    }
    $(p + 'translucent').addEventListener('change', e => save({ [p + 'translucent']: e.target.checked }));
    const custom = p.slice(0, -1) + 'Custom';
    document.querySelectorAll(`input[name="${custom}"]`).forEach(i => i.addEventListener('change', () => {
      const patch = { [custom]: i.value === 'true' };
      // The first time, start from how the Tab Switcher looks now.
      if (patch[custom]) for (const k of LOOK) if (settings[p + k] === undefined) patch[p + k] = settings[k];
      save(patch);
      render();
    }));
  }

  const hotkeyChange = (field, other) => e => {
    const value = e.target.value;
    if (value === settings[other]) {
      flash('That key is already used');
      e.target.value = settings[field];
      return;
    }
    save({ [field]: value });
  };
  $('searchHotkey').addEventListener('change', hotkeyChange('searchHotkey', 'bookmarksHotkey'));
  $('bookmarksHotkey').addEventListener('change', hotkeyChange('bookmarksHotkey', 'searchHotkey'));

  // "Capture all previews now"
  const showCapture = ({ running, done, total }) => {
    const text = running ? `${done} / ${total}` : (total && done ? `Done · ${done} tabs` : '');
    const each = (part, fn) => document.querySelectorAll(`[data-capture="${part}"]`).forEach(fn);
    each('progress', e => { e.hidden = !running; });
    each('bar', e => { e.style.width = total ? `${Math.round((done / total) * 100)}%` : '0'; });
    each('button', e => { e.textContent = running ? 'Stop' : 'Capture all'; });
    each('text', e => { e.textContent = text; });
    if (!running) updateNotices();
  };
  let lastDone = 0;
  document.querySelectorAll('[data-capture="button"]').forEach(btn => btn.addEventListener('click', async () => {
    const status = await chrome.runtime.sendMessage({ action: 'captureAllStatus' }).catch(() => null);
    chrome.runtime.sendMessage({ action: status && status.running ? 'captureAllStop' : 'captureAll' });
  }));
  document.querySelectorAll('[data-clear-previews]').forEach(btn => btn.addEventListener('click', clearPreviews));
  $('lowDialog').addEventListener('close', e => {
    if (e.target.returnValue === 'clear') clearPreviews();
    else if (e.target.returnValue === 'capture') chrome.runtime.sendMessage({ action: 'captureAll' });
  });
  updateNotices();
  chrome.runtime.onMessage.addListener(msg => {
    if (!msg || msg.action !== 'captureProgress') return;
    if (msg.running) lastDone = msg.done;
    showCapture(msg.running ? msg : { running: false, done: lastDone, total: lastDone });
  });
  chrome.runtime.sendMessage({ action: 'captureAllStatus' }).then(s => s && s.running && showCapture(s)).catch(() => {});

  // "Reset extension": ask first, then reset everything and open the setup.
  const resetDescDefault = $('resetDesc').textContent;
  const showResetIdle = () => {
    $('resetRow').classList.remove('confirming');
    $('resetDesc').textContent = resetDescDefault;
    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.id = 'resetBtn';
    btn.textContent = 'Reset…';
    btn.addEventListener('click', showResetConfirm);
    $('resetControls').replaceChildren(btn);
  };
  const showResetConfirm = () => {
    $('resetRow').classList.add('confirming');
    $('resetDesc').textContent = 'This deletes all your settings and saved previews, and opens the setup. Keyboard shortcuts stay as they are. This can\'t be undone.';
    const cancel = document.createElement('button');
    cancel.className = 'btn';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', showResetIdle);
    const confirm = document.createElement('button');
    confirm.className = 'btn danger';
    confirm.textContent = 'Reset everything';
    confirm.addEventListener('click', async () => {
      confirm.disabled = cancel.disabled = true;
      confirm.textContent = 'Resetting…';
      try {
        await resetExtension(); // this tab closes when it's done
      } catch (err) {
        console.error('Reset failed', err);
        flash('Could not reset');
        showResetIdle();
      }
    });
    $('resetControls').replaceChildren(cancel, confirm);
    cancel.focus();
  };
  $('resetBtn').addEventListener('click', showResetConfirm);

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { loadShortcuts(); updateNotices(); } });
});
