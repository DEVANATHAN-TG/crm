import { THEME_META_COLOR, THEME_STORAGE_KEY } from './types';

/**
 * Blocking inline script injected into <head> to apply the stored or OS-preferred
 * theme before first paint, preventing any flash of the wrong theme.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k='${THEME_STORAGE_KEY}';var m=localStorage.getItem(k);if(m!=='light'&&m!=='dark'&&m!=='system'){m='system';}var d=m==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):m;var r=document.documentElement;r.setAttribute('data-theme',d);r.classList.remove('light','dark');r.classList.add(d);r.style.colorScheme=d;var meta=document.querySelector('meta[name="theme-color"]');if(meta){meta.setAttribute('content',d==='dark'?'${THEME_META_COLOR.dark}':'${THEME_META_COLOR.light}');}}catch(e){}})();`;
