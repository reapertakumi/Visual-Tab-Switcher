// Visual Tab Switcher — switcher UI (ES module, loaded on demand by content.js)
// The overlay, tab search and bookmark search, drawn in a closed shadow root.
//
//  * Selection moves only with the keyboard; hovering only brightens a card and shows its ✕.
//  * Holding the modifier and releasing it switches to the selected tab.
//  * F2 (even while still holding Alt) searches this window's tabs; F4 searches bookmarks.
//
// content.js stays tiny on every page and imports this file the first time
// the switcher is needed (or as soon as Alt is pressed, to be ready in time).

export function createUI(env) {
  'use strict';

  const SETTINGS_KEY = 'tabSwitcherSettings';
  const DEFAULTS = {
    showPreviews: true,
    showHints: true,
    maxTabs: 'auto',        // 'auto' | 'auto2' | 'auto3' (rows) | a number
    switcherStyle: 'classic', // 'classic' | 'arc' | 'stack' (Alt+Q)
    searchStyle: 'classic',   // 'classic' | 'split' | 'list'
    bookmarkStyle: 'classic', // 'classic' | 'columns' | 'folders'
    previewScale: 100,
    // Style
    translucent: false,     // see-through blurred panel (acrylic / vibrancy)
    panelOpacity: 75,       // % when translucent
    dim: 'medium',          // 'none' | 'light' | 'medium' | 'strong'
    corners: 'medium',      // 'square' | 'medium' | 'round'
    animations: true,       // false = no fade, no pop, no transitions, no smooth scrolling
    theme: 'system',
    highlightColor: '#3b82f6',
    tabTitleLayout: 'header',
    searchHotkey: 'F2',
    directSearch: true,
    bookmarksHotkey: 'F4',
    directBookmarks: true
  };
  const ACCENT_NAMES = {
    blue: '#3b82f6', purple: '#8b5cf6', pink: '#ec4899', red: '#ef4444',
    orange: '#f97316', green: '#22c55e', teal: '#14b8a6'
  };
  const RENDER_LIMIT = 150; // most results the search / bookmark grid renders (it scrolls)
  const TAP_WINDOW_MS = 400;
  const FONT = '"Segoe UI Variable Text","Segoe UI",-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",system-ui,sans-serif';
  const HTML_NS = 'http://www.w3.org/1999/xhtml'; // createElement() doesn't make HTML elements in SVG and XML files
  const GLOBE_ICON = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="#8a8a8a" stroke-width="1.2">' +
    '<circle cx="8" cy="8" r="6.4"/><path d="M1.6 8h12.8M8 1.6c2 2.2 2 10.6 0 12.8M8 1.6c-2 2.2-2 10.6 0 12.8"/></svg>'
  );

  // Layout constants (px). Keep in sync with the CSS below.
  const L = {
    gap: 12,          // space between cards
    panelPad: 16,     // panel inner padding
    border: 1,        // panel border
    cardPad: 8,       // card inner padding
    headH: 24,        // favicon + title row
    headGap: 8,       // between title row and thumbnail
    searchH: 54,      // search box + spacing
    captionH: 54,     // selected-tab caption
    hintsH: 45,       // keyboard hints row
    fade: 36          // edge fade (only if the window is resized while open)
  };
  // What Arc changes. It has no caption, and no search box in the way.
  const ARC = { ...L, searchH: 0, captionH: 0, gap: 4, panelPad: 12, cardPad: 6, headH: 20, headGap: 6 };
  const ARC_OVER = { ...ARC, gap: 12, panelPad: 14, cardPad: 0, headH: 0, headGap: 0 }; // titles on the previews
  const STACK = { width: 560, peek: 36, depth: 5, tabs: 12 }; // front card, visible strip of each card behind
  // Search styles made of rows instead of cards.
  const FLAT = ['split', 'list', 'columns', 'folders'];
  const FLAT_WIDTH = { split: 1040, list: 640, columns: 1000, folders: 640 };
  const LINE_H = 44;     // one row (Columns: 38)
  const SIDE_LIMIT = 150; // most rows in the columns next to the current one
  const CARD_SIZE = 220; // card width at 100% "Card size"
  const MAX_CARDS = 9;   // never more than this many per row
  const MAX_ROWS = 6;    // rows in the search / bookmarks grid

  // What tab search and bookmark search can have their own version of ("search_corners", …).
  const LOOK = ['highlightColor', 'corners', 'dim', 'translucent', 'panelOpacity', 'previewScale'];
  let settings = { ...DEFAULTS }; // the current mode's settings
  let looks = { tabs: settings, search: settings, bookmarks: settings };

  // The switcher, tab search and bookmark search each have their own style.
  function styleNow() {
    return S.mode === 'tabs' ? settings.switcherStyle : S.mode === 'search' ? settings.searchStyle : settings.bookmarkStyle;
  }

  const isFlat = () => FLAT.includes(styleNow());

  // Arc with one row and "Tab title: above" puts the titles on the previews.
  function titlesOver() {
    return styleNow() === 'arc' && tabRows() === 1 && settings.tabTitleLayout !== 'footer';
  }

  function metrics() {
    if (styleNow() !== 'arc') return L;
    return titlesOver() ? ARC_OVER : ARC;
  }

  const S = {
    visible: false,
    mode: 'tabs',      // 'tabs' | 'search' | 'bookmarks'
    entry: 'tabs',
    scope: 'window',   // 'window' | 'all'
    held: false,
    maybeHeld: false,  // opened without seeing the modifier go down (see settleHeld)
    tabs: [],
    bookmarks: null,
    currentTabId: null,
    query: '',
    items: [],
    total: 0,
    selected: 0,
    savedSelection: 0,
    dirId: null,       // bookmark folder opened by key or click (its name alone can be ambiguous)
    dirPath: '',       // the search text that stands for it
    busy: false
  };
  const mods = env.mods; // modifier state, tracked by content.js
  const shotCache = new Map();
  const shotRequested = new Set();
  const largeCache = new Map(); // sharp previews for Split and Stack, the last few
  let cards = new Map();
  let ui = null;
  let sheet = null; // parsed once per page, reused every time the switcher opens
  let prevFocus = null;

  // -------------------------------------------------------------------------
  // Plumbing
  // -------------------------------------------------------------------------

  const send = env.send;

  function applySettings(raw) {
    const own = prefix => {
      const r = { ...raw };
      if (r[prefix + 'Custom']) for (const k of LOOK) if (r[`${prefix}_${k}`] !== undefined) r[k] = r[`${prefix}_${k}`];
      return normalize(r);
    };
    looks = { tabs: normalize(raw), search: own('search'), bookmarks: own('bookmark') };
    settings = looks[S.mode];
  }

  function normalize(raw) {
    const s = { ...DEFAULTS, ...(raw || {}) };
    if (raw && raw.accentColor && ACCENT_NAMES[raw.accentColor]) s.highlightColor = ACCENT_NAMES[raw.accentColor];
    if (!/^#[0-9a-f]{6}$/i.test(s.highlightColor)) s.highlightColor = DEFAULTS.highlightColor;
    s.previewScale = Math.min(160, Math.max(60, Number(s.previewScale) || 100));
    s.panelOpacity = Math.min(100, Math.max(30, Number(s.panelOpacity) || 75));
    if (!['none', 'light', 'medium', 'strong'].includes(s.dim)) s.dim = 'medium';
    if (!['square', 'medium', 'round'].includes(s.corners)) s.corners = 'medium';
    if (!['classic', 'arc', 'stack'].includes(s.switcherStyle)) s.switcherStyle = 'classic';
    if (!['classic', 'split', 'list'].includes(s.searchStyle)) s.searchStyle = 'classic';
    if (!['classic', 'columns', 'folders'].includes(s.bookmarkStyle)) s.bookmarkStyle = 'classic';
    if (typeof s.searchHotkey !== 'string' || !s.searchHotkey || s.searchHotkey === 'custom') s.searchHotkey = DEFAULTS.searchHotkey;
    if (typeof s.bookmarksHotkey !== 'string' || !s.bookmarksHotkey || s.bookmarksHotkey === 'custom') s.bookmarksHotkey = DEFAULTS.bookmarksHotkey;
    return s;
  }

  const settingsReady = env.settingsReady.then(applySettings);

  // Each font weight takes about 10 ms to load the first time a page uses it: do it ahead of opening.
  (window.requestIdleCallback || setTimeout)(() => {
    const ctx = new OffscreenCanvas(1, 1).getContext('2d');
    for (const font of [`400 13px ${FONT}`, `500 13px ${FONT}`, `600 13px ${FONT}`, '13px monospace']) {
      ctx.font = font;
      ctx.measureText('Aa1');
    }
  }, { timeout: 50 });

  // -------------------------------------------------------------------------
  // Opening / closing
  // -------------------------------------------------------------------------

  async function openSwitcher({ tabs, currentTabId, currentWindowId, direction }) {
    await settingsReady;
    const back = direction === 'backward';
    if (S.visible) { move(back ? -1 : 1); return false; }

    tabs = Array.isArray(tabs) ? tabs : [];
    const held = mods.alt || mods.ctrl || mods.meta;

    // Tapped and released before we could draw: switch straight away (quick Alt+Q tap).
    if (!held && Date.now() - mods.lastUp < TAP_WINDOW_MS && tabs.length > 1) {
      const target = back ? tabs[Math.min(tabs.length, tabLimit()) - 1] : tabs[1];
      send({ action: 'activateTab', tabId: target.id, windowId: target.windowId });
      return false;
    }

    S.tabs = tabs;
    S.currentTabId = currentTabId;
    S.currentWindowId = currentWindowId;
    S.scope = 'recent';
    S.bookmarks = null;
    S.selected = tabs.length > 1 ? (back ? tabs.length - 1 : 1) : 0;
    show('tabs', held);
    return true;
  }

  async function openDirect(kind) {
    if (S.visible || S.busy) return;
    S.busy = true;
    try {
      await settingsReady;
      const [t, b] = await Promise.all([
        send({ action: 'getTabs' }),
        kind === 'bookmarks' ? send({ action: 'getBookmarks' }) : null
      ]);
      if (S.visible || !t || !t.tabs) return;
      if (kind === 'bookmarks' && !(b && b.bookmarks)) return;
      S.tabs = t.tabs;
      S.currentTabId = t.currentTabId;
      S.currentWindowId = t.currentWindowId;
      S.bookmarks = b ? b.bookmarks : null;
      if (b) { S.barId = b.barId; S.rootId = b.rootId; folderNames = null; }
      S.scope = 'all';
      S.selected = 0;
      show(kind, false);
    } finally {
      S.busy = false;
    }
  }

  // "Tabs shown" as a number limits the Alt+Q switcher only, never the search.
  const tabLimit = () => parseInt(settings.maxTabs, 10) || Infinity;

  // Previews are kept briefly after closing (instant re-open), then freed so
  // tabs that aren't using the switcher don't hold on to images.
  let releaseTimer = 0;

  // Never left open: closes after a minute without a key press or the mouse.
  const IDLE_CLOSE_MS = 60000;
  let idleTimer = 0;
  function keepOpen() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => hide(), IDLE_CLOSE_MS);
  }

  function show(mode, held) {
    if (!document.documentElement) return;
    clearTimeout(releaseTimer);
    cards = new Map();
    shotRequested.clear();
    largeCache.clear();
    S.multiWindow = S.tabs.some(t => t.windowId !== S.currentWindowId);
    buildUI();
    S.visible = true;
    S.held = held;
    S.maybeHeld = mode === 'tabs' && !held;
    S.entry = mode;
    S.savedSelection = S.selected;
    prevFocus = deepActiveElement();
    setMode(mode, { initial: true });
    keepOpen();
    if (document.hidden) { hide({ restoreFocus: false }); return; } // you left while it was opening
    send({ action: 'overlayState', visible: true }).then(r => { if (r && r.close) hide({ restoreFocus: false }); });
  }

  function hide({ restoreFocus = true } = {}) {
    if (!S.visible) return;
    clearTimeout(idleTimer);
    S.visible = false;
    S.held = false;
    S.mode = 'tabs';
    S.items = [];
    S.bookmarks = null;
    cards = new Map();
    if (ui) ui.host.remove();
    ui = null;
    clearTimeout(paneTimer);
    clearTimeout(fetchTimer);
    largeCache.clear();
    if (restoreFocus && prevFocus && prevFocus.isConnected && prevFocus.focus) {
      try { prevFocus.focus({ preventScroll: true }); } catch (_) {}
    }
    prevFocus = null;
    S.tabs = [];
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => shotCache.clear(), 30000);
    send({ action: 'overlayState', visible: false });
  }

  function deepActiveElement() {
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
    return el;
  }

  // -------------------------------------------------------------------------
  // Modes
  // -------------------------------------------------------------------------

  function setMode(mode, { initial = false, text = '' } = {}) {
    if (!ui) return;
    if (!initial && S.mode === 'tabs' && mode !== 'tabs') S.savedSelection = S.selected;
    // Searching is a deliberate action: releasing Alt must not switch tabs any more.
    if (mode !== 'tabs') S.held = false;

    S.mode = mode;
    settings = looks[mode];
    applyLook();
    S.query = text;
    S.dirId = null;
    ui.input.value = text;
    ui.panel.classList.toggle('searching', mode !== 'tabs');
    for (const name of ['arc', 'stack', ...FLAT]) ui.overlay.classList.toggle('style-' + name, styleNow() === name);
    ui.overlay.classList.toggle('titles-over', titlesOver());
    ui.overlay.classList.toggle('flat', isFlat());
    ui.input.placeholder = mode === 'bookmarks'
      ? 'Search bookmarks   ·   type a folder name, Tab to open it'
      : (S.scope === 'all' ? 'Search tabs in all windows' : 'Search tabs in this window');

    if (mode === 'tabs') {
      if (!initial) S.selected = S.savedSelection;
      ui.overlay.focus({ preventScroll: true });
    } else {
      S.selected = 0;
      ui.input.focus({ preventScroll: true });
      ui.input.setSelectionRange(text.length, text.length);
    }
    if (mode === 'bookmarks' && !S.bookmarks) loadBookmarks();
    ui.strip.scrollLeft = 0;
    ui.strip.scrollTop = 0;
    refresh();
  }

  function toggleMode(mode) {
    if (S.mode !== mode) setMode(mode);
    else if (S.entry === 'tabs') setMode('tabs');
    else hide();
  }

  async function loadBookmarks() {
    S.bookmarks = [];
    const r = await send({ action: 'getBookmarks' });
    if (!S.visible) return;
    if (r && r.bookmarks) { S.bookmarks = r.bookmarks; S.barId = r.barId; S.rootId = r.rootId; folderNames = null; }
    if (S.mode === 'bookmarks') refresh();
  }

  // -------------------------------------------------------------------------
  // Filtering (search keys computed once per item)
  // -------------------------------------------------------------------------

  function prettyUrl(url) {
    if (!url) return '';
    const m = /^https?:\/\/(?:www\.)?([^/?#]+)([^?#]*)/i.exec(url);
    if (!m) return url;
    return m[1] + (m[2] === '/' ? '' : m[2]);
  }

  function hostOf(url) {
    const m = /^[a-z][\w+.-]*:\/\/(?:www\.)?([^/?#:]+)/i.exec(url || '');
    return m ? m[1] : (url || '').split(':')[0];
  }

  function termsOf(query) {
    return query.toLowerCase().split(/\s+/).filter(Boolean);
  }

  function keysOf(item) {
    if (item._t === undefined) {
      item._t = (item.title || '').toLowerCase();
      item._u = prettyUrl(item.url).toLowerCase();
    }
    return item;
  }

  const BOUNDARY = /[\s\-_.|:/(\[]/;

  function score(item, terms) {
    const { _t: t, _u: u } = keysOf(item);
    let total = 0;
    for (const term of terms) {
      const i = t.indexOf(term);
      if (i === 0) total += 30;
      else if (i > 0) total += BOUNDARY.test(t[i - 1]) ? 20 : 10;
      else if (u.includes(term)) total += 4;
      else return -1;
    }
    return total;
  }

  function rank(list, terms) {
    if (!terms.length) return list;
    const scored = [];
    for (const item of list) {
      const s = score(item, terms);
      if (s >= 0) scored.push([s, item]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    return scored.map(x => x[1]);
  }

  // Bookmark query syntax:
  //   report               → bookmarks/folders named "report"
  //   /Work/report         → "report" inside a folder matching "Work"
  //   /Work/Sub/report     → nested folders, matched in order
  //   /Work/               → browse the Work folder
  //   /Work report         → same as /Work/report (older syntax)
  // Folder names match partially and ignore case ("/wo/" finds "Work").
  //
  // `partial` is the folder name currently being typed (for Tab completion),
  // `parents` the folders typed before it.
  function bookmarkQuery() {
    const raw = S.query.replace(/^\s+/, '');
    if (!raw.startsWith('/')) {
      const word = raw.trim();
      return { slash: false, folders: [], labels: [], terms: termsOf(raw), browsing: false,
        partial: word && !/\s/.test(word) ? word : '', parents: [] };
    }
    const rest = raw.slice(1);
    let segs;
    let text;
    let partial = '';
    let parents = [];
    if (rest.includes('/')) {
      segs = rest.split('/');
      text = segs.pop();
      if (text && !/\s/.test(text)) { partial = text; parents = segs; }
    } else {
      const sp = rest.indexOf(' ');
      segs = [sp === -1 ? rest : rest.slice(0, sp)];
      text = sp === -1 ? '' : rest.slice(sp + 1);
      if (sp === -1 && rest) partial = rest;
    }
    const labels = segs.map(s => s.trim()).filter(Boolean);
    return {
      slash: true,
      folders: labels.map(s => s.toLowerCase()),
      labels,
      terms: termsOf(text),
      // "/Work" (still typing the name) also lists the Work folder itself;
      // "/Work/" lists what's inside it.
      browsing: raw.endsWith('/') || !!text.trim(),
      partial,
      parents: parents.map(s => s.trim().toLowerCase()).filter(Boolean)
    };
  }

  function chainOf(item) {
    if (!item._s) item._s = (item.segs || []).map(s => s.toLowerCase());
    return item._s;
  }

  // A typed folder name matches exactly when a folder with that exact name
  // exists ("/Work/" ≠ "Workouts"), otherwise partially ("/wo" → "Work").
  let folderNames = null;
  function segMatch(seg, typed) {
    if (!folderNames) {
      folderNames = new Set();
      for (const b of S.bookmarks || []) if (b.folder) folderNames.add(b.title.toLowerCase());
    }
    return folderNames.has(typed) ? seg === typed : seg.includes(typed);
  }

  // Index in `chain` where the last of `folders` matched (in order), or -1.
  function matchChain(chain, folders) {
    if (!folders.length) return Math.max(0, chain.length - 1); // nothing to match: always matches
    let i = 0;
    let at = -1;
    for (let k = 0; k < chain.length && i < folders.length; k++) {
      if (segMatch(chain[k], folders[i])) { i++; at = k; }
    }
    return i === folders.length ? at : -1;
  }

  function inFolders(item, folders, browsing) {
    const chain = item.folder && !browsing ? [...chainOf(item), item.title.toLowerCase()] : chainOf(item);
    return matchChain(chain, folders) !== -1;
  }

  // Bookmark bar view (empty search): the bar's items in their real order,
  // then the other top-level folders ("Other bookmarks", "Mobile bookmarks"),
  // just like the bar itself.
  function barView(all) {
    const onBar = all.filter(b => b.parent === S.barId);
    const others = all.filter(b => b.folder && b.parent === S.rootId && b.id !== 'f' + S.barId && b.count > 0);
    return onBar.concat(others);
  }

  // Tab / Enter completion: the first folder (in bookmark order) whose name
  // starts with what you're typing.
  function folderCompletion() {
    if (S.mode !== 'bookmarks' || !ui || !S.bookmarks) return null;
    if (ui.input.selectionStart !== ui.input.value.length) return null;
    const q = bookmarkQuery();
    if (!q.partial) return null;
    const p = q.partial.toLowerCase();
    const dir = S.dirId && currentDir(q);
    const folder = (dir ? insideOf(dir) : S.bookmarks).find(b =>
      b.folder && b.title.toLowerCase().startsWith(p) &&
      (dir || !q.parents.length || matchChain(chainOf(b), q.parents) !== -1));
    if (!folder) return null;
    const raw = S.query;
    const value = q.slash
      ? raw.slice(0, raw.length - q.partial.length) + folder.title + '/'
      : '/' + [...folder.segs, folder.title].join('/') + '/';
    return { folder, value, ghost: folder.title.slice(q.partial.length) + '/' };
  }

  function setQuery(value, dirId) {
    S.query = value;
    S.dirId = dirId;
    S.dirPath = value;
    S.selected = 0;
    ui.strip.scrollTop = 0;
    ui.input.value = value;
    ui.input.focus({ preventScroll: true });
    ui.input.setSelectionRange(value.length, value.length);
    refresh();
  }

  function acceptCompletion(c) {
    setQuery(c.value, c.folder.id);
  }

  // Open a bookmark folder: the search becomes "/Bookmarks bar/Work/". No folder: back to the start.
  function openFolder(folder) {
    if (folder) setQuery('/' + [...(folder.segs || []), folder.title].join('/') + '/', folder.id);
    else setQuery('', null);
  }

  // Columns: the folder whose contents are in the current column, or null at the start.
  function currentDir(q) {
    if (!q.folders.length || !q.browsing) return null;
    const folders = (S.bookmarks || []).filter(b => b.folder);
    if (S.dirId) return folders.find(b => b.id === S.dirId) || null;
    const last = q.folders[q.folders.length - 1];
    const before = q.folders.slice(0, -1);
    const found = folders.filter(b => segMatch(b.title.toLowerCase(), last) && (!before.length || matchChain(chainOf(b), before) !== -1));
    return found.find(b => chainOf(b).join('/') === before.join('/')) || found[0] || null;
  }

  const childrenOf = folder => (S.bookmarks || []).filter(b => 'f' + b.parent === folder.id);

  // Everything in a folder and its subfolders. (In S.bookmarks a folder always comes before its contents.)
  function insideOf(dir) {
    const ids = new Set([dir.id]);
    return S.bookmarks.filter(b => ids.has('f' + b.parent) && (!b.folder || ids.add(b.id)));
  }

  // The folder containing `dir`, or null when that is the starting view.
  function parentDir(dir) {
    if (dir.parent === S.barId) return null;
    return (S.bookmarks || []).find(b => b.id === 'f' + dir.parent) || null;
  }

  // Columns, ←: back to the parent folder, with the folder you came from selected.
  function leaveFolder() {
    const dir = currentDir(bookmarkQuery());
    if (!dir) return;
    openFolder(parentDir(dir));
    S.selected = Math.max(0, S.items.indexOf(dir));
    updateSelection(false);
  }

  // List and Folders: items of the same window / folder together. The group
  // with the best match comes first, so Enter still opens the best match.
  const groupOf = item => S.mode === 'bookmarks' ? item.path || '' : item.windowId;

  function grouped(list) {
    const groups = new Map();
    for (const item of list) {
      const key = groupOf(item);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    return [...groups.values()].flat();
  }

  function groupHeading(item) {
    const h = el('div', 'group');
    h.setAttribute('role', 'presentation');
    if (S.mode === 'bookmarks') h.append(svg(ICON_FOLDER, 14, 1.2), item.path ? item.path.split(' / ').join(' › ') : 'More folders');
    else h.append(item.windowId === S.currentWindowId ? 'This window' : item.win ? `Window ${item.win}` : 'Other window');
    return h;
  }

  function updateGhost() {
    if (!ui) return;
    const c = S.mode === 'bookmarks' ? folderCompletion() : null;
    S.completion = c;
    if (!c || ui.input.scrollWidth > ui.input.clientWidth) {
      ui.ghost.hidden = true;
      return;
    }
    ui.ghostTyped.textContent = ui.input.value;
    ui.ghostRest.textContent = c.ghost;
    ui.ghost.hidden = false;
  }

  function computeItems() {
    if (S.mode === 'bookmarks') {
      const q = bookmarkQuery();
      const all = S.bookmarks || [];
      if (!q.slash && !q.terms.length) return barView(all);
      const dir = S.dirId || styleNow() === 'columns' ? currentDir(q) : null;
      if (dir && !q.terms.length) return childrenOf(dir);
      if (dir && S.dirId) return rank(insideOf(dir), q.terms);
      if (q.folders.length && q.browsing && !q.terms.length) {
        // Inside a folder: its direct contents, in bookmark order.
        const last = q.folders[q.folders.length - 1];
        const before = q.folders.slice(0, -1);
        return all.filter(b => {
          const ch = chainOf(b);
          return ch.length && segMatch(ch[ch.length - 1], last) && matchChain(ch.slice(0, -1), before) !== -1;
        });
      }
      const pool = q.folders.length ? all.filter(b => inFolders(b, q.folders, q.browsing)) : all;
      return rank(pool, q.terms); // ties keep bookmark order
    }
    if (S.mode === 'search') {
      // From Alt+Q, F2 searches this window only; direct search covers all windows.
      const pool = S.scope === 'recent' ? S.tabs.filter(t => t.windowId === S.currentWindowId) : S.tabs;
      return rank(pool, termsOf(S.query));
    }
    return S.tabs;
  }

  function highlightTerms() {
    if (S.mode === 'tabs') return [];
    return S.mode === 'bookmarks' ? bookmarkQuery().terms : termsOf(S.query);
  }

  // -------------------------------------------------------------------------
  // Layout: how many cards fit on this screen, in one row
  // -------------------------------------------------------------------------
  //
  // The card size never depends on how many tabs there are, so a window with
  // 2 tabs gets the same card size as one with 30.
  // 1. Thumbnails use the shape of this browser window (clamped 2:1 … 4:3).
  // 2. Card width = the "Card size" setting, shrunk only if the screen is too
  //    short (or too narrow for even 2 cards).
  // 3. Capacity = how many whole cards fit across the screen. Only that many
  //    tabs are shown — nothing is ever cut off or hidden off-screen.
  // 4. The panel is as wide as the cards it shows (min. 3 card slots, so the
  //    title caption below always has room).
  // 5. Search (F2) and bookmarks (F4) use a grid instead: as many rows of
  //    the same cards as fit the screen height.
  // 6. "2 rows" / "3 rows" (Settings → Tabs shown):
  //    the Alt+Q switcher becomes a 2- or 3-row grid. Cards shrink so that
  //    many rows fit the screen height; each row holds as many as fit across.

  // Rows for the Alt+Q switcher, from the "Tabs shown" setting.
  function tabRows() {
    return settings.maxTabs === 'auto3' ? 3 : settings.maxTabs === 'auto2' ? 2 : 1;
  }

  // Stack: one big card in front, title bars of the next tabs behind it.
  function measureStack(vw, vh, margin, scale) {
    const aspect = Math.min(0.75, Math.max(0.5, vh / Math.max(1, vw)));
    const pad = L.cardPad;
    const room = vh - 2 * margin - (STACK.depth + 1) * STACK.peek - pad - (settings.showHints ? L.hintsH + 16 : 0);
    let w = Math.min(STACK.width * scale, vw - 2 * margin, room / aspect + 2 * pad);
    w = Math.floor(Math.max(200, w));
    const thumbH = Math.round((w - 2 * pad) * aspect);
    return { w, thumbH, cardH: STACK.peek + thumbH + pad, capacity: STACK.tabs, rows: 1, availW: w };
  }

  // Split, List, Columns and Folders: a search box on top of rows.
  function measureFlat(vw, vh, margin, scale) {
    const style = styleNow();
    const aspect = Math.min(0.75, Math.max(0.5, vh / Math.max(1, vw)));
    const availW = vw - 2 * margin;
    const chromeH = 58 + (settings.showHints ? L.hintsH : 0); // borders + search box + hints
    const availH = vh - 2 * margin - chromeH;
    let w = Math.min(FLAT_WIDTH[style] * scale, availW);
    let bodyH = Math.min(380 * Math.max(1, scale), availH);
    let thumbH = 0;
    let narrow = w < 700; // no room for everything side by side
    if (style === 'split' && !narrow) {
      const list = 0.385;     // share of the width for the list
      const around = 100;     // title and padding around the large preview
      w = Math.min(w, ((availH - around) / aspect + 43) / (1 - list));
      narrow = w < 700;
      thumbH = Math.round((w * (1 - list) - 43) * aspect);
      bodyH = thumbH + around;
    }
    if (style === 'split' && narrow) { w = Math.min(560 * scale, availW); bodyH = Math.min(360, availH); }
    if (style === 'list' || style === 'folders') bodyH = Math.min(500 * Math.max(1, scale), availH + margin - Math.round(vh * 0.1));
    return { flat: true, narrow, w: Math.floor(w), thumbH, bodyH: Math.floor(Math.max(132, bodyH)) };
  }

  function measure() {
    const L = metrics();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = window.innerHeight;
    const scale = settings.previewScale / 100;
    const margin = Math.round(Math.max(16, Math.min(64, vw * 0.04)));
    if (isFlat()) return measureFlat(vw, vh, margin, scale);
    if (styleNow() === 'stack') return measureStack(vw, vh, margin, scale);
    const availW = vw - 2 * margin - 2 * (L.panelPad + L.border);
    // Reserve room for the search box even when it's hidden, so cards keep
    // the same size when you start searching.
    const chromeH = 2 * (L.panelPad + L.border) + L.captionH + (settings.showHints ? L.hintsH : 0) + L.searchH;
    const availH = vh - 2 * margin - chromeH;
    const aspect = Math.min(0.75, Math.max(0.5, vh / Math.max(1, vw)));
    const cardChromeH = 2 * L.cardPad + L.headH + L.headGap;

    // Same card size in every mode, so switching to search doesn't resize cards.
    const wantRows = tabRows();
    const rowH = (availH - (wantRows - 1) * L.gap) / wantRows;

    let w = CARD_SIZE * scale;
    w = Math.min(w, (rowH - cardChromeH) / aspect + 2 * L.cardPad); // fit the height (all rows)
    w = Math.min(w, (availW - L.gap) / 2);                              // at least 2 per row
    w = Math.floor(Math.max(110, Math.min(w, availW)));

    const capacity = Math.max(1, Math.min(MAX_CARDS, Math.floor((availW + L.gap) / (w + L.gap))));
    const thumbH = Math.round((w - 2 * L.cardPad) * aspect);
    const cardH = cardChromeH + thumbH;
    const rows = Math.max(1, Math.min(MAX_ROWS, Math.floor((availH + L.gap) / (cardH + L.gap))));
    return { w, thumbH, cardH, capacity, rows, availW };
  }

  // How many items to render. The Alt+Q switcher shows only what fits (1–3
  // rows); the search / bookmark grid renders more and scrolls.
  function maxItems(m) {
    return S.mode === 'tabs' ? Math.min(tabLimit(), m.capacity * Math.min(tabRows(), m.rows)) : RENDER_LIMIT;
  }

  function layout(m) {
    if (!ui) return;
    if (m.flat) {
      S.cols = 1;
      S.rows = Math.max(1, Math.floor(m.bodyH / LINE_H) - 1);
      ui.strip.classList.remove('grid');
      ui.overlay.classList.toggle('narrow', m.narrow);
      ui.overlay.classList.remove('small', 'tiny');
      for (const [name, px] of [['--panel-w', m.w], ['--body-h', m.bodyH], ['--th', m.thumbH]]) ui.overlay.style.setProperty(name, px + 'px');
      return;
    }
    // Small cards get a smaller placeholder (site icon and address).
    ui.overlay.classList.toggle('small', m.thumbH <= 120);
    ui.overlay.classList.toggle('tiny', m.thumbH <= 70);
    const L = metrics();
    const stack = styleNow() === 'stack';
    const rows = S.mode === 'tabs' ? Math.min(tabRows(), m.rows) : m.rows;
    S.capacity = m.capacity;
    S.rows = rows;
    S.cardH = m.cardH;
    const grid = S.mode !== 'tabs' || rows > 1;
    ui.strip.classList.toggle('grid', grid);
    // Fewer results than one full row: only that many columns, centred.
    const cols = grid ? Math.min(m.capacity, Math.max(1, S.items.length)) : m.capacity;
    ui.overlay.style.setProperty('--cols', String(cols));
    // Visible grid height = whole rows (+ the strip's 8px padding).
    ui.overlay.style.setProperty('--grid-h', (rows * m.cardH + (rows - 1) * L.gap + 16) + 'px');
    S.cols = grid ? cols : S.items.length || 1;
    const slots = S.mode === 'tabs'
      ? Math.max(styleNow() === 'classic' || settings.showHints ? Math.min(3, m.capacity) : 1, Math.min(S.items.length, m.capacity))
      : m.capacity; // searching: full width, so the panel doesn't jump while typing
    const rowW = Math.min(m.availW, slots * m.w + (slots - 1) * L.gap);
    const st = ui.overlay.style;
    S.gap = L.gap;
    S.depth = Math.min(STACK.depth, Math.max(0, S.items.length - 1));
    st.setProperty('--gap', L.gap + 'px');
    st.setProperty('--stack-h', S.depth * STACK.peek + m.cardH + 'px');
    st.setProperty('--w', m.w + 'px');
    st.setProperty('--th', m.thumbH + 'px');
    st.setProperty('--card-h', m.cardH + 'px');
    st.setProperty('--panel-w', (stack ? m.w : rowW + 2 * (L.panelPad + L.border)) + 'px');
  }

  // -------------------------------------------------------------------------
  // Rendering
  // -------------------------------------------------------------------------

  function el(tag, className, text) {
    const node = document.createElementNS(HTML_NS, tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svg(d, size, strokeWidth = 1.3) {
    const NS = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('width', size);
    s.setAttribute('height', size);
    s.setAttribute('viewBox', '0 0 16 16');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', strokeWidth);
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    s.appendChild(p);
    return s;
  }

  const ICON_CLOSE = 'M4.5 4.5l7 7M11.5 4.5l-7 7';
  const ICON_SEARCH = 'M7 12.2A5.2 5.2 0 1 0 7 1.8a5.2 5.2 0 0 0 0 10.4zM10.8 10.8 14.4 14.4';
  const ICON_SPEAKER = 'M2.5 6h2.5l3.5-3v10L5 10H2.5zM11 5.5a3.5 3.5 0 0 1 0 5';
  const ICON_PIN = 'M6 2h4l-.6 4 2.6 2.4H4L6.6 6zM8 8.4V14';
  const ICON_FOLDER = 'M1.5 4.5a1 1 0 0 1 1-1h3.5l1.5 1.5h6a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z';
  const ICON_WINDOW = 'M2 3.5h12v9H2zM2 6h12';
  const ICON_EMPTY = 'M7 12.2A5.2 5.2 0 1 0 7 1.8a5.2 5.2 0 0 0 0 10.4zM10.8 10.8 14.4 14.4M5 7h4';

  function extensionFavicon(pageUrl, size) {
    return chrome.runtime.getURL('/_favicon/') + '?pageUrl=' + encodeURIComponent(pageUrl || '') + '&size=' + size;
  }

  function favicon(pageUrl, favIconUrl, className, size) {
    const img = el('img', className);
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    const direct = favIconUrl && /^(https?:|data:)/i.test(favIconUrl) ? favIconUrl : '';
    img.src = direct || extensionFavicon(pageUrl, size);
    img.onerror = () => {
      if (direct && img.src === direct) img.src = extensionFavicon(pageUrl, size);
      else { img.onerror = null; img.src = GLOBE_ICON; }
    };
    return img;
  }

  function setHighlighted(node, text, terms) {
    const lower = text.toLowerCase();
    if (!terms.length || lower.length !== text.length) { node.textContent = text; return; }
    const marks = new Uint8Array(text.length);
    let any = false;
    for (const term of terms) {
      for (let i = lower.indexOf(term); i !== -1; i = lower.indexOf(term, i + term.length)) {
        marks.fill(1, i, i + term.length);
        any = true;
      }
    }
    if (!any) { node.textContent = text; return; }
    const frag = document.createDocumentFragment();
    for (let i = 0; i < text.length;) {
      let j = i;
      while (j < text.length && marks[j] === marks[i]) j++;
      const part = text.slice(i, j);
      frag.append(marks[i] ? el('mark', '', part) : part);
      i = j;
    }
    node.replaceChildren(frag);
  }

  function placeholder(url, favIconUrl, extra) {
    const ph = el('div', 'ph');
    const tile = el('div', 'ph-tile');
    tile.append(favicon(url, favIconUrl, 'ph-icon', 64));
    ph.append(tile, el('span', 'ph-text', hostOf(url)));
    if (extra) ph.append(el('span', 'ph-text sub', extra));
    return ph;
  }

  function setShot(card, dataUrl) {
    if (!card || card._sharp || card._shot === dataUrl) return;
    card._shot = dataUrl;
    const img = el('img', 'shot');
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.src = dataUrl;
    card._thumb.replaceChildren(img);
    if (card._badge) card._thumb.append(card._badge);
  }

  // Pinned / audio marks and the ✕ of a tab.
  function addTabExtras(head, item) {
    if (item.pinned) { const f = el('span', 'flag'); f.title = 'Pinned'; f.append(svg(ICON_PIN, 12)); head.append(f); }
    if (item.audible) { const f = el('span', 'flag'); f.title = 'Playing audio'; f.append(svg(ICON_SPEAKER, 13)); head.append(f); }
    const close = el('button', 'close');
    close.type = 'button';
    close.tabIndex = -1;
    close.title = 'Close tab';
    close.setAttribute('aria-label', 'Close tab');
    close.append(svg(ICON_CLOSE, 12, 1.4));
    head.append(close);
  }

  // One row of the Split, List, Columns and Folders styles.
  function buildLine(item) {
    const style = styleNow();
    const line = el('div', 'card line');
    line.setAttribute('role', 'option');
    line._item = item;
    const title = el('span', 'title');
    line._titleEl = title;
    line._titleText = item.title || prettyUrl(item.url) || 'Untitled';
    line._terms = null;
    title.textContent = line._titleText;
    let info = style === 'columns' ? '' : hostOf(item.url);
    if (item.folder) {
      const icon = el('span', 'fav folder-icon');
      icon.append(svg(ICON_FOLDER, 16, 1.2));
      line.append(icon);
      const n = item.count || 0;
      info = style === 'columns' ? `${n}  ›` : `${n} bookmark${n === 1 ? '' : 's'}`;
    } else {
      line.append(favicon(item.url, item.favIconUrl || '', 'fav', 32));
    }
    if (style === 'split') {
      const text = el('span', 'text');
      text.append(title, el('span', 'sub', info));
      line.append(text);
      info = item.windowId !== S.currentWindowId && item.win ? `Window ${item.win}` : '';
    } else {
      line.append(title);
    }
    if (S.mode === 'search') {
      if (item.id === S.currentTabId) info = 'Current tab';
      addTabExtras(line, item);
    }
    if (info) line.append(el('span', 'info', info));
    return line;
  }

  // Split and Stack show the sharp picture straight away, never the small one
  // first. The selected tab and its neighbours are loaded and decoded ahead, one
  // at a time, so moving quickly doesn't pile up work.
  let largeBusy = false;
  function showLarge() {
    if (!ui || S.mode === 'bookmarks' || !settings.showPreviews) return;
    const card = styleNow() === 'split' ? ui.paneCard : styleNow() === 'stack' ? ui.selectedCard : null;
    const item = S.items[S.selected];
    if (!card || !item) return;
    const img = largeCache.get(item.id);
    // Not known yet: keep the thumbnail empty for that moment. null: there is no sharp one, show the small one.
    card.classList.toggle('wait', img === undefined && !card._sharp);
    if (img && !card._sharp) {
      card._sharp = true;
      card._thumb.replaceChildren(img);
      if (card._badge) card._thumb.append(card._badge);
    }
    loadLarge();
  }

  async function loadLarge() {
    if (largeBusy) return;
    const n = S.items.length;
    const next = [0, 1, -1, 2, -2].map(d => S.items[(S.selected + d + n) % n]).find(t => t && !largeCache.has(t.id));
    if (!next) return;
    largeBusy = true;
    let img = null;
    try {
      const r = await send({ action: 'getLargeShot', id: next.id });
      if (r && r.shot) {
        img = el('img', 'shot');
        img.alt = '';
        img.draggable = false;
        img.src = r.shot;
        await img.decode();
      }
    } catch (_) { img = null; }
    largeBusy = false;
    if (!S.visible) return;
    largeCache.set(next.id, img);
    if (largeCache.size > 12) largeCache.delete(largeCache.keys().next().value);
    showLarge();
  }

  // Stopped on a tab without any preview: have one made in the background.
  let fetchTimer = 0;
  function fetchSoon() {
    clearTimeout(fetchTimer);
    const item = S.items[S.selected];
    if (!item || S.mode === 'bookmarks' || !settings.showPreviews || styleNow() === 'list') return;
    fetchTimer = setTimeout(() => { if (S.visible && !shotCache.has(item.id)) send({ action: 'fetchShot', id: item.id }); }, 500);
  }

  let paneTimer = 0;
  // Split: the large preview. Columns: what's in the selected folder.
  function updatePane() {
    const style = styleNow();
    if (style !== 'split' && style !== 'columns') return;
    const item = S.items[S.selected];
    if (ui.paneItem === item) { if (ui.paneCard) ui.paneCard._idx = S.selected; return; }
    clearTimeout(paneTimer);
    ui.paneItem = item;
    ui.paneCard = null;
    ui.pane.scrollTop = 0;
    if (!item) { ui.pane.replaceChildren(); return; }
    if (style === 'split') {
      const card = buildCard(item, false);
      card.removeAttribute('role');
      card._item = item;
      card._idx = S.selected;
      card._titleEl.textContent = card._titleText;
      const where = S.multiWindow && item.windowId !== S.currentWindowId && item.win ? `  ·  in window ${item.win}` : '';
      card.firstChild.append(el('span', 'sub', prettyUrl(item.url) + where));
      ui.paneCard = card;
      ui.pane.replaceChildren(card);
      requestShots();
      showLarge();
    } else if (item.folder) {
      const list = childrenOf(item).slice(0, SIDE_LIMIT);
      const first = S.rows + 5;
      ui.pane.replaceChildren(...list.slice(0, first).map(buildLine));
      // The part below the edge can wait until you stop moving.
      if (list.length > first) paneTimer = setTimeout(() => { if (ui && ui.paneItem === item) ui.pane.append(...list.slice(first).map(buildLine)); }, 150);
    } else {
      ui.pane.replaceChildren(placeholder(item.url, '', prettyUrl(item.url)));
    }
  }

  // Columns: the parent folder, with the way you came marked.
  function updateParentColumn() {
    const dir = styleNow() === 'columns' ? currentDir(bookmarkQuery()) : null;
    ui.parent.hidden = !dir || dir.id === 'f' + S.barId;
    if (ui.parent.hidden) { ui.parent.replaceChildren(); return; }
    const up = parentDir(dir);
    const list = up ? childrenOf(up) : barView(S.bookmarks || []);
    const from = Math.max(0, list.indexOf(dir) - SIDE_LIMIT / 2);
    const lines = list.slice(from, from + SIDE_LIMIT).map(buildLine);
    ui.parent.replaceChildren(...lines);
    const here = lines.find(l => l._item === dir);
    if (here) {
      here.classList.add('path');
      ui.parent.scrollTop = here.offsetTop - ui.parent.clientHeight / 2;
    }
  }

  function buildCard(item, isBookmark) {
    const card = el('div', isBookmark ? 'card bookmark' : 'card');
    card.setAttribute('role', 'option');
    if (settings.tabTitleLayout === 'footer') card.classList.add('bottom');
    if (item.folder) card.classList.add('folder');

    const head = el('div', 'head');
    const title = el('span', 'title');
    if (item.folder) {
      const icon = el('span', 'fav folder-icon');
      icon.append(svg(ICON_FOLDER, 16, 1.2));
      head.append(icon, title);
    } else {
      head.append(favicon(item.url, isBookmark ? '' : item.favIconUrl, 'fav', 32), title);
    }

    const thumb = el('div', 'thumb');
    card._thumb = thumb;
    card._titleEl = title;
    card._titleText = item.title || prettyUrl(item.url) || 'Untitled';
    card._terms = null;

    if (item.folder) {
      const ph = el('div', 'ph');
      const tile = el('div', 'ph-tile folder-tile');
      tile.append(svg(ICON_FOLDER, 30, 1.1));
      const n = item.count || 0;
      ph.append(tile, el('span', 'ph-text', `${n} bookmark${n === 1 ? '' : 's'}`));
      if (item.path) ph.append(el('span', 'ph-text sub', item.path));
      thumb.append(ph);
    } else if (isBookmark) {
      thumb.append(placeholder(item.url, '', item.path));
    } else {
      addTabExtras(head, item);

      thumb.append(placeholder(item.url, item.favIconUrl, ''));
      if (item.id === S.currentTabId) {
        card.classList.add('current');
        card._badge = el('span', 'badge', 'Current');
      } else if (S.multiWindow && item.windowId !== S.currentWindowId) {
        // Lives in another browser window: say so, so you know where it is.
        card.classList.add('other-window');
        card._badge = el('span', 'badge win');
        card._badge.append(svg(ICON_WINDOW, 11, 1.4), item.win ? `Window ${item.win}` : 'Other window');
        card._badge.title = 'This tab is in another browser window';
      }
      if (card._badge) thumb.append(card._badge);
      const shot = settings.showPreviews && shotCache.get(item.id);
      if (shot) setShot(card, shot);
    }
    card.append(head, thumb);
    return card;
  }

  function cardFor(item) {
    const flat = isFlat();
    const key = (flat ? 'r' : '') + (S.mode === 'bookmarks' ? 'b' : 't') + item.id;
    let card = cards.get(key);
    if (!card) {
      card = flat ? buildLine(item) : buildCard(item, S.mode === 'bookmarks');
      card._item = item;
      cards.set(key, card);
    }
    return card;
  }

  function applyShots(shots) {
    for (const id in shots) {
      shotCache.set(Number(id), shots[id]);
      if (S.visible && settings.showPreviews) setShot(cards.get('t' + id), shots[id]);
      if (S.visible && settings.showPreviews && ui.paneCard && ui.paneItem.id === Number(id)) setShot(ui.paneCard, shots[id]);
    }
    while (shotCache.size > RENDER_LIMIT) {
      const oldest = shotCache.keys().next().value;
      shotCache.delete(oldest);
      shotRequested.delete(oldest); // ask again if it comes back into view
    }
  }

  // Previews that arrive later on their own: the large preview may now have a sharp copy too.
  function lateShots(shots) {
    applyShots(shots);
    for (const id in shots) largeCache.delete(Number(id));
    showLarge();
  }

  function refresh() {
    if (!ui) return;
    let all = computeItems();
    if (['list', 'folders'].includes(styleNow())) all = grouped(all);
    S.total = all.length;
    // Show only what fits on screen in one row (search narrows the rest down).
    const m = measure();
    const limit = Math.min(RENDER_LIMIT, maxItems(m));
    S.items = all.length > limit ? all.slice(0, limit) : all;
    S.selected = Math.min(Math.max(0, S.selected), Math.max(0, S.items.length - 1));
    render(m);
  }

  // Search and bookmarks can have 150 results: only the ones on screen (and a
  // little more) are built, the rest follow while scrolling or moving.
  function drawUpTo(count) {
    count = Math.min(count, S.items.length);
    const from = ui.cards.length;
    if (count <= from) return;
    const terms = highlightTerms();
    const termKey = terms.join(' ');
    const headings = styleNow() === 'folders' || (styleNow() === 'list' && S.multiWindow);
    const nodes = [];
    for (let i = from; i < count; i++) {
      const card = cardFor(S.items[i]);
      card._idx = i;
      card.classList.remove('wait'); // showLarge() sets it again where needed
      if (card.style.zIndex) card.removeAttribute('style'); // left over from the Stack style
      if (card._terms !== termKey) {
        card._terms = termKey;
        setHighlighted(card._titleEl, card._titleText, terms);
      }
      if (headings && (!i || groupOf(S.items[i]) !== groupOf(S.items[i - 1]))) nodes.push(groupHeading(S.items[i]));
      nodes.push(card);
      ui.cards.push(card);
    }
    ui.strip.append(...nodes);
  }

  // One screen of results, in items.
  const pageSize = () => S.mode === 'tabs' ? S.items.length : (S.rows + 1) * S.cols;

  function render(m) {
    layout(m);
    ui.cards = [];
    ui.strip.replaceChildren();
    drawUpTo(Math.max(pageSize(), S.selected + S.cols + 1));
    updateParentColumn();

    const empty = !S.items.length;
    ui.empty.hidden = !empty;
    ui.strip.hidden = empty;
    if (empty) {
      const noun = S.mode === 'bookmarks' ? 'bookmarks' : 'tabs';
      ui.emptyText.textContent = S.query.trim() ? `No ${noun} match “${S.query.trim()}”` : `No ${noun}`;
    }

    if (S.mode !== 'tabs') {
      const noun = S.mode === 'bookmarks' ? 'result' : 'tab';
      const shown = S.total > S.items.length ? `${S.items.length} of ${S.total}` : String(S.total);
      ui.count.textContent = `${shown} ${noun}${S.total === 1 ? '' : 's'}`;
      let chip = S.mode === 'bookmarks' ? 'Bookmarks' : (S.scope === 'all' ? 'All windows' : 'This window');
      if (S.mode === 'bookmarks') {
        const { labels } = bookmarkQuery();
        if (labels.length) chip = (labels.length > 2 ? '… › ' : '') + labels.slice(-2).join(' › ');
      }
      ui.chip.textContent = chip;
    }

    if (ui.selectedCard) ui.selectedCard.classList.remove('sel');
    ui.selectedCard = null;
    updateSelection(false);
    updateFades();
    updateGhost();
    updateHints();
    requestShots();
    fillWhenIdle();
  }

  // Ask for previews of the cards on screen (plus one row ahead) that we
  // don't have yet. Called on render and while the grid scrolls.
  // `ahead`: also those of cards built further down, so none load in the middle of a scroll.
  function requestShots(ahead = false) {
    if (!ui || S.mode === 'bookmarks' || !settings.showPreviews) return;
    let from = 0;
    let to = S.items.length;
    if (isFlat()) {
      if (styleNow() !== 'split') return; // no previews
      from = Math.max(0, S.selected - 1);
      to = Math.min(to, S.selected + 4);
    } else if (ui.strip.classList.contains('grid') && S.cardH) {
      const rowH = S.cardH + S.gap;
      const firstRow = Math.floor(ui.strip.scrollTop / rowH);
      from = ahead ? 0 : firstRow * S.cols;
      to = Math.min(S.items.length, ahead ? ui.cards.length : (firstRow + (S.rows || 1) + 1) * S.cols);
    }
    const ids = [];
    for (let i = from; i < to; i++) {
      const t = S.items[i];
      if (!shotCache.has(t.id) && !shotRequested.has(t.id)) { shotRequested.add(t.id); ids.push(t.id); }
    }
    if (!ids.length) return;
    send({ action: 'getShots', ids }).then(r => { if (r && r.shots) applyShots(r.shots); });
  }

  let hintsKey = '';
  function updateHints() {
    if (!ui || !settings.showHints) return;
    const hints = S.mode === 'tabs'
      ? [S.held ? ['Release', 'switch'] : ['Enter', 'switch'],
         ['Tab', 'next'],
         [ui.strip.classList.contains('grid') ? '← ↑ → ↓' : '← →', 'move'],
         [settings.searchHotkey, 'search'],
         ['Del', 'close'],
         ['Esc', 'cancel']]
      : [[isFlat() ? '↑ ↓' : ui.strip.classList.contains('grid') ? '← ↑ → ↓' : '← →', 'move'],
         ...(styleNow() === 'columns' ? [['→', 'open folder'], ['←', 'back']] : []),
         S.completion ? ['Tab', `open “${S.completion.folder.title}”`] : ['Enter', 'open'],
         S.mode === 'search' ? [settings.bookmarksHotkey, 'bookmarks'] : [settings.searchHotkey, 'tabs'],
         ['Esc', S.entry === 'tabs' ? 'back' : 'close']];
    const key = JSON.stringify(hints);
    if (key === hintsKey && ui.hints.firstChild) return;
    hintsKey = key;
    const frag = document.createDocumentFragment();
    for (const [k, label] of hints) {
      const h = el('span', 'hint');
      h.append(el('kbd', '', k), label);
      frag.append(h);
    }
    ui.hints.replaceChildren(frag);
  }

  function updateCaption() {
    const item = S.items[S.selected];
    ui.hints.dataset.pos = !item || !isFlat() ? ''
      : styleNow() === 'columns' ? (item.path || '').split(' / ').join(' › ') : `${S.selected + 1} / ${S.items.length}`;
    if (!item) {
      ui.capTitle.textContent = '';
      ui.capSub.textContent = '';
      ui.capPos.textContent = '';
      return;
    }
    ui.capTitle.textContent = item.title || prettyUrl(item.url) || 'Untitled';
    let sub = prettyUrl(item.url);
    if (item.folder) {
      const n = item.count || 0;
      sub = `Folder  ·  ${n} bookmark${n === 1 ? '' : 's'}${item.path ? `  ·  ${item.path}` : ''}  ·  Enter to open`;
    } else if (S.mode === 'bookmarks') {
      if (item.path) sub = `${item.path}  ·  ${hostOf(item.url)}`;
    } else if (item.id === S.currentTabId) {
      sub = `Current tab  ·  ${hostOf(item.url)}`;
    } else if (S.multiWindow && item.windowId !== S.currentWindowId) {
      sub = `In ${item.win ? `window ${item.win}` : 'another window'}  ·  ${hostOf(item.url)}`;
    }
    ui.capSub.textContent = sub;
    const more = S.total - S.items.length;
    let pos = S.items.length > 1 ? `${S.selected + 1} / ${S.items.length}` : '';
    // Alt+Q: letters typed while holding Alt don't reach the search, so name the key.
    if (more > 0) pos += S.mode === 'tabs'
      ? `  ·  ${more} more, press ${settings.searchHotkey} to search`
      : `  ·  ${more} more, type to narrow down`;
    ui.capPos.textContent = pos;
  }

  function updateSelection(smooth = true) {
    if (!ui) return;
    drawUpTo(S.selected + 2 * S.cols + 1);
    const card = ui.cards[S.selected] || null;
    if (ui.selectedCard !== card) {
      if (ui.selectedCard) { ui.selectedCard.classList.remove('sel'); ui.selectedCard.setAttribute('aria-selected', 'false'); }
      ui.selectedCard = card;
      if (card) { card.classList.add('sel'); card.setAttribute('aria-selected', 'true'); }
    }
    updateCaption();
    updatePane();
    if (styleNow() === 'stack') { stackCards(); showLarge(); }
    else if (card) ensureVisible(card, smooth);
    fetchSoon();
  }

  // Stack: the selected card is in front, the next tabs follow behind it.
  function stackCards() {
    const n = S.items.length;
    const dir = settings.tabTitleLayout === 'footer' ? STACK.peek : -STACK.peek;
    for (let i = 0; i < n; i++) {
      const card = ui.cards[i];
      const d = (i - S.selected + n) % n;
      const step = Math.min(d, S.depth + 1);
      // Set directly, not through CSS variables: those would restyle everything inside the card.
      card.style.transform = `translateY(${step * dir}px) scale(${1 - step * 0.035})`;
      card.style.zIndex = n - d;
      card.classList.toggle('away', d > S.depth);
      if (d === 0) card.firstChild.dataset.pos = n > 1 ? `${i + 1} / ${n}` : '';
    }
  }

  function ensureVisible(card, smooth) {
    const s = ui.strip;
    smooth = smooth && settings.animations !== false;
    if (s.classList.contains('grid') || isFlat()) {
      // Grid: keep the selected row in view, scrolling a whole row at a time.
      if (s.scrollHeight <= s.clientHeight) return;
      const above = card.previousElementSibling;
      const top = (isFlat() && above && above.className === 'group' ? above : card).offsetTop - 8;
      const bottom = card.offsetTop + card.offsetHeight + 8;
      let y = null;
      if (top < s.scrollTop) y = top;
      else if (bottom > s.scrollTop + s.clientHeight) y = bottom - s.clientHeight;
      if (y !== null) s.scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
      return;
    }
    if (s.scrollWidth <= s.clientWidth) return;
    const left = card.offsetLeft;
    const right = left + card.offsetWidth;
    const pad = L.fade + 8;
    let target = null;
    if (left - pad < s.scrollLeft) target = left - pad;
    else if (right + pad > s.scrollLeft + s.clientWidth) target = right + pad - s.clientWidth;
    if (target !== null) s.scrollTo({ left: Math.max(0, target), behavior: smooth ? 'smooth' : 'auto' });
  }

  function updateFades() {
    if (!ui) return;
    const s = ui.strip;
    const grid = s.classList.contains('grid');
    const maxX = grid ? 0 : s.scrollWidth - s.clientWidth;
    const maxY = grid ? s.scrollHeight - s.clientHeight : 0;
    s.classList.toggle('fade-l', maxX > 1 && s.scrollLeft > 1);
    s.classList.toggle('fade-r', maxX > 1 && s.scrollLeft < maxX - 1);
    s.classList.toggle('fade-t', maxY > 1 && s.scrollTop > 1);
    s.classList.toggle('fade-b', maxY > 1 && s.scrollTop < maxY - 1);
  }

  let scrollRaf = 0;
  let scrolledAt = 0;
  function onStripScroll() {
    scrolledAt = performance.now();
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      if (!ui) return;
      updateFades();
      requestShots();
      // Last, so nothing above has to wait for the new rows to be laid out.
      const s = ui.strip;
      if (ui.cards.length < S.items.length && s.scrollTop + 2 * s.clientHeight > s.scrollHeight) {
        drawRow();
        requestAnimationFrame(onStripScroll);
      }
    });
  }

  const drawRow = () => drawUpTo(ui.cards.length + Math.max(S.cols, 4));

  // Once you pause, build the remaining results in the browser's spare time, a
  // card at a time and never while you scroll, so scrolling has little left to build.
  let fillTimer = 0;
  function fillWhenIdle() {
    clearTimeout(fillTimer);
    if (S.mode === 'tabs' || ui.cards.length >= S.items.length) return;
    const list = ui.cards;
    const step = idle => {
      if (!ui || ui.cards !== list || list.length >= S.items.length) return; // closed, or new results
      if (performance.now() - scrolledAt < 200) { fillTimer = setTimeout(() => requestIdleCallback(step), 200); return; }
      do drawUpTo(list.length + 1); while (list.length < S.items.length && idle.timeRemaining() > 6);
      if (S.mode === 'search') requestShots(true);
      requestIdleCallback(step);
    };
    fillTimer = setTimeout(() => requestIdleCallback(step), 250);
  }

  // -------------------------------------------------------------------------
  // Navigation & actions
  // -------------------------------------------------------------------------

  function move(delta) {
    const n = S.items.length;
    if (!n) return;
    S.selected = ((S.selected + delta) % n + n) % n;
    updateSelection();
  }

  // ↑ / ↓: one row up or down in the grid; in the single row, same as ← / →.
  function moveRow(dir) {
    if (styleNow() === 'stack') { move(settings.tabTitleLayout === 'footer' ? dir : -dir); return; } // toward the cards behind = next
    if (!ui || !ui.strip.classList.contains('grid')) { move(dir); return; }
    const n = S.items.length;
    const cols = S.cols || 1;
    if (!n) return;
    let target = S.selected + dir * cols;
    if (target >= n) {
      if (Math.floor(S.selected / cols) === Math.floor((n - 1) / cols)) return; // already on the last row
      target = n - 1;
    }
    if (target < 0) {
      if (S.selected < cols) return; // already on the first row
      target = S.selected % cols;
    }
    S.selected = target;
    updateSelection();
  }

  function moveTo(index) {
    if (!S.items.length) return;
    S.selected = Math.min(Math.max(0, index), S.items.length - 1);
    updateSelection();
  }

  function activate(item) {
    if (!item) return;
    if (item.folder) {
      openFolder(item);
      return;
    }
    if (S.mode === 'bookmarks') {
      hide({ restoreFocus: false });
      send({ action: 'openUrl', url: item.url });
    } else if (item.id === S.currentTabId) {
      hide();
    } else {
      hide({ restoreFocus: false });
      send({ action: 'activateTab', tabId: item.id, windowId: item.windowId });
    }
  }

  async function closeTabAt(index) {
    if (S.mode === 'bookmarks') return;
    const tab = S.items[index];
    if (!tab) return;
    const card = ui.cards[index];
    if (card) card.classList.add('closing');

    const res = await send({ action: 'closeTab', tabId: tab.id });
    if (!S.visible) return;
    if (!res || !res.ok) { if (card) card.classList.remove('closing'); return; }

    const at = S.tabs.indexOf(tab);
    if (at !== -1 && at < S.savedSelection) S.savedSelection -= 1;
    S.tabs = S.tabs.filter(t => t.id !== tab.id);
    cards.delete('t' + tab.id);
    cards.delete('rt' + tab.id);
    shotCache.delete(tab.id);
    largeCache.delete(tab.id);
    const pos = S.items.indexOf(tab);
    if (pos !== -1 && pos < S.selected) S.selected -= 1;
    if (!S.tabs.length) { hide(); return; }
    refresh();
  }

  // -------------------------------------------------------------------------
  // DOM
  // -------------------------------------------------------------------------

  function currentTheme() {
    if (settings.theme === 'light' || settings.theme === 'dark') return settings.theme;
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  // Dim, corners, translucency and accent of the current mode.
  function applyLook() {
    const { classList, style } = ui.overlay;
    for (const v of ['none', 'light', 'medium', 'strong']) classList.toggle('dim-' + v, settings.dim === v);
    for (const v of ['square', 'medium', 'round']) classList.toggle('corners-' + v, settings.corners === v);
    classList.toggle('translucent', !!settings.translucent);
    style.setProperty('--alpha', settings.translucent ? String(settings.panelOpacity / 100) : '1');
    style.setProperty('--accent', settings.highlightColor);
  }

  function buildUI() {
    if (ui) ui.host.remove();

    const host = document.createElementNS(HTML_NS, 'vts-switcher-root');
    host.setAttribute('style', 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;display:block!important');
    const root = host.attachShadow({ mode: 'closed' });

    if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); }
    root.adoptedStyleSheets = [sheet];

    const overlay = el('div', 'overlay ' + currentTheme());
    overlay.tabIndex = -1;
    if (settings.animations === false) overlay.classList.add('no-anim'); // appears instantly, nothing moves
    overlay.style.setProperty('--fade', L.fade + 'px');

    const panel = el('div', 'panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Tab switcher');

    const search = el('div', 'search');
    const input = el('input', 'input');
    input.type = 'text';
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Search');
    const count = el('span', 'count');
    const chip = el('span', 'chip');
    const searchIcon = el('span', 'search-icon');
    searchIcon.append(svg(ICON_SEARCH, 16, 1.4));
    // Grey inline completion behind the text box ("/wo" + "rk/").
    const field = el('div', 'field');
    const ghost = el('div', 'ghost');
    ghost.hidden = true;
    const ghostTyped = el('span', 'ghost-typed');
    const ghostRest = el('span', 'ghost-rest');
    const ghostKey = el('kbd', 'ghost-key', 'Tab');
    ghost.append(ghostTyped, ghostRest, ghostKey);
    field.append(ghost, input);
    search.append(searchIcon, field, count, chip);

    const strip = el('div', 'strip');
    strip.setAttribute('role', 'listbox');

    const empty = el('div', 'empty');
    empty.hidden = true;
    const emptyIcon = el('span', 'empty-icon');
    emptyIcon.append(svg(ICON_EMPTY, 28, 1.2));
    const emptyText = el('span', 'empty-text');
    empty.append(emptyIcon, emptyText);

    const caption = el('div', 'caption');
    const capTitle = el('div', 'cap-title');
    const capSubRow = el('div', 'cap-sub-row');
    const capSub = el('span', 'cap-sub');
    const capPos = el('span', 'cap-pos');
    capSubRow.append(capSub, capPos);
    caption.append(capTitle, capSubRow);

    const hints = el('div', 'hints');
    hints.hidden = !settings.showHints; // "Keyboard hints" setting
    hintsKey = '';

    // Only Split and Columns lay these out side by side; otherwise the body isn't a box of its own.
    const body = el('div', 'body');
    const parent = el('div', 'col parent');
    parent.hidden = true;
    const pane = el('div', 'col pane');
    body.append(parent, strip, empty, pane);

    panel.append(search, body, caption, hints);
    overlay.append(panel);
    root.append(overlay);

    const cardOf = target => {
      const c = target.closest('.card');
      return c && c._item ? c : null;
    };

    // Hover is pure CSS. Selection never follows the mouse.
    overlay.addEventListener('mousedown', e => {
      if (e.target === overlay) { e.preventDefault(); hide(); return; }
      if (e.target !== input) e.preventDefault(); // keep focus in the search box, no autoscroll
    });
    body.addEventListener('click', e => {
      const card = cardOf(e.target);
      if (!card) return;
      if (e.target.closest('.close')) closeTabAt(card._idx);
      else activate(card._item);
    });
    body.addEventListener('auxclick', e => {
      const card = e.button === 1 && cardOf(e.target);
      if (card) { e.preventDefault(); closeTabAt(card._idx); }
    });
    // Mouse wheel: the grid scrolls normally (down); the single row scrolls sideways.
    strip.addEventListener('wheel', e => {
      if (strip.classList.contains('grid') || strip.scrollWidth <= strip.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        strip.scrollLeft += e.deltaY;
      }
    }, { passive: false });
    strip.addEventListener('scroll', onStripScroll, { passive: true });
    for (const type of ['mousemove', 'mousedown', 'wheel']) overlay.addEventListener(type, () => { if (S.visible) keepOpen(); }, { passive: true });
    overlay.addEventListener('mousemove', e => {
      // Missed the modifier's keyup (focus was elsewhere): stay open instead.
      if (S.held && !e.altKey && !e.ctrlKey && !e.metaKey) { S.held = false; updateHints(); }
    }, { passive: true });
    overlay.addEventListener('wheel', e => { if (!e.target.closest('.strip, .style-columns .col')) e.preventDefault(); }, { passive: false });
    overlay.addEventListener('contextmenu', e => e.preventDefault());
    input.addEventListener('input', () => {
      S.query = input.value;
      // Still searching inside the opened folder?
      if (!S.query.startsWith(S.dirPath) || S.query.slice(S.dirPath.length).includes('/')) S.dirId = null;
      S.selected = 0;
      strip.scrollLeft = 0;
      strip.scrollTop = 0;
      refresh();
    });

    const stop = e => e.stopPropagation();
    for (const type of ['click', 'dblclick', 'auxclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup',
      'contextmenu', 'wheel', 'input', 'beforeinput', 'focusin', 'focusout', 'paste', 'copy', 'cut']) {
      host.addEventListener(type, stop);
    }

    // A page's modal dialog makes everything outside it unusable: go inside it.
    ([...document.querySelectorAll('dialog:modal')].pop() || document.documentElement).appendChild(host);
    // The browser's top layer: above fullscreen videos and dialogs, which no z-index can reach.
    try { host.popover = 'manual'; host.showPopover(); } catch (_) {}
    ui = { host, root, overlay, panel, input, strip, parent, pane, cards: [], paneItem: undefined, paneCard: null, empty, emptyText, hints, count, chip, capTitle, capSub, capPos,
      ghost, ghostTyped, ghostRest, selectedCard: null };
  }

  // -------------------------------------------------------------------------
  // Keyboard
  // -------------------------------------------------------------------------

  const isPrimaryModifier = key => key === 'Alt' || key === 'Control' || key === 'Meta';
  const sameKey = (a, b) => a.length === b.length && a.toLowerCase() === b.toLowerCase();

  // The PDF viewer and frames keep the modifier's key press to themselves. The
  // first key event after opening tells whether it is still held.
  function settleHeld(e) {
    if (!S.maybeHeld) return;
    S.maybeHeld = false;
    if (S.mode !== 'tabs') return;
    S.held = isPrimaryModifier(e.key) ? e.type === 'keyup' || e.repeat : e.altKey || e.ctrlKey || e.metaKey;
    if (S.held) updateHints();
  }

  // Called by content.js only while the overlay is open: the page never sees
  // the keyboard. Stopping propagation doesn't cancel the default action, so
  // typing in our search box still works.
  function onKeyDown(e) {
    e.stopImmediatePropagation();
    settleHeld(e);
    if (!e.repeat) keepOpen(); // a key that's stuck or held down doesn't count
    handleOverlayKey(e);
  }

  function handleOverlayKey(e) {
    const key = e.key;
    const searching = S.mode !== 'tabs';
    const altGr = e.getModifierState && e.getModifierState('AltGraph');
    const plain = !e.metaKey && ((!e.ctrlKey && !e.altKey) || altGr);
    // Function-key hotkeys work while Alt is still held (Alt+Q, then F2).
    const hotkeyOk = (!e.ctrlKey || S.held) && !e.metaKey; // S.held: Ctrl may be the switcher's own modifier

    if (key === 'Escape') {
      e.preventDefault();
      if (searching && S.entry === 'tabs') setMode('tabs');
      else hide();
      return;
    }
    if (hotkeyOk && sameKey(key, settings.searchHotkey)) { e.preventDefault(); toggleMode('search'); return; }
    if (hotkeyOk && sameKey(key, settings.bookmarksHotkey)) { e.preventDefault(); toggleMode('bookmarks'); return; }

    if (isFlat()) {
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        // Columns: into and out of folders. Otherwise they move the text cursor.
        if (styleNow() !== 'columns' || e.shiftKey || e.ctrlKey) return;
        const item = S.items[S.selected];
        if (key === 'ArrowRight' && item && item.folder) { e.preventDefault(); openFolder(item); }
        else if (!highlightTerms().length) { e.preventDefault(); if (key === 'ArrowLeft') leaveFolder(); }
        return;
      }
      if (key === 'PageDown' || key === 'PageUp') { e.preventDefault(); moveTo(S.selected + (key === 'PageDown' ? S.rows : -S.rows)); return; }
    }

    switch (key) {
      case 'Tab':
        e.preventDefault();
        if (!e.shiftKey && S.completion) acceptCompletion(S.completion); // fill in the folder name
        else move(e.shiftKey ? -1 : 1);
        return;
      case 'ArrowRight': e.preventDefault(); move(1); return;
      case 'ArrowLeft': e.preventDefault(); move(-1); return;
      case 'ArrowDown': e.preventDefault(); moveRow(1); return;
      case 'ArrowUp': e.preventDefault(); moveRow(-1); return;
      case 'PageDown':
        e.preventDefault();
        if (searching) moveRow(S.rows || 1); else moveTo(S.items.length - 1); // grid: one screen down
        return;
      case 'PageUp':
        e.preventDefault();
        if (searching) moveRow(-(S.rows || 1)); else moveTo(0);
        return;
      case 'End': case 'Home':
        if (searching) break; // move the text cursor in the search box
        e.preventDefault();
        moveTo(key === 'End' ? S.items.length - 1 : 0);
        return;
      case 'Enter':
        e.preventDefault();
        if (e.repeat || e.isComposing) return;
        // Typing "/wo" + Enter fills in the folder. Without a leading "/",
        // Enter still opens the selected bookmark unless the folder is selected.
        if (S.completion && (bookmarkQuery().slash || S.items[S.selected] === S.completion.folder)) {
          acceptCompletion(S.completion);
        } else {
          activate(S.items[S.selected]);
        }
        return;
    }

    if (!searching) {
      if (key === 'Delete' && (plain || S.held)) { e.preventDefault(); closeTabAt(S.selected); return; }
      if (key === 'Home') { e.preventDefault(); moveTo(0); return; }
      if (key === 'End') { e.preventDefault(); moveTo(S.items.length - 1); return; }
      if (plain && key.length === 1 && key !== ' ' && !e.isComposing) {
        e.preventDefault();
        setMode('search', { text: key });
        return;
      }
      if (!isPrimaryModifier(key) && key !== 'Shift') e.preventDefault();
      return;
    }

    if (ui && ui.root.activeElement !== ui.input) ui.input.focus({ preventScroll: true });
  }

  function onKeyUp(e) {
    const primary = isPrimaryModifier(e.key);
    e.stopImmediatePropagation();
    settleHeld(e);
    if (primary) e.preventDefault(); // don't let Alt focus the browser menu
    if (S.held && primary && !e.altKey && !e.ctrlKey && !e.metaKey) {
      S.held = false;
      if (S.mode === 'tabs') activate(S.items[S.selected]);
      else updateHints();
    }
  }

  function onKeyPress(e) {
    if (S.visible) e.stopImmediatePropagation();
  }

  function onBlur() {
    hide({ restoreFocus: false });
  }

  // A frame took the keyboard, e.g. the PDF viewer when it finishes loading: take it back.
  function keepFocus() {
    if (!S.visible) return;
    prevFocus = deepActiveElement();
    (S.mode === 'tabs' ? ui.overlay : ui.input).focus({ preventScroll: true });
  }

  function onVisibility() {
    if (document.hidden) hide({ restoreFocus: false });
  }

  let resizeTimer = 0;
  function onResize() {
    if (!S.visible) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(refresh, 80); // capacity may change with the window size
  }

  // -------------------------------------------------------------------------
  // Styles — Windows 11 / macOS inspired. Inlined: nothing fetched per page.
  // -------------------------------------------------------------------------

  const CSS = `
:host{all:initial}
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}

.overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;
  background:var(--scrim);color:var(--text);outline:none;cursor:default;user-select:none;
  font:400 13px/1.4 ${FONT};
  -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;animation:vts-fade .12s ease-out}

.dark{--scrim:rgba(0,0,0,.42);--surface:32,32,32;--surface-hi:42,42,42;--layer:rgba(255,255,255,.045);
  --stroke:rgba(255,255,255,.075);--stroke-hi:rgba(255,255,255,.13);--edge:rgba(255,255,255,.06);
  --text:#fff;--text-2:rgba(255,255,255,.76);--text-3:rgba(255,255,255,.52);
  --hover:rgba(255,255,255,.06);--thumb:#2c2c2c;--glow:rgba(255,255,255,.09);
  --shadow:0 40px 90px rgba(0,0,0,.55),0 10px 28px rgba(0,0,0,.4)}
.light{--scrim:rgba(0,0,0,.2);--surface:249,249,249;--surface-hi:255,255,255;--layer:rgba(0,0,0,.028);
  --stroke:rgba(0,0,0,.075);--stroke-hi:rgba(0,0,0,.14);--edge:rgba(255,255,255,.9);
  --text:#1a1a1a;--text-2:rgba(0,0,0,.7);--text-3:rgba(0,0,0,.5);
  --hover:rgba(0,0,0,.045);--thumb:#ebebeb;--glow:rgba(255,255,255,.28);
  --shadow:0 40px 90px rgba(0,0,0,.24),0 10px 28px rgba(0,0,0,.12)}

/* ---- Style settings ---- */
/* Background dim */
.dim-none{--scrim:transparent}
.dark.dim-light{--scrim:rgba(0,0,0,.2)}  .light.dim-light{--scrim:rgba(0,0,0,.08)}
.dark.dim-strong{--scrim:rgba(0,0,0,.66)} .light.dim-strong{--scrim:rgba(0,0,0,.42)}
/* Corner style */
.overlay{--r-panel:16px;--r-card:12px;--r-thumb:8px;--r-ctl:8px}
.corners-square{--r-panel:6px;--r-card:4px;--r-thumb:2px;--r-ctl:4px}
.corners-round{--r-panel:24px;--r-card:18px;--r-thumb:12px;--r-ctl:12px}

.panel{display:flex;flex-direction:column;width:var(--panel-w);max-width:calc(100vw - 32px);padding:16px;
  border-radius:var(--r-panel);
  background:linear-gradient(180deg,rgba(var(--surface-hi),var(--alpha,1)),rgba(var(--surface),var(--alpha,1)) 64px);
  border:1px solid var(--stroke);box-shadow:var(--shadow),inset 0 1px 0 var(--edge);
  animation:vts-pop .18s cubic-bezier(.16,1,.3,1)}
/* Translucent (acrylic / vibrancy): see-through, blurred panel */
.translucent .panel{-webkit-backdrop-filter:blur(30px) saturate(160%);backdrop-filter:blur(30px) saturate(160%)}
.translucent .thumb{background:rgba(128,128,128,.14)}
.translucent .search{background:rgba(128,128,128,.12)}

/* Search box (Windows 11 text field) */
.search{display:none;align-items:center;gap:10px;height:40px;margin-bottom:14px;padding:0 6px 0 12px;
  border-radius:var(--r-ctl);background:var(--layer);border:1px solid var(--stroke);box-shadow:inset 0 -2px 0 var(--accent);color:var(--text-3)}
.searching .search{display:flex}
.search-icon{display:inline-flex;color:var(--text-2)}
.input{all:unset;position:relative;z-index:1;flex:1;min-width:0;height:100%;font:inherit;font-size:14px;color:var(--text);caret-color:var(--accent);user-select:text}
.input::placeholder{color:var(--text-3)}
.field{position:relative;flex:1;min-width:0;height:100%;display:flex;align-items:center}
.ghost{position:absolute;inset:0;display:flex;align-items:center;gap:0;font-size:14px;white-space:pre;overflow:hidden;pointer-events:none}
.ghost-typed{visibility:hidden}
.ghost-rest{color:var(--text-3)}
.ghost-key{margin-left:8px;height:18px;min-width:0;font-size:10px}
.count{font-size:12px;color:var(--text-3);white-space:nowrap;font-variant-numeric:tabular-nums}
.chip{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:6px;font-size:12px;font-weight:500;
  color:var(--text-2);background:var(--hover);border:1px solid var(--stroke);white-space:nowrap;max-width:240px;overflow:hidden;text-overflow:ellipsis}
.chip::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:var(--accent)}

/* One-row strip */
.body{display:contents}
.col{display:none}
.strip{position:relative;display:flex;gap:var(--gap);justify-content:safe center;margin:-8px;padding:8px;
  overflow-x:auto;overflow-y:hidden;overscroll-behavior:contain;scrollbar-width:none}
.strip::-webkit-scrollbar{display:none}
.strip.grid{display:grid;grid-template-columns:repeat(var(--cols),var(--w));justify-content:center;align-content:start;
  grid-auto-rows:var(--card-h);max-height:var(--grid-h);overflow:hidden auto;-webkit-mask-image:none;mask-image:none}
.strip.grid.fade-t{-webkit-mask-image:linear-gradient(180deg,transparent,#000 var(--fade));mask-image:linear-gradient(180deg,transparent,#000 var(--fade))}
.strip.grid.fade-b{-webkit-mask-image:linear-gradient(0deg,transparent,#000 var(--fade));mask-image:linear-gradient(0deg,transparent,#000 var(--fade))}
.strip.grid.fade-t.fade-b{-webkit-mask-image:linear-gradient(180deg,transparent,#000 var(--fade),#000 calc(100% - var(--fade)),transparent);
  mask-image:linear-gradient(180deg,transparent,#000 var(--fade),#000 calc(100% - var(--fade)),transparent)}
.strip.fade-l{-webkit-mask-image:linear-gradient(90deg,transparent,#000 var(--fade));mask-image:linear-gradient(90deg,transparent,#000 var(--fade))}
.strip.fade-r{-webkit-mask-image:linear-gradient(270deg,transparent,#000 var(--fade));mask-image:linear-gradient(270deg,transparent,#000 var(--fade))}
.strip.fade-l.fade-r{-webkit-mask-image:linear-gradient(90deg,transparent,#000 var(--fade),#000 calc(100% - var(--fade)),transparent);
  mask-image:linear-gradient(90deg,transparent,#000 var(--fade),#000 calc(100% - var(--fade)),transparent)}

/* Cards */
.card{position:relative;flex:none;display:flex;flex-direction:column;gap:8px;width:var(--w);padding:8px;border-radius:var(--r-card);
  transition:background-color .12s ease,opacity .15s ease}
.card.bottom{flex-direction:column-reverse}
.card:hover{background:var(--hover)}
.card:hover .thumb::after{opacity:1;visibility:visible}
.card:hover .close{opacity:1;visibility:visible;pointer-events:auto}
.card.sel{background:var(--hover);box-shadow:0 0 0 2px var(--accent),0 0 0 5px color-mix(in srgb,var(--accent) 24%,transparent)}
.card.closing{opacity:.3;pointer-events:none}

.head{display:flex;align-items:center;gap:8px;height:24px;padding-left:4px}
.fav{flex:none;width:16px;height:16px;border-radius:3px;object-fit:contain}
.title{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12.5px;color:var(--text)}
.flag{flex:none;display:inline-flex;color:var(--text-3)}
.close{all:unset;flex:none;display:grid;place-items:center;width:24px;height:24px;border-radius:6px;color:var(--text-2);
  opacity:0;visibility:hidden;pointer-events:none;transition:opacity .1s ease,visibility .1s,background-color .1s ease,color .1s ease}
.close:hover{background:#c42b1c;color:#fff}
.close:active{background:#a32315;color:#fff}

.thumb{position:relative;height:var(--th);border-radius:var(--r-thumb);background:var(--thumb);box-shadow:inset 0 0 0 1px var(--stroke)}
.thumb::after{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--glow);opacity:0;visibility:hidden;transition:opacity .12s ease,visibility .12s;pointer-events:none}
.shot{display:block;border-radius:inherit;width:100%;height:100%;object-fit:cover;object-position:top}
.wait .shot,.wait .ph{visibility:hidden}
.ph{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px;text-align:center;color:var(--text-3)}
.ph-tile{display:grid;place-items:center;width:48px;height:48px;border-radius:12px;background:var(--layer);border:1px solid var(--stroke)}
.ph-icon{width:28px;height:28px;object-fit:contain}
.ph-text{max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:11.5px}
.ph-text.sub{font-size:10.5px;opacity:.85}
/* Small cards (2–3 rows, search grid): shrink the placeholder so nothing gets clipped */
.thumb{contain:size layout style}
.small .ph{gap:5px;padding:6px}.small .ph-tile{width:34px;height:34px;border-radius:9px}.small .ph-icon{width:20px;height:20px}.small .ph-text.sub{display:none}
.tiny .ph-text{display:none}
.badge{position:absolute;left:8px;top:8px;z-index:1;padding:2px 8px;border-radius:99px;font-size:10.5px;font-weight:600;
  color:#fff;background:rgba(20,20,20,.72);border:1px solid rgba(255,255,255,.14)}
.folder-icon{display:inline-flex;align-items:center;justify-content:center;color:#e8b339}
.folder-tile{color:#e8b339;background:color-mix(in srgb,#e8b339 14%,transparent);border-color:color-mix(in srgb,#e8b339 30%,transparent)}
.badge.win{display:inline-flex;align-items:center;gap:5px;background:color-mix(in srgb,var(--accent) 78%,#000);border-color:rgba(255,255,255,.22)}
mark{color:inherit;background:color-mix(in srgb,var(--accent) 42%,transparent);border-radius:3px;padding:0 1px}

/* Empty state */
.empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;height:var(--card-h);color:var(--text-3)}
.empty-icon{display:inline-flex;opacity:.7}

/* Caption: full title of the selected tab, like macOS */
.caption{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;height:42px;margin-top:12px;text-align:center;min-width:0}
.cap-title{max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:14px;font-weight:600;letter-spacing:-.005em}
.cap-sub-row{display:flex;gap:10px;max-width:100%;font-size:12px;color:var(--text-3)}
.cap-sub{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cap-pos{flex:none;font-variant-numeric:tabular-nums}
.cap-pos:empty{display:none}

/* Keyboard hints */
.hints{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 18px;margin-top:12px;padding-top:12px;border-top:1px solid var(--stroke);
  font-size:11.5px;color:var(--text-3)}
.hint{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
kbd{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:20px;padding:0 6px;border-radius:5px;
  font:500 11px/1 inherit;color:var(--text-2);background:var(--layer);border:1px solid var(--stroke-hi);border-bottom-width:2px}

/* ---- Switcher styles (Alt+Q). Sizes match ARC, ARC_OVER and STACK above ---- */
.style-arc .caption,.style-stack .caption{display:none}

/* Arc: compact cards, tinted selection */
.style-arc .panel{padding:12px;background:rgba(var(--surface),var(--alpha,1))}
.style-arc .card{gap:6px;padding:6px}
.style-arc .head{height:20px;padding-left:2px;gap:6px}
.style-arc .title{font-size:12px}
.style-arc .close{width:20px;height:20px}
.style-arc .card.sel{background:color-mix(in srgb,var(--accent) 26%,transparent);box-shadow:none}
.style-arc .card.sel .thumb{box-shadow:0 0 0 2px var(--accent)}
.titles-over .panel{padding:14px}
.titles-over .card,.titles-over .card.sel{padding:0;background:none}
.titles-over .card.sel .thumb{box-shadow:0 0 0 3px var(--accent)}
.titles-over .thumb{border-radius:var(--r-card)}
.titles-over .head{position:absolute;z-index:2;inset:0 0 auto;height:44px;padding:0 6px 12px 10px;
  border-radius:var(--r-card) var(--r-card) 0 0;background:linear-gradient(rgba(0,0,0,.78),rgba(0,0,0,.6) 55%,transparent)}
.titles-over :is(.title,.flag,.close){color:#fff}
.titles-over .title{font-weight:600}
.titles-over .badge{top:auto;bottom:8px}

/* Stack: see stackCards(). Titles below: the cards behind show at the bottom instead of the top. */
.style-stack .panel{padding:0;border:0;background:none;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none;pointer-events:none}
.style-stack .strip{display:block;height:var(--stack-h);margin:0;padding:0;overflow:visible;-webkit-mask-image:none;mask-image:none}
.style-stack .card{position:absolute;left:0;bottom:0;gap:0;padding:0 8px 8px;pointer-events:auto;
  background:rgba(var(--surface),var(--alpha,1));box-shadow:0 0 0 1px var(--stroke-hi),0 12px 32px rgba(0,0,0,.35);
  transform-origin:top;
  transition:transform .2s cubic-bezier(.16,1,.3,1),opacity .15s ease}
.style-stack .card.bottom{top:0;bottom:auto;padding:8px 8px 0;transform-origin:bottom}
.style-stack .card:hover{background:rgba(var(--surface-hi),var(--alpha,1))}
.style-stack.translucent .card:not(.away){-webkit-backdrop-filter:blur(30px) saturate(160%);backdrop-filter:blur(30px) saturate(160%)}
.style-stack .card.sel{box-shadow:0 0 0 2px var(--accent),0 24px 56px rgba(0,0,0,.45)}
.style-stack .card:not(.sel) .thumb{visibility:hidden}
.style-stack .card.away{opacity:0;pointer-events:none}
.style-stack .head{height:36px;padding-left:6px}
.style-stack .title{font-size:13px}
.style-stack .sel .title{font-weight:600}
.style-stack .sel .head::after{content:attr(data-pos);font-size:12px;color:var(--text-3);font-variant-numeric:tabular-nums}
.style-stack .empty{pointer-events:auto}
.style-stack .hints{align-self:center;width:max-content;max-width:calc(100vw - 32px);margin-top:16px;padding:10px 14px;border:1px solid var(--stroke);border-radius:var(--r-card);background:rgb(var(--surface))}

/* ---- Search styles made of rows: Split, List, Columns, Folders ---- */
.flat .panel{padding:0;overflow:hidden}
.flat .caption{display:none}
.flat .search{flex:none;height:56px;margin:0;padding:0 16px 0 20px;gap:12px;border:0;border-bottom:1px solid var(--stroke);border-radius:0;background:none;box-shadow:none}
.flat .input,.flat .ghost{font-size:17px}
.flat .strip,.style-columns .col{display:block;position:relative;margin:0;padding:8px;overflow:hidden auto;overscroll-behavior:contain;
  -webkit-mask-image:none;mask-image:none;scrollbar-width:thin;scrollbar-color:var(--stroke-hi) transparent}
.flat .strip{max-height:var(--body-h)}
.flat .empty{height:132px}
.line{flex-direction:row;align-items:center;gap:12px;width:auto;height:44px;padding:0 12px;border-radius:var(--r-ctl)}
.line .title{font-size:13.5px}
.line .text{flex:1;min-width:0;display:flex;flex-direction:column}
.line .text .title{flex:none;line-height:18px}
.flat .sub{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px;line-height:16px;color:var(--text-3)}
.line .info{flex:none;max-width:45%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px;color:var(--text-3);font-variant-numeric:tabular-nums}
.line .close{position:absolute;right:10px;top:50%;margin-top:-12px}
.line:has(.close):hover .info{visibility:hidden}
.card.line.sel{background:linear-gradient(var(--hover),var(--hover)),color-mix(in srgb,var(--accent) 26%,transparent);box-shadow:none}
.card.line.path{background:var(--hover)}
.group{display:flex;align-items:center;gap:8px;padding:12px 12px 6px;font-size:12px;font-weight:600;line-height:16px;color:var(--text-3)}
.group svg{flex:none;color:#e8b339}
.flat .hints{flex:none;justify-content:flex-start;margin:0;padding:12px 20px}
.flat .hints::after{content:attr(data-pos);flex:1 1 40px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:right;line-height:20px;font-variant-numeric:tabular-nums}
/* List and Folders stay at the top, so the search box doesn't move as results change */
.style-list,.style-folders{align-items:flex-start;padding-top:10vh}
/* Split */
.style-split .body,.style-columns .body{display:grid;height:var(--body-h)}
.style-split .body{grid-template-columns:minmax(0,38.5fr) minmax(0,61.5fr)}
.style-split .empty,.style-columns .empty{height:100%}
.style-split .pane{display:block;padding:20px;border-left:1px solid var(--stroke)}
.style-split .pane .card{width:auto;gap:12px;padding:0;background:none}
.style-split .pane .head{flex-wrap:wrap;gap:0 10px;height:48px;padding:0;align-content:center}
.style-split .pane .title{font-size:16px;font-weight:600;line-height:24px}
.style-split .pane .sub{flex:1 0 100%;padding-left:26px}
.style-split.narrow .body{grid-template-columns:minmax(0,1fr)}
.style-split.narrow .pane{display:none}
/* Columns: parent folder, current folder, selected folder */
.style-columns .body{grid-template-columns:repeat(3,minmax(0,1fr))}
.style-columns .line{height:38px;gap:10px;padding:0 10px}
.style-columns .strip{border-right:1px solid var(--stroke)}
.style-columns .parent{border-right:1px solid var(--stroke)}
.style-columns.narrow .body{grid-template-columns:repeat(2,minmax(0,1fr))}
.style-columns.narrow .parent{display:none}

@keyframes vts-fade{from{opacity:0}}
@keyframes vts-pop{from{opacity:0;transform:scale(.97)}}
/* Animations off: absolutely nothing animates or transitions */
.no-anim,.no-anim *,.no-anim *::before,.no-anim *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
@media (prefers-reduced-motion:reduce){.overlay,.panel{animation:none}.overlay .card,.close,.thumb::after{transition:none}}
`;

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  function cycle(direction) {
    if (!S.visible) return false;
    move(direction === 'backward' ? -1 : 1);
    return true;
  }

  function destroy() {
    clearTimeout(idleTimer);
    if (ui) ui.host.remove();
    ui = null;
    S.visible = false;
  }

  return {
    get visible() { return S.visible; },
    openSwitcher, openDirect, cycle, applyShots: lateShots,
    settingsChanged: applySettings,
    onKeyDown, onKeyUp, onKeyPress, onBlur, keepFocus, onVisibility, onResize,
    destroy
  };
}
