// Testo che arriva da fuori (nomi di posti e stazioni, bollettini) reso innocuo prima di metterlo nella pagina.
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
