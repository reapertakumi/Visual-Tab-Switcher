# Changelog

All notable changes to Visual Tab Switcher are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/).

## [0.2.5] - 2027-01-01

### Added
- Pressing <kbd>Alt</kbd>+<kbd>Q</kbd> on a PDF, HTML page or other local file while file access is off now says so and takes you to the switch. Before, it jumped to another tab without a word. Global search shortcuts do the same.
- A step in the setup for using the switcher on local files.

### Removed
- **Work on local files** in Settings. The setup and the new message take its place.

## [0.2.4] - 2027-01-01

### Added
- **Work on local files** in Settings and a tip at the end of the setup: take you to Chrome's *Allow access to file URLs*, which the switcher and both searches need on PDFs and other files on your computer.

### Changed
- The first time you open the switcher on a page is a little faster, on every site.

### Fixed
- Releasing <kbd>Alt</kbd> switches tabs in PDFs too. Before, the switcher stayed open.
- The switcher no longer disappears when you open it while a PDF is still loading.
- The switcher opens right away on PDFs, images, text and other local files. It could take a second or more after you had been on one for a while.
- The switcher and both searches open on SVG and XML files.

## [0.2.3] - 2026-12-24

### Fixed
- <kbd>Delete</kbd> closes the selected tab while you are still holding <kbd>Alt</kbd>.
- Tab search finds every open tab when *Tabs shown* is set to a number.
- Bookmark folders with a `/` in their name open in every style, and opening a folder no longer mixes in others with the same name.
- The switcher appears above fullscreen videos and pop-up dialogs.
- All previews load on large screens with many tabs.
- No screenshots are taken while *Show previews* is off.
- *Capture all previews now* minimizes windows again that were minimized, and shows the right number when you stop it early.
- Settings and the setup no longer undo each other's changes when both are open.
- Closing a tab in the search no longer shifts the selection in the switcher.
- Cards no longer stay blank when you go from Stack to a Classic search.

## [0.2.2] - 2026-12-23

### Added
- **Closes by itself**: the switcher, tab search and bookmark search close after 60 seconds without a key press or mouse movement.
- **Capture all previews now** is also on the Tab Search page in Settings.
- **Low-quality notice**: when you pick Split or Stack and your saved previews are too small for it, a pop-up offers to recapture them all or clear the old ones.
- **Previews for tabs you haven't visited**: made in the background from the page's layout until your first visit. If you stop on a tab Chrome has unloaded, it is loaded in the background first.
- **Revert** button for *Use Ctrl+Tab* in Settings: shows the steps to go back to <kbd>Alt</kbd>+<kbd>Q</kbd>.

### Changed
- **Sharper previews in Split and Stack**: the large preview has its own high-quality picture, saved as WebP (usually 50 to 100 KB). It loads ahead for the tabs next to the selected one, so you don't see a blurry picture first. Tabs get theirs the next time they are captured. If you use neither style, only the small, light previews are made, as before.
- **Previews never use more than 10 MB.** When space runs out, the oldest sharp pictures are deleted first, then the oldest small ones.
- **Smoother Classic tab search**: the remaining cards are built one at a time in spare moments, never while you scroll.
- Settings feels smoother: short fades between sections and options, and the page no longer shifts when the scrollbar appears.

### Fixed
- The Settings page no longer flashes when it opens: it starts in your theme and appears once, already filled in.
- The switcher and both searches always close when you go to another window, app, tab or page, also when they were opened from the address bar or were still opening.
- Previews are no longer lost when Chrome unloads a tab to save memory, or for unloaded tabs after *Capture all previews now*.

## [0.2.1] - 2026-12-23

Three switcher styles, new styles for tab search and bookmark search, and a redesigned Settings page. Your settings are kept, and the switcher looks the same until you pick other styles.

### Added
- **Switcher styles** (Settings → *Switcher style*) for <kbd>Alt</kbd>+<kbd>Q</kbd>.
  - **Classic**: the switcher as it was in 0.2.0. This is the default.
  - **Arc**: compact cards with a tinted selection. With one row and *Tab title* set to above, the titles sit on the previews.
  - **Stack**: one large preview of the selected tab, with the title bars of the next tabs behind it. Holds up to 12 tabs.
  - Theme, accent color, corners, background dim, tab title, keyboard hints and translucency apply to every style.
- **Tab search styles** (Settings → Tab Search → *Search style*):
  - **Classic**: the grid of previews. This is the default.
  - **Split**: a list of results next to one large preview of the selected tab.
  - **List**: compact rows, grouped by window.
- **Bookmark search styles** (Settings → Bookmark Search → *Bookmark style*):
  - **Classic**: the grid of cards. This is the default.
  - **Columns**: folders side by side. <kbd>→</kbd> opens a folder and <kbd>←</kbd> goes back.
  - **Folders**: compact rows, grouped by folder.
- **Separate looks**: tab search and bookmark search can have their own accent color, corners, background dim, translucency, panel opacity and size. Set *Look* to **Custom** on their Settings pages, or keep **Same as Tab Switcher** (the default).
- **Ctrl+Tab support** (Settings → *Use Ctrl+Tab*): steps to open the switcher with <kbd>Ctrl</kbd>+<kbd>Tab</kbd> instead of Chrome's own tab switching. Chrome needs a one-time manual step for it.
- **Live previews for Tab Search and Bookmark Search** in Settings, showing your own hotkeys.

### Changed
- **Redesigned Settings page.** The live preview stays in view next to the settings and looks like the real switcher. In narrow windows it moves above them.
- Most dropdowns are now one-click buttons, and accent colors are swatches.
- *Tabs in the switcher* is now *Tabs shown*. *Auto*, *Auto · 2 rows* and *Auto · 3 rows* are now **1 row**, **2 rows** and **3 rows**.
- *Show keyboard hints*, *Tab title position* and *Corner style* are now *Keyboard hints*, *Tab title* and *Corners*.
- The Settings page has a slim scrollbar that matches the theme.
- **Faster switcher**: it does less layout work, reuses its styles between openings, and loads your 12 most recent previews as soon as <kbd>Alt</kbd> is pressed.
- **Faster tab search and bookmark search**: only the results on screen are built right away, so opening and typing stay smooth with many tabs or bookmarks. Scrolling takes less work too.
- Large inline tab icons are no longer sent with the tab list; those tabs use the browser's icon cache.
- Settings changes and the opacity slider only redraw what changed, and scrolling Settings is lighter with a translucent panel.

## [0.2.0] - 2026-11-19

A complete rewrite. Every part of the extension was rebuilt for speed, reliability and a modern look, and a lot of new features were added.

> [!IMPORTANT]
> **Updating from 0.1?** A short "What's new" setup opens once after the update. Your settings are kept. If *Previous tab* (<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Q</kbd>) isn't assigned afterwards, set it at `chrome://extensions/shortcuts`. Tab counts that no longer exist (5, 7, 9, 11, 16 and 20) switch to **Auto**.

### Added

#### Switcher (<kbd>Alt</kbd>+<kbd>Q</kbd>)
- **Tabs from all windows** in one most-recently-used list. Tabs in another window get a **Window 2** badge, and the caption says *"In window 2"*. Switching to one brings its window to the front.
- **Hover feedback** like the Windows task switcher: hovering a card brightens it and reveals its ✕ without changing the selection.
- **Previous tab** shortcut: <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Q</kbd>.
- **Quick tap**: tapping <kbd>Alt</kbd>+<kbd>Q</kbd> and releasing immediately jumps straight back to the previous tab.
- **Close tabs** from the switcher: click ✕, middle-click a card, or press <kbd>Delete</kbd>.
- **Caption** under the cards with the selected tab's full title, its address and its position (*"2 / 12"*), plus *"8 more, press F2 to search"* when not every tab fits.
- **Badges** on cards: *Current* (the tab you're on), pinned and playing-audio icons.
- **Layouts**: *Auto* (one row), *Auto · 2 rows* and *Auto · 3 rows*, with <kbd>↑</kbd> <kbd>↓</kbd> to move between rows.
- **Typing starts a search** once <kbd>Alt</kbd> is released.
- <kbd>Home</kbd>, <kbd>End</kbd>, <kbd>PageUp</kbd> and <kbd>PageDown</kbd> navigation.

#### Tab search (<kbd>F2</kbd>)
- Results in a **grid that fills the screen** and **scrolls** for more (mouse wheel, <kbd>↑</kbd> <kbd>↓</kbd>, <kbd>PageUp</kbd> <kbd>PageDown</kbd>), up to 150 results.
- Matches **titles and addresses**; every word must match. Matches are highlighted and ranked (title start, then word start, then anywhere, then address).
- <kbd>F2</kbd> **from the switcher searches the current window**, and works while still holding <kbd>Alt</kbd>. <kbd>F2</kbd> on a page searches all windows.
- Search box with a result count and a scope label (*This window* / *All windows* / *Bookmarks*).

#### Bookmark search (<kbd>F4</kbd>)
- Bookmarks shown **in bookmark-bar order**, followed by *Other bookmarks* and *Mobile bookmarks*.
- **Folder cards** with a folder icon, their name, bookmark count and location. <kbd>Enter</kbd> opens a folder.
- **Folder completion**: type the start of a folder name, see the rest in grey, press <kbd>Tab</kbd> (or <kbd>Enter</kbd>) to complete it (`/wo` → `/Work/`).
- **Folder syntax**: `/Work/` browses a folder, `/Work/report` searches inside it, `/Work/Reports/` goes into subfolders.

#### Previews
- **Capture all previews now** (Settings and setup): shows each open tab once to take its picture, then restores every window's tab, the focused window, the recent-tabs order and unloaded tabs. Includes a progress bar and Stop.
- Preview captured **when <kbd>Alt</kbd> is pressed**, so the tab you're leaving is always up to date.
- Previews refreshed when a single-page app changes its address and when a window regains focus.

#### Look and settings
- **Windows 11-inspired design** for the switcher, settings and setup, in light and dark.
- **Style** section with a **live preview**: theme, accent color (9 colors), keyboard hints on/off, title position, **translucent panel** (frosted glass) with opacity, background dim and corner style.
- **Guided first-time setup** (`welcome.html`): try <kbd>Alt</kbd>+<kbd>Q</kbd>, <kbd>F2</kbd> and <kbd>F4</kbd> on the page, choose keys, theme, accent and layout, and capture previews. Opens on install, once after updating from 0.1, and from Settings → *Run setup again*.
- Settings **save automatically**. Clicking a shortcut opens the browser's shortcuts page.
- **Reset extension** button in Settings: after a confirmation, restores all defaults, deletes saved previews and opens the setup as on first install.
- **Animations** setting: turn it off and the switcher appears instantly, with no fade, pop, hover transition or smooth scrolling.
- **Refresh previews** setting: every 10 seconds, 30 seconds (default) or minute.
- Optional **global shortcuts** for tab search and bookmark search (set at `chrome://extensions/shortcuts`), which also work while the address bar has focus.
- The switcher, <kbd>F2</kbd> and <kbd>F4</kbd> also work **on the extension's own pages** (Settings and setup).
- When a page can't show the switcher (`chrome://` pages, the Web Store), <kbd>Alt</kbd>+<kbd>Q</kbd> **jumps to the previous tab** instead of doing nothing.

### Changed
- **Selection only moves with the keyboard.** The mouse no longer changes the selection on hover.
- **Fixed card size**: a window with 2 tabs no longer gets huge cards, and the switcher shows only as many tabs as fit, so nothing is cut off.
- **Much faster opening**: the switcher opens with titles only and loads previews for the visible cards afterwards, instead of sending every screenshot at once.
- **Lighter on every page**: only a ~7 KB loader runs on each page (down from 64 KB). The switcher (`ui.js`) is loaded the first time you press <kbd>Alt</kbd>, <kbd>F2</kbd> or <kbd>F4</kbd> on that page, and settings are read once the page is idle.
- **Saved previews are no longer broadcast to every tab.** Pages now only listen for settings changes, so each capture is no longer copied into every open tab.
- **Less memory per tab**: previews shown in the switcher are freed 30 seconds after it closes, and at most 40 are kept per tab. The background keeps at most 60 in memory and reads the rest from storage when needed.
- **Fewer screenshots**: switching back to a tab or window, or pressing Alt on it, only takes a new preview if the page's address changed or the preview is older than the new **Refresh previews** setting.
- **Previews are stored one per tab** instead of as one big blob, so each capture writes about 20 KB instead of rewriting megabytes. Thumbnails are scaled to 480 px wide.
- Up to **200 previews** cached instead of 25, so large tab collections keep their previews.
- The background service worker wakes up faster: it only loads the recent-tabs order and a small preview index.
- Search typing is smoother: cards are reused and search text is prepared once per tab.
- *Tabs in the switcher* options are now **Auto, Auto · 2 rows, Auto · 3 rows, 4, 6, 8, 10 and 12**.
- Hotkey options are <kbd>F1</kbd> to <kbd>F12</kbd>; the non-working *Custom* option was removed.
- New store name: *Visual Tab Switcher: Tab Previews, Search & Bookmarks*, with a new description.

### Fixed
- **Previews were often missing.** Captures are now queued under Chrome's 2-per-second limit, retried when they fail, taken for pages that are still loading, and no longer dropped when switching tabs quickly.
- **A screenshot could be saved under the wrong tab** when switching during a capture.
- **The switcher could appear in its own previews.**
- **The preview cache could exceed the storage limit**, losing all previews.
- **The switcher could get stuck open** after a quick <kbd>Alt</kbd>+<kbd>Q</kbd> tap.
- **Keys reached the page while the switcher was open**, which could trigger shortcuts on sites like YouTube or Google Docs. The old fix also broke on pages with a strict Content Security Policy.
- **Bookmark favicons didn't load.** The old fallback also sent your bookmark domains to Google's favicon service; icons now come from the browser itself.
- **Switching to a tab in another window didn't bring that window to the front.**
- **Errors when the script was injected twice** (for example after an extension update).
- **The recent-tabs order could be lost** when the background service worker restarted.
- Fallback icons and text overflowed small cards in the 2- and 3-row layouts and search grids.
- An empty tab search in a new window was aligned to the left instead of centred.
- A synthetic keyboard event from browser autofill could cause an error.
- **Settings page**: it showed the wrong default shortcut (*Ctrl+Shift+Q* instead of *Alt+Q*), the *Custom* hotkey option did nothing, and it wrongly said changes needed a browser restart.

### Removed
- `tab-switcher.js`: an unused script that sent a message nothing listened to.
- `styles.css`: the switcher's styles are now built into `ui.js`.
- The `activeTab` permission (already covered by the existing site access). The new `favicon` permission is used for bookmark icons.
- Old preview and recent-tabs caches from 0.1 are deleted automatically on update.

## [0.1] - 2026-05-14

### Added
- First public version.
- Visual tab switcher with screenshot previews, opened with <kbd>Alt</kbd>+<kbd>Q</kbd>.
- Tab search and bookmark search with <kbd>F2</kbd> and <kbd>F4</kbd>.
- Settings page with theme, highlight color, number of tabs and preview options.

[0.2.5]: https://github.com/reapertakumi/Visual-Tab-Switcher/compare/0.2.4...HEAD
[0.2.4]: https://github.com/reapertakumi/Visual-Tab-Switcher/compare/0.2.3...0.2.4
[0.2.3]: https://github.com/reapertakumi/Visual-Tab-Switcher/compare/0.2.2...0.2.3
[0.2.2]: https://github.com/reapertakumi/Visual-Tab-Switcher/compare/0.2.1...0.2.2
[0.2.1]: https://github.com/reapertakumi/Visual-Tab-Switcher/compare/0.2...0.2.1
[0.2.0]: https://github.com/reapertakumi/Visual-Tab-Switcher/compare/40a337b...0.2
[0.1]: https://github.com/reapertakumi/Visual-Tab-Switcher/tree/40a337b
