// Carica Leaflet (mappe) solo quando serve, da unpkg, versione fissa 1.9.4.
// File condiviso tra radar e ricerca posti: tenerlo identico nei due rami.
const BASE = 'https://unpkg.com/leaflet@1.9.4/dist/';
// Impronte dei due file: se arrivano diversi da questi, il browser non li usa. Vanno rifatte cambiando versione.
const HASH = {
  css: 'sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H',
  js: 'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH',
};
let promise = null;

export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (promise) return promise;
  promise = new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-leaflet]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = `${BASE}leaflet.css`;
      css.integrity = HASH.css;
      css.crossOrigin = '';
      css.dataset.leaflet = '';
      document.head.appendChild(css);
    }
    const script = document.createElement('script');
    script.src = `${BASE}leaflet.js`;
    script.integrity = HASH.js;
    script.crossOrigin = '';
    script.onload = () => resolve(window.L);
    script.onerror = () => {
      promise = null;
      script.remove();
      reject(new Error('Leaflet non caricato'));
    };
    document.head.appendChild(script);
  });
  return promise;
}
