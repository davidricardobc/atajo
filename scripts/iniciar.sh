#!/bin/sh
# Abre Atajo: entra a su carpeta y llama a Claude Code. Lo usa el ícono del escritorio.
cd "$(dirname "$0")/.." || exit 1
PATH="$PATH:$HOME/.local/bin:$HOME/.claude/local:/opt/homebrew/bin:/usr/local/bin"
if [ -x .atajo/node/bin/node ]; then PATH="$PWD/.atajo/node/bin:$PATH"; fi
export PATH
# Los dos idiomas: decir 'español' 'English'. El segundo, si sus skills están en inglés
ingles=0; if [ -f .claude/skills/kickoff/SKILL.md ]; then ingles=1; fi
decir() { if [ "$ingles" = 1 ]; then printf "$2"; else printf "$1"; fi; }
cerrar() { decir '\n  Enter para cerrar ' '\n  Press Enter to close '; read -r _; }
if ! command -v claude >/dev/null 2>&1; then
  # Un ícono no pasa por la configuración de la consola, donde a veces se agrega claude
  if [ -z "$ATAJO_OTRA_VEZ" ]; then ATAJO_OTRA_VEZ=1; export ATAJO_OTRA_VEZ; exec "${SHELL:-/bin/sh}" -lic 'sh "$0"' "$PWD/scripts/iniciar.sh"; fi
  decir '\n  Atajo trabaja con Claude Code, y no está en este computador.\n' "\n  Atajo works with Claude Code, and it isn't on this computer.\n"
  if [ -t 0 ] && [ "${ATAJO_SIN_PREGUNTAS:-}" != 1 ]; then
    decir '  ¿Lo instalo? Es el instalador oficial, de claude.ai (S/n) ' "  Shall I install it? It's the official installer, from claude.ai (Y/n) "
    read -r r || r=n
    case "$r" in
      n | N | no | No | NO) ;;
      *) if command -v curl >/dev/null 2>&1; then curl -fsSL "${ATAJO_CLAUDE_DE:-https://claude.ai/install.sh}" | bash; else wget -qO- "${ATAJO_CLAUDE_DE:-https://claude.ai/install.sh}" | bash; fi ;;
    esac
  fi
  if ! command -v claude >/dev/null 2>&1; then
    decir '\n  Sin Claude Code, Atajo no puede abrir. Se instala desde https://claude.com/claude-code\n  y después se abre Atajo otra vez. Si lo usas dentro de VS Code o de la app\n  de escritorio, abre allí esta carpeta.\n' \
      "\n  Without Claude Code, Atajo can't open. Install it from https://claude.com/claude-code\n  and open Atajo again. If you use it inside VS Code or the desktop app,\n  open this folder there.\n"
    cerrar
    exit 1
  fi
fi
printf '\033]0;Atajo\007'
# Casi todo lo de Atajo corre con Node. Si falta, se ofrece una vez
hay_node() { node -e 'process.exit(+(parseInt(process.versions.node)<18))' >/dev/null 2>&1; }
if ! hay_node && [ ! -f .atajo/sin-node.txt ] && sh scripts/node-portatil.sh; then PATH="$PWD/.atajo/node/bin:$PATH"; export PATH; fi
# 0. Lo pidió para escribirle desde el celular
if [ "$1" = celular ] || [ -f .atajo/al-celular.txt ]; then
  rm -f .atajo/al-celular.txt
  ATAJO_CELULAR=1; export ATAJO_CELULAR
  decir '\n  Atajo en el celular: esta ventana queda abierta y el computador prendido.\n  Si pregunta "Enable Remote Control?", hay que escribir y, y dar Enter.\n  Después, en el celular: la app Claude, Code, y escoger Atajo.\n\n' \
    '\n  Atajo on your phone: keep this window open and the computer on.\n  If it asks "Enable Remote Control?", type y and press Enter.\n  Then, on the phone: Claude app, Code, and choose Atajo.\n\n'
  claude remote-control --name Atajo || cerrar
  exit 0
fi
quien=mis-cosas/perfil/quien-soy.md; if [ -d my-stuff ]; then quien=my-stuff/profile/about-me.md; fi
# 1. Viene del tablero con algo escrito: hablar.mjs lo entrega y, si ella sigue escribiendo allá, sigue en esta ventana
if [ -f .atajo/mensaje.txt ] && hay_node; then
  node scripts/lib/hablar.mjs; r=$?
  if [ $r -ne 3 ]; then
    [ $r -eq 0 ] || cerrar
    exit 0
  fi
fi
# Sin Node, el mensaje se entrega una vez. Vale tres minutos
mensaje=''
if [ -f .atajo/mensaje.txt ]; then
  if [ -n "$(find .atajo/mensaje.txt -mmin -3 2>/dev/null)" ]; then mensaje=$(cat .atajo/mensaje.txt); fi
  rm -f .atajo/mensaje.txt
fi
if [ -n "$mensaje" ]; then
  set -- "$mensaje" "$@"
# 2. Su tablero. A quien apenas llega, las primeras preguntas se las hace ahí. En Mac esta ventana no se cierra sola
elif hay_node && node scripts/tablero.mjs --al-abrir; then
  [ "$(uname)" != Darwin ] || decir '  Se abrió en el navegador. Esta ventana ya se puede cerrar.\n' '  It opened in your browser. You can close this window.\n'
  exit 0
# 3. La conversación, si no se puede o si la prefiere. Si todavía no hay perfil, Atajo habla primero
elif [ ! -f "$quien" ] || grep -q 'plantilla: sin llenar' "$quien"; then
  decir '\n  Abriendo Atajo. Si Claude Code pregunta en inglés: a todo Enter, menos en\n  "Trust this folder?". Ahí, flecha hacia abajo hasta Yes y Enter.\n\n' \
    '\n  Opening Atajo. If Claude Code asks something, press Enter, except on\n  "Trust this folder?". There, arrow down to Yes, then Enter.\n\n'
  set -- "$(decir empecemos "let's start")" "$@"
fi
claude "$@" || cerrar
