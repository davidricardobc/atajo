#!/usr/bin/env bash
# Atajo · instalador para Mac y Linux (también corre en Git Bash de Windows)
#
# Uso (un comando):
#   curl -fsSL https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.sh | bash
#
# Opciones por variables de entorno (todas opcionales):
#   ATAJO_ORIGEN          repo a clonar (por defecto https://github.com/davidricardobc/atajo.git)
#   ATAJO_RAMA            rama (por defecto main)
#   ATAJO_DESTINO         carpeta de instalación (por defecto ~/atajo)
#   ATAJO_SIN_PREGUNTAS=1 usa los valores por defecto sin preguntar
#   ATAJO_ACTUALIZAR=s|n  respuesta a "¿actualizar?" si ya está instalado
#   ATAJO_ZIP             zip del kit a usar cuando no hay git (URL o ruta local; por defecto
#                         el zip de la rama en GitHub)
#   ATAJO_NODE=s|n        bajar Node dentro de la carpeta de Atajo si el computador no lo tiene
#   ATAJO_ICONO=s|n       poner el ícono en el escritorio (también acepta la carpeta donde lo quieres)
#   ATAJO_IDIOMA=es|en    en qué idioma te habla Atajo, este instalador incluido (por defecto es). El inglés necesita
#                         Node; lo pone scripts/idioma.mjs. Al actualizar se conserva el que ya tenías.
#
# In English: curl -fsSL https://raw.githubusercontent.com/davidricardobc/atajo/main/scripts/instalar.sh | ATAJO_IDIOMA=en bash
#
# Qué hace: clona el kit con git (o, sin git, baja el zip), o lo actualiza y crea tus archivos de datos desde
# plantillas/datos/ sin pisar los que ya existen. Tus datos están fuera de git: una actualización
# nunca los toca. No usa sudo. Si falta Claude Code o Node, pregunta antes de instalarlos.
# Atajo · © 2026 David Bajonero · MIT

set -u

atajo_principal() {
  local origen="${ATAJO_ORIGEN:-https://github.com/davidricardobc/atajo.git}"
  local rama="${ATAJO_RAMA:-main}"
  local por_defecto="$HOME/atajo"
  local sin_preguntas="${ATAJO_SIN_PREGUNTAS:-0}"
  local con_icono=0
  local en_ingles=0
  case "${ATAJO_IDIOMA:-}" in en|EN|En) en_ingles=1 ;; esac

  if [ -t 1 ]; then
    verde=$'\033[32m'; amarillo=$'\033[33m'; rojo=$'\033[31m'; cian=$'\033[36m'; normal=$'\033[0m'
  else
    verde=''; amarillo=''; rojo=''; cian=''; normal=''
  fi

  # Cada texto va en los dos idiomas: decir 'español' 'English'. Si solo hay uno, es igual en los dos.
  t() { if [ "$en_ingles" = "1" ] && [ $# -gt 1 ]; then printf '%s' "$2"; else printf '%s' "$1"; fi; }
  decir() { printf '%s\n' "$(t "$@")"; }
  ok() { printf '%s[ok]%s %s\n' "$verde" "$normal" "$(t "$@")"; }
  aviso() { printf '%s[%s]%s %s\n' "$amarillo" "$(t aviso note)" "$normal" "$(t "$@")"; }
  error() { printf '%s%s%s\n' "$rojo" "$(t "$@")" "$normal"; }
  titulo() { printf '%s%s%s\n' "$cian" "$(t "$@")" "$normal"; }
  tiene() { command -v "$1" >/dev/null 2>&1; }

  # ¿La versión $1 (a.b.c) es igual o más nueva que $2 $3 $4?
  al_dia() {
    local a b c
    IFS=. read -r a b c <<EOV
$1
EOV
    [ "$a" -gt "$2" ] && return 0; [ "$a" -lt "$2" ] && return 1
    [ "$b" -gt "$3" ] && return 0; [ "$b" -lt "$3" ] && return 1
    [ "$c" -ge "$4" ]
  }

  # Lee la respuesta desde la terminal (con curl | bash la entrada es el script).
  # $2 es lo que vale un Enter; $3, lo que vale si no hay a quién preguntarle (por defecto, lo mismo).
  preguntar() {
    local texto="$1" defecto="$2" r=""
    if [ "$sin_preguntas" = "1" ] || ! { : </dev/tty; } 2>/dev/null; then
      printf '%s\n' "${3-$defecto}"; return
    fi
    printf '%s ' "$texto" >/dev/tty
    IFS= read -r r </dev/tty || r=""
    if [ -z "$r" ]; then printf '%s\n' "$defecto"; else printf '%s\n' "$r"; fi
  }

  # Node dentro de la carpeta de Atajo, si no hay uno que sirva. Lo hace scripts/node-portatil.sh, que pregunta primero.
  poner_node() {
    local carpeta="$1" si=""
    [ "$hay_node" = "0" ] && [ -f "$carpeta/scripts/node-portatil.sh" ] || return 0
    case "${ATAJO_NODE:-}" in
      s|S|si|sí|Si|Sí|y|Y|yes) si="--si" ;;
      n|N|no|No|NO) si="no" ;;
      *) if [ "$sin_preguntas" = "1" ] || ! { : </dev/tty; } 2>/dev/null; then si="no"; fi ;;
    esac
    # La entrada va cerrada: con curl | bash, se comería el resto de este script
    if [ "$si" != "no" ] && ATAJO_IDIOMA="$(t es en)" sh "$carpeta/scripts/node-portatil.sh" $si </dev/null; then
      hay_node=1; PATH="$carpeta/.atajo/node/bin:$PATH"; export PATH
    else
      # Sin Node, lo automático solo mostraría errores: queda apagado (archivo local, fuera de git)
      if [ ! -f "$carpeta/.claude/settings.local.json" ]; then
        mkdir -p "$carpeta/.claude"
        cp "$carpeta/plantillas/sin-node.json" "$carpeta/.claude/settings.local.json"
      fi
      aviso "Sin Node, Atajo conversa y sigue tus reglas, pero no abre el tablero ni hace documentos." \
        "Without Node, Atajo talks and follows your rules, but it can't open the board or make documents."
    fi
  }

  # El idioma. Con Atajo en inglés, las skills en español quedan guardadas en .atajo/idioma-es.
  # .atajo/en-ingles se pone mientras se actualiza: si se corta, así se sabe que hay que volver al inglés.
  ingles_activo() { [ -d "$1/.atajo/idioma-es" ] || [ -f "$1/.atajo/en-ingles" ]; }
  # Quien ya lo tiene en inglés no tiene que pedirlo otra vez
  if [ -z "${ATAJO_IDIOMA:-}" ] && ingles_activo "${ATAJO_DESTINO:-$por_defecto}"; then en_ingles=1; fi
  poner_idioma() {
    local carpeta="$1" idioma="$2" dijo
    [ -f "$carpeta/scripts/idioma.mjs" ] || return 0
    if [ "$hay_node" != "1" ]; then
      aviso "Para cambiar el idioma se necesita Node. Atajo sigue como estaba." "Switching the language needs Node, so Atajo stays in Spanish for now."
      return 0
    fi
    if ! dijo="$(node "$carpeta/scripts/idioma.mjs" "$idioma" --raiz "$carpeta" 2>&1)"; then aviso "$dijo"; return 0; fi
    rm -f "$carpeta/.atajo/en-ingles"
    if ingles_activo "$carpeta"; then en_ingles=1; else en_ingles=0; fi
    ok "Atajo te habla en español." "Atajo speaks English."
    # Lo que quedó esperando, si hay: un archivo abierto en otro programa, algo que estaba dos veces
    printf '%s\n' "$dijo" | sed 1d | while IFS= read -r dijo; do if [ -n "$dijo" ]; then aviso "$dijo"; fi; done
  }
  # Mientras se actualiza: las skills y el manual vuelven al español para que git no los vea cambiados. Tus carpetas no se mueven.
  kit_en_espanol() { node "$1/scripts/idioma.mjs" es --solo-kit --raiz "$1" >/dev/null 2>&1; }

  # El ícono para volver a abrirlo con doble clic. Queda fuera de la carpeta de Atajo: solo con un sí.
  poner_icono() {
    local carpeta="$1" quiere="${ATAJO_ICONO:-}" linea
    if [ "$hay_node" != "1" ] || [ ! -f "$carpeta/scripts/icono.mjs" ]; then return 0; fi
    if [ -z "$quiere" ]; then quiere="$(preguntar "$(t '¿Pongo el ícono de Atajo en tu escritorio, para abrirlo con doble clic? (S/n)' "Shall I put the Atajo icon on your desktop, to open it with a double-click? (Y/n)")" s n)"; fi
    case "$quiere" in
      n|N|no|No|NO) return 0 ;;
      s|S|si|sí|Si|Sí|y|Y|yes) linea="$(cd "$carpeta" && node scripts/icono.mjs 2>&1)" ;;
      *) linea="$(cd "$carpeta" && node scripts/icono.mjs --en "$quiere" 2>&1)" ;;
    esac
    if [ $? -eq 0 ]; then linea="${linea#Listo: }"; ok "${linea#Done: }"; con_icono=1; else aviso "$linea"; fi
  }

  siguientes() {
    local carpeta="$1" ya_tenia_datos="$2" primero="empecemos"
    if ingles_activo "$carpeta"; then primero="let's start"; fi
    # Al abrir la carpeta se ve lo suyo: sus tres carpetas y el LEEME. El programa queda ahí, escondido
    if [ "$hay_node" = "1" ] && [ -f "$carpeta/scripts/vista.mjs" ]; then node "$carpeta/scripts/vista.mjs" --raiz "$carpeta" >/dev/null 2>&1 || true; fi
    decir ""
    if ! tiene claude; then
      titulo "Falta un paso: Claude Code, el programa con el que trabaja Atajo." "One step left: Claude Code, the program Atajo works with."
      if [ "$con_icono" = "1" ]; then decir "  Abre el ícono Atajo y ahí mismo te lo ofrece otra vez." "  Open the Atajo icon and it offers it again right there."
      else decir "  Pega esto en la terminal y ahí mismo te lo ofrece otra vez:" "  Paste this in the terminal and it offers it again right there:"; decir "  sh \"$carpeta/scripts/iniciar.sh\""; fi
      decir "  Si lo usas dentro de VS Code o de la app de escritorio, abre allí esta carpeta:" "  If you use it inside VS Code or the desktop app, open this folder there:"
      decir "  $carpeta"
    elif [ "$ya_tenia_datos" = "1" ]; then
      titulo "Abre Atajo como siempre: sigues donde ibas." "Open Atajo as usual: you pick up where you were."
      decir "  En la terminal: cd \"$carpeta\" && claude" "  In the terminal: cd \"$carpeta\" && claude"
    else
      if [ "$con_icono" = "1" ]; then
        titulo "Para empezar, doble clic en el ícono Atajo." "To start, double-click the Atajo icon."
      else
        titulo "Para empezar, pega esto en la terminal:" "To start, paste this in the terminal:"
        if [ "$hay_node" = "1" ]; then decir "  sh \"$carpeta/scripts/iniciar.sh\""; else decir "  cd \"$carpeta\" && claude \"$primero\""; fi
      fi
      if [ "$hay_node" = "1" ]; then decir "  Se abre en tu navegador, con 4 preguntas: unos 3 minutos." "  It opens in your browser, with 4 questions: about 3 minutes."
      else decir "  Atajo habla primero: 4 preguntas, unos 3 minutos." "  Atajo talks first: 4 questions, about 3 minutes."; fi
      decir "  La primera vez, Claude Code pregunta en inglés: a todo Enter, menos en \"Trust this folder?\". Ahí, flecha abajo hasta Yes y Enter." \
        "  The first time, Claude Code asks a few things: press Enter on each, except \"Trust this folder?\". There, arrow down to Yes, then Enter."
    fi
    decir ""
    decir "  Los primeros 7 días, paso a paso: https://github.com/davidricardobc/atajo/blob/main/docs/primera-semana.md" "  Your first 7 days, step by step: https://github.com/davidricardobc/atajo/blob/main/docs/first-week.md"
    decir "  ¿Algo falla? Escríbele: ayúdame a arreglar Atajo" "  Something not working? Tell it: help me fix Atajo"
    decir ""
  }

  # En un Mac nuevo, /usr/bin/git es solo un aviso que abre una ventana: cuenta si de verdad responde.
  git_sirve() {
    tiene git || return 1
    if [ "$(uname -s)" = Darwin ] && [ "$(command -v git)" = /usr/bin/git ] && ! xcode-select -p >/dev/null 2>&1; then return 1; fi
    git --version >/dev/null 2>&1
  }

  # Baja Atajo completo a $1, una carpeta nueva al lado de la suya: con git o, si no se puede, el paquete de GitHub ($2 = paquete).
  bajar() {
    local nuevo="$1" tmp url fuente
    rm -rf "$nuevo"; dijo=""
    if [ "$hay_git" = "1" ] && [ "${2:-}" != "paquete" ]; then
      dijo="$(GIT_TERMINAL_PROMPT=0 git clone --quiet --branch "$rama" "$origen" "$nuevo" 2>&1)" && return 0
      rm -rf "$nuevo"
      if [ -n "${ATAJO_ORIGEN:-}" ] && [ -z "${ATAJO_ZIP:-}" ]; then return 1; fi
    fi
    url="${ATAJO_ZIP:-https://github.com/davidricardobc/atajo/archive/refs/heads/$rama.zip}"
    if ! tiene unzip && [ -z "${ATAJO_ZIP:-}" ]; then url="${url%.zip}.tar.gz"; fi
    tmp="$(mktemp -d)" || return 1
    mkdir "$tmp/x"
    if [ -f "$url" ]; then cp "$url" "$tmp/paquete"
    elif tiene curl; then curl -fsSL -o "$tmp/paquete" "$url"
    else wget -q -O "$tmp/paquete" "$url"; fi || { rm -rf "$tmp"; return 1; }
    case "$url" in *.tar.gz) tar -xzf "$tmp/paquete" -C "$tmp/x" ;; *) unzip -q "$tmp/paquete" -d "$tmp/x" ;; esac
    fuente="$(find "$tmp/x" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
    if [ -z "$fuente" ] || [ ! -f "$fuente/kit.json" ] || ! mv "$fuente" "$nuevo"; then rm -rf "$tmp" "$nuevo"; return 1; fi
    rm -rf "$tmp"
  }

  # Una carpeta nueva, con la fecha y la hora, para lo del programa que se va a cambiar. Nunca es una que ya estaba.
  apartado() {
    local base n=2 d
    base="$1/.atajo/de-antes/programa-$(date +%Y-%m-%d-%H%M%S)"; d="$base"
    while [ -e "$d" ]; do d="$base-$n"; n=$((n + 1)); done
    printf '%s' "$d"
  }

  # Deja en $1 lo que se bajó en $2. Si ahí no había nada, solo le cambia el nombre. Si había, copia encima con una marca
  # puesta: si se corta, la próxima vez se termina. Lo que era distinto queda antes en .atajo/de-antes/.
  poner_encima() {
    local carpeta="$1" nuevo="$2" f guardado
    if [ ! -e "$carpeta" ] || rmdir "$carpeta" 2>/dev/null; then mv "$nuevo" "$carpeta"; return; fi
    guardado="$(apartado "$carpeta")"
    { mkdir -p "$carpeta/.atajo" && : > "$carpeta/.atajo/a-medias"; } 2>/dev/null || return 1
    while IFS= read -r f; do
      if [ -f "$carpeta/$f" ] && ! cmp -s "$nuevo/$f" "$carpeta/$f"; then
        { mkdir -p "$(dirname "$guardado/$f")" && cp -p "$carpeta/$f" "$guardado/$f"; } || return 1
      fi
    done < <(cd "$nuevo" && find . -type f ! -path './.git/*' | sed 's#^\./##')
    if [ -d "$nuevo/.git" ]; then rm -rf "$carpeta/.git"; fi
    cp -R "$nuevo"/. "$carpeta"/ || return 1
    rm -rf "$nuevo" "$carpeta/.atajo/a-medias"
    if [ -d "$guardado" ] && [ "$terminando" = "0" ]; then decir "  Si le habías cambiado algo al programa, lo de antes quedó en $guardado" "  If you had changed anything in the program, the earlier files are in $guardado"; fi
  }

  # ¿Quedó a medias? Tiene la marca, o hay piezas de Atajo pero no todas.
  a_medias() {
    local x
    if [ -e "$1/.atajo/a-medias" ]; then return 0; fi
    if [ "$(ls -A "$1" 2>/dev/null)" = ".git" ]; then grep -qis atajo "$1/.git/config"; return; fi
    for x in kit.json CLAUDE.md .claude/settings.json plantillas/datos scripts/instalar.sh scripts/verificar.mjs; do
      if [ ! -e "$1/$x" ]; then es_de_atajo "$1"; return; fi
    done
    return 1
  }
  es_de_atajo() {
    local x
    for x in kit.json .claude-plugin/marketplace.json .agents/skills/arranque .claude/skills/arranque .claude/skills/kickoff guias/ley-1581.md; do
      if [ -e "$1/$x" ]; then return 0; fi
    done
    return 1
  }

  # ¿Ahí está lo de la persona, y no uno recién instalado?
  con_lo_suyo() {
    local x
    [ -f "$1/kit.json" ] || return 1
    for x in mis-cosas/perfil/quien-soy.md my-stuff/profile/about-me.md perfil/quien-soy.md; do
      if [ -f "$1/$x" ] && ! grep -q "plantilla: sin llenar" "$1/$x"; then return 0; fi
    done
    return 1
  }
  # ¿Ya tiene otro Atajo con sus cosas? Lo dice el ícono; si la carpeta se movió, se busca donde la gente guarda sus cosas.
  # En Mac, mirar ahí pide un permiso: solo si había un ícono.
  otro_atajo() {
    local f d hubo=0
    for f in "$HOME"/Desktop/Atajo*.command "$HOME"/.local/share/applications/Atajo*.desktop; do
      [ -f "$f" ] || continue
      hubo=1
      d="$(sed -n -e "s#^exec /bin/sh '\(.*\)/scripts/iniciar.sh'\$#\1#p" -e 's#^Exec=/bin/sh "\(.*\)/scripts/iniciar.sh"$#\1#p' "$f" | head -n 1)"
      if con_lo_suyo "$d"; then printf '%s' "$d"; return; fi
    done
    if [ "$hubo" = "0" ] && [ "$(uname -s)" = Darwin ]; then return; fi
    for d in "$HOME"/*/ "$HOME"/Desktop/*/ "$HOME"/Escritorio/*/ "$HOME"/Documents/*/ "$HOME"/Documentos/*/ "$HOME"/Downloads/*/ "$HOME"/Descargas/*/; do
      if con_lo_suyo "${d%/}"; then printf '%s' "${d%/}"; return; fi
    done
  }

  # Lo que contestó a "¿dónde?", en una ruta completa. Falla si no se entiende.
  ruta_dicha() {
    local r="$1"
    r="${r%"${r##*[![:space:]]}"}"; r="${r#"${r%%[![:space:]]*}"}"
    case "$r" in \"*\" | \'*\') r="${r#?}"; r="${r%?}" ;; esac
    case "$r" in
      "" | s | S | si | Si | sí | Sí | y | Y | yes | ok | OK) printf '%s' "$por_defecto" ;;
      "~" | "~/" | "$HOME" | "$HOME/") printf '%s' "$por_defecto" ;;
      "~/"*) printf '%s' "$HOME/${r#\~/}" ;;
      /?*) printf '%s' "${r%/}" ;;
      *) return 1 ;;
    esac
  }

  # Antes de la 1.0 tus datos estaban sueltos en la raíz. Ahora van juntos en mis-cosas/: se mueven, no se borra nada.
  # Lo que quede a medias (un archivo abierto, algo que ya estaba allá) lo termina scripts/mudanza.mjs al abrir Atajo.
  juntar_datos() {
    local carpeta="$1" x
    if [ -e "$carpeta/mis-cosas" ] || [ -e "$carpeta/my-stuff" ]; then return 0; fi
    if [ ! -e "$carpeta/perfil" ] && [ ! -e "$carpeta/bitacora" ]; then return 0; fi
    mkdir "$carpeta/mis-cosas" || return 0
    for x in perfil bitacora decisiones entrevistas revisiones clientes conocimiento proyectos archivo conexiones.md; do
      if [ -e "$carpeta/$x" ]; then mv "$carpeta/$x" "$carpeta/mis-cosas/$x"; fi
    done
    if [ -e "$carpeta/kit.local.json" ]; then mv "$carpeta/kit.local.json" "$carpeta/mis-cosas/ajustes.json"; fi
    ok "Tus cosas quedaron juntas en la carpeta mis-cosas (antes estaban sueltas). No se borró nada." "Your things are now together in one folder (they used to be loose). Nothing was deleted."
  }

  # Copia plantillas/datos/* a la raíz del kit sin pisar nada. Imprime cuántos archivos creó.
  crear_datos() {
    local carpeta="$1" origen_datos="$1/plantillas/datos" creados=0 archivo relativa destino
    # Aquí va lo de sus clientes: si el computador lo usan varias personas, las otras cuentas no entran
    chmod go-rwx "$carpeta" 2>/dev/null
    [ -d "$origen_datos" ] || { printf '0\n'; return; }
    # Con las carpetas en inglés, los datos que falten los crea Node al abrir.
    if [ -e "$carpeta/my-stuff" ]; then printf '0\n'; return; fi
    for sub in bandeja entregas mis-cosas/bitacora/diario mis-cosas/decisiones mis-cosas/entrevistas mis-cosas/revisiones mis-cosas/clientes mis-cosas/conocimiento mis-cosas/proyectos mis-cosas/archivo; do
      mkdir -p "$carpeta/$sub"
    done
    while IFS= read -r archivo; do
      relativa="${archivo#"$origen_datos"/}"
      destino="$carpeta/$relativa"
      if [ ! -e "$destino" ]; then
        mkdir -p "$(dirname "$destino")"
        cp "$archivo" "$destino"
        creados=$((creados + 1))
      fi
    done < <(find "$origen_datos/mis-cosas" "$origen_datos/bandeja" "$origen_datos/entregas" -type f)
    printf '%s\n' "$creados"
  }

  decir ""
  titulo "Atajo te lo deja escrito. Tú lo mandas." "Atajo writes it. You send it."
  titulo "----------------------------------------"

  decir "Para usarlo necesitas un plan pago de Claude (Pro o superior)." "You need a paid Claude plan to use it (Pro or higher)."
  decir "Lo demás lo instalo yo, y te pregunto antes. No pido permisos de administrador." "I install the rest, and I ask first. I never ask for administrator rights."
  decir ""

  # 1. Requisitos
  local hay_git=0
  if git_sirve; then
    hay_git=1
    ok "git: $(git --version)"
  else
    if [ ! -f "${ATAJO_ZIP:-}" ] && ! tiene curl && ! tiene wget; then
      error "Me falta curl para bajar Atajo." "I need curl to download Atajo."
      decir "  Instálalo con el gestor de programas de tu sistema y corre otra vez este comando." "  Install it with your system's package manager and run this command again."
      return 1
    fi
    ok "No hace falta git: bajo Atajo directo de GitHub." "No git needed: I'll download Atajo straight from GitHub."
  fi

  # Uno viejo cuenta como que no hay: Atajo pide el 18 o más nuevo
  local hay_node=0 v_node=""
  if tiene node; then v_node="$(node --version 2>/dev/null)"; v_node="${v_node#v}"; fi
  if [ -n "$v_node" ] && al_dia "$v_node" 18 0 0; then hay_node=1; ok "Node: v$v_node"; fi

  # A veces Claude Code está instalado y la consola no sabe dónde
  if ! tiene claude; then PATH="$PATH:$HOME/.local/bin:$HOME/.claude/local"; export PATH; fi
  if ! tiene claude; then
    aviso "No encontré Claude Code, el programa de Anthropic con el que trabaja Atajo." "I couldn't find Claude Code, the Anthropic program Atajo works with."
    decir "  Si ya lo usas dentro de VS Code o de la app de escritorio, escribe n." "  If you already use it inside VS Code or the desktop app, type n."
    case "$(preguntar "$(t '¿Lo instalo? Es el instalador oficial, de claude.ai (S/n)' "Shall I install it? It's the official installer, from claude.ai (Y/n)")" s n)" in
      n|N|no|No|NO) ;;
      *)
        if tiene curl; then curl -fsSL "${ATAJO_CLAUDE_DE:-https://claude.ai/install.sh}" | bash
        else wget -qO- "${ATAJO_CLAUDE_DE:-https://claude.ai/install.sh}" | bash; fi
        if tiene claude; then decir "  La primera vez te pide entrar a tu cuenta de Claude: se abre en el navegador." "  The first time, it asks you to sign in to your Claude account: that opens in the browser."
        else aviso "No se pudo instalar Claude Code. Puede ser la conexión. Sigo con Atajo." "I couldn't install Claude Code. It may be the connection. I'll go on with Atajo."; fi ;;
    esac
  fi
  if tiene claude; then
    # La entrada va cerrada: con curl | bash, claude se comería el resto de este script.
    local v_claude
    v_claude="$(claude --version 2>/dev/null </dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -n 1)"
    if [ -n "$v_claude" ] && ! al_dia "$v_claude" 2 1 139; then
      aviso "Tu Claude Code es el $v_claude y Atajo pide el 2.1.139 o más nuevo. Corre:  claude update" "Your Claude Code is $v_claude and Atajo needs 2.1.139 or newer. Run:  claude update"
      decir "  Con una versión vieja no corre lo automático: ni tu punto de retorno al abrir ni la guardia." "  On an older one the automatic parts don't run: not your starting point when you open it, not the guard."
    else
      ok "Claude Code: ${v_claude:-$(t encontrado found)}"
    fi
  fi

  local idioma_pedido
  idioma_pedido="$(printf '%s' "${ATAJO_IDIOMA:-}" | tr '[:upper:]' '[:lower:]')"
  case "$idioma_pedido" in
    ""|es|en) ;;
    *) aviso "ATAJO_IDIOMA=$idioma_pedido no existe (usa es o en). Sigo con el idioma que ya tienes." "ATAJO_IDIOMA=$idioma_pedido doesn't exist (use es or en). I'll keep the language you have."; idioma_pedido="" ;;
  esac

  # 2. Carpeta destino
  local destino="${ATAJO_DESTINO:-}" resp="${ATAJO_ACTUALIZAR:-}" preguntada=0 hay_alguien=0 veces=0 otro nuevo
  if [ "$sin_preguntas" != "1" ] && { : </dev/tty; } 2>/dev/null; then hay_alguien=1; fi
  if [ -z "$destino" ] && [ "$hay_alguien" = "1" ] && ! con_lo_suyo "$por_defecto"; then
    otro="$(otro_atajo)"
    if [ -n "$otro" ]; then
      case "$(preguntar "$(t "Ya tienes un Atajo con tus cosas en $otro. ¿Actualizo ese? (S/n)" "You already have an Atajo with your things in $otro. Shall I update that one? (Y/n)")" s)" in
        n|N|no|No|NO) ;;
        *) destino="$otro"; resp="s" ;;
      esac
    fi
  fi
  while :; do
    if [ -z "$destino" ]; then
      veces=$((veces + 1)); preguntada=$hay_alguien
      if [ "$veces" -gt 3 ]; then decir "No instalé nada. Corre otra vez este comando y da Enter cuando pregunte la carpeta." "I didn't install anything. Run this command again and press Enter when it asks for the folder."; return 1; fi
      if ! destino="$(ruta_dicha "$(preguntar "$(t "¿Dónde instalo Atajo? (Enter para $por_defecto)" "Where shall I install Atajo? (Enter for $por_defecto)")" "$por_defecto")")"; then
        aviso "Eso no es una carpeta completa. Da Enter, o escríbela así: $por_defecto" "That isn't a full folder path. Press Enter, or write it like this: $por_defecto"
        destino=""; continue
      fi
    fi
    # Una carpeta con otras cosas no se toca: Atajo va adentro, en la suya
    if [ -e "$destino" ] && { [ ! -d "$destino" ] || [ -n "$(ls -A "$destino" 2>/dev/null)" ]; } && ! es_de_atajo "$destino" && ! a_medias "$destino"; then
      if [ "$preguntada" = "1" ] && [ -d "$destino" ] && { [ ! -e "$destino/atajo" ] || es_de_atajo "$destino/atajo"; }; then
        destino="$destino/atajo"
        decir "  Ahí ya hay otras cosas y no las toco: Atajo va en $destino" "  There are other things there and I won't touch them: Atajo goes in $destino"
      else
        error "La carpeta $destino ya existe y tiene otras cosas. No toqué nada." "The folder $destino already exists and has other things in it. I haven't touched anything."
        if [ "$preguntada" = "1" ]; then destino=""; continue; fi
        decir "  Escoge otra carpeta y corre otra vez este comando." "  Choose another folder and run this command again."
        return 1
      fi
    fi
    # Lo nuevo se baja aparte y se pone en su sitio al final
    nuevo="$destino.bajando-atajo"; if [ -d "$destino" ]; then nuevo="$destino/.atajo/bajando"; fi
    if rm -rf "$nuevo" 2>/dev/null && mkdir -p "$nuevo" 2>/dev/null && rmdir "$nuevo"; then break; fi
    error "No me dejan escribir en $destino." "I'm not allowed to write to $destino."
    if [ "$preguntada" = "1" ]; then destino=""; continue; fi
    decir "  Escoge una carpeta tuya, como $por_defecto, y corre otra vez este comando." "  Choose a folder of yours, like $por_defecto, and run this command again."
    return 1
  done

  no_baje() {
    local libres
    rm -rf "$nuevo"
    libres="$(df -Pk "$(dirname "$destino")" 2>/dev/null | awk 'NR == 2 { print $4 }')"
    if [ "${libres:-999999}" -lt 100000 ] 2>/dev/null; then error "El disco está lleno: Atajo necesita unos 100 MB libres." "The disk is full: Atajo needs about 100 MB free."
    else error "No pude bajar Atajo. Revisa tu conexión a internet y corre otra vez este comando." "I couldn't download Atajo. Check your internet connection and run this command again."; fi
    if [ -n "${dijo:-}" ]; then decir "  git dijo: $dijo" "  git said: $dijo"; fi
  }
  no_puse() {
    error "No pude cambiar todos los archivos, así que Atajo quedó a medias. Lo tuyo está completo." "I couldn't change every file, so Atajo is half updated. Your things are complete."
    decir "  Revisa que el disco tenga espacio, cierra Atajo y corre otra vez este comando: termina lo que falta." "  Check that the disk has room, close Atajo and run this command again: it finishes what's left."
  }

  # Con git: solo si no hay trabajo propio guardado en git. Lo que haya cambiado sin guardar en el programa se aparta.
  actualizar_con_git() {
    local carpeta="$1" suya f guardado salida
    g() { LC_ALL=C git -C "$carpeta" -c core.quotePath=false "$@"; }
    if [ "$terminando" = "1" ]; then rm -f "$carpeta/.git/index.lock"; g merge --abort >/dev/null 2>&1; fi
    if ! dijo="$(GIT_TERMINAL_PROMPT=0 g fetch --quiet origin "$rama" 2>&1)"; then no_baje; return 1; fi
    suya="$(g symbolic-ref -q --short HEAD)"
    if { [ -n "$suya" ] && [ "$suya" != "$rama" ]; } || [ "$(g rev-list --count FETCH_HEAD..HEAD)" != "0" ]; then
      aviso "Este Atajo tiene cambios tuyos guardados con git. No toqué nada." "This Atajo has changes of yours saved with git. I haven't touched anything."
      decir "  Para traer lo nuevo, únelo tú: git pull origin $rama" "  To bring in the new version, merge it yourself: git pull origin $rama"
      return 1
    fi
    guardado="$(apartado "$carpeta")"
    while IFS= read -r f; do
      if [ -f "$carpeta/$f" ]; then { mkdir -p "$(dirname "$guardado/$f")" && cp -p "$carpeta/$f" "$guardado/$f"; } || { no_puse; return 1; }; fi
    done < <(g diff --name-only HEAD)
    mkdir -p "$carpeta/.atajo"; : > "$carpeta/.atajo/a-medias"
    g reset -q >/dev/null 2>&1; g checkout -q -f -- .
    if ! salida="$(g merge --quiet --ff-only FETCH_HEAD 2>&1)"; then
      # Un archivo suyo se llama igual que uno nuevo del programa: el suyo se aparta
      printf '%s\n' "$salida" | sed -n 's/^\t//p' | while IFS= read -r f; do
        if [ -f "$carpeta/$f" ]; then mkdir -p "$(dirname "$guardado/$f")" && mv "$carpeta/$f" "$guardado/$f"; fi
      done
      if ! salida="$(g merge --quiet --ff-only FETCH_HEAD 2>&1)"; then
        g reset -q >/dev/null 2>&1; g checkout -q -f -- .
        no_puse; decir "  git dijo: $salida" "  git said: $salida"
        return 1
      fi
    fi
    rm -f "$carpeta/.atajo/a-medias"
    if [ -d "$guardado" ] && [ "$terminando" = "0" ]; then
      aviso "Le habías cambiado algo al programa. Tu versión quedó en $guardado" "You had changed something in the program. Your version is in $guardado"
      decir "  Para no perderlo, pídele a Atajo: pasa a mis reglas lo que yo había cambiado." "  To keep using it, tell Atajo: move what I had changed into my rules."
    fi
  }

  # En inglés, el kit se ve cambiado: se vuelve al español para actualizar y luego se regresa.
  al_espanol() { if ingles_activo "$1"; then mkdir -p "$1/.atajo"; : > "$1/.atajo/en-ingles"; if [ "$hay_node" = "1" ]; then kit_en_espanol "$1"; fi; fi; }
  al_ingles() { if [ "$hay_node" = "1" ] && ingles_activo "$1"; then node "$1/scripts/idioma.mjs" en --raiz "$1" --solo-kit >/dev/null 2>&1 || true; rm -f "$1/.atajo/en-ingles"; fi; }

  # 3. ¿Ya hay uno, o quedó a medias?
  local terminando=0 ya_tenia_datos=0 nuevos como="" idioma_final
  if es_de_atajo "$destino" || a_medias "$destino"; then
    if [ -z "$idioma_pedido" ] && ingles_activo "$destino"; then en_ingles=1; fi
    # El Node que ya se había bajado aquí
    if [ "$hay_node" = "0" ] && [ -x "$destino/.atajo/node/bin/node" ]; then PATH="$destino/.atajo/node/bin:$PATH"; export PATH; hay_node=1; fi
    if con_lo_suyo "$destino"; then ya_tenia_datos=1; fi
    if a_medias "$destino"; then
      terminando=1; mkdir -p "$destino/.atajo"; : > "$destino/.atajo/a-medias"
      decir "La vez pasada la instalación se cortó. La termino." "Last time the install was cut short. I'll finish it."
    else
      aviso "Atajo ya está instalado en $destino." "Atajo is already installed in $destino."
      if [ -z "$resp" ]; then resp="$(preguntar "$(t "¿Lo actualizo? Lo tuyo no se toca. (S/n)" "Shall I update it? Your things aren't touched. (Y/n)")" s n)"; fi
      case "$resp" in
        s*|S*|y*|Y*) ;;
        *)
          decir "No cambié nada." "I didn't change anything."
          if [ -n "$idioma_pedido" ]; then poner_idioma "$destino" "$idioma_pedido"; fi
          siguientes "$destino" "$ya_tenia_datos"
          return 0 ;;
      esac
    fi
    decir "Bajando la versión nueva. Puede tardar un minuto: no cierres esta ventana." "Downloading the new version. It can take a minute: don't close this window."
    if [ -e "$destino/.git" ] && [ "$hay_git" = "1" ] && git -C "$destino" rev-parse -q --verify HEAD >/dev/null 2>&1; then
      al_espanol "$destino"
      if ! actualizar_con_git "$destino"; then al_ingles "$destino"; return 1; fi
    else
      if [ ! -e "$destino/.git" ]; then como="paquete"; fi
      if ! bajar "$nuevo" "$como"; then no_baje; return 1; fi
      al_espanol "$destino"
      if ! poner_encima "$destino" "$nuevo"; then al_ingles "$destino"; no_puse; return 1; fi
    fi
    juntar_datos "$destino"
    nuevos="$(crear_datos "$destino")"
    idioma_final="$idioma_pedido"
    if [ -z "$idioma_final" ] && ingles_activo "$destino"; then idioma_final="en"; fi
    if [ "$terminando" = "0" ] || [ "$ya_tenia_datos" = "1" ]; then
      poner_node "$destino"
      if [ -n "$idioma_final" ]; then poner_idioma "$destino" "$idioma_final"; fi
      ok "Atajo quedó actualizado. Lo tuyo no se tocó." "Atajo is up to date. Your things weren't touched."
      if [ "$nuevos" != "0" ] && [ "$ya_tenia_datos" = "1" ]; then ok "Archivos nuevos para tus carpetas: $nuevos." "New files for your folders: $nuevos."; fi
      siguientes "$destino" "$ya_tenia_datos"
      return 0
    fi
    idioma_pedido="$idioma_final"
  else
    # 4. Desde cero
    decir "Bajando Atajo en $destino. Puede tardar un minuto: no cierres esta ventana." "Downloading Atajo to $destino. It can take a minute: don't close this window."
    if ! bajar "$nuevo"; then no_baje; return 1; fi
    if ! poner_encima "$destino" "$nuevo"; then no_puse; return 1; fi
  fi

  # 5. Tus datos: se crean desde plantillas/datos (fuera de git)
  crear_datos "$destino" >/dev/null
  poner_node "$destino"
  if [ "$idioma_pedido" = "en" ]; then poner_idioma "$destino" en; fi
  if [ -d "$destino/my-stuff" ]; then ok "Your folders: inbox (what you give it), deliverables (what you get) and my-stuff. They're only yours."
  else ok "Tus carpetas: bandeja (lo que le das), entregas (lo que recibes) y mis-cosas. Son solo tuyas." "Your folders: bandeja (what you give it), entregas (what you get) and mis-cosas. They're only yours."; fi

  decir ""
  ok "Atajo quedó instalado." "Atajo is installed."
  poner_icono "$destino"
  siguientes "$destino" 0
  if tiene claude; then
    case "$(preguntar "$(t '¿Lo abro ya? (S/n)' 'Open it now? (Y/n)')" s n)" in
      n|N|no|No|NO) ;;
      *) /bin/sh "$destino/scripts/iniciar.sh" </dev/tty ;;
    esac
  fi
  return 0
}

# Todo va dentro de una función: si la descarga se corta, no se ejecuta un script a medias.
atajo_principal "$@"
