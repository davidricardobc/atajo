// La factura electrónica que llega en .xml, como la leería una persona: de quién, por cuánto y hasta cuándo se paga.
//
// - UBL es la de Colombia, Perú y casi toda Europa (la DIAN la manda metida dentro de otro XML). CFDI es la de México.
//   Ecuador, Chile, Costa Rica, España, Guatemala y Paraguay tienen la suya.
// - Cualquier otro XML sale renglón por renglón, sin las firmas.
// - Solo lee: no comprueba la firma ni si es válida ante la entidad de impuestos.

import { di } from './idiomas.mjs';
import { conMiles } from './numeros.mjs';
import { arbolDe } from './xml.mjs';

const RENGLONES = 60; // de una factura; una de supermercado trae cientos
const FACTURAS = 20; // en un solo archivo: un envío al SII trae varias
const enUna = (t) =>
  String(t ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const seguir = (n, ruta) => ruta.split('/').reduce((x, p) => x?.hijos.find((h) => h.nombre === p), n);
const dice = (n, ...rutas) => {
  for (const r of rutas) {
    const t = enUna(seguir(n, r)?.texto);
    if (t) return t;
  }
  return '';
};
const todos = (n, ...nombres) => n?.hijos.filter((h) => nombres.includes(h.nombre)) ?? [];
/** Los que se llamen así, a cualquier hondura; adentro de uno ya no se busca más. */
function hallarTodos(raiz, nombres) {
  const l = [];
  const cola = [raiz];
  for (let i = 0; i < cola.length; i++) {
    const n = cola[i];
    if (n && nombres.includes(n.nombre)) l.push(n);
    else if (n) for (const h of n.hijos) cola.push(h);
  } // sin sacar de adelante: con miles, eso corre toda la fila cada vez
  return l;
}
const hallar = (raiz, nombres) => hallarTodos(raiz, nombres)[0];
/** Un atributo, sin mirar mayúsculas: el CFDI viejo los trae de otra forma. */
const atributo = (n, nombre) =>
  enUna(Object.entries(n?.atributos ?? {}).find(([k]) => k.toLowerCase() === nombre.toLowerCase())?.[1]);

const SIGNO = {
  COP: '$',
  MXN: '$',
  USD: '$',
  CLP: '$',
  ARS: '$',
  UYU: '$',
  DOP: '$',
  CAD: '$',
  AUD: '$',
  EUR: '€',
  GBP: '£',
  PEN: 'S/',
  BRL: 'R$',
  CRC: '₡',
  GTQ: 'Q',
  PYG: '₲',
};
const cifra = (t) => {
  const n = Number(String(t ?? '').trim());
  return String(t ?? '').trim() && Number.isFinite(n) ? n : null;
};
const suma = (l) => l.reduce((s, x) => s + (cifra(x) ?? 0), 0);
const plata = (t, moneda = '') => {
  const n = cifra(t);
  return n === null
    ? ''
    : `${n < 0 ? '-' : ''}${SIGNO[moneda] ? `${SIGNO[moneda]} ` : ''}${conMiles(Math.abs(n), Number.isInteger(n) ? 0 : 2)}${moneda && !SIGNO[moneda] ? ` ${moneda}` : ''}`;
};
const cuantos = (t) => {
  const n = cifra(t);
  return n === null
    ? enUna(t)
    : conMiles(n, Number.isInteger(n) ? 0 : Math.min(4, String(n).split('.')[1]?.length ?? 0));
};
const enFila = (celdas) => `| ${celdas.map((c) => enUna(c).replace(/\|/g, '\\|')).join(' | ')} |`;
const conId = (nombre, id, que = '') => [nombre, id && `(${que ? `${que} ` : ''}${id})`].filter(Boolean).join(' ');
const renglon = (titulo, v) => (v ? `${titulo}: ${v}` : '');
/** "24/12/2026" o "2026-12-24T10:20:00" → "2026-12-24" */
const elDia = (t) => (/^\d{2}\/\d{2}\/\d{4}/.test(t) ? t.slice(0, 10).split('/').reverse().join('-') : t.slice(0, 10));
const mas = (dia, dias) =>
  /^\d{4}-\d\d-\d\d$/.test(dia) && Number(dias) > 0 && Number(dias) < 1000
    ? new Date(Date.parse(dia) + Number(dias) * 864e5).toISOString().slice(0, 10)
    : '';

const CLASES = {
  factura: ['Factura', 'Invoice'],
  credito: ['Nota crédito', 'Credit note'],
  debito: ['Nota débito', 'Debit note'],
  boleta: ['Boleta', 'Receipt'],
  tiquete: ['Tiquete', 'Receipt'],
  recibo: ['Recibo', 'Receipt'],
  guia: ['Guía de despacho', 'Delivery note'],
  pago: ['Recibo de pago', 'Payment receipt'],
  nomina: ['Recibo de nómina', 'Payslip'],
  traslado: ['Carta de traslado', 'Transport note'],
  corrige: ['Factura rectificativa', 'Corrective invoice'],
};
/** Tres por diez son treinta, y el renglón dice veintisiete: el descuento va dicho, o parece un error. */
function conDescuento([cuanto, que, cada, total], moneda) {
  const [entero, neto] = [(cifra(cuanto) ?? 0) * (cifra(cada) ?? 0), cifra(total)];
  const baja = entero > 0 && neto !== null ? 1 - neto / entero : 0;
  return [
    cuantos(cuanto),
    `${que || di('sin descripción', 'no description')}${baja > 0.001 && baja <= 0.9 ? di(` (con ${plata(Math.round((entero - neto) * 100) / 100, moneda)} de descuento)`, ` (${plata(Math.round((entero - neto) * 100) / 100, moneda)} off)`) : ''}`,
    plata(cada, moneda),
    plata(total, moneda),
  ];
}
/** Los datos ya sacados, escritos como en el papel: { titulo, texto }. */
function escribir({
  clase,
  numero,
  de,
  para,
  fecha,
  vence,
  cuotas = [],
  antes = [],
  filas,
  subtotal,
  menos,
  otros,
  impuestos = [],
  retenido = [],
  anticipo,
  total,
  moneda,
  despues = [],
}) {
  const nota = di(...CLASES[clase]);
  // Cada país lo cuenta a su modo: el descuento, el IVA o la retención a veces ya van dentro de otra cifra. Se mira con cuáles da el total
  const partes = [
    { n: -(cifra(menos) ?? 0), que: di('Descuentos', 'Discounts'), ya: di('ya se restaron', 'already taken off') },
    {
      n: cifra(otros) ?? 0,
      que: di('Otros cobros', 'Other charges'),
      ya: di('ya están en el total', 'already in the total'),
    },
    ...impuestos.map(([que, n]) => ({
      n: cifra(n) ?? 0,
      que,
      imp: true,
      ya: di('ya va en los precios', 'already in the prices'),
    })),
    ...retenido.map(([que, n]) => ({
      n: -(cifra(n) ?? 0),
      que,
      ya: di('no está restada del total', 'not taken off the total'),
    })),
    {
      n: -(cifra(anticipo) ?? 0),
      que: di('Anticipos', 'Prepaid'),
      ya: di('no están restados del total', 'not taken off the total'),
    },
  ].filter((x) => x.n);
  const [base, fin] = [cifra(subtotal) ?? suma(filas.map((x) => x[3])), cifra(total)];
  const casos =
    partes.length > 8
      ? [0]
      : Array.from({ length: 2 ** partes.length }, (_, k) => k).sort(
          (a, b) => a.toString(2).replace(/0/g, '').length - b.toString(2).replace(/0/g, '').length || a - b,
        );
  const fuera =
    casos.find(
      (k) =>
        fin !== null &&
        Math.abs(base + suma(partes.map((x, i) => ((k >> i) & 1 ? 0 : x.n))) - fin) <=
          Math.max(0.02, Math.abs(fin) * 0.0002),
    ) ?? 0;
  const [dentro, aparte] = [partes.filter((_, i) => !((fuera >> i) & 1)), partes.filter((_, i) => (fuera >> i) & 1)];
  if (dentro.some((x) => x.imp))
    for (const x of aparte) if (x.imp) x.ya = di('no suma en el total', 'not part of the total'); // lo que se regaló, en el Perú
  const quien = de.replace(/ \([^)]*\)$/, '');
  const junto = (...l) => l.filter(Boolean).join('\n');
  return {
    titulo: `${nota}${numero ? ` ${numero}` : ''}${quien ? di(` de ${quien}`, ` from ${quien}`) : ''}`,
    texto: [
      junto(
        `${nota}${numero ? ` ${numero}` : ''}`,
        renglon(di('De', 'From'), de),
        renglon(di('Para', 'To'), para),
        renglon(di('Fecha', 'Date'), fecha),
        renglon(di('Vence', 'Due'), vence),
        ...cuotas.map((x, i) =>
          renglon(
            di(`Vence la cuota ${i + 1}`, `Instalment ${i + 1} due`),
            `${x.dia}${x.n ? `, ${plata(x.n, moneda)}` : ''}`,
          ),
        ),
        ...antes,
      ),
      filas.length
        ? junto(
            enFila([di('Cantidad', 'Quantity'), di('Qué', 'Item'), di('Cada uno', 'Unit price'), 'Total']),
            '|---|---|---|---|',
            ...filas.slice(0, RENGLONES).map((x) => enFila(conDescuento(x, moneda))),
            filas.length > RENGLONES
              ? di(`(y ${filas.length - RENGLONES} renglones más)`, `(and ${filas.length - RENGLONES} more lines)`)
              : '',
          )
        : '',
      junto(
        dentro.length && cifra(subtotal) !== null ? renglon('Subtotal', plata(subtotal, moneda)) : '',
        ...dentro.map((x) => renglon(x.que, plata(x.n, moneda))),
        fin === null
          ? ''
          : renglon(
              clase === 'credito' ? di('Total a favor', 'Total credit') : di('Total a pagar', 'Total due'),
              `${plata(total, moneda)}${SIGNO[moneda] ? ` ${moneda}` : ''}`,
            ),
        ...aparte.map((x) => `${x.que}: ${plata(Math.abs(x.n), moneda)} (${x.ya})`),
        ...despues,
      ),
    ]
      .filter(Boolean)
      .join('\n\n'),
  };
}

function deUbl(f) {
  const parte = (cual) => {
    const p = seguir(f, `${cual}/Party`);
    return p
      ? conId(
          dice(p, 'PartyTaxScheme/RegistrationName', 'PartyLegalEntity/RegistrationName', 'PartyName/Name'),
          dice(p, 'PartyTaxScheme/CompanyID', 'PartyLegalEntity/CompanyID', 'PartyIdentification/ID'),
        )
      : '';
  };
  const total = seguir(f, 'LegalMonetaryTotal') ?? seguir(f, 'RequestedMonetaryTotal');
  const impuestos = (cual, titulo) => {
    const l = new Map();
    for (const t of todos(f, cual))
      for (const s of todos(t, 'TaxSubtotal').length ? todos(t, 'TaxSubtotal') : [t]) {
        const como = titulo(dice(s, 'TaxCategory/TaxScheme/Name', 'TaxCategory/TaxScheme/ID'));
        l.set(como, (l.get(como) ?? 0) + (cifra(dice(s, 'TaxAmount')) ?? 0));
      }
    return [...l];
  };
  const pagos = todos(f, 'PaymentTerms')
    .filter((x) => dice(x, 'PaymentDueDate'))
    .map((x) => ({ dia: dice(x, 'PaymentDueDate'), n: dice(x, 'Amount') })); // el Perú dice ahí cada cuota
  const hecha = dice(f, 'IssueDate');
  const vence = dice(f, 'DueDate', 'PaymentMeans/PaymentDueDate') || (pagos.length === 1 ? pagos[0].dia : '');
  const huella = dice(f, 'UUID');
  return {
    clase: f.nombre === 'CreditNote' ? 'credito' : f.nombre === 'DebitNote' ? 'debito' : 'factura',
    numero: dice(f, 'ID'),
    de: parte('AccountingSupplierParty'),
    para: parte('AccountingCustomerParty'),
    fecha: hecha,
    vence: pagos.length > 1 || (vence === hecha && f.nombre !== 'Invoice') ? '' : vence,
    cuotas: pagos.length > 1 ? pagos : [],
    antes: [
      renglon(di('Corrige la factura', 'Corrects invoice'), dice(f, 'BillingReference/InvoiceDocumentReference/ID')),
    ],
    moneda: dice(f, 'DocumentCurrencyCode') || hallar(f, ['PayableAmount'])?.atributos.currencyID || '',
    filas: todos(f, 'InvoiceLine', 'CreditNoteLine', 'DebitNoteLine').map((x) => [
      dice(x, 'InvoicedQuantity', 'CreditedQuantity', 'DebitedQuantity'),
      dice(x, 'Item/Description', 'Item/Name'),
      dice(x, 'Price/PriceAmount'),
      dice(x, 'LineExtensionAmount'),
    ]),
    subtotal: dice(total, 'LineExtensionAmount'),
    menos: dice(total, 'AllowanceTotalAmount'),
    otros: dice(total, 'ChargeTotalAmount'),
    impuestos: impuestos('TaxTotal', (x) => x || di('Impuestos', 'Tax')),
    retenido: impuestos('WithholdingTaxTotal', (x) => `${di('Retención', 'Withholding')} ${x}`.trim()),
    anticipo: dice(total, 'PrepaidAmount'),
    total: dice(total, 'PayableAmount'),
    despues: [
      ...todos(f, 'Note')
        .map((x) => enUna(x.texto))
        .filter((t) => t && t.length < 400 && !/^[A-Za-z0-9+/=|:.-]{60,}$/.test(t))
        .map((t) => renglon(di('Nota', 'Note'), t)),
      huella.length > 60 ? `CUFE: ${huella}` : '',
    ],
  };
}

function deCfdi(f) {
  const [emisor, receptor, impuestos, clase] = [
    seguir(f, 'Emisor'),
    seguir(f, 'Receptor'),
    seguir(f, 'Impuestos'),
    atributo(f, 'tipodecomprobante'),
  ];
  const moneda = atributo(f, 'moneda').toUpperCase() === 'XXX' ? '' : atributo(f, 'moneda').toUpperCase() || 'MXN';
  const pagos = hallarTodos(f, ['Pagos']).flatMap((p) => todos(p, 'Pago'));
  return {
    clase:
      { E: 'credito', P: 'pago', N: 'nomina', T: 'traslado' }[clase.toUpperCase()] ??
      (/egreso/i.test(clase) ? 'credito' : 'factura'),
    numero: `${atributo(f, 'serie')}${atributo(f, 'folio')}`,
    de: conId(atributo(emisor, 'nombre'), atributo(emisor, 'rfc'), 'RFC'),
    para: conId(atributo(receptor, 'nombre'), atributo(receptor, 'rfc'), 'RFC'),
    fecha: elDia(atributo(f, 'fecha')),
    moneda,
    antes: [
      renglon(di('Condiciones de pago', 'Payment terms'), atributo(f, 'condicionesdepago')),
      renglon(
        di('Cómo se paga', 'Payment'),
        {
          PUE: di('en un solo pago', 'in one payment'),
          PPD: di('en parcialidades o después', 'in instalments or later'),
        }[atributo(f, 'metodopago').toUpperCase()],
      ),
    ],
    filas: todos(seguir(f, 'Conceptos'), 'Concepto').map((x) => [
      atributo(x, 'cantidad'),
      atributo(x, 'descripcion'),
      atributo(x, 'valorunitario'),
      atributo(x, 'importe'),
    ]),
    subtotal: atributo(f, 'subtotal'),
    menos: atributo(f, 'descuento'),
    impuestos: [[di('Impuestos', 'Tax'), atributo(impuestos, 'totalimpuestostrasladados')]],
    retenido: [[di('Retenciones', 'Withholding'), atributo(impuestos, 'totalimpuestosretenidos')]],
    total: pagos.length ? '' : atributo(f, 'total'),
    despues: [
      ...pagos.flatMap((p) => [
        `${di('Pago del', 'Payment on')} ${elDia(atributo(p, 'fechapago'))}: ${plata(atributo(p, 'monto'), atributo(p, 'monedap') || 'MXN')}`,
        ...todos(p, 'DoctoRelacionado').map(
          (x) =>
            `- ${di('factura', 'invoice')} ${atributo(x, 'serie')}${atributo(x, 'folio') || atributo(x, 'iddocumento')}: ${di('pagó', 'paid')} ${plata(atributo(x, 'imppagado'), 'MXN')}, ${di('queda', 'left')} ${plata(atributo(x, 'impsaldoinsoluto'), 'MXN')}`,
        ),
      ]),
      renglon(di('Folio fiscal', 'Tax ID of the document'), atributo(hallar(f, ['TimbreFiscalDigital']), 'uuid')),
    ],
  };
}

function deEcuador(f) {
  const [t, i] = [seguir(f, 'infoTributaria'), seguir(f, 'infoFactura') ?? seguir(f, 'infoNotaCredito')];
  const [pago, fecha] = [hallar(i, ['pago']), elDia(dice(i, 'fechaEmision'))];
  return {
    clase: f.nombre === 'notaCredito' ? 'credito' : 'factura',
    numero: ['estab', 'ptoEmi', 'secuencial'].map((x) => dice(t, x)).join('-'),
    de: conId(dice(t, 'razonSocial'), dice(t, 'ruc'), 'RUC'),
    para: conId(dice(i, 'razonSocialComprador'), dice(i, 'identificacionComprador')),
    fecha,
    vence: /^d[ií]as?$/i.test(dice(pago, 'unidadTiempo')) ? mas(fecha, dice(pago, 'plazo')) : '',
    moneda: 'USD',
    filas: todos(seguir(f, 'detalles'), 'detalle').map((x) =>
      ['cantidad', 'descripcion', 'precioUnitario', 'precioTotalSinImpuesto'].map((c) => dice(x, c)),
    ),
    subtotal: dice(i, 'totalSinImpuestos'),
    menos: dice(i, 'totalDescuento'),
    otros: dice(i, 'propina'),
    impuestos: [
      [
        di('Impuestos', 'Tax'),
        suma(todos(seguir(i, 'totalConImpuestos'), 'totalImpuesto').map((x) => dice(x, 'valor'))),
      ],
    ],
    total: dice(i, 'importeTotal', 'valorModificacion'),
    despues: hallarTodos(f, ['campoAdicional'])
      .slice(0, 12)
      .map((x) => renglon(atributo(x, 'nombre'), enUna(x.texto))),
  };
}
function deChile(f) {
  const [i, e, r, t] = ['IdDoc', 'Emisor', 'Receptor', 'Totales'].map((x) => seguir(f, `Encabezado/${x}`));
  return {
    clase: { 39: 'boleta', 41: 'boleta', 52: 'guia', 56: 'debito', 61: 'credito' }[dice(i, 'TipoDTE')] ?? 'factura',
    numero: dice(i, 'Folio'),
    de: conId(dice(e, 'RznSoc', 'RznSocEmisor'), dice(e, 'RUTEmisor'), 'RUT'),
    para: conId(dice(r, 'RznSocRecep'), dice(r, 'RUTRecep'), 'RUT'),
    fecha: dice(i, 'FchEmis'),
    vence: dice(i, 'FchVenc'),
    moneda: 'CLP',
    filas: todos(f, 'Detalle').map((x) => [
      dice(x, 'QtyItem'),
      [dice(x, 'NmbItem'), dice(x, 'DscItem')].filter(Boolean).join('. '),
      dice(x, 'PrcItem'),
      dice(x, 'MontoItem'),
    ]),
    subtotal: dice(t, 'MntNeto') || dice(t, 'MntExe') ? suma([dice(t, 'MntNeto'), dice(t, 'MntExe')]) : '',
    impuestos: [
      ['IVA', dice(t, 'IVA')],
      ...todos(t, 'ImptoReten').map((x) => [di('Otro impuesto', 'Other tax'), dice(x, 'MontoImp')]),
    ],
    total: dice(t, 'MntTotal'),
  };
}
function deCostaRica(f) {
  const [r, fecha] = [seguir(f, 'ResumenFactura'), elDia(dice(f, 'FechaEmision'))];
  return {
    clase: /^NotaCredito/.test(f.nombre)
      ? 'credito'
      : /^NotaDebito/.test(f.nombre)
        ? 'debito'
        : /^Tiquete/.test(f.nombre)
          ? 'tiquete'
          : 'factura',
    numero: dice(f, 'NumeroConsecutivo'),
    de: conId(dice(f, 'Emisor/Nombre'), dice(f, 'Emisor/Identificacion/Numero')),
    para: conId(dice(f, 'Receptor/Nombre'), dice(f, 'Receptor/Identificacion/Numero')),
    fecha,
    vence: mas(fecha, dice(f, 'PlazoCredito', 'ResumenFactura/PlazoCredito')),
    moneda: dice(r, 'CodigoTipoMoneda/CodigoMoneda', 'CodigoMoneda') || 'CRC',
    filas: todos(seguir(f, 'DetalleServicio'), 'LineaDetalle').map((x) => [
      dice(x, 'Cantidad'),
      dice(x, 'Detalle'),
      dice(x, 'PrecioUnitario'),
      dice(x, 'SubTotal', 'MontoTotal'),
    ]),
    subtotal: dice(r, 'TotalVentaNeta'),
    menos: dice(r, 'TotalDescuentos'),
    otros: dice(r, 'TotalOtrosCargos'),
    impuestos: [['IVA', dice(r, 'TotalImpuesto')]],
    total: dice(r, 'TotalComprobante'),
  };
}
function deEspana(raiz) {
  const parte = (cual) => {
    const p = seguir(raiz, `Parties/${cual}`);
    return conId(
      dice(p, 'LegalEntity/CorporateName') ||
        ['Name', 'FirstSurname', 'SecondSurname']
          .map((x) => dice(p, `Individual/${x}`))
          .filter(Boolean)
          .join(' '),
      dice(p, 'TaxIdentification/TaxIdentificationNumber'),
      'NIF',
    );
  };
  return todos(seguir(raiz, 'Invoices'), 'Invoice').map((f) => {
    const [t, pagos] = [
      seguir(f, 'InvoiceTotals'),
      todos(seguir(f, 'PaymentDetails'), 'Installment').map((x) => ({
        dia: dice(x, 'InstallmentDueDate'),
        n: dice(x, 'InstallmentAmount'),
      })),
    ];
    return {
      clase: /^[OC]R$/.test(dice(f, 'InvoiceHeader/InvoiceClass')) ? 'corrige' : 'factura',
      numero: `${dice(f, 'InvoiceHeader/InvoiceSeriesCode')}${dice(f, 'InvoiceHeader/InvoiceNumber')}`,
      de: parte('SellerParty'),
      para: parte('BuyerParty'),
      fecha: dice(f, 'InvoiceIssueData/IssueDate'),
      vence: pagos.length === 1 ? pagos[0].dia : '',
      cuotas: pagos.length > 1 ? pagos : [],
      moneda: dice(f, 'InvoiceIssueData/InvoiceCurrencyCode') || 'EUR',
      filas: todos(seguir(f, 'Items'), 'InvoiceLine').map((x) =>
        ['Quantity', 'ItemDescription', 'UnitPriceWithoutTax', 'GrossAmount'].map((c) => dice(x, c)),
      ),
      subtotal: dice(t, 'TotalGrossAmountBeforeTaxes'),
      impuestos: [['IVA', dice(t, 'TotalTaxOutputs')]],
      retenido: [[di('Retención (IRPF)', 'Withholding (IRPF)'), dice(t, 'TotalTaxesWithheld')]],
      total: dice(t, 'InvoiceTotal'),
    };
  });
}
function deGuatemala(f, raiz) {
  const sello = hallar(raiz, ['NumeroAutorizacion']);
  const [g, e, r] = ['DatosGenerales', 'Emisor', 'Receptor'].map((x) => seguir(f, x));
  const cuotas = hallarTodos(f, ['Abono'])
    .map((x) => ({ dia: dice(x, 'FechaVencimiento'), n: dice(x, 'MontoAbono') }))
    .filter((x) => x.dia);
  return {
    clase: { NCRE: 'credito', NDEB: 'debito', RECI: 'recibo', RDON: 'recibo' }[atributo(g, 'Tipo')] ?? 'factura',
    numero: [atributo(sello, 'Serie'), atributo(sello, 'Numero')].filter(Boolean).join('-'),
    de: conId(atributo(e, 'NombreEmisor'), atributo(e, 'NITEmisor'), 'NIT'),
    para: conId(atributo(r, 'NombreReceptor'), atributo(r, 'IDReceptor')),
    fecha: elDia(atributo(g, 'FechaHoraEmision')),
    vence: cuotas.length === 1 ? cuotas[0].dia : '',
    cuotas: cuotas.length > 1 ? cuotas : [],
    moneda: atributo(g, 'CodigoMoneda') || 'GTQ',
    filas: todos(seguir(f, 'Items'), 'Item').map((x) =>
      ['Cantidad', 'Descripcion', 'PrecioUnitario', 'Total'].map((c) => dice(x, c)),
    ),
    impuestos: todos(seguir(f, 'Totales/TotalImpuestos'), 'TotalImpuesto').map((x) => [
      atributo(x, 'NombreCorto'),
      atributo(x, 'TotalMontoImpuesto'),
    ]),
    total: dice(f, 'Totales/GranTotal'),
  };
}
function deParaguay(f) {
  const [g, t, i, s] = ['gDatGralOpe', 'gTimb', 'gDtipDE', 'gTotSub'].map((x) => seguir(f, x));
  const [fecha, credito, tipo] = [elDia(dice(g, 'dFeEmiDE')), seguir(i, 'gCamCond/gPagCred'), dice(t, 'dDesTiDE')];
  const cuotas = todos(credito, 'gCuotas')
    .map((x) => ({ dia: dice(x, 'dVencCuo'), n: dice(x, 'dMonCuota') }))
    .filter((x) => x.dia);
  return {
    clase: /cr[eé]dito/i.test(tipo) ? 'credito' : /d[eé]bito/i.test(tipo) ? 'debito' : 'factura',
    numero: ['dEst', 'dPunExp', 'dNumDoc'].map((x) => dice(t, x)).join('-'),
    de: conId(dice(g, 'gEmis/dNomEmi'), `${dice(g, 'gEmis/dRucEm')}-${dice(g, 'gEmis/dDVEmi')}`, 'RUC'),
    para: conId(
      dice(g, 'gDatRec/dNomRec'),
      [dice(g, 'gDatRec/dRucRec', 'gDatRec/dNumIDRec'), dice(g, 'gDatRec/dDVRec')].filter(Boolean).join('-'),
    ),
    fecha,
    vence:
      cuotas.length === 1
        ? cuotas[0].dia
        : cuotas.length
          ? ''
          : mas(fecha, /^\d+/.exec(dice(credito, 'dPlazoCre'))?.[0]),
    cuotas: cuotas.length > 1 ? cuotas : [],
    moneda: dice(g, 'gOpeCom/cMoneOpe') || 'PYG',
    filas: todos(i, 'gCamItem').map((x) => [
      dice(x, 'dCantProSer'),
      dice(x, 'dDesProSer'),
      dice(x, 'gValorItem/dPUniProSer'),
      dice(x, 'gValorItem/gValorRestaItem/dTotOpeItem', 'gValorItem/dTotBruOpeItem'),
    ]),
    subtotal: dice(s, 'dTotOpe'),
    menos: dice(s, 'dTotDesc'),
    impuestos: [['IVA', dice(s, 'dTotIVA')]],
    total: dice(s, 'dTotGralOpe', 'dTotOpe'),
  };
}
/** Cómo se reconoce cada una: cómo se llama y qué trae adentro. */
const CADA_UNA = [
  [['Invoice', 'CreditNote', 'DebitNote'], 'AccountingSupplierParty', deUbl],
  [['Comprobante'], 'Emisor', deCfdi],
  [['factura', 'notaCredito'], 'infoTributaria', deEcuador],
  [['Documento'], 'Encabezado/IdDoc', deChile],
  [
    [
      'FacturaElectronica',
      'TiqueteElectronico',
      'NotaCreditoElectronica',
      'NotaDebitoElectronica',
      'FacturaElectronicaCompra',
      'FacturaElectronicaExportacion',
    ],
    'ResumenFactura',
    deCostaRica,
  ],
  [['Facturae'], 'Parties/SellerParty', deEspana],
  [['DatosEmision'], 'DatosGenerales', deGuatemala],
  [['DE'], 'gDatGralOpe', deParaguay],
];

const RUIDO =
  /^(?:Signature|Signatures|SignedInfo|KeyInfo|X509\w*|UBLExtensions?|Extensions?|firma\w*|TED|FRMT|CAF|QualifyingProperties|DigestValue|schemaLocation|Certificado|Sello|NoCertificado|digest\w*|qrcode\w*|SelloCFD|SelloSAT)$/i;
const enPalabras = (t) =>
  t
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2')
    .replace(/[_.-]+/g, ' ')
    .trim();
const cabe = (t) => t && t.length < 1500 && !/^[A-Za-z0-9+/=]{120,}$/.test(t);
/** Cualquier otro XML: cada dato en su renglón, con su nombre delante y metido debajo del que lo trae. */
function aplanar(n, hondo, l) {
  for (const h of n.hijos) {
    if (l.length > 4000) return l;
    if (RUIDO.test(h.nombre)) continue;
    const [t, suyos] = [
      enUna(h.texto),
      Object.entries(h.atributos)
        .filter(([k, v]) => !RUIDO.test(k) && cabe(enUna(v)))
        .map(([k, v]) => `${enPalabras(k)}: ${enUna(v)}`),
    ];
    const antes = l.length;
    l.push(
      `${'  '.repeat(Math.min(hondo, 8))}- ${enPalabras(h.nombre)}${suyos.length ? ` (${suyos.join(', ')})` : ''}${cabe(t) ? `: ${t}` : ''}`,
    );
    aplanar(h, hondo + 1, l);
    if (l.length === antes + 1 && !cabe(t) && !suyos.length) l.pop(); // vacío
  }
  return l;
}

/** Lo que dice un .xml: { tipo, titulo, texto, papeles }, con un papel por factura. */
export function deXmlSuelto(xml) {
  const raiz = arbolDe(xml);
  const l = CADA_UNA.flatMap(([nombres, trae, sacar]) =>
    hallarTodos(raiz, nombres)
      .filter((n) => seguir(n, trae))
      .slice(0, FACTURAS)
      .flatMap((n) => sacar(n, raiz)),
  )
    .filter((x) => x.total || x.clase === 'pago' || x.filas.length)
    .slice(0, FACTURAS)
    .map(escribir);
  if (l.length)
    return {
      tipo:
        l.length > 1
          ? di(`${l.length} facturas electrónicas`, `${l.length} electronic invoices`)
          : di('factura electrónica', 'electronic invoice'),
      titulo: l.length > 1 ? '' : l[0].titulo,
      texto: l.map((x) => x.texto).join('\n\n---\n\n'),
      papeles: l,
    };
  const suelto = aplanar(raiz, 0, []);
  if (!suelto.length) throw new Error(di('no trae nada que se pueda leer', 'it has nothing that can be read'));
  return { tipo: 'XML', titulo: '', texto: suelto.join('\n') };
}
