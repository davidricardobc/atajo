// Arma un libro de Excel con tablas de texto. Las cifras quedan como cifras, las fechas como fechas y las sumas como fórmulas.

import { crearZip } from './zip.mjs';
import { conMiles, esCodigo, esTotal, lector, revisarSumas } from './numeros.mjs';
import { di } from './idiomas.mjs';
import { calcular, deTextos } from './formulas.mjs';
import { VERDE, tonos } from './documento.mjs';

const esc = (t) =>
  String(t)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CABEZA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** 0 → A, 26 → AA */
export const letra = (k) => (k < 26 ? '' : letra(Math.floor(k / 26) - 1)) + String.fromCharCode(65 + (k % 26));

// Excel guarda las fórmulas en inglés, aunque las muestre en español.
const EN_INGLES = {
  SUMA: 'SUM',
  PROMEDIO: 'AVERAGE',
  CONTAR: 'COUNT',
  CONTARA: 'COUNTA',
  SI: 'IF',
  REDONDEAR: 'ROUND',
  'SUMAR.SI': 'SUMIF',
  'CONTAR.SI': 'COUNTIF',
  MÍN: 'MIN',
  MÁX: 'MAX',
  HOY: 'TODAY',
  NSHORA: 'TIME',
  HORA: 'HOUR',
  MINUTO: 'MINUTE',
  SEGUNDO: 'SECOND',
  'SI.ERROR': 'IFERROR',
  Y: 'AND',
  O: 'OR',
  NO: 'NOT',
  BUSCARV: 'VLOOKUP',
  'SUMAR.SI.CONJUNTO': 'SUMIFS',
  'CONTAR.SI.CONJUNTO': 'COUNTIFS',
  'PROMEDIO.SI': 'AVERAGEIF',
  SUMAPRODUCTO: 'SUMPRODUCT',
  ENTERO: 'INT',
  'REDONDEAR.MAS': 'ROUNDUP',
  'REDONDEAR.MENOS': 'ROUNDDOWN',
  FECHA: 'DATE',
  AÑO: 'YEAR',
  MES: 'MONTH',
  DIA: 'DAY',
  SUBTOTALES: 'SUBTOTAL',
  'PROMEDIO.SI.CONJUNTO': 'AVERAGEIFS',
  MEDIANA: 'MEDIAN',
  INDICE: 'INDEX',
  ÍNDICE: 'INDEX',
  COINCIDIR: 'MATCH',
  PAGO: 'PMT',
  FILAS: 'ROWS',
  COLUMNAS: 'COLUMNS',
  DERECHA: 'RIGHT',
  IZQUIERDA: 'LEFT',
  EXTRAE: 'MID',
  DIASEM: 'WEEKDAY',
  'FECHA.MES': 'EDATE',
  'FIN.MES': 'EOMONTH',
  'K.ESIMO.MAYOR': 'LARGE',
  'K.ESIMO.MENOR': 'SMALL',
  CONCATENAR: 'CONCATENATE',
  'DIAS.LAB': 'NETWORKDAYS',
  'DIA.LAB': 'WORKDAY',
  'DIAS.LAB.INTL': 'NETWORKDAYS.INTL',
  'DIA.LAB.INTL': 'WORKDAY.INTL',
  SIFECHA: 'DATEDIF',
};
// Y con punto decimal: =B2*0,19 no la abre. Con ";" entre las partes, toda coma entre cifras es decimal. Sin él, lo es la que está
// fuera de una función, o la de un "0,": en =ROUND(B2*5,2) la coma separa, y en =TIME(0,35,0), que son horas y minutos, también.
const COMA = /(?<![\w$.,])(\d+),(\d+)(?![\d.,]*\()/g;
function conPunto(t) {
  if (t.includes(';')) return t.replace(COMA, '$1.$2').replace(/;/g, ',');
  let adentro = [];
  const sitios = [...t].map((c, i) => {
    if (c === '(') adentro = [...adentro, /[\w.]/.test(t[i - 1] ?? '')];
    else if (c === ')') adentro = adentro.slice(0, -1);
    return adentro.some(Boolean);
  });
  return t.replace(COMA, (todo, a, b, i) =>
    !sitios[i] || (a === '0' && /[-+*/^(]\s*$/.test(t.slice(0, i)) && !/(?:TIME|NSHORA)\(\s*$/i.test(t.slice(0, i)))
      ? `${a}.${b}`
      : todo,
  );
}
/** Una fórmula como la guarda Excel: '=SUMA(B2;1,5)' → 'SUM(B2,1.5)'. Las partes entre comillas son textos: se dejan igual. */
export const formula = (t) => {
  const partes = t.slice(1).split(/("[^"]*")/);
  const f = partes.map((x, i) => (i % 2 ? '""' : x)).join('');
  let k = 0;
  return conPunto(f)
    .replace(/[A-ZÁÉÍÓÚÑ.]+(?=\()/gi, (n) => EN_INGLES[n.toUpperCase()] ?? n.toUpperCase())
    .replace(/""/g, () => partes[2 * k++ + 1]);
};
/** Una coma que no se sabe si es decimal o separa: =SUMA(B2*1,19). Con las funciones en inglés, separa. */
const comaDudosa = (t) =>
  Object.keys(EN_INGLES).some((f) => t.toUpperCase().includes(`${f}(`)) &&
  /[-+*/^]\s*\d+,\d/.test(formula(t).replace(/"[^"]*"/g, ''));
const CUENTAS = new Set([...Object.values(EN_INGLES), 'ABS', 'MEDIAN']);
/** Solo cuentas con celdas de la misma hoja. Un =HYPERLINK(…) o =cmd|… pudo venir en la tabla de otra persona: queda como texto. */
export const esFormula = (t) => {
  if (!/^=[A-ZÁÉÍÓÚÑ(\d+-]/i.test(t)) return false;
  const f = formula(t).replace(/"[^"]*"/g, '0');
  return !/[^\w$:.,()+\-*/^%<>=&\s]/.test(f) && [...f.matchAll(/([A-Z][\w.]*)\s*\(/g)].every((m) => CUENTAS.has(m[1]));
};

const NO_ES_PLATA =
  /\b(?:TIME|HOUR|MINUTE|SECOND|COUNT\w*|DAYS|NETWORKDAYS[.\w]*|DATEDIF|YEAR|MONTH|DAY|WEEKDAY|LEN)\(/;

/**
 * La celda escrita que enseña cómo se lee lo que da una fórmula: { t, k, c }, o null si es un número cualquiera. Sesiones por $34.000 es
 * plata; plata entre plata es una proporción; entrega + 30 es una fecha, y una fecha menos otra son días.
 */
export function muestraDe(t, filas, leer, { titulo = '', vistas = [] } = {}) {
  if (vistas.includes(t) || vistas.length > 20) return null;
  const f = formula(t).replace(/"[^"]*"/g, '');
  if (/%|porcentaje|percent/i.test(titulo) && f.includes('/') && !/\*\s*100(?!\d)/.test(f))
    return { t: '1%', c: { v: 0.5, tipo: 'porcentaje', signo: '', decimales: 0 } }; // «% pagado» es 84%, no 0,84
  if (NO_ES_PLATA.test(f)) return null;
  const son = [...f.matchAll(/\$?\b([A-Z]{1,2})\$?(\d+)(?::\$?([A-Z]{1,2})\$?(\d+))?\b/g)].flatMap((m) => {
    const k = [...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
    const [a, b] = [Number(m[2]) - 1, Number(m[4] ?? m[2]) - 1];
    for (let j = a; j <= Math.min(b, filas.length - 1); j++) {
      const x = String(filas[j]?.[k] ?? '').trim();
      const c = x && !esFormula(x) ? leer(x, k) : null;
      const de = esFormula(x) ? muestraDe(x, filas, leer, { vistas: [...vistas, t] }) : c && { t: x, k, c };
      if (de) return [{ ...de, antes: f.slice(0, m.index).trim().at(-1) }];
    }
    return [];
  });
  const [plata, fechas, tantos] = ['dinero', 'fecha', 'porcentaje'].map((tipo) => son.filter((x) => x.c.tipo === tipo));
  if (fechas.length) return /\b(?:MAX|MIN|WORKDAY|EDATE|EOMONTH)\b/.test(f) || fechas.length % 2 ? fechas[0] : null;
  if (plata.length) return plata.some((x) => x.antes === '/') ? null : plata[0];
  return tantos.length && tantos.length === son.length ? tantos[0] : (son.find((x) => x.c.miles) ?? null);
}

/** Un CSV a filas de texto. Reconoce coma, punto y coma o tabulador, y las comillas. */
export const leerCsv = (texto) => celdasCsv(String(texto)).filas.map((f) => f.map((x) => x.v));

/** Lo mismo, con el lugar de cada celda en el texto: { separa, filas: [[{ v, desde, hasta }]] }. */
export function celdasCsv(t) {
  const empieza = /^\uFEFF?(?:sep=.\r?\n)?/i.exec(t)[0].length;
  const primera = t
    .slice(empieza)
    .split(/\r?\n/, 1)[0]
    .replace(/"[^"]*"/g, '');
  const separa = [';', '\t', ','].map((s) => [s, primera.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const filas = [[]];
  let [celda, desde, citada] = ['', empieza, false];
  const listo = (hasta) => {
    filas.at(-1).push({ v: celda.trim(), desde, hasta });
    celda = '';
  };
  for (let i = empieza; i < t.length; i++) {
    const c = t[i];
    if (citada) {
      if (c === '"' && t[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (c === '"') citada = false;
      else celda += c;
    } else if (c === '"' && celda.length < 50 && !celda.trim()) {
      citada = true;
      celda = '';
    } else if (c === separa) {
      listo(i);
      desde = i + 1;
    } else if (c === '\n' || c === '\r') {
      listo(i);
      if (c === '\r' && t[i + 1] === '\n') i++;
      desde = i + 1;
      filas.push([]);
    } else celda += c;
  }
  if (celda || filas.at(-1).length) listo(t.length);
  return { separa, filas: filas.filter((f) => f.some((x) => x.v)) };
}

/** Lo que hay que preguntar de las fórmulas de unas tablas. */
export const formulasDudosas = (tablas) =>
  tablas
    .flat()
    .flat()
    .filter((t) => esFormula(t) && comaDudosa(t))
    .slice(0, 3)
    .map((t) =>
      di(
        `en ${t} no es claro si la coma es decimal o separa: escríbela con punto decimal`,
        `in ${t} it isn't clear if the comma is a decimal: write it with a decimal point`,
      ),
    );

const DE_PLATA =
  /(?<!\p{L})(?:valor|precio|costo|coste|total|subtotal|saldo|abono|anticipo|pago|ventas?|ingresos?|gastos?|monto|importe|sueldo|salario|price|cost|amount|balance|paid|sales|income|expenses?|salary|deposit|fee)(?!\p{L})/iu;

/** Los estilos que se van usando: cada combinación recibe un número. */
function libreta(color) {
  const { fuerte, claro } = tonos(color);
  const formatos = [];
  const usados = [];
  const formato = ({ tipo, signo, detras, decimales, mesPrimero }) => {
    const ceros = decimales ? `.${'0'.repeat(decimales)}` : '';
    const suSigno = `"${(signo ?? '').replace(/"/g, '')}"`;
    const plata = detras ? `#,##0${ceros}\\ ${suSigno}` : `${suSigno}\\ #,##0${ceros}`;
    const codigo =
      tipo === 'fecha'
        ? mesPrimero
          ? 'mm/dd/yyyy'
          : 'dd/mm/yyyy'
        : tipo === 'porcentaje'
          ? `0${ceros}%`
          : tipo === 'dinero'
            ? `${plata};\\-${plata}`
            : tipo === 'miles'
              ? `#,##0${ceros}`
              : decimales
                ? `0${ceros}`
                : '';
    if (!codigo) return 0;
    let i = formatos.indexOf(codigo);
    if (i === -1) i = formatos.push(codigo) - 1;
    return 164 + i;
  };
  const estilo = (cosa) => {
    const clave = JSON.stringify([
      cosa.formato ? formato(cosa.formato) : cosa.texto ? 49 : 0,
      cosa.clase ?? 'normal',
      cosa.lado ?? '',
      !!cosa.largo,
    ]);
    let i = usados.indexOf(clave);
    if (i === -1) i = usados.push(clave) - 1;
    return i + 1; // el 0 es el normal
  };
  const xml = () => {
    const letras = { normal: 0, titulo: 1, total: 2 };
    const xf = usados.map((u) => {
      const [n, clase, lado, largo] = JSON.parse(u);
      return `<xf numFmtId="${n}" fontId="${letras[clase]}" fillId="${clase === 'titulo' ? 2 : 0}" borderId="${clase === 'total' ? 2 : 1}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="${clase === 'titulo' ? 'center' : 'top'}"${lado ? ` horizontal="${lado}" indent="1"` : ''}${largo || clase === 'titulo' ? ' wrapText="1"' : ''}/></xf>`;
    });
    const raya = (c) => `style="thin"><color rgb="FF${c}"/>`;
    return `${CABEZA}<styleSheet xmlns="${S}">${formatos.length ? `<numFmts count="${formatos.length}">${formatos.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="3"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FF${fuerte}"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="12"/><color rgb="FF${fuerte}"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${claro}"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom ${raya('E5E7EB')}</bottom><diagonal/></border><border><left/><right/><top ${raya(fuerte)}</top><bottom ${raya('E5E7EB')}</bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xf.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  };
  return { estilo, xml };
}

/** hojas: [{ nombre, filas: [[texto]] }], la primera fila con los títulos. Devuelve el libro como Buffer. */
export function aXlsx(
  hojas,
  { color = VERDE, autor = '', titulo = '', fecha = new Date(), hoja: papel = 'carta' } = {},
) {
  const textos = [];
  const deTexto = new Map();
  const compartido = (t) => {
    if (!deTexto.has(t)) deTexto.set(t, textos.push(t) - 1);
    return deTexto.get(t);
  };
  const { estilo, xml } = libreta(color);
  const nombres = [];
  for (const { nombre } of hojas) {
    const limpio = (
      String(nombre || '')
        .replace(/[[\]:*?/\\]/g, ' ')
        .replace(/^'|'$/g, '')
        .replace(/\s+/g, ' ')
        .trim() || `Hoja ${nombres.length + 1}`
    )
      .slice(0, 31)
      .trim();
    let libre = limpio;
    for (let n = 2; nombres.some((x) => x.toLowerCase() === libre.toLowerCase()); n++)
      libre = `${limpio.slice(0, 28)} ${n}`;
    nombres.push(libre);
  }
  const partes = hojas.map(({ filas }) => {
    const ancho = filas.reduce((m, f) => Math.max(m, f.length), 1);
    const [titulos = [], ...cuerpo] = filas;
    const leer = lector(cuerpo, titulos);
    const totales = new Set(cuerpo.filter((f) => String(f[0] ?? '').trim() && esTotal(f, cuerpo)));
    const sumas = new Map(revisarSumas(cuerpo, leer).buenas.map((b) => [`${b.fila},${b.columna}`, b.sumandos]));
    const columnas = Array.from({ length: ancho }, (_, k) => {
      const leidas = cuerpo.map((f) => leer(f[k], k));
      const texto = esCodigo(titulos[k], leidas);
      const cifras = texto ? [] : leidas.filter(Boolean);
      const fechas = cifras.length > 0 && cifras.every((c) => c.tipo === 'fecha');
      // Si en la columna una cifra lleva puntos de miles, todas los llevan; y la plata, siempre
      return {
        texto,
        miles:
          cifras.some((c) => c.miles) || (DE_PLATA.test(titulos[k] ?? '') && cifras.some((c) => Math.abs(c.v) >= 1000)),
        derecha: !fechas && cifras.length > 0 && cifras.length >= cuerpo.filter((f) => (f[k] ?? '').trim()).length / 2,
        largo: Math.min(
          60,
          filas.reduce(
            (m, f) =>
              Math.max(
                m,
                ...String(f[k] ?? '')
                  .split('\n')
                  .map((l) => l.length + 4),
              ),
            10,
          ),
        ),
      };
    });
    const comoQueda = (t, k) => (columnas[k]?.texto ? null : leer(t, k)); // lo que en el Excel es un número
    const hoja = deTextos(filas, formula, comoQueda);
    for (const [k, col] of columnas.entries()) {
      // una columna de fórmulas se mide por lo que dan: su lado y su ancho
      const llenas = cuerpo.map((f) => String(f[k] ?? '').trim()).filter(Boolean);
      const dan = llenas.filter(esFormula).map((t) => calcular(formula(t), hoja));
      if (!col.derecha && dan.filter((v) => typeof v === 'number').length * 2 > llenas.length) col.derecha = true;
      col.largo = Math.min(
        60,
        dan.reduce(
          (m, v) =>
            Math.max(
              m,
              typeof v === 'number'
                ? Math.max(14, conMiles(v, Number.isInteger(v) ? 0 : 2).length + 6)
                : String(v ?? '').length + 4,
            ),
          col.largo,
        ),
      );
    }
    const celda = (t, k, j) => {
      const donde = `${letra(k)}${j + 1}`;
      const col = columnas[k];
      const lado = col.derecha ? 'right' : 'left';
      if (j === 0) return `<c r="${donde}" s="${estilo({ clase: 'titulo', lado })}" t="s"><v>${compartido(t)}</v></c>`;
      const clase = totales.has(cuerpo[j - 1]) ? 'total' : 'normal';
      if (!t) return clase === 'total' ? `<c r="${donde}" s="${estilo({ clase })}"/>` : '';
      if (esFormula(t)) {
        const arriba =
          cuerpo.map((f) => leer(f[k], k)).find(Boolean) ?? muestraDe(t, filas, leer, { titulo: titulos[k] })?.c;
        const v = calcular(formula(t), hoja);
        const redondo = typeof v !== 'number' || Number.isInteger(v);
        const formato =
          arriba && !(Number.isInteger(arriba.v) && !redondo)
            ? arriba
            : { ...(arriba ?? { tipo: 'miles', signo: '' }), decimales: redondo ? 0 : 2 };
        const deLetras = typeof v === 'string';
        return `<c r="${donde}" s="${estilo(deLetras ? { clase, lado: 'left' } : { clase, lado: 'right', formato: formato.tipo === 'numero' ? { ...formato, tipo: 'miles' } : formato })}"${deLetras ? ' t="str"' : typeof v === 'boolean' ? ' t="b"' : ''}><f>${esc(formula(t))}</f>${v === null ? '' : `<v>${esc(typeof v === 'boolean' ? Number(v) : v)}</v>`}</c>`;
      }
      const c = comoQueda(t, k);
      if (!c)
        return `<c r="${donde}" s="${estilo({ clase, lado: 'left', texto: col.texto, largo: t.length > 58 || t.includes('\n') })}" t="s"><v>${compartido(t)}</v></c>`;
      const suma = sumas.get(`${j - 1},${k}`);
      const s = estilo({ clase, lado, formato: c.tipo === 'numero' && col.miles ? { ...c, tipo: 'miles' } : c });
      if (!suma) return `<c r="${donde}" s="${s}"><v>${c.v}</v></c>`;
      const seguidas = suma.every(([i], n) => n === 0 || i === suma[n - 1][0] + 1);
      const positiva = suma.every(([i, v]) => leer(cuerpo[i][k], k).v === v);
      const f =
        seguidas && positiva
          ? `SUM(${letra(k)}${suma[0][0] + 2}:${letra(k)}${suma.at(-1)[0] + 2})`
          : suma
              .map(([i, v], n) => `${leer(cuerpo[i][k], k).v === v ? (n ? '+' : '') : '-'}${letra(k)}${i + 2}`)
              .join('');
      return `<c r="${donde}" s="${s}"><f>${f}</f><v>${c.v}</v></c>`;
    };
    const llenas = filas
      .map(
        (f, j) =>
          `<row r="${j + 1}"${j === 0 ? ' ht="24" customHeight="1"' : ''}>${Array.from({ length: ancho }, (_, k) => celda(String(f[k] ?? ''), k, j)).join('')}</row>`,
      )
      .join('');
    const hasta = `${letra(ancho - 1)}${Math.max(1, filas.length)}`;
    const sinTotales = cuerpo.length - [...cuerpo].reverse().findIndex((f) => !totales.has(f));
    return `${CABEZA}<worksheet xmlns="${S}" xmlns:r="${REL}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${hasta}"/><sheetViews><sheetView workbookViewId="0"${hojas.length === 1 ? ' tabSelected="1"' : ''}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${columnas.map((c, k) => `<col min="${k + 1}" max="${k + 1}" width="${c.largo}" customWidth="1"/>`).join('')}</cols><sheetData>${llenas}</sheetData>${cuerpo.length > 4 && sinTotales > 0 ? `<autoFilter ref="A1:${letra(ancho - 1)}${sinTotales + 1}"/>` : ''}<pageMargins left="0.6" right="0.6" top="0.7" bottom="0.7" header="0.3" footer="0.3"/><pageSetup paperSize="${papel === 'a4' ? 9 : 1}" orientation="${ancho > 6 ? 'landscape' : 'portrait'}" fitToHeight="0"/></worksheet>`;
  });
  const cuando = fecha.toISOString().replace(/\.\d+Z$/, 'Z');
  const n = hojas.map((_, i) => i + 1);
  const archivos = [
    [
      '[Content_Types].xml',
      `${CABEZA}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${n.map((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    ],
    [
      '_rels/.rels',
      `${CABEZA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    ],
    [
      'docProps/core.xml',
      `${CABEZA}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(titulo)}</dc:title><dc:creator>${esc(autor)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${cuando}</dcterms:created></cp:coreProperties>`,
    ],
    [
      'xl/workbook.xml',
      `${CABEZA}<workbook xmlns="${S}" xmlns:r="${REL}"><sheets>${nombres.map((x, i) => `<sheet name="${esc(x)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `${CABEZA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${n.map((i) => `<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('')}<Relationship Id="rIdE" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rIdT" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    ],
    ...partes.map((p, i) => [`xl/worksheets/sheet${i + 1}.xml`, p]),
    ['xl/styles.xml', xml()],
    [
      'xl/sharedStrings.xml',
      `${CABEZA}<sst xmlns="${S}" uniqueCount="${textos.length}">${textos.map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('')}</sst>`,
    ],
  ];
  return crearZip(
    archivos.map(([nombre, datos]) => ({ nombre, datos })),
    fecha,
  );
}
