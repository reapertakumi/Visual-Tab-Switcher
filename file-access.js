'use strict';

// "Turn on file access": the window shown on a blocked local file, and a step of the setup.
// Only the user can let an extension run on file:// pages, on its details page.
const notNow = document.getElementById('notNow'); // only in the window
document.getElementById('fileAccessBtn').addEventListener('click', async () => {
  const isEdge = navigator.userAgent.includes('Edg/');
  await chrome.tabs.create({ url: `${isEdge ? 'edge' : 'chrome'}://extensions/?id=${chrome.runtime.id}` });
  if (notNow) window.close();
});

if (notNow) {
  notNow.addEventListener('click', () => window.close());
  document.addEventListener('keydown', e => { if (e.key === 'Escape') window.close(); });
}
