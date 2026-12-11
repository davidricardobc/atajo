# Estructura mínima en Remotion

Apoyo de la skill `/video`. Lo mínimo para que la toma limpia, sus escenas y los subtítulos palabra por palabra salgan en un video vertical de 1080x1920. Se escribió para esta skill y se probó con Remotion 4.0 (tipos en verde y cuadros renderizados con `remotion still`).

Licencia: Remotion es gratis para personas y equipos pequeños; las empresas más grandes necesitan licencia de empresa. Confirma tu caso en https://www.remotion.dev/license antes de usarlo para una empresa.

## Crear el proyecto (una vez)

1. En la carpeta donde vas a guardar el video (fuera del kit, ver la skill), corre `npx create-video@latest` y escoge la plantilla en blanco con TypeScript. Los nombres de las plantillas cambian con las versiones: confirma en https://www.remotion.dev/docs.
2. Entra a la carpeta y corre `npm install`.
3. Reemplaza el contenido de `src/` por los cinco archivos de abajo. Si la plantilla trae `src/Root.tsx` u otro nombre para la raíz, bórralo o ajusta el import de `src/index.ts`.
4. Revisa con `node <kit>/scripts/video/requisitos.mjs --proyecto <carpeta>`.

## Carpetas que espera la skill

```
<proyecto-de-video>/
  package.json            remotion y @remotion/cli
  src/
    index.ts              registra la raíz
    Raiz.tsx              la composición: 1080x1920, 30 cuadros por segundo
    Principal.tsx         toma, escenas con gráficos y subtítulos
    Subtitulos.tsx        subtítulos palabra por palabra
    escenas.tsx           un gráfico por id de escena
  public/
    toma-limpia.mp4       la toma con color, sin pausas y a -14 LUFS
    linea-de-tiempo.json  sale de linea-de-tiempo.mjs
  trabajo/                crudos, transcripciones, cuadros y hojas de revisión
  escenas.json            el texto corregido de cada escena
```

`public/linea-de-tiempo.json` tiene esta forma (tiempos en segundos de la toma limpia):

```json
{
 "video": "toma-limpia.mp4",
 "duracion": 42.5,
 "coincidencia": 0.96,
 "escenas": [{ "id": "gancho", "inicio": 0, "fin": 6.2 }],
 "palabras": [{ "texto": "Hola,", "inicio": 0.18, "fin": 0.52 }]
}
```

## Los cinco archivos

`src/index.ts`

```ts
import { registerRoot } from 'remotion';
import { Raiz } from './Raiz';

registerRoot(Raiz);
```

`src/Raiz.tsx`: la duración sale de la línea de tiempo, así el video mide lo mismo que la toma.

```tsx
import { Composition, staticFile } from 'remotion';
import { Principal, type LineaDeTiempo } from './Principal';

const FPS = 30;

export const Raiz = () => (
  <Composition
    id="Principal"
    component={Principal}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={FPS * 10}
    defaultProps={{ linea: null as LineaDeTiempo | null }}
    calculateMetadata={async () => {
      const respuesta = await fetch(staticFile('linea-de-tiempo.json'));
      const linea: LineaDeTiempo = await respuesta.json();
      return { durationInFrames: Math.ceil(linea.duracion * FPS), props: { linea } };
    }}
  />
);
```

`src/Principal.tsx`: la toma de fondo, una `Sequence` por escena que tenga gráfico y los subtítulos encima.

```tsx
import { AbsoluteFill, OffthreadVideo, Sequence, staticFile, useVideoConfig } from 'remotion';
import { ESCENAS } from './escenas';
import { Subtitulos } from './Subtitulos';

export type Palabra = { texto: string; inicio: number; fin: number };
export type Escena = { id: string; inicio: number; fin: number };
export type LineaDeTiempo = { video: string; duracion: number; escenas: Escena[]; palabras: Palabra[] };

export const Principal = ({ linea }: { linea: LineaDeTiempo | null }) => {
  const { fps } = useVideoConfig();
  if (!linea) return <AbsoluteFill style={{ background: 'black' }} />;
  return (
    <AbsoluteFill style={{ background: 'black' }}>
      <OffthreadVideo src={staticFile(linea.video)} />
      {linea.escenas.map((escena) => {
        const Grafico = ESCENAS[escena.id];
        if (!Grafico) return null;
        const desde = Math.round(escena.inicio * fps);
        const largo = Math.max(1, Math.round(escena.fin * fps) - desde);
        const suyas = linea.palabras.filter((p) => p.inicio >= escena.inicio && p.inicio < escena.fin);
        return (
          <Sequence key={escena.id} from={desde} durationInFrames={largo} name={escena.id}>
            <Grafico palabras={suyas} inicio={escena.inicio} />
          </Sequence>
        );
      })}
      <Subtitulos palabras={linea.palabras} />
    </AbsoluteFill>
  );
};
```

`src/Subtitulos.tsx`: grupos de hasta tres palabras; la que se está diciendo cambia de color.

```tsx
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Palabra } from './Principal';

const POR_GRUPO = 3;

export const agrupar = (palabras: Palabra[]) => {
  const grupos: Palabra[][] = [];
  let actual: Palabra[] = [];
  for (const p of palabras) {
    actual.push(p);
    if (actual.length >= POR_GRUPO || /[.,;:?!…]$/.test(p.texto)) {
      grupos.push(actual);
      actual = [];
    }
  }
  if (actual.length) grupos.push(actual);
  return grupos;
};

export const Subtitulos = ({ palabras }: { palabras: Palabra[] }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const grupo = agrupar(palabras).find((g) => t >= g[0].inicio && t < g[g.length - 1].fin + 0.15);
  if (!grupo) return null;
  return (
    <AbsoluteFill style={{ top: 1300, alignItems: 'center' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 18, maxWidth: 860, fontFamily: 'sans-serif', fontWeight: 800, fontSize: 72, color: 'white', textShadow: '0 4px 18px rgba(0,0,0,0.75)' }}>
        {grupo.map((p, i) => (
          <span key={i} style={{ color: t >= p.inicio && t < p.fin ? '#FFD54A' : 'white' }}>{p.texto}</span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
```

`src/escenas.tsx`: un componente por id de escena. Las escenas sin entrada muestran solo la toma y los subtítulos. El ejemplo hace entrar una tarjeta cuando se dice una palabra clave.

```tsx
import type { ComponentType } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Palabra } from './Principal';

type Props = { palabras: Palabra[]; inicio: number };

// Cuadro, contado desde el inicio de la escena, en que se dice una palabra clave. Si no se dice, 0.
export const cuadroDe = (palabras: Palabra[], inicio: number, clave: string, fps: number) => {
  const p = palabras.find((x) => x.texto.toLowerCase().startsWith(clave.toLowerCase()));
  return p ? Math.max(0, Math.round((p.inicio - inicio) * fps)) : 0;
};

const Tarjeta = ({ palabras, inicio }: Props) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const entra = spring({ frame: frame - cuadroDe(palabras, inicio, 'resultado', fps), fps, config: { damping: 200 } });
  return (
    <div style={{ position: 'absolute', top: 260, left: 90, right: 160, padding: 40, borderRadius: 32, background: 'rgba(15,15,20,0.85)', color: 'white', fontFamily: 'sans-serif', fontSize: 60, opacity: entra, transform: `translateY(${interpolate(entra, [0, 1], [40, 0])}px)` }}>
      Un dato con evidencia real
    </div>
  );
};

export const ESCENAS: Record<string, ComponentType<Props>> = {
  resultado: Tarjeta,
};
```

## Zonas seguras

- La tarjeta arranca en y=260 y deja 160 px a la derecha; los subtítulos van en y=1300. Así quedan fuera de las franjas que tapan las redes: arriba cerca del 7 % del alto, abajo cerca del 20 % y a la derecha cerca del 12 % del ancho.
- Son aproximadas y cambian con cada red: revísalas con `cuadros.mjs --zonas` y con la guía de cada plataforma.

## Comandos de Remotion

Dentro de la carpeta del proyecto:

- `npx remotion studio`: abre el estudio en el navegador para mirar y ajustar.
- `npx remotion still Principal trabajo/cuadro.png --frame=120 --scale=0.5`: un cuadro suelto para revisar.
- `npx remotion render Principal trabajo/final.mp4 --crf=18`: el render final. Tarda; córrelo cuando los cuadros sueltos estén bien.

La primera vez, Remotion descarga un navegador para renderizar. Opciones y banderas: https://www.remotion.dev/docs/cli.
