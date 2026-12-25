@echo off
rem Abre Atajo con doble clic: entra a su carpeta y llama a Claude Code. Lo usa el icono del escritorio.
title Atajo
cd /d "%~dp0"
if exist "kit.json" goto completo
rem Doble clic desde adentro del zip: Windows solo saco este archivo. Se busca el zip, se abre completo y se instala desde ahi.
echo.
echo   Preparando el instalador de Atajo. Es un momento...
echo   Getting the Atajo installer ready. Just a moment...
call :sacar
if not defined ATAJO_DE (
  echo.
  echo   No encontre el zip de Atajo, y no pude bajarlo de internet.
  echo   1. Busca el zip en Descargas. Clic derecho y Extraer todo.
  echo   2. En la carpeta que aparece, doble clic en Atajo.
  echo.
  echo   I couldn't find the Atajo zip or download it. Right-click the zip, choose
  echo   Extract All, and double-click Atajo in the new folder.
  echo.
  pause
  exit /b 1
)
call :ventana
if not errorlevel 1 exit /b
if not defined ATAJO_ICONO set "ATAJO_ICONO=s"
powershell -NoProfile -ExecutionPolicy Bypass -File "%ATAJO_DE%\scripts\instalar.ps1"
if errorlevel 1 pause
rmdir /s /q "%SACADO%" >nul 2>nul
exit /b
:completo
rem Recien sacado del zip, en Descargas: de ahi se borra sin querer. Se ofrece pasarlo a la carpeta de la persona, una sola vez.
rem Si ya se paso, este abre aquel. Va sin call: con el, un %% en la ruta se pierde.
if exist ".atajo\se-mudo.txt" for /f "usebackq delims=" %%d in (".atajo\se-mudo.txt") do if exist "%%d\Atajo.cmd" "%%d\Atajo.cmd"
if "%ATAJO_SIN_PREGUNTAS%"=="1" goto aqui
if exist ".atajo\aqui-esta-bien.txt" goto aqui
if exist "my-stuff" goto aqui
echo "%CD%\"| findstr /i /l /c:"\\Downloads\\" >nul || goto aqui
if not exist "mis-cosas\perfil\quien-soy.md" goto ofrecer
findstr /c:"plantilla: sin llenar" "mis-cosas\perfil\quien-soy.md" >nul || goto aqui
:ofrecer
call :ventana
if not errorlevel 1 exit /b
echo.
echo   Atajo esta en Descargas, y de ahi es facil borrarlo sin querer.
echo   Lo paso a tu carpeta personal y te dejo el icono en el escritorio?
echo.
echo   Atajo is in Downloads, where it's easy to delete by accident.
echo   Shall I move it to your own folder and put its icon on your desktop?
echo.
setlocal enabledelayedexpansion
set "R="
set /p "R=  (S/n, Y/n) "
set "NO="
if /i "!R!"=="n" set "NO=1"
if /i "!R!"=="no" set "NO=1"
set "INGLES="
if /i "!R!"=="y" set "INGLES=1"
if /i "!R!"=="yes" set "INGLES=1"
if defined NO (endlocal & goto sequeda)
if defined INGLES (endlocal & set "ATAJO_IDIOMA=en") else (endlocal)
set "ATAJO_DE=%CD%"
if not defined ATAJO_ICONO set "ATAJO_ICONO=s"
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\instalar.ps1
if errorlevel 1 pause
exit /b
:sequeda
if not exist ".atajo" mkdir ".atajo"
echo.> ".atajo\aqui-esta-bien.txt"
:aqui
set "PATH=%PATH%;%USERPROFILE%\.local\bin;%APPDATA%\npm"
if exist ".atajo\node\node.exe" set "PATH=%~dp0.atajo\node;%PATH%"
rem Con sus skills en ingles, esta ventana tambien.
set "EN="
if exist ".claude\skills\kickoff\SKILL.md" set "EN=1"
where claude >nul 2>nul
if not errorlevel 1 goto hayclaude
rem Le falta Claude Code: la misma ventana del instalador lo pone, sin mover la carpeta.
if not defined ATAJO_VENTANA set "ATAJO_VENTANA=aqui"
call :ventana
if not errorlevel 1 exit /b
echo.
if defined EN (
  echo   Atajo works with Claude Code, and it isn't on this computer.
) else (
  echo   Atajo trabaja con Claude Code, y no esta en este computador.
)
if "%ATAJO_SIN_PREGUNTAS%"=="1" goto sinclaude
setlocal enabledelayedexpansion
set "R="
if defined EN (set /p "R=  Shall I install it? It's the official installer, from claude.ai (Y/n) ") else (set /p "R=  Lo instalo? Es el instalador oficial, de claude.ai (S/n) ")
set "NO="
if /i "!R!"=="n" set "NO=1"
if /i "!R!"=="no" set "NO=1"
if defined NO (endlocal & goto sinclaude)
endlocal
if not defined ATAJO_CLAUDE_DE set "ATAJO_CLAUDE_DE=https://claude.ai/install.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { irm $env:ATAJO_CLAUDE_DE -ErrorAction Stop | iex } catch { exit 9 }"
if errorlevel 9 if defined EN (echo   It couldn't be downloaded. Check your internet connection.) else (echo   No se pudo bajar. Revisa tu conexion a internet.)
where claude >nul 2>nul
if not errorlevel 1 goto hayclaude
:sinclaude
echo.
if defined EN (
  echo   Without Claude Code, Atajo can't open. Install it from https://claude.com/claude-code
  echo   and double-click Atajo again. If you use it inside VS Code or the desktop app,
  echo   open this folder there.
) else (
  echo   Sin Claude Code, Atajo no puede abrir. Se instala desde https://claude.com/claude-code
  echo   y despues, otra vez doble clic en Atajo. Si lo usas dentro de VS Code o de la app
  echo   de escritorio, abre alli esta carpeta.
)
echo.
pause
exit /b 1
:hayclaude
rem Casi todo lo de Atajo corre con Node. Si falta, se ofrece una vez.
set "NODE="
node -e "process.exit(+(parseInt(process.versions.node)<18))" >nul 2>nul && set "NODE=1"
if not defined NODE if not exist ".atajo\sin-node.txt" powershell -NoProfile -ExecutionPolicy Bypass -File scripts\node-portatil.ps1
if not defined NODE if exist ".atajo\node\node.exe" set "PATH=%~dp0.atajo\node;%PATH%"
if not defined NODE if exist ".atajo\node\node.exe" set "NODE=1"
rem 0. Lo pidio para escribirle desde el celular.
if /i "%~1"=="celular" goto celular
if exist ".atajo\al-celular.txt" goto celular
rem 1. Viene del tablero con algo escrito: se entrega tal cual, sin pasar por esta consola.
if not exist ".atajo\mensaje.txt" goto primero
if not defined NODE goto primero
node scripts\lib\hablar.mjs
if errorlevel 3 goto primero
if errorlevel 1 pause
exit /b
:primero
rem 2. Su tablero. A quien apenas llega, las primeras preguntas se las hace ahi. Si no se puede, o si prefiere la conversacion, sigue abajo.
if not defined NODE goto conversar
node scripts\tablero.mjs --al-abrir
if not errorlevel 1 exit /b
:conversar
rem 3. La conversacion. Si todavia no hay perfil, Atajo habla primero.
set "PRIMERO="
set "QUIEN=mis-cosas\perfil\quien-soy.md"
if exist "my-stuff" set "QUIEN=my-stuff\profile\about-me.md"
if not exist "%QUIEN%" set "PRIMERO=empecemos"
findstr /c:"plantilla: sin llenar" "%QUIEN%" >nul 2>nul && set "PRIMERO=empecemos"
if defined PRIMERO if defined EN set "PRIMERO=let's start"
if defined PRIMERO (
  echo.
  if defined EN (
    echo   Opening Atajo. If Claude Code asks something, press Enter, except on
    echo   "Trust this folder?". There, arrow down to Yes, then Enter.
  ) else (
    echo   Abriendo Atajo. Si Claude Code pregunta en ingles: a todo Enter, menos en
    echo   "Trust this folder?". Ahi, flecha abajo hasta Yes y Enter.
  )
  echo.
  call claude "%PRIMERO%" %*
) else (
  call claude %*
)
if errorlevel 1 pause
exit /b
:celular
del ".atajo\al-celular.txt" >nul 2>nul
set "ATAJO_CELULAR=1"
title Atajo
echo.
if defined EN (
  echo   Atajo on your phone: keep this window open and the computer on.
  echo   If it asks "Enable Remote Control?", type y and press Enter.
  echo   Then, on the phone: Claude app, Code, and choose Atajo.
) else (
  echo   Atajo en el celular: esta ventana queda abierta y el computador prendido.
  echo   Si pregunta "Enable Remote Control?", hay que escribir y, y dar Enter.
  echo   Despues, en el celular: la app Claude, Code, y escoger Atajo.
)
echo.
call claude remote-control --name Atajo
if errorlevel 1 pause
exit /b

rem ---- Partes que se usan desde arriba ----

rem La ventana del instalador. Sale con 0 si se vio, y con 1 si toca seguir en esta consola.
:ventana
if /i "%ATAJO_VENTANA%"=="n" exit /b 1
if "%ATAJO_SIN_PREGUNTAS%"=="1" exit /b 1
set "DESDE=%~dp0"
if defined ATAJO_DE set "DESDE=%ATAJO_DE%\"
if not exist "%DESDE%scripts\instalador.ps1" exit /b 1
powershell -NoProfile -ExecutionPolicy Bypass -File "%DESDE%scripts\instalador.ps1"
exit /b %errorlevel%

rem Deja en ATAJO_DE una copia completa: del zip que esta en Descargas o en el escritorio, el mas nuevo, o de internet.
:sacar
set "ATAJO_DE="
set "SACADO=%TEMP%\atajo-instalador"
if exist "%SACADO%" rmdir /s /q "%SACADO%"
mkdir "%SACADO%" >nul 2>nul
rem El zip va en una variable y no como dato de call, que se come un %% de la ruta.
set "ZIP=%ATAJO_ZIP%"
if defined ATAJO_ZIP goto abrirzip
set "BAJADAS=%USERPROFILE%\Downloads"
for /f "skip=2 tokens=2,*" %%a in ('reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders" /v "{374DE290-123F-4565-9164-39C4925E467B}" 2^>nul') do call set "BAJADAS=%%b"
for %%c in ("%USERPROFILE%\Downloads" "%BAJADAS%" "%USERPROFILE%\Desktop") do for /f "delims=" %%z in ('dir /b /a-d /o-d "%%~c\atajo*.zip" 2^>nul') do if not defined ATAJO_DE (
  set "ZIP=%%~c\%%z"
  call :abrirzip
)
if defined ATAJO_DE exit /b
set "ZIP=%SACADO%\atajo.zip"
"%SystemRoot%\System32\curl.exe" --fail --location --silent --output "%ZIP%" "https://github.com/davidricardobc/atajo/archive/refs/heads/main.zip" || exit /b
:abrirzip
if exist "%SACADO%\x" rmdir /s /q "%SACADO%\x"
mkdir "%SACADO%\x"
"%SystemRoot%\System32\tar.exe" -xf "%ZIP%" -C "%SACADO%\x" >nul 2>nul
for /d %%d in ("%SACADO%\x\*") do if exist "%%d\kit.json" if exist "%%d\scripts\instalador.ps1" set "ATAJO_DE=%%d"
exit /b
