// La página para bajar Atajo. Sin cookies, sin contadores y sin llamar a otro sitio. Si el navegador no corre programas, se lee igual (sin-programa.css).
const $ = (s, de = document) => de.querySelector(s);
const todos = (s, de = document) => [...de.querySelectorAll(s)];
const di = document.documentElement.lang === 'en'
  ? { copiado: 'Copied', mac: 'Install it on your Mac', linux: 'Install it on Linux', celular: 'Send it to my computer', enlace: 'Link copied', para: 'Atajo, to install on my computer', bajando: 'Downloading…', seguir: 'Play', pausar: 'Pause' }
  : { copiado: 'Copiado', mac: 'Instalar en tu Mac', linux: 'Instalar en Linux', celular: 'Mandármelo al computador', enlace: 'Enlace copiado', para: 'Atajo, para instalar en mi computador', bajando: 'Ya está bajando…', seguir: 'Seguir', pausar: 'Pausar' };

/** Unas pestañas: se escogen con un clic o con las flechas, y solo se ve la escogida. */
function turnos(caja, alEscoger) {
  const botones = todos('[role="tab"]', caja);
  const escoger = (b, foco) => {
    for (const x of botones) { const es = x === b; x.setAttribute('aria-selected', es); x.tabIndex = es ? 0 : -1; $(`#${x.getAttribute('aria-controls')}`).hidden = !es; }
    if (foco) b.focus();
    alEscoger?.(b);
  };
  for (const b of botones) b.addEventListener('click', () => escoger(b));
  caja.addEventListener('keydown', (e) => {
    const k = botones.indexOf(document.activeElement); const va = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (k < 0 || !va) return;
    e.preventDefault(); escoger(botones[(k + va + botones.length) % botones.length], true);
  });
  return (id) => escoger(botones.find((b) => b.getAttribute('aria-controls') === id));
}

/** Copia y lo dice un momento en el mismo botón. */
async function copiar(texto, boton, dice = di.copiado) {
  try { await navigator.clipboard.writeText(texto); } catch { return; }
  const antes = boton.textContent; if (antes === dice) return;
  boton.textContent = dice; setTimeout(() => { boton.textContent = antes; }, 1800);
}

turnos($('.quienes'));
for (const b of todos('[data-copiar]')) b.addEventListener('click', () => copiar(todos('.texto p', b.closest('.carta')).map((p) => p.textContent.trim()).join('\n\n'), b));
for (const b of todos('[data-orden]')) b.addEventListener('click', () => copiar(b.parentElement.querySelector('code').textContent, b));

// El computador (o el celular) de quien mira
const agente = navigator.userAgent;
const celular = /Android|iPhone|iPad|Mobile/i.test(agente) || (/Mac/.test(agente) && navigator.maxTouchPoints > 1);
const sistema = celular ? 'celular' : /Mac/i.test(agente) ? 'mac' : /Linux|X11|CrOS/i.test(agente) ? 'linux' : 'windows';
const verSistema = turnos($('.sistemas'));
const irA = (id) => { verSistema(id); $('#instalar').scrollIntoView(); };
if (sistema === 'mac' || sistema === 'linux') verSistema('en-mac');
for (const x of todos('a[href="#en-mac"]')) x.addEventListener('click', (e) => { e.preventDefault(); irA('en-mac'); });
for (const b of todos('a[data-bajar]')) {
  if (sistema === 'mac' || sistema === 'linux') { b.textContent = di[sistema]; b.href = '#instalar'; } else if (sistema === 'celular') {
    b.textContent = di.celular;
    b.addEventListener('click', async (e) => {
      e.preventDefault(); const url = location.href.split('#')[0];
      if (navigator.share) { try { await navigator.share({ title: di.para, url }); } catch { /* lo cerró */ } } else copiar(url, b, di.enlace);
    });
  } else b.addEventListener('click', () => { const antes = b.textContent; b.textContent = di.bajando; setTimeout(() => { b.textContent = antes; }, 6000); irA('en-windows'); });
}
if (sistema !== 'windows') for (const x of todos('[data-otro]')) x.hidden = true;

// La demo arranca cuando se va a ver, y se puede parar. A quien pidió menos movimiento le queda quieta
const demo = $('.demo img'); const para = $('.demo button');
let anda = false;
const poner = (si) => { anda = si; demo.src = si ? demo.dataset.viva : demo.dataset.quieta; para.textContent = si ? di.pausar : di.seguir; };
para.textContent = di.seguir; para.addEventListener('click', () => poner(!anda));
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const mira = new IntersectionObserver(([v]) => { if (v.isIntersecting) { mira.disconnect(); poner(true); } }, { rootMargin: '200px' });
  mira.observe(demo);
}

// El mensaje para mandarle a alguien, con la dirección de esta página
for (const x of todos('[data-direccion]')) if (location.protocol === 'https:') x.textContent = location.origin + location.pathname;
const pasar = $('[data-whatsapp]'); if (pasar) { pasar.href = `https://wa.me/?text=${encodeURIComponent(todos('.texto p', pasar.closest('.carta')).map((p) => p.textContent.trim()).join('\n\n'))}`; pasar.hidden = false; }
