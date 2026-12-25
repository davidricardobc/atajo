#!/bin/sh
# Baja Node dentro de la carpeta de Atajo cuando el computador no lo tiene. Lo usan el instalador y scripts/iniciar.sh.
#
#   sh scripts/node-portatil.sh [--si] [--sin-ruta]
#     --si         no pregunta: la persona ya dijo que sí
#     --sin-ruta   no lo enlaza en ~/.local/bin: sirve solo al abrir con el ícono
#
# Viene de https://nodejs.org y no usa sudo. Antes de usarlo se compara con la huella que trae Atajo en
# scripts/node-portatil.txt: si no es igual, se borra. Con ATAJO_NODE_DE lo toma de una carpeta, sin internet.
# Sale con 0 si hay un Node que sirve y con 1 si no.
raiz="$(cd "$(dirname "$0")/.." && pwd)" || exit 1
suyo="$raiz/.atajo/node"; bajando="$raiz/.atajo/node-bajando"; ajustes="$raiz/.claude/settings.local.json"
si=0; ruta=1; [ "${ATAJO_SIN_RUTA:-}" = 1 ] && ruta=0
for x in "$@"; do case "$x" in --si) si=1 ;; --sin-ruta) ruta=0 ;; esac; done
ingles=0; if [ "${ATAJO_IDIOMA:-}" = en ] || [ -f "$raiz/.claude/skills/kickoff/SKILL.md" ]; then ingles=1; fi
decir() { if [ "$ingles" = 1 ]; then printf '  %s\n' "$2"; else printf '  %s\n' "$1"; fi; }
sirve() { v="$("$1" --version 2>/dev/null)" && v="${v#v}" && [ "${v%%.*}" -ge 18 ] 2>/dev/null; }
# Sin Node, lo automático solo mostraría errores
apagar() { if [ ! -f "$ajustes" ] && [ -f "$raiz/plantillas/sin-node.json" ]; then mkdir -p "$raiz/.claude"; cp "$raiz/plantillas/sin-node.json" "$ajustes"; fi; }
fallo() { rm -rf "$bajando"; apagar; decir "$1" "$2"; exit 1; }

# Sin Node, lo automático queda apagado. Con uno, se prende
prender() { "$1" "$raiz/scripts/lib/prender.mjs" >/dev/null 2>&1; }
for x in node "$suyo/bin/node"; do if sirve "$x"; then prender "$x"; decir 'Node ya está listo.' 'Node is ready.'; exit 0; fi; done

case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) cual=darwin-arm64 ;;
  Darwin-x86_64) cual=darwin-x64; [ "$(sysctl -n sysctl.proc_translated 2>/dev/null)" = 1 ] && cual=darwin-arm64 ;;
  Linux-x86_64 | Linux-amd64) cual=linux-x64 ;;
  Linux-aarch64 | Linux-arm64) cual=linux-arm64 ;;
  *) apagar; decir 'Para este computador, Node se instala desde https://nodejs.org' 'For this computer, install Node from https://nodejs.org'; exit 1 ;;
esac
linea="$(grep -E "^[0-9a-f]{64} +node-v[0-9.]+-$cual\.tar\.gz" "$raiz/scripts/node-portatil.txt" | head -n 1 | tr -d '\r')"
huella="${linea%% *}"; archivo="${linea##* }"; carpeta="${archivo%.tar.gz}"
version="${carpeta#node-}"; version="${version%-"$cual"}"
[ -n "$archivo" ] || { decir 'Falta el archivo scripts/node-portatil.txt.' 'The file scripts/node-portatil.txt is missing.'; exit 1; }

if [ "$si" = 0 ]; then
  [ -f "$raiz/.atajo/sin-node.txt" ] && exit 1 # ya dijo que no
  ( : </dev/tty ) 2>/dev/null || exit 1 # no hay nadie. Va en paréntesis: en sh, ese error cierra el programa
  printf '\n'
  decir 'A Atajo le falta una pieza: Node. Es gratis, y con ella abre tu tablero, hace Word y PDF y anota lo que le cuentas.' 'Atajo is missing one piece: Node. It is free, and with it Atajo opens your board, makes Word and PDF files and writes down what you tell it.'
  decir 'Pesa unos 50 MB, viene de nodejs.org y queda dentro de la carpeta de Atajo.' 'It is about 50 MB, comes from nodejs.org and stays inside the Atajo folder.'
  if [ "$ingles" = 1 ]; then printf '  Download it? (Y/n) '; else printf '  ¿La bajo? (S/n) '; fi
  IFS= read -r r </dev/tty || r=n
  case "$r" in
    n | N | no | No | NO)
      mkdir -p "$raiz/.atajo" "$raiz/.claude"
      printf 'Sin Node, porque así lo escogió. Para volver a ofrecerlo, borra este archivo.\n' > "$raiz/.atajo/sin-node.txt"
      apagar
      decir 'Listo, sin Node. Atajo conversa y sigue tus reglas, pero no abre el tablero ni hace documentos.' 'All right, no Node. Atajo talks and follows your rules, but it will not open the board or make documents.'
      decir 'Si cambias de idea, escríbele: instala Node.' 'If you change your mind, tell it: install Node.'
      exit 1 ;;
  esac
fi

rm -rf "$bajando"; mkdir -p "$bajando" || exit 1
decir "Bajando Node $version..." "Downloading Node $version..."
direccion="https://nodejs.org/dist/$version/$archivo"
if [ -n "${ATAJO_NODE_DE:-}" ]; then cp "$ATAJO_NODE_DE/$archivo" "$bajando/$archivo" 2>/dev/null
elif command -v curl >/dev/null 2>&1; then curl --fail --location --progress-bar --output "$bajando/$archivo" "$direccion"
else wget -q -O "$bajando/$archivo" "$direccion"; fi || fallo 'No pude bajar Node. Revisa tu conexión y abre Atajo otra vez, o instálalo desde https://nodejs.org' 'I could not download Node. Check your connection and open Atajo again, or install it from https://nodejs.org'
if command -v shasum >/dev/null 2>&1; then es="$(shasum -a 256 "$bajando/$archivo")"; else es="$(sha256sum "$bajando/$archivo")"; fi
[ "${es%% *}" = "$huella" ] || fallo 'Lo que bajó no es el Node original: no lo usé y lo borré. Intenta otra vez, o instálalo desde https://nodejs.org' 'What came down is not the original Node: I did not use it and I deleted it. Try again, or install it from https://nodejs.org'

# Solo el programa y su licencia: lo demás del paquete no se usa
tar -xzf "$bajando/$archivo" -C "$bajando" "$carpeta/bin/node" "$carpeta/LICENSE" 2>/dev/null
sirve "$bajando/$carpeta/bin/node" || fallo 'Este computador no pudo abrir Node. Instálalo desde https://nodejs.org' 'This computer could not run Node. Install it from https://nodejs.org'
rm -rf "$suyo"; mv "$bajando/$carpeta" "$suyo" && rm -rf "$bajando" "$raiz/.atajo/sin-node.txt"
prender "$suyo/bin/node"
# Donde queda claude, para que también lo encuentren la consola y VS Code
if [ "$ruta" = 1 ] && [ -d "$HOME/.local/bin" ] && ! sirve "$HOME/.local/bin/node" && { [ -L "$HOME/.local/bin/node" ] || [ ! -e "$HOME/.local/bin/node" ]; }; then ln -sf "$suyo/bin/node" "$HOME/.local/bin/node"; fi
decir '[ok] Node quedó listo, dentro de la carpeta de Atajo.' '[ok] Node is ready, inside the Atajo folder.'
exit 0
