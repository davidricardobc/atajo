/* Antes de pintar: qué público pide el enlace, desde qué aparato se mira y si se puede mover algo. Lo demás está en sitio.js. */
(function (r, n, h) {
  var ua = n.userAgent;
  var mac = /Mac/.test(ua);
  var publico = {
    vendo: 'v',
    business: 'v',
    programo: 'p',
    code: 'p',
    revisor: 'p',
    reviewer: 'p',
    estudio: 'e',
    study: 'e',
  }[h.slice(1)];
  r.className =
    'js' + (matchMedia('(prefers-reduced-motion: reduce)').matches ? '' : ' anima') + (h && !publico ? ' todo' : '');
  r.dataset.sistema =
    /Android|iPhone|iPad|Mobile/i.test(ua) || (mac && n.maxTouchPoints > 1)
      ? 'celular'
      : mac
        ? 'mac'
        : /Linux|X11|CrOS/i.test(ua)
          ? 'linux'
          : 'windows';
  if (publico) r.dataset.publico = publico;
})(document.documentElement, navigator, location.hash);
