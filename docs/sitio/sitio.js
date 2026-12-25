/* Mírelo trabajar.
   Cada escena es una función del tiempo: pinta(t) la deja como está en el segundo t. Por eso se puede pausar, devolver o ir paso a paso.
   El último cuadro no se dibuja: es la página misma, sin nada puesto encima. Si este guion falla, se ve completa.
   Nada cambia de sitio en la página: lo que se mueve es una copia, un recorte o una transformación.
   Sin cookies, sin contadores y sin llamar a otro sitio. */
(() => {
  'use strict';
  const raiz = document.documentElement;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const uno = (s, d = document) => d.querySelector(s);
  const todos = (s, d = document) => [...d.querySelectorAll(s)];
  const di =
    raiz.lang === 'en'
      ? {
          pausa: 'Pause',
          sigue: 'Continue',
          otra: 'Watch again',
          antes: 'Previous step',
          luego: 'Next step',
          mandos: 'Pause or go step by step',
          copiada: 'Copied',
          enlace: 'Link copied',
          para: 'Atajo, to install on my computer',
        }
      : {
          pausa: 'Pausar',
          sigue: 'Seguir',
          otra: 'Volver a verlo',
          antes: 'Paso anterior',
          luego: 'Paso siguiente',
          mandos: 'Pausar o ir paso a paso',
          copiada: 'Copiado',
          enlace: 'Enlace copiado',
          para: 'Atajo, para instalar en mi computador',
        };
  const entre = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const mezcla = (a, b, p) => a + (b - a) * p;
  const llega = (p) => 1 - (1 - p) ** 3;
  const vaiven = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
  const rebota = (p) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;
  const letra = (el) => parseFloat(getComputedStyle(el).fontSize);
  const angosto = () => innerWidth < 1100;

  /* ── Lo que se le pone a la página y se le quita al terminar ── */
  const tocados = new Set();
  const sobra = [];
  const pon = (el, estilos) => {
    tocados.add(el);
    for (const [k, v] of Object.entries(estilos))
      if (k[0] === '-') el.style.setProperty(k, v);
      else el.style[k] = v;
  };
  const agrega = (el, padre) => {
    el.setAttribute('aria-hidden', 'true');
    padre.append(el);
    sobra.push(el);
    return el;
  };
  let escena;
  let origen;
  const caja = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left - origen.left, y: r.top - origen.top, w: r.width, h: r.height };
  };

  /* La raya verde: una sola pieza que es cursor, lectura, marca y tapa. Es un lienzo del ancho de la pantalla, y se ve por donde se recorta */
  const AIRE = 40;
  const raya = document.createElement('div');
  raya.className = 'raya';
  let ancho = 0;
  let alto = 0;
  const tiende = () => {
    ancho = raiz.clientWidth;
    alto = origen.height;
    Object.assign(raya.style, {
      left: `${-origen.left}px`,
      top: `${-AIRE}px`,
      width: `${ancho}px`,
      height: `${alto + 2 * AIRE}px`,
      opacity: 0,
    });
    agrega(raya, escena);
  };
  const traza = (x, y, w, h, radio = '99px') => {
    const an = Math.max(0, w);
    const al = Math.max(0, h);
    const x0 = x + origen.left;
    const n = (v) => `${v.toFixed(1)}px`;
    raya.style.opacity = 1;
    raya.style.clipPath = `inset(${n(y + AIRE)} ${n(ancho - x0 - an)} ${n(alto + AIRE - y - al)} ${n(x0)} round ${radio})`;
  };
  const borra = () => {
    raya.style.opacity = 0;
  };
  /* El tramo que va del renglón al botón: derecho en el computador, en codo en el celular */
  const tramo = (va, boton) => {
    const a = caja(va);
    const b = caja(boton);
    const f = letra(va);
    const codo = angosto();
    const d = agrega(
      Object.assign(document.createElement('div'), { className: codo ? 'codo' : 'codo derecho' }),
      escena,
    );
    Object.assign(
      d.style,
      codo
        ? {
            left: `${caja(boton.parentElement).x}px`,
            top: `${a.y + a.h - 3}px`,
            width: `${b.x + 14}px`,
            height: `${b.y + b.h / 2 + 3 - a.y - a.h + 3}px`,
          }
        : {
            left: `${a.x + a.w}px`,
            top: `${a.y + a.h / 2 - f / 4}px`,
            width: `${b.x + 12 - a.x - a.w}px`,
            height: `${f / 2}px`,
          },
    );
    return (p) => {
      d.style.clipPath = codo ? `inset(0 0 ${(1 - p) * 100}% 0)` : `inset(0 ${(1 - p) * 100}% 0 0)`;
    };
  };

  /* Parte un texto en palabras, una sola vez */
  const palabras = (el) => {
    if (!('p' in el.dataset)) {
      const paseo = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const textos = [];
      while (paseo.nextNode()) textos.push(paseo.currentNode);
      for (const nodo of textos)
        nodo.replaceWith(
          ...nodo.data
            .split(/([ \n]+)/)
            .filter(Boolean)
            .map((x) =>
              /^[ \n]+$/.test(x)
                ? ' '
                : Object.assign(document.createElement('span'), { className: 'p', textContent: x }),
            ),
        );
      el.dataset.p = '';
    }
    return todos('.p', el);
  };
  /* Las palabras van llegando entre a y b */
  const dicta = (ps, t, a, b, sube = 0.3) => {
    const paso = (b - a) / ps.length;
    const dura = Math.max(paso, sube ? 0.28 : 0.01);
    ps.forEach((p, i) => {
      const v = llega(entre(t, a + i * paso, a + i * paso + dura));
      pon(p, { opacity: v, transform: sube && v < 1 ? `translateY(${(1 - v) * sube}em)` : 'none' });
    });
  };
  /* Se escribe de cerca, en grande, y después cada palabra vuela a su puesto */
  const escribe = (el, { ancho: tope, alto: k, arriba }) => {
    const ps = palabras(el);
    const fin = ps.map(caja);
    const cuerpo = letra(el);
    const hueco = cuerpo * 0.24 * k;
    const { corte } = el.dataset;
    let x = 0;
    let y = arriba;
    let van = 0;
    const ini = fin.map((r, i) => {
      const w = r.w * k;
      if (x && (x + w > tope || ps[i].textContent === corte)) {
        x = 0;
        y += cuerpo * k * 1.1;
      }
      const aqui = { x, y, w, h: r.h * k, desde: van };
      x += w + hueco;
      van += ps[i].textContent.length + 1;
      return aqui;
    });
    return {
      letras: van,
      pinta(escritas, p) {
        let cursor = ini[0];
        let parte = 0;
        ps.forEach((s, i) => {
          const n = s.textContent.length;
          const v = Math.min(1, Math.max(0, (escritas - ini[i].desde) / n));
          if (escritas > ini[i].desde) {
            cursor = ini[i];
            parte = v;
          }
          pon(s, {
            visibility: v ? 'visible' : 'hidden',
            clipPath: v < 1 ? `inset(-20% ${(1 - v) * 100}% -20% 0)` : 'none',
            transform: `translate(${mezcla(ini[i].x - fin[i].x, 0, p)}px, ${mezcla(ini[i].y - fin[i].y, 0, p)}px) scale(${mezcla(k, 1, p)})`,
          });
        });
        return {
          x: cursor.x + cursor.w * parte + cuerpo * k * 0.07,
          y: cursor.y + cursor.h * 0.12,
          w: cuerpo * k * 0.1,
          h: cursor.h * 0.8,
        };
      },
    };
  };
  /* El cursor se vuelve un punto y el punto se vuelve raya */
  const cae = (c, p, hasta) => {
    const g = 6;
    if (p < 0.35) {
      const q = p / 0.35;
      traza(c.x, mezcla(c.y, c.y + c.h - g, q), mezcla(c.w, g, q), mezcla(c.h, g, q));
      return;
    }
    const q = vaiven((p - 0.35) / 0.65);
    const y = c.y + c.h - g;
    traza(mezcla(c.x, hasta.x, q), mezcla(y, hasta.y, q), mezcla(g, hasta.w, q), mezcla(g, hasta.h, q));
  };
  /* Arranca despacio, lee parejo y se detiene en seco */
  const lectura = (p, a = 0.3, d = 0.07) => {
    const v = 1 / (1 - a / 2 - d / 2);
    return p < a ? (v * p * p) / (2 * a) : p < 1 - d ? v * (p - a / 2) : 1 - (v * (1 - p) ** 2) / (2 * d);
  };
  const mirada = (d, amplia = 2.8) => Math.exp(-(d * d) / amplia);
  const termina = (t, a, sigue, boton) => {
    sigue(llega(entre(t, a, a + 0.3)));
    const p = entre(t, a + 0.2, a + 0.5);
    pon(boton, { transform: `scale(${p ? rebota(p) : 0})` });
  };

  /* ── Las tres escenas ── */
  const ESCENAS = {
    v: {
      pasos: [1.85, 5.3, 6.55, 8.5],
      prepara(e) {
        const movil = angosto();
        const em = letra(e);
        const pide = escribe(
          uno('.pide', e),
          movil
            ? { ancho: e.clientWidth, alto: 1.75, arriba: 2 * em }
            : { ancho: e.clientWidth, alto: 3.5, arriba: 2.2 * em },
        );
        const archivo = uno('.archivo', e);
        const lista = uno('.renglones', e);
        const filas = todos('li', lista);
        const va = filas.findIndex((f) => f.matches('.va'));
        const L = caja(lista);
        /* los renglones que leen son una copia encima; los que la página guarda se encogen hasta desaparecer */
        const lupa = agrega(lista.cloneNode(true), lista.parentElement);
        lupa.classList.add('lupa');
        lupa.style.top = `${L.y - caja(lista.parentElement).y}px`;
        const copias = todos('li', lupa);
        const base = letra(copias[0]);
        const alta = base * 1.3;
        const anchos = copias.map((c) => c.offsetWidth);
        const fin = filas.map((f, i) => {
          const r = caja(f);
          return r.h ? { y: r.y - L.y, h: r.h, k: letra(f) / base } : { y: i < va ? 0 : L.h, h: 0, k: 0 };
        });
        const cerca = (movil ? 0.13 : 1.35) * em;
        const aire = movil ? 1.3 : 0.75;
        const contesta = palabras(uno('.contesta', e));
        const para = uno('.para', e);
        const mensaje = palabras(uno('.mensaje', e));
        const moraleja = palabras(uno('.moraleja', e));
        const deja = uno('.deja', e);
        const boton = uno('.tuyo', e);
        const sigue = tramo(filas[va], boton);
        return (t) => {
          const cursor = pide.pinta(entre(t, 0.1, 1.75) * pide.letras, vaiven(entre(t, 1.85, 2.3)));
          const abre = llega(entre(t, 2.2, 2.6));
          const aqui = lectura(entre(t, 2.6, 4.75)) * va;
          const marca = llega(entre(t, 4.78, 5));
          const suelta = vaiven(entre(t, 5.35, 5.95));
          pon(archivo, { opacity: abre });
          pon(lista, { visibility: 'hidden' });
          let y = 0;
          const van = copias.map((f, i) => {
            const c = mirada(i - aqui, mezcla(1.5, 2.8, suelta));
            const k = (0.93 + (cerca * c) / base) * abre;
            const h = k * base * (1.3 + aire * c);
            const r = {
              y: mezcla(y, fin[i].y, suelta),
              h: mezcla(h, fin[i].h, suelta),
              k: mezcla(k, fin[i].k, suelta),
            };
            y += h;
            const suyo = i === va && marca > 0.5;
            Object.assign(f.style, {
              transform: `translateY(${r.y + (r.h - alta * r.k) / 2}px) scale(${r.k})`,
              opacity: i === va ? 1 : mezcla(1, 0.45, marca * (1 - suelta)),
              color: suyo
                ? 'var(--tinta)'
                : i === va
                  ? 'color-mix(in srgb, var(--crema) calc(var(--c) * 100%), var(--tenue))'
                  : '',
              fontWeight: suyo ? 800 : 500,
            });
            f.style.setProperty('--c', c.toFixed(3));
            return r;
          });
          /* la raya: cursor, después subraya lo que lee, después sostiene el renglón */
          const n = Math.floor(aqui);
          const m = Math.min(va, n + 1);
          const f = vaiven(entre(aqui % 1, 0.3, 0.7));
          const fuera = origen.left + 2;
          const pie = L.y + mezcla(van[n].y + van[n].h, van[m].y + van[m].h, f);
          const punto = mezcla(anchos[n] * van[n].k, anchos[m] * van[m].k, f) + em * 1.1;
          const grueso = mezcla(5, van[n].h, marca);
          const lee = { x: -fuera, y: pie - grueso, w: fuera + punto, h: grueso };
          if (t < 1.85) traza(cursor.x, cursor.y, cursor.w, cursor.h, '3px');
          else if (t < 2.6) cae(cursor, entre(t, 1.85, 2.6), lee);
          else traza(lee.x, lee.y, lee.w, lee.h, '0 99px 99px 0');
          pon(deja, { visibility: t < 5.5 ? 'hidden' : 'visible' });
          dicta(contesta, t, 5.55, 6.4);
          pon(para, { opacity: entre(t, 6.4, 6.6) });
          dicta(mensaje, t, 6.55, 7.5, 0);
          termina(t, 7.45, sigue, boton);
          dicta(moraleja, t, 7.9, 8.35);
        };
      },
    },

    p: {
      pasos: [1.8, 4.2, 5.35, 8.5],
      prepara(e) {
        const em = letra(e);
        const banda = uno('.produccion span', e);
        const tranco = banda.offsetWidth / 70;
        const contesta = palabras(uno('.contesta', e));
        const boton = uno('.tuyo', e);
        const pidio = uno('.firma p', e);
        const aviso = palabras(uno('.nota b', e));
        const arreglo = palabras(uno('.nota > span', e));
        const mitad = Math.ceil(arreglo.length / 2);
        /* cuándo sale cada cambio y cuándo llega a prueba, revisión, ensayo y producción. El que se devuelve da la vuelta en su parada y sigue */
        const HORAS = [
          [2.1, 2.5, 2.9, 3.3, 3.8],
          [2.45, 2.9, 3.35, 3.8, 4.3],
          [2.8, 3.4, 3.9, 4.4, 5],
          [5.1, 5.5, 5.9, 6.4, 7],
        ];
        const VUELTA = 1.35;
        const angosta = angosto();
        const cables = todos('.carriles > li:not(.copia)', e).map((li, n) => {
          const via = uno('.via', li);
          const paradas = todos('.via i', li);
          const parada = +(li.dataset.bucle ?? 0);
          const h = HORAS[n].map((x, i) => x + (parada && i > parada ? VUELTA : 0));
          const v = caja(via);
          const desde = angosta ? 0 : n ? 2 * em : -10.6 * em;
          const centro = (i) => {
            const c = caja(i);
            return c.x + c.w / 2 - v.x - desde;
          };
          const hasta = angosta ? v.w : centro(paradas[2]);
          return {
            li,
            via,
            paradas,
            h,
            parada,
            texto: uno('p', li),
            rizo: uno('u', via),
            pie: v.y + v.h,
            donde: [...paradas.map((i) => centro(i) / hasta), 1],
          };
        });
        const techo = caja(uno('.produccion', e));
        const pila = caja(boton);
        return (t) => {
          pon(banda, { transform: `translateX(${-(((8.5 - t) * 70) % tranco)}px)` });
          const oprime = entre(t, 1.8, 1.95) - entre(t, 1.98, 2.15);
          pon(boton, { transform: `scale(${1 - 0.09 * oprime})`, filter: `brightness(${1 + 0.12 * oprime})` });
          pon(pidio, { opacity: entre(t, 0.05, 0.35) });
          cables.forEach(({ li, via, paradas, h, parada, texto, rizo, pie, donde }, n) => {
            const listo = parada ? h[parada] + VUELTA - 0.05 : 0;
            let a = 0;
            donde.forEach((d, i) => {
              const sale = i === 0 ? h[0] + 0.25 : parada === i ? listo : h[i] + 0.06;
              a = mezcla(a, d, vaiven(entre(t, sale, i === 3 ? mezcla(sale, h[4], 0.5) : h[i + 1])));
            });
            const s = entre(t, parada === 3 ? listo : h[3], h[4]);
            pon(li, { '--bv': llega(entre(t, h[0], h[0] + 0.18)), '--bh': entre(t, h[0] + 0.14, h[0] + 0.3) });
            pon(via, {
              ...(angosta && {
                '--sube-der': `${pie - techo.y - techo.h}px`,
                '--sube-izq': `${pie - pila.y - pila.h / 2}px`,
              }),
              '--a': a.toFixed(4),
              '--sh': entre(s, 0, 0.45),
              '--sv': vaiven(entre(s, 0.4, 1)),
            });
            paradas.forEach((i, k) =>
              pon(i, { '--k': t > h[k + 1] - 0.05 ? rebota(entre(t, h[k + 1] - 0.05, h[k + 1] + 0.2)) : 0 }),
            );
            const da = parada ? entre(t, h[parada] + 0.15, listo) : 0;
            if (rizo) pon(rizo, { '--vuelta': vaiven(da).toFixed(4) });
            pon(texto, {
              transformOrigin: '0 100%',
              opacity: entre(t, n * 0.1, 0.25 + n * 0.1),
              transform: `scale(${parada ? 1 + 0.16 * (llega(entre(t, h[parada], h[parada] + 0.25)) - vaiven(entre(t, listo, listo + 0.4))) : 1})`,
            });
            if (parada) {
              dicta(aviso, t, 0.55, 1.5);
              dicta(arreglo.slice(0, mitad), t, h[parada] + 0.25, h[parada] + 0.7);
              dicta(arreglo.slice(mitad), t, h[parada] + 0.95, h[parada] + 1.4);
            }
          });
          /* «Producción» rotula la banda desde el comienzo; la frase se completa cuando ya se vio */
          pon(contesta[0], { opacity: 1 });
          dicta(contesta.slice(1), t, 7.1, 8.2);
        };
      },
    },

    e: {
      pasos: [1.7, 3.7, 5.5, 6.2, 8.5],
      prepara(e) {
        const movil = angosto();
        const em = letra(e);
        const pide = escribe(
          uno('.pide', e),
          movil
            ? { ancho: e.clientWidth, alto: 2, arriba: 2 * em }
            : { ancho: e.clientWidth, alto: 4.2, arriba: 2.2 * em },
        );
        const tira = uno('.laminas', e);
        const laminas = todos('i', tira);
        const T = caja(tira);
        const alturas = laminas.map((l) => l.offsetHeight);
        const baja = Math.min(...alturas);
        const va = laminas.findIndex((l) => l.dataset.c === '3');
        const lugar = laminas.map(caja);
        const renglon = uno('p.va', e);
        const [archivo, sale] = todos('.archivo', e);
        const pregunta = palabras(uno('.pregunta', e));
        const respuesta = uno('.respuesta', e);
        const tapa = caja(respuesta);
        const barra = caja(renglon);
        const quien = uno('.pide', e);
        const lee = uno('.lee', e);
        const deja = uno('.deja', e);
        const contesta = palabras(uno('.contesta', e));
        const semana = todos('.semana li', e);
        const ojo = palabras(uno('.ojo', e));
        const boton = uno('.tuyo', e);
        const fuera = origen.left + 2;
        const sigue = tramo(renglon, boton);
        const N = laminas.length;
        return (t) => {
          const cursor = pide.pinta(entre(t, 0.1, 1.15) * pide.letras, vaiven(entre(t, 1.25, 1.75)));
          const sola = llega(entre(t, 3.75, 4.05)) - llega(entre(t, 6.15, 6.5));
          const abre = llega(entre(t, 1.55, 1.85));
          const busca = llega(entre(t, 6.25, 6.7));
          const pasa = lectura(entre(t, 1.85, 2.9), 0.2, 0.1) * (N + 1) - 1;
          [quien, lee, deja].forEach((x) => pon(x, { opacity: 1 - sola }));
          pon(archivo, { opacity: abre });
          laminas.forEach((l, i) => {
            const crece = t < 6.1 ? 1.1 * mirada(i - pasa, 3) * (t < 2.95) : (alturas[i] / baja - 1) * busca;
            pon(l, {
              transform: `scaleY(${((1 + crece) * baja * abre) / alturas[i]})`,
              '--e': t < 6.1 ? +(Math.round(pasa) === i && t < 2.9) : (i === va) * busca,
            });
          });
          dicta(contesta, t, 2.95, 3.5);
          semana.forEach((l, i) => pon(l, { opacity: entre(t, 3.3 + i * 0.07, 3.45 + i * 0.07) }));
          dicta(pregunta, t, 3.85, 4.35);
          /* la raya: cursor, lee las láminas, tapa la respuesta, la destapa y sostiene el renglón */
          const p = Math.min(N - 1, Math.max(0, pasa));
          const a = lugar[Math.floor(p)];
          const b = lugar[Math.min(N - 1, Math.floor(p) + 1)];
          const bajo = {
            x: mezcla(a.x, b.x, p % 1) - em * 0.2,
            y: T.y + T.h + 3,
            w: mezcla(a.w, b.w, p % 1) + em * 0.4,
            h: 5,
          };
          const cubre = vaiven(entre(t, 4.15, 4.5));
          const destapa = vaiven(entre(t, 5.55, 6.05));
          const marca = llega(entre(t, 6.65, 6.95));
          if (t < 1.25) traza(cursor.x, cursor.y, cursor.w, cursor.h, '3px');
          else if (t < 1.85) cae(cursor, entre(t, 1.25, 1.85), bajo);
          else if (t < 3.75) {
            traza(bajo.x, bajo.y, bajo.w, bajo.h);
            raya.style.opacity = 1 - entre(t, 2.9, 3.1);
          } else if (t < 6.25)
            traza(
              tapa.x + tapa.w * destapa,
              tapa.y + tapa.h * 0.1,
              tapa.w * (destapa ? 1 - destapa : cubre),
              tapa.h * 0.86,
              '10px',
            );
          else if (t < 6.65) borra();
          else
            traza(
              -fuera,
              barra.y,
              (fuera + barra.x + barra.w + letra(renglon) * 0.8) * marca,
              barra.h,
              movil ? '0 20px 20px 0' : '0 99px 99px 0',
            );
          pon(respuesta, { clipPath: `inset(-20% ${(1 - destapa) * 100}% -20% 0)` });
          pon(renglon, { clipPath: `inset(0 ${(1 - marca) * 100}% 0 -100vw)` });
          pon(sale, { opacity: entre(t, 6.95, 7.15) });
          termina(t, 7.1, sigue, boton);
          dicta(ojo, t, 7.55, 8.25);
        };
      },
    },
  };

  /* ── El reloj y los mandos ── */
  const ICONOS = {
    pausa: '<path d="M2 1h4v14H2zM10 1h4v14h-4z"/>',
    sigue: '<path d="M3 1l12 7-12 7z"/>',
    otra: '<path d="M8 2a6 6 0 1 1-5.7 4.1l1.9.6A4 4 0 1 0 8 4v2.6L3.600 3 8-.4z"/>',
    antes: '<path d="M11 1 4 8l7 7 1.500-1.500L7 8l5.500-5.500z"/>',
    luego: '<path d="m5 1 7 7-7 7-1.500-1.500L9 8 3.500 2.500z"/>',
  };
  const dibujo = (n) => `<svg viewBox="0 0 16 16" aria-hidden="true">${ICONOS[n]}</svg>`;
  const mandos = Object.assign(document.createElement('div'), {
    className: 'mandos',
    innerHTML: `<button type="button" data-paso="-1" aria-label="${di.antes}">${dibujo('antes')}</button><button type="button" data-mando></button><button type="button" data-paso="1" aria-label="${di.luego}">${dibujo('luego')}</button>`,
  });
  mandos.setAttribute('role', 'group');
  mandos.setAttribute('aria-label', di.mandos);
  const mando = uno('[data-mando]', mandos);

  let cual;
  let pinta = null;
  let t = 0;
  let meta = 0;
  let cuadro = 0;
  let antes = 0;
  const dura = () => ESCENAS[cual].pasos.at(-1);
  const rotula = () => {
    const que = cuadro ? 'pausa' : t < dura() ? 'sigue' : 'otra';
    if (mando.dataset.mando !== que) {
      mando.dataset.mando = que;
      mando.innerHTML = `${dibujo(que)}<span>${di[que]}</span>`;
    }
    mando.hidden = quieto.matches;
    uno('[data-paso="-1"]', mandos).disabled = t <= 0.01;
    uno('[data-paso="1"]', mandos).disabled = t >= dura() && !cuadro;
  };
  const frena = () => {
    cancelAnimationFrame(cuadro);
    cuadro = 0;
  };
  const limpia = () => {
    for (const el of tocados) el.removeAttribute('style');
    tocados.clear();
    for (const el of sobra.splice(0)) el.remove();
    escena?.classList.remove('corre');
    pinta = null;
  };
  const pon_en = (s) => {
    t = Math.min(dura(), Math.max(0, s));
    if (t >= dura()) {
      limpia();
      return;
    }
    origen = escena.getBoundingClientRect();
    if (!pinta) {
      const lista = ESCENAS[cual].prepara(escena);
      tiende();
      escena.classList.add('corre');
      pinta = lista;
    }
    pinta(t);
  };
  const corre = (hasta) => {
    frena();
    meta = hasta;
    antes = performance.now();
    const paso = (ahora) => {
      const dt = Math.min(0.05, (ahora - antes) / 1000);
      antes = ahora;
      pon_en(Math.min(meta, t + Math.max(0, dt)));
      cuadro = t < meta ? requestAnimationFrame(paso) : 0;
      if (!cuadro) rotula();
    };
    cuadro = requestAnimationFrame(paso);
    rotula();
  };
  const desde = (s) => {
    frena();
    limpia();
    if (quieto.matches) pon_en(dura());
    else {
      pon_en(s);
      corre(dura());
    }
    rotula();
  };

  mandos.addEventListener('click', ({ target }) => {
    const b = target.closest('button');
    if (!b) return;
    if (b === mando) {
      if (cuadro) {
        frena();
        rotula();
      } else if (t < dura()) corre(dura());
      else desde(0);
      return;
    }
    const pasos = [0, ...ESCENAS[cual].pasos];
    const corria = cuadro;
    frena();
    if (b.dataset.paso === '1') {
      const sigue = pasos.find((p) => p > t + 0.02) ?? dura();
      if (quieto.matches || corria) pon_en(sigue);
      else {
        corre(sigue);
        return;
      }
    } else pon_en(pasos.findLast((p) => p < t - 0.02) ?? 0);
    rotula();
  });

  /* ── Los tres públicos: cada uno tiene su enlace ── */
  const enlaces = todos('.publicos a');
  const lengua = uno('.lengua');
  const otra = lengua.getAttribute('href');
  const elige = (publico) => {
    frena();
    limpia();
    raiz.dataset.publico = publico;
    raiz.classList.remove('ya');
    cual = publico;
    escena = uno(`.publico[data-de="${publico}"] .escena`);
    enlaces.forEach((a) => {
      if (a.dataset.publico === publico) {
        a.setAttribute('aria-current', 'true');
        lengua.href = `${otra}#${a.dataset.alla}`;
      } else a.removeAttribute('aria-current');
    });
    document.title = `${uno('h1').firstChild.data.trim()} ${uno(`.tu[data-de="${publico}"]`).textContent}`;
    escena.prepend(mandos);
    acomoda();
    desde(0);
  };
  /* La hoja de estilos dice qué va primero para cada público y en cada tamaño (`order`); aquí la página queda en ese mismo orden */
  const cajas = [uno('main'), ...todos('.publico')].map((c) => [c, [...c.children]]);
  const acomoda = () =>
    cajas.forEach(([c, hijos]) => {
      const puesto = new Map(hijos.map((h) => [h, +getComputedStyle(h).order]));
      const van = [...hijos].sort((a, b) => puesto.get(a) - puesto.get(b));
      if (van.some((h, i) => h !== c.children[i])) c.append(...van);
    });
  const delEnlace = () => enlaces.find((a) => a.hash === location.hash)?.dataset.publico;
  uno('.publicos').addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    history.replaceState(null, '', a.hash);
    elige(a.dataset.publico);
  });
  addEventListener('hashchange', () => {
    const p = delEnlace();
    if (p) {
      elige(p);
      scrollTo(0, 0);
    }
  });
  /* El último paso es de quien mira: al darlo, la raya subraya su mitad del titular */
  todos('.publico .tuyo').forEach((b) =>
    b.addEventListener('click', () => {
      raiz.classList.remove('ya');
      void b.offsetWidth;
      raiz.classList.add('ya');
      if (!quieto.matches && cual !== 'v') desde(cual === 'p' ? 1.8 : 3.75);
    }),
  );
  let deAncho = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth !== deAncho) {
      deAncho = innerWidth;
      frena();
      pon_en(dura());
      acomoda();
      rotula();
      hilo();
    }
  });
  quieto.addEventListener('change', () => {
    frena();
    pon_en(dura());
    rotula();
  });

  /* ── Instalar: cada computador con lo suyo ── */
  const { sistema } = raiz.dataset;
  const fichas = todos('[role="tab"]');
  const abre = (id, foco) =>
    fichas.forEach((b) => {
      const si = b.getAttribute('aria-controls') === id;
      b.setAttribute('aria-selected', si);
      b.tabIndex = si ? 0 : -1;
      uno(`#${b.getAttribute('aria-controls')}`).hidden = !si;
      if (si && foco) b.focus();
    });
  fichas.forEach((b, i) => {
    b.addEventListener('click', () => abre(b.getAttribute('aria-controls')));
    b.addEventListener('keydown', (e) => {
      if (/^Arrow(Left|Right)$/.test(e.key)) abre(fichas[1 - i].getAttribute('aria-controls'), true);
    });
  });
  if (sistema === 'mac' || sistema === 'linux') abre('en-mac');
  const irA = (id) => {
    abre(id);
    uno('#instalar').scrollIntoView();
  };
  todos('a[href="#en-mac"]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      irA('en-mac');
    }),
  );
  const avisa = (b, texto, ms = 1800) => {
    if (b.dataset.antes) return;
    b.dataset.antes = b.innerHTML;
    b.textContent = texto;
    setTimeout(() => {
      b.innerHTML = b.dataset.antes;
      delete b.dataset.antes;
    }, ms);
  };
  const copia = async (texto, b, dice, si) => {
    try {
      await navigator.clipboard.writeText(texto);
      avisa(b, dice);
    } catch {
      if (si) getSelection().selectAllChildren(si);
    }
  };
  todos('a[data-bajar]').forEach((a) => {
    if (sistema === 'mac' || sistema === 'linux') a.href = '#instalar';
    else if (sistema === 'celular')
      a.addEventListener('click', async (e) => {
        e.preventDefault();
        const url = location.href.split('#')[0];
        if (navigator.share) {
          try {
            await navigator.share({ title: di.para, url });
          } catch {
            /* lo cerró */
          }
        } else copia(url, a, di.enlace);
      });
    else if (a.closest('.portada')) a.addEventListener('click', () => irA('en-windows'));
  });
  if (sistema === 'windows')
    todos('[data-windows]').forEach((p) => {
      uno('code', p).innerHTML = p.dataset.windows.replace(/\//g, '/<wbr>');
    });
  todos('[data-copiar]').forEach((b) =>
    b.addEventListener('click', () => {
      const orden = uno('code', b.closest('.orden, .panel'));
      copia(orden.textContent, b, di.copiada, orden);
    }),
  );
  const pasar = uno('[data-whatsapp]');
  pasar.href = `https://wa.me/?text=${encodeURIComponent(`${pasar.dataset.mensaje} ${uno('link[rel="canonical"]').href}`)}`;
  pasar.hidden = false;

  /* ── Lo que sabe: un renglón que se borra a la vista, y se puede devolver ── */
  const borrar = uno('[data-borrar]');
  const cosa = borrar.parentElement;
  const dicho = uno('.va', cosa);
  const decia = dicho.textContent;
  const rotulo = borrar.textContent;
  const quita = async (si) => {
    if (si && !quieto.matches && dicho.animate)
      await dicho
        .animate([{ clipPath: 'inset(0 -2em 0 -100vw)' }, { clipPath: 'inset(0 100% 0 -100vw)' }], {
          duration: 480,
          easing: 'cubic-bezier(.5,0,.2,1)',
        })
        .finished.catch(() => {});
    cosa.classList.toggle('borrado', si);
    dicho.textContent = si ? borrar.dataset.borrar : decia;
    borrar.textContent = si ? borrar.dataset.deshacer : rotulo;
  };
  let mano = false;
  borrar.addEventListener('click', () => {
    mano = true;
    dicho.setAttribute('aria-live', 'polite');
    quita(!cosa.classList.contains('borrado'));
  });

  /* ── Cada raya se traza cuando se llega a ella ── */
  const dijo = uno('.lunes mark');
  const sirvio = uno('.con b');
  function hilo() {
    const a = dijo.getBoundingClientRect();
    const b = sirvio.getBoundingClientRect();
    sirvio.style.setProperty('--largo', `${Math.max(0, b.top - a.bottom + 3)}px`);
  }
  const alVer = (sel, parte, luego) => {
    const o = new IntersectionObserver(
      (v) => {
        if (v[0].isIntersecting) {
          o.disconnect();
          v[0].target.closest('.tramo').classList.add('vista');
          luego?.();
        }
      },
      { threshold: parte },
    );
    o.observe(uno(sel));
  };

  const letras = Promise.all(
    ['700 40px Titulos', '400 19px Titulos', '500 14px Archivos', '800 22px Archivos'].map((f) =>
      document.fonts.load(f),
    ),
  );
  /* si alguien pidió una parte de la página antes de que llegara la letra, se vuelve a acomodar cuando llega */
  let parte = delEnlace() ? null : document.getElementById(location.hash.slice(1));
  if (parte?.matches('.panel')) {
    abre(parte.id);
    parte = uno('#instalar');
  }
  for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
    addEventListener(
      e,
      () => {
        parte = null;
      },
      { passive: true, capture: true },
    );
  addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (a && !a.closest('.publicos')) parte = a.hash === '#en-mac' ? uno('#instalar') : uno(a.hash);
  });
  letras.then(
    () => requestAnimationFrame(() => parte?.scrollIntoView({ behavior: 'instant' })),
    () => {},
  );
  /* primero se pinta el titular; la escena arranca después */
  const pintado = new Promise((r) => {
    requestAnimationFrame(() => setTimeout(r));
    setTimeout(r, 1500);
  });
  /* luego entra a la página lo que está cerca, y lo demás cuando hay un respiro o apenas alguien toca, escribe o baja.
     Van en dos cuadros: si todo entra de una, el navegador lo cuenta como un salto de la página */
  pintado.then(() => raiz.classList.add('pintada'));
  const todo = () => pintado.then(() => requestAnimationFrame(() => setTimeout(() => raiz.classList.add('todo'))));
  for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'click'])
    addEventListener(e, todo, { once: true, passive: true, capture: true });
  if (window.requestIdleCallback) requestIdleCallback(todo, { timeout: 3000 });
  else setTimeout(todo, 1500);
  Promise.all([
    pintado,
    Promise.race([
      letras.catch(() => {}),
      new Promise((r) => {
        setTimeout(r, 1500);
      }),
    ]),
  ]).then(() => {
    elige(raiz.dataset.publico);
    raiz.classList.add('lista');
    hilo();
    alVer('.evidencia', 0.6);
    alVer('.dias', 0.5);
    alVer('.recorrido', 0.7);
    alVer('.pasos', 0.4);
    alVer('.remate', 0.6);
    alVer('.cosa', 0.9, () =>
      setTimeout(() => {
        if (!mano && !quieto.matches) quita(true);
      }, 3000),
    );
  });
  window.verEn = (s) => {
    frena();
    pon_en(s);
    rotula();
  }; // para las capturas: verEn(5.3) deja la escena en ese segundo
})();
