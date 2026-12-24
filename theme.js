'use strict';

// Runs in the <head>, before the first paint: settings load asynchronously, which would show a white page first.
// settings.js and welcome.js keep the copy of the theme in localStorage up to date.
document.documentElement.classList.toggle('dark', localStorage.theme === 'dark' ||
  (localStorage.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches));
