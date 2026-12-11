---
name: video
description: Use this skill when the person wants to turn a phone take (their face and voice) into a vertical video edited with code, with cuts for pauses and mistakes, color, even voice, word-by-word captions and animated graphics in Remotion. Triggers include "edit this video", "let's edit the take", "make me the vertical video", "add word by word captions", "cut the pauses", "put together the reel from this recording", "make a vertical video from my take". Leaves the video on the computer for review; publishing it goes through /publish. In Spanish, "edita este video", "hazme el video vertical", "ponle subtítulos palabra por palabra", "corta las pausas del video".
---

# Video

Reply in the user's language.

Turns a phone take (one person talking to the camera, a single take) into a 1080x1920 vertical video: cuts with judgment, color, even voice, word-by-word captions and graphics made with code. The video stays on the computer for the person to review. Nothing is published from here.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README). The support scripts are in the kit's `scripts/video/`. In the commands below, `<kit>` is the kit root. They run with Node, with no dependencies, call ffmpeg and ffprobe, and all of them take `--ayuda` (help). Their messages and help text print in Spanish.

## Where the video project lives

- The Remotion project (with its `node_modules`, the take and the renders) goes **outside the kit**, in a folder the person chooses, for example `Videos/<video-name>/`. It weighs hundreds of megabytes and shouldn't be mixed with the kit.
- In the kit there's only a note: `proyectos/<name>/video.md` with the project's path, the original take, the cuts decided and which step it's at. `proyectos/` is outside git.
- If the person prefers everything together, `proyectos/<name>/video/` also works because it's outside git. Don't recommend it if the kit's folder syncs with the cloud.
- Ask for the folder only once and note it in the note.

## Step 0. Requirements

Run `node <kit>/scripts/video/requisitos.mjs` and add `--proyecto <folder>`, `--whisper <executable>` and `--modelo <file>` once they exist. What's missing is installed like this:

- **Node 18 or higher**: https://nodejs.org.
- **ffmpeg and ffprobe** on the PATH (they come together). Windows: `winget install Gyan.FFmpeg`. Mac with Homebrew: `brew install ffmpeg`. Debian or Ubuntu: `sudo apt install ffmpeg`. Other options at https://ffmpeg.org/download.html. Then close and reopen the terminal. If it ends up in another folder, put the full path in the `ATAJO_FFMPEG` and `ATAJO_FFPROBE` variables. ffmpeg is free software (LGPL or GPL, depending on the build).
- **whisper.cpp with a model.** It transcribes on the computer, without sending the audio to any service. Two ways:
  - From the Remotion project: `npm install @remotion/install-whisper-cpp` and a short script that calls `installWhisperCpp({ to: 'whisper', version: '1.5.5' })` and `downloadWhisperModel({ model: 'medium', folder: 'whisper' })`. With version 1.5.5 (the one tested with this skill) the executable ends up in `whisper/main` (`main.exe` on Windows) and the model in `whisper/ggml-medium.bin`. On Mac and Linux it may compile and ask for build tools: confirm in Remotion's documentation.
  - Straight from the official project, https://github.com/ggml-org/whisper.cpp, with its binaries or compiling it. In newer versions the executable is called `whisper-cli`. Confirm the steps in its README.
  - The `medium` model for Spanish (more accurate); `small` if the computer is slow. whisper.cpp and its models have an MIT license.
  - Save the paths in the `WHISPER_CPP` and `WHISPER_MODELO` variables, or pass them with `--whisper` and `--modelo`.
- **Remotion project.** The first time, `npx create-video@latest` with the blank template and TypeScript, and the structure from [remotion.md](remotion.md). Remotion is free for individuals and small teams; larger companies need a company license: the person should confirm it at https://www.remotion.dev/license.

## Steps

1. **Locate and check the take.** If the path isn't clear, look for the most recent `.mp4` and `.mov` files before asking. Copy the take into the project's `trabajo/`: the original isn't touched. `node <kit>/scripts/video/revisar-toma.mjs trabajo/toma.mp4` reports duration, real orientation, rotation, codec, HDR and audio. Phones that record 4K HEVC with rotation store the image lying down and rotate it on playback: the script says how it really looks and warns about what needs resolving.

2. **Transcribe before editing.** `node <kit>/scripts/video/transcribir.mjs trabajo/toma.mp4 --salida trabajo/palabras-toma.json --vocabulario "names and terms that are said"`. Read the full transcript before deciding a single cut.

3. **Decide the cuts with judgment.** Propose the list to the person, each cut with its start and end second and the why:
   - Mistakes, repeated sentences, false starts and long filler words: out.
   - Claims the product or the service doesn't meet: out, and the person is told. If they say something "fixes it" and it really only detects it, that stretch doesn't stay.
   - Figures or names that can't be confirmed: they're flagged and asked about.
   - To cut exactly, look at the audio energy: `node <kit>/scripts/video/energia.mjs trabajo/toma.mp4 <second>` (40 ms windows). The transcript's timings run ahead after a pause, so the cut goes where the voice really drops, not where the transcript says.

4. **Color before cutting.** The grade is chosen by looking at the whole take, because light and skin change from one moment to the next. Write 3 or 4 grades in `trabajo/grados.txt`, one line per grade with `name | ffmpeg filter` (for example `warm | eq=contrast=1.06:saturation=0.92,colortemperature=temperature=5600`). Compare them side by side at two or three moments: `node <kit>/scripts/video/cuadros.mjs trabajo/toma.mp4 --tiempos 5,30,55 --grados trabajo/grados.txt --salida trabajo/color`. Open `trabajo/color/comparacion.png` and let the person choose. Natural skin before effect.
   - Stabilizing is optional and needs an ffmpeg with vidstab. It's done on the whole take, before cutting. It hasn't been tested in this kit.

5. **Corrected text per scene.** `escenas.json` in the project, in order: `[{ "id": "gancho", "texto": "..." }]`. It's what was really said, well written (proper names, technical terms, accents), without the cut stretches. If a name can't be confirmed, it doesn't go in the captions. One scene per idea; its `id` is the one `src/escenas.tsx` uses.

6. **Clean take.** First the proposal: `node <kit>/scripts/video/pausas.mjs trabajo/toma.mp4 --cortes a-b,c-d`. It leaves each pause at 0.24 s and removes the cuts from step 3. If it looks right, repeat with `--aplicar trabajo/toma-cortada.mp4 --grado "<chosen filter>" --fps 30`. Then the voice: `node <kit>/scripts/video/audio.mjs trabajo/toma-cortada.mp4 public/toma-limpia.mp4 --limpiar` (lowers noise and sets the volume at -14 LUFS; shows the before and the after).

7. **Confirm that no sentence got cut.** Transcribe the clean take again: `node <kit>/scripts/video/transcribir.mjs public/toma-limpia.mp4 --salida trabajo/palabras.json`. Compare it with `escenas.json`. If a word is missing or a sentence ends halfway, adjust the cut and repeat step 6.

8. **Word-by-word timeline.** `node <kit>/scripts/video/linea-de-tiempo.mjs --escenas escenas.json --palabras trabajo/palabras.json --toma public/toma-limpia.mp4 --salida public/linea-de-tiempo.json`. It fits each word to the real silences and reports the match percentage. Below 85%, `escenas.json` doesn't say what was said: fix it before going on.

9. **Scenes and graphics.** In `src/escenas.tsx`, one component per scene (terminal, screenshot, card, figure) that comes in when its keyword is said. What appears on screen comes from real evidence: command outputs, screenshots, reports. Cropping or reformatting for vertical is fine; making up results is not. Music and effects: your own, synthesized or with a clear license, and note where each one came from.

10. **Visual review.** Single frames at the key moments with `npx remotion still Principal trabajo/cuadros/f0120.png --frame=120 --scale=0.5`, and a contact sheet: `node <kit>/scripts/video/cuadros.mjs <video> --cantidad 16 --zonas --salida trabajo/revision`. Look for text that spills out, things covered up, captions on top of graphics and content inside the red bands (the areas the social networks cover, approximate). Fix and repeat until the sheet comes out clean.

11. **Final render and local delivery.** Inside the project, `npx remotion render Principal trabajo/final.mp4 --crf=18`. Check the output with `revisar-toma.mjs` (1080x1920, with audio) and `audio.mjs trabajo/final.mp4 --medir` (close to -14 LUFS). Copy the MP4 to the deliveries folder the person chose and open it with `node scripts/abrir.mjs <path>` from the kit root. Tell them in a short list what was cut and why, and what's left to decide.

12. **Leave a trail.** A line in the journal (`node scripts/diario.mjs "text"`) and the status in `proyectos/<name>/video.md`.

## Rules

- What appears on screen comes from real evidence. No made-up figures, screenshots or results.
- This skill doesn't publish or upload the video. Publishing it on social media or sending it to a client goes through `/publish`.
- No secrets, passwords, tokens, orders or client data in the screenshots. If a screenshot has them, it's cropped or covered before using it.
- The original take isn't modified: everything comes out in copies inside `trabajo/` and `public/`.
- Outward-facing texts in the person's voice (description, titles): always as a draft.

## What has been tested

- With automatic tests on a synthetic clip (`scripts/pruebas/video.test.mjs`): `requisitos.mjs`, `revisar-toma.mjs`, `pausas.mjs` (proposal and clean take), `energia.mjs`, `cuadros.mjs` (sheet, grades and zones), `audio.mjs` and `linea-de-tiempo.mjs`.
- By hand, on Windows with whisper.cpp 1.5.5: `transcribir.mjs` on a synthetic voice, the timeline with that transcript and frames rendered with the structure from [remotion.md](remotion.md). The automatic whisper test runs only if `WHISPER_CPP` and `WHISPER_MODELO` exist.
- Not tested in the kit (experimental): stabilization with vidstab, the full final render, the HDR to SDR step and installing whisper on Mac and Linux.

## What it saves and where

- In the video project, outside the kit: `trabajo/` (copies, transcripts, frames, comparisons and the render), `public/` (clean take and timeline) and `escenas.json`.
- In the kit: `proyectos/<name>/video.md` and a line in the journal.

## What needs a yes

- The content cuts from step 3 and the color grade from step 4.
- Using third-party music or effects.
- Publishing, uploading or sending the video: always through `/publish`.

> Atajo · © 2026 David Bajonero · MIT
