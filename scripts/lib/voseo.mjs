// De tú a vos, para lo que se ve en pantalla. Cada texto se escribe una sola vez, de tú, y aquí cambia lo que cambia: los verbos,
// «tú» y «ti». Solo se tocan las palabras de esta lista: lo que la persona escribió nunca pasa por aquí.

const PARES = Object.fromEntries(
  `
abres abrís|apúntala apuntala|apúntale apuntale|ayudas ayudás|ayúdame ayudame|cierras cerrás|contéstale contestale|contigo con vos
cuéntame contame|decides decidís|déjala dejala|déjalo dejalo|dilo decilo|dime decime|díselo decíselo|eres sos|escoge elegí|escoges elegís
escribes escribís|escríbele escribile|escríbeme escribime|guárdala guardala|haces hacés|hazme haceme|instala instalá|llamas llamás
llévate llevate|llevas llevás|mandas mandás|mándatelo mandátelo|muéstrame mostrame|necesitas necesitás|pásalo pasalo|pégalo pegalo
pídele pedile|pídelo pedilo|pídeselo pedíselo|prefieres preferís|puedes podés|quedas quedás|quieres querés|quitas quitás|recuérdamelo recordámelo
reenvías reenviás|refresca refrescá|respira respirá|resúmeme resumime|revísalas revisalas|sabes sabés|suéltalo soltalo|súmalo sumalo
ti vos|tienes tenés|tócalo tocalo|tú vos|conoces conocés|dile decile|llegas llegás|ábrela abrila|ábrelo abrilo
`
    .trim()
    .split(/[|\n]/)
    .map((x) => {
      const [de, ...a] = x.trim().split(' ');
      return [de, a.join(' ')];
    }),
);
const PALABRAS = new RegExp(
  `(?<!\\p{L})(?:${Object.keys(PARES)
    .sort((a, b) => b.length - a.length)
    .join('|')})(?!\\p{L})`,
  'giu',
);
/** Las que también se dicen de otro («se abre», «quien escribe», «te toca»): solo cuando son un pedido. */
const PEDIDOS = [
  [/(?<!\p{L})(?:Abre(?!\p{L})|abre(?= Atajo))/gu, 'abrí'],
  [/(?<!\p{L})(?:Escribe(?!\p{L})|escribe(?= (?:y,|\/)))/gu, 'escribí'],
  [/(?<!\p{L})(?:Toca(?!\p{L})|toca(?= (?:el enlace|Code)))/gu, 'tocá'],
  [/(?<!\p{L})Lee(?!\p{L})/gu, 'leé'],
  [/(?<!\p{L})Vuelve(?!\p{L})/gu, 'volvé'],
  [/(?<!\p{L})Anota(?!\p{L})/gu, 'anotá'],
  [/(?<= y )entra(?= con )/gu, 'entrá'],
  [/(?<= lo )copias(?!\p{L})/gu, 'copiás'],
];
const comoVenia = (era, queda) => (/^\p{Lu}/u.test(era) ? queda[0].toUpperCase() + queda.slice(1) : queda);

const hechos = new WeakMap();
/** Un texto, o una lista o un grupo de textos, hablando de vos. */
export function deVos(x) {
  if (typeof x === 'string')
    return PEDIDOS.reduce((t, [de, a]) => t.replace(de, (m) => comoVenia(m, a)), x).replace(PALABRAS, (m) =>
      comoVenia(m, PARES[m.toLowerCase()]),
    );
  if (!x || typeof x !== 'object') return x;
  if (!hechos.has(x))
    hechos.set(
      x,
      Array.isArray(x)
        ? x.map(deVos)
        : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'habla' ? 'vos' : deVos(v)])),
    );
  return hechos.get(x);
}
