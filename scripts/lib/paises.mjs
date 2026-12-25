// En qué país está la persona: lo dice la ciudad del reloj de su computador. Cada uno con el idioma en que se le habla ahí, el
// indicativo de su teléfono y cuántas cifras lleva un celular sin él. Un país nuevo es un renglón de esta lista.

export const PAISES = {
  CO: ['es', '57', [10], 'Bogota'],
  MX: [
    'es',
    '52',
    [10],
    'Mexico_City Cancun Merida Monterrey Matamoros Chihuahua Ciudad_Juarez Ojinaga Hermosillo Mazatlan Bahia_Banderas Tijuana',
  ],
  GT: ['es', '502', [8], 'Guatemala'],
  SV: ['es', '503', [8], 'El_Salvador'],
  HN: ['es', '504', [8], 'Tegucigalpa'],
  NI: ['es', '505', [8], 'Managua'],
  CR: ['es', '506', [8], 'Costa_Rica'],
  PA: ['es', '507', [8], 'Panama'],
  DO: ['es', '1', [10], 'Santo_Domingo'],
  PR: ['es', '1', [10], 'Puerto_Rico'],
  CU: ['es', '53', [8], 'Havana'],
  VE: ['es', '58', [10], 'Caracas'],
  EC: ['es', '593', [9], 'Guayaquil Galapagos'],
  PE: ['es', '51', [9], 'Lima'],
  BO: ['es', '591', [8], 'La_Paz'],
  PY: ['es', '595', [9], 'Asuncion'],
  UY: ['es', '598', [8], 'Montevideo'],
  CL: ['es', '56', [9], 'Santiago Punta_Arenas Coyhaique Easter'],
  AR: ['es', '549', [10], 'Buenos_Aires Cordoba'], // el 9 va con el indicativo
  ES: ['es', '34', [9], 'Madrid Canary Ceuta'],
  BR: ['pt', '55', [11, 10], 'Sao_Paulo Fortaleza Manaus Bahia Recife Belem'],
  US: ['en', '1', [10], ''],
  CA: ['en', '1', [10], 'Toronto Montreal Vancouver Edmonton Winnipeg Halifax Regina St_Johns Moncton'],
  JM: ['en', '1', [10], 'Jamaica'],
  TT: ['en', '1', [10], 'Port_of_Spain'],
  GB: ['en', '44', [10], 'London Belfast'],
  IE: ['en', '353', [9], 'Dublin'],
  AU: ['en', '61', [9], ''],
  NZ: ['en', '64', [9, 8, 10], 'Auckland'],
  IN: ['en', '91', [10], 'Kolkata Calcutta'],
  PK: ['en', '92', [10], 'Karachi'],
  PH: ['en', '63', [10], 'Manila'],
  SG: ['en', '65', [8], 'Singapore'],
  HK: ['en', '852', [8], 'Hong_Kong'],
  MY: ['en', '60', [9, 10], 'Kuala_Lumpur'],
  ZA: ['en', '27', [9], 'Johannesburg'],
  NG: ['en', '234', [10, 8], 'Lagos'],
  GH: ['en', '233', [9], 'Accra'],
  KE: ['en', '254', [9], 'Nairobi'],
  UG: ['en', '256', [9], 'Kampala'],
  TZ: ['en', '255', [9], 'Dar_es_Salaam'],
  RW: ['en', '250', [9], 'Kigali'],
  ZM: ['en', '260', [9], 'Lusaka'],
  ZW: ['en', '263', [9], 'Harare'],
};

// Los que tienen el reloj en muchas ciudades
const CON_VARIAS = [
  [
    /^(?:US\/|Pacific\/Honolulu$|America\/(?:New_York|Detroit|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Boise|Indiana|Kentucky|North_Dakota|Menominee|Juneau|Nome|Sitka)(?:$|\/))/,
    'US',
  ],
  [/^America\/Argentina\//, 'AR'],
  [/^Australia\//, 'AU'],
];
const DE_LA_CIUDAD = new Map(
  Object.entries(PAISES).flatMap(([pais, [, , , ciudades]]) =>
    ciudades
      .split(' ')
      .filter(Boolean)
      .map((c) => [c, pais]),
  ),
);

export const zonaDeAqui = () => Intl.DateTimeFormat().resolvedOptions().timeZone || '';

/** 'CO', 'US'… o undefined, si es un lugar que no está en la lista. */
export const paisDe = (zona = zonaDeAqui()) =>
  CON_VARIAS.find(([son]) => son.test(zona))?.[1] ?? DE_LA_CIUDAD.get(zona.split('/').pop());
