<div align="center">

<img src="icons/icon128.png" width="96" alt="">

# Visual Tab Switcher

**Hold Alt, tap Q, and see your tabs before you switch.**

Tab previews, tab search and bookmark search for Chrome, all from the keyboard.

[**Add to Chrome**](https://chromewebstore.google.com/detail/visual-tab-switcher/bbigihlnllkbgknaafnndekbjekkkcgk) · [What's new](CHANGELOG.md) · [Report a bug](https://github.com/reapertakumi/Visual-Tab-Switcher/issues)

<img src="store-assets/screenshots/switcher-arc.png" width="860" alt="The switcher in the Arc style, with ten tab previews in two rows">

</div>

## Three keys to know

| Key | What it opens |
| --- | --- |
| <kbd>Alt</kbd>+<kbd>Q</kbd> | **The switcher:** your recent tabs from every window, newest first |
| <kbd>F2</kbd> | **Tab search:** find an open tab by its title or address |
| <kbd>F4</kbd> | **Bookmark search:** find a bookmark, or browse your folders |

Your data stays yours: there is no account, no tracking and no ads.

**On this page:** [Install](#install) · [Switch tabs](#switch-tabs) · [Search tabs](#search-tabs) · [Search bookmarks](#search-bookmarks) · [Make it yours](#make-it-yours) · [Keyboard reference](#keyboard-reference) · [Privacy](#privacy) · [Help](#help) · [For developers](#for-developers)

## Install

Get it from the [Chrome Web Store](https://chromewebstore.google.com/detail/visual-tab-switcher/bbigihlnllkbgknaafnndekbjekkkcgk). A short setup then lets you try the keys and pick a look.

It needs Chrome 116 or newer, or a similarly recent Edge, Brave, Vivaldi or Opera.

<details>
<summary><b>Install from source</b></summary>

1. Download this repository as a ZIP and unzip it, or clone it:
   ```bash
   git clone https://github.com/reapertakumi/Visual-Tab-Switcher.git
   ```
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the `Visual-Tab-Switcher` folder.

</details>

## Switch tabs

1. Hold <kbd>Alt</kbd> and tap <kbd>Q</kbd> to open the switcher.
2. Tap <kbd>Q</kbd> again to move to the next tab.
3. Release <kbd>Alt</kbd> to switch.

To jump back to your previous tab, tap <kbd>Alt</kbd>+<kbd>Q</kbd> once, quickly.

Press <kbd>Delete</kbd> to close the selected tab. With the mouse, click a tab to open it, or middle-click it to close it.

### Pick a style

<table>
<tr>
<td width="50%"><img src="store-assets/screenshots/switcher-classic.png" alt="Classic style: one row of cards with the selected tab's title below"></td>
<td width="50%"><img src="store-assets/screenshots/switcher-stack.png" alt="Stack style: one large preview with other tabs behind it"></td>
</tr>
<tr>
<td><b>Classic</b> (default): cards, with the selected tab's full title below</td>
<td><b>Stack</b>: one large preview, with the next tabs waiting behind it</td>
</tr>
</table>

**Arc**, shown at the top of this page, has compact cards with a tinted selection. Classic and Arc can show one, two or three rows.

### Where previews come from

Chrome only lets an extension capture the tab you're looking at, so a tab gets its preview when you visit it. Until then, the extension redraws the page from its layout in the background. That is close to a screenshot, not exact. If it can't, the tab shows the image the page offers for link previews, or the site's icon. When you stop on a tab the browser has unloaded, it's loaded in the background for this.

To fill them all in at once, use **Capture all previews now** in Settings. It shows each tab briefly, then puts everything back.

## Search tabs

Press <kbd>F2</kbd> and type any part of a title or address. If you type several words, a tab must match all of them.

On a web page, <kbd>F2</kbd> searches every window. Inside the switcher, it searches only the current window.

**Split** lists the results next to one large preview:

<img src="store-assets/screenshots/search-split.png" alt="Split style: search results on the left and a large preview on the right">

<table>
<tr>
<td width="50%"><img src="store-assets/screenshots/search-classic.png" alt="Classic tab search: a grid of previews"></td>
<td width="50%"><img src="store-assets/screenshots/search-list.png" alt="List style: compact rows grouped by window"></td>
</tr>
<tr>
<td><b>Classic</b> (default): a grid of previews</td>
<td><b>List</b>: compact rows, grouped by window</td>
</tr>
</table>

## Search bookmarks

Press <kbd>F4</kbd> to see your bookmark bar in its own order. Type to search, or open a folder with <kbd>Enter</kbd>.

**Columns** puts folders side by side. <kbd>→</kbd> opens a folder and <kbd>←</kbd> goes back:

<img src="store-assets/screenshots/bookmarks-columns.png" alt="Columns style: the parent folder, the current folder and the selected folder side by side">

<table>
<tr>
<td width="50%"><img src="store-assets/screenshots/bookmarks-classic.png" alt="Classic bookmark search: a grid of folders and bookmarks"></td>
<td width="50%"><img src="store-assets/screenshots/bookmarks-folders.png" alt="Folders style: matching bookmarks grouped by folder"></td>
</tr>
<tr>
<td><b>Classic</b> (default): a grid of cards</td>
<td><b>Folders</b>: compact rows, grouped by folder</td>
</tr>
</table>

### Folder paths

Start with `/` to work with folders in any style.

| Type | Result |
| --- | --- |
| `/wo` then <kbd>Tab</kbd> | Completes the folder name, such as `/Work/` |
| `/Work/` | Shows what's in **Work** |
| `/Work/report` | Finds "report" in **Work** and its subfolders |
| `/Work/Reports/` | Shows a folder inside a folder |

## Make it yours

Click the extension's icon to open Settings. The preview updates as you change things, and every change saves automatically.

<img src="store-assets/screenshots/settings.png" alt="The Settings page with style choices, appearance settings and a live preview">

Tab search and bookmark search follow the Tab Switcher's look by default. Set **Look** to **Custom** to give either one its own accent color, corners, background dim, translucency, opacity and size.

<details>
<summary><b>All settings</b></summary>

| Setting | Options | Default |
| --- | --- | --- |
| Switcher style | Classic, Arc, Stack | Classic |
| Search style | Classic, Split, List | Classic |
| Bookmark style | Classic, Columns, Folders | Classic |
| Look, for each search | Same as Tab Switcher, Custom | Same as Tab Switcher |
| Theme | System, Light, Dark | System |
| Accent color | Nine colors | Blue |
| Corners | Square, Rounded, Extra round | Rounded |
| Background dim | None, Light, Medium, Strong | Medium |
| Tab title | Above or below the preview | Above |
| Keyboard hints | On, Off | On |
| Translucent panel | On, Off | Off |
| Panel opacity | 30 to 100%, when translucent | 75% |
| Animations | On, Off | On |
| Tabs shown | 1, 2 or 3 rows, or at most 4, 6, 8, 10 or 12 tabs | 1 row |
| Card size | 70 to 150% | 100% |
| Show previews | On, Off | On |
| Refresh previews | When older than 10 s, 30 s or 1 min | 30 s |
| Hide internal pages | On, Off | Off |
| Search hotkey | <kbd>F1</kbd> to <kbd>F12</kbd>, except <kbd>F5</kbd> and <kbd>F11</kbd> | <kbd>F2</kbd> |
| Bookmark hotkey | <kbd>F1</kbd> to <kbd>F12</kbd>, except <kbd>F5</kbd> and <kbd>F11</kbd> | <kbd>F4</kbd> |
| Use the hotkey on web pages, for each search | On, Off | On |

**Tab title** has no effect in List, Columns and Folders, which have no previews.

</details>

## Keyboard reference

| Key | Action |
| --- | --- |
| <kbd>Alt</kbd>+<kbd>Q</kbd> | Open the switcher, or next tab |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>Q</kbd> | Open the switcher, or previous tab |
| <kbd>F2</kbd> / <kbd>F4</kbd> | Tab search / bookmark search |
| Arrow keys | Move the selection |
| <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> | Next / previous, once <kbd>Alt</kbd> is released |
| <kbd>Enter</kbd> | Open the selected tab, bookmark or folder |
| <kbd>Delete</kbd> | Close the selected tab, in the switcher |
| Any letter | Start a tab search, once <kbd>Alt</kbd> is released |
| <kbd>Esc</kbd> | Go back, or close |

Change the <kbd>Alt</kbd> shortcuts at `chrome://extensions/shortcuts`. You can also add global shortcuts for both searches there, so they work while the address bar has focus.

### Prefer Ctrl+Tab?

Chrome's shortcuts page doesn't accept <kbd>Ctrl</kbd>+<kbd>Tab</kbd>, but you can set it once by hand. In Settings, find **Use Ctrl+Tab** and click **Show steps**.

> [!WARNING]
> This uses an undocumented Chrome function, so a future Chrome version could stop it from working. To go back, click **Revert** in the same place and follow the steps.

## Privacy

The extension has no servers and sends your data to no one. For a tab without a preview, it draws one on your computer and downloads that page's images again for it, without cookies. A tab the browser has unloaded is loaded again when you stop on it. Previews are stored only on your computer, and each one is deleted when you close its tab. Together they never take more than 10 MB: the oldest are deleted first. Settings use Chrome's own sync, if you have it turned on.

| Permission | Why it's needed |
| --- | --- |
| `tabs` | List, switch to and close your tabs |
| `bookmarks` | Read your bookmarks. They are never changed |
| `storage` | Save settings, the order of recent tabs, and previews |
| `favicon` | Show site icons |
| `scripting` | Work in pages that were already open when you installed it |
| Access to all sites | Draw the switcher over the page and capture its preview |

## Help

<details>
<summary><b>Alt+Q does nothing</b></summary>

Another extension may be using it. Choose a shortcut at `chrome://extensions/shortcuts`.
</details>

<details>
<summary><b>The switcher doesn't open on some pages</b></summary>

Chrome blocks extensions on `chrome://` pages, the new tab page and the Chrome Web Store. There, <kbd>Alt</kbd>+<kbd>Q</kbd> goes straight to your previous tab. On any other page, try refreshing it.

For PDFs and other files on your computer (`file://`), open the extension's details in `chrome://extensions`, turn on **Allow access to file URLs**, then refresh your open pages. Chrome keeps this off until you allow it. Pressing <kbd>Alt</kbd>+<kbd>Q</kbd> on such a file takes you there. The PDF viewer keeps <kbd>F2</kbd> and <kbd>F4</kbd> to itself: open the switcher first and press them there, or set a global search shortcut.
</details>

<details>
<summary><b>A tab has no preview</b></summary>

Visit the tab once, or use **Capture all previews now**. Pages such as `chrome://` can't be captured.
</details>

<details>
<summary><b>F2 or F4 clashes with a website</b></summary>

Choose another key in Settings, or turn off **Use the hotkey on web pages**.
</details>

<details>
<summary><b>Incognito tabs are missing</b></summary>

Open the extension's details in `chrome://extensions` and allow it in incognito. Incognito and regular tabs are never mixed.
</details>

<details>
<summary><b>I want to start over</b></summary>

**Reset extension** in Settings restores the defaults, deletes saved previews and opens the setup again. Browser shortcuts are kept.
</details>

Still stuck, or have an idea? [Open an issue](https://github.com/reapertakumi/Visual-Tab-Switcher/issues). For a bug, include your browser version, the steps that cause it and what you expected.

## For developers

This is plain JavaScript with no dependencies and no build step, so the folder is the extension. After a change, click reload in `chrome://extensions`, then refresh the page you're testing on.

| File | What it does |
| --- | --- |
| `background.js` | Tracks recent tabs, captures previews and handles shortcuts |
| `content.js` | Listens for the keys on every page |
| `ui.js` | Draws the switcher and both searches, loaded only when needed |
| `settings.html`, `settings.js`, `theme.js` | Settings page |
| `welcome.html`, `welcome.js` | First-time setup |
| `file-access.html`, `file-access.js` | Message shown on local files while file access is off |
| `manifest.json` | Extension manifest (Manifest V3) |
