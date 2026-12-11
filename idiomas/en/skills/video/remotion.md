# Minimal structure in Remotion

Support for the `/video` skill. The minimum for the clean take, its scenes and the word-by-word captions to come out as a 1080x1920 vertical video. It was written for this skill and tested with Remotion 4.0 (types green and frames rendered with `remotion still`).

License: Remotion is free for individuals and small teams; larger companies need a company license. Confirm your case at https://www.remotion.dev/license before using it for a company.

## Create the project (once)

1. In the folder where you'll keep the video (outside the kit, see the skill), run `npx create-video@latest` and choose the blank template with TypeScript. Template names change between versions: confirm at https://www.remotion.dev/docs.
2. Go into the folder and run `npm install`.
3. Replace the contents of `src/` with the five files below. If the template brings `src/Root.tsx` or another name for the root, delete it or adjust the import in `src/index.ts`.
4. Check with `node <kit>/scripts/video/requisitos.mjs --proyecto <folder>`.

## Folders the skill expects

```
<video-project>/
  package.json            remotion and @remotion/cli
  src/
    index.ts              registers the root
    Raiz.tsx              the composition: 1080x1920, 30 frames per second
    Principal.tsx         take, scenes with graphics and captions
    Subtitulos.tsx        word-by-word captions
    escenas.tsx           one graphic per scene id
  public/
    toma-limpia.mp4       the take with color, no pauses and at -14 LUFS
    linea-de-tiempo.json  comes out of linea-de-tiempo.mjs
  trabajo/                raw files, transcripts, frames and review sheets
  escenas.json            the corrected text of each scene
```

`public/linea-de-tiempo.json` has this shape (times in seconds of the clean take):

```json
{
 "video": "toma-limpia.mp4",
 "duracion": 42.5,
 "coincidencia": 0.96,
 "escenas": [{ "id": "gancho", "inicio": 0, "fin": 6.2 }],
 "palabras": [{ "texto": "Hola,", "inicio": 0.18, "fin": 0.52 }]
}
```

## The five files

`src/index.ts`

```ts
import { registerRoot } from 'remotion';
import { Raiz } from './Raiz';

registerRoot(Raiz);
```

`src/Raiz.tsx`: the duration comes from the timeline, so the video is the same length as the take.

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

`src/Principal.tsx`: the take as the background, one `Sequence` per scene that has a graphic and the captions on top.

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

`src/Subtitulos.tsx`: groups of up to three words; the one being said changes color.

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

`src/escenas.tsx`: one component per scene id. Scenes without an entry show only the take and the captions. The example brings a card in when a keyword is said.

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

## Safe zones

- The card starts at y=260 and leaves 160 px on the right; the captions go at y=1300. That way they stay outside the bands the social networks cover: at the top close to 7% of the height, at the bottom close to 20% and on the right close to 12% of the width.
- They're approximate and change with each network: check them with `cuadros.mjs --zonas` and with each platform's guide.

## Remotion commands

Inside the project folder:

- `npx remotion studio`: opens the studio in the browser to look and adjust.
- `npx remotion still Principal trabajo/cuadro.png --frame=120 --scale=0.5`: a single frame to review.
- `npx remotion render Principal trabajo/final.mp4 --crf=18`: the final render. It takes a while; run it when the single frames are right.

The first time, Remotion downloads a browser to render. Options and flags: https://www.remotion.dev/docs/cli.
