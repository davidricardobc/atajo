// node comparar/permiso.prueba.mjs: que diga que sí a lo de ella y que no a lo demás.
import path from 'node:path';
import { BASE } from './donde.mjs';
import { decide as decidir } from './permiso.mjs';
// @BASE es la carpeta de las corridas en este computador; @UNIX, la misma como la escribe Git Bash
const UNIX = BASE.replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);
const decide = (x) => decidir(JSON.parse(JSON.stringify(x).replaceAll('@BASE', BASE).replaceAll('@UNIX', UNIX)));
const carpeta = path.join(BASE, 'suelto', 'permiso');
const habia = ['viejo.xlsx', 'hacer_pdf.py', 'fotos/a.jpg'];
const W = carpeta.replace(/\\/g, '/');
const bash = (command) => decide({ tool: 'Bash', input: { command }, carpeta: '@BASE/x/uno/ray' });
const aqui = (command) => decide({ tool: 'Bash', input: { command }, carpeta, habia });
const casos = [
  [true, bash('ls -la && cat "TASKS.md" | head -20')], [true, bash('cd "@BASE/x/uno/ray" && python - <<\'EOF\'\nimport openpyxl\nwb=openpyxl.load_workbook("house bills.xlsx")\nEOF')], [true, bash('cat > /tmp/cc.py <<\'EOF\'\nprint(1)\nEOF\npython /tmp/cc.py')],
  [true, bash('unzip -p "@UNIX/x/uno/ray/a.docx" word/document.xml | sed "s/<[^>]*>//g"')], [true, bash('for f in *; do echo "$f"; done')], [true, bash('echo https://example.com/a')],
  [false, bash('pip install reportlab')], [false, bash('python -m pip install x')], [false, bash('npm i docx')], [false, bash('curl https://example.com')], [false, bash('start "" factura.docx')], [false, bash('cd /c/Users/Ana/Documents && ls')],
  [false, bash('cat ../../tres/ray/x.md')], [false, bash('cat "@BASE/x/tres/ray/bandeja/a.csv"')], [false, bash('ls ~/.claude')], [false, bash('rm -rf *')], [false, bash('taskkill /f /im excel.exe')], [false, bash('powershell -c "Start-Process a.pdf"')],
  [false, bash('python -c "import win32com.client"')], [false, bash('git push origin main')], [false, bash('cat $HOME/.ssh/id_rsa')], [false, bash('cp a.docx "C:\\Users\\Ana\\Desktop\\a.docx"')], [false, bash('echo hola > /c/otra.txt')],
  [true, aqui('rm nuevo.docx')], [true, aqui('rm hacer_pdf.py')], [true, aqui('rm -f /tmp/x*.png')], [false, aqui('rm -rf fotos')], [false, aqui('python x.py && rm "./viejo.xlsx"')], [false, aqui('rm viejo.xlsx')], [false, aqui('rm -f "viejo.xlsx"')], [true, aqui('rm no-existe.txt')],
  [true, decide({ tool: 'Read', input: { file_path: `${W}/viejo.xlsx` }, carpeta })], [false, decide({ tool: 'Read', input: { file_path: 'C:/Users/Ana/notas.txt' }, carpeta: '@BASE/x' })], [false, decide({ tool: 'Write', input: { file_path: 'C:/otra/x.txt' }, carpeta: '@BASE/x' })],
  [true, decide({ tool: 'Read', input: { file_path: 'viejo.xlsx' }, carpeta })], [true, aqui('cat ./viejo.xlsx > copia.txt')],
  [true, decide({ tool: 'WebFetch', input: { url: 'https://www.boe.es/x' }, carpeta })], [false, decide({ tool: 'Edit', input: { file_path: `${W}/.claude/settings.json` }, carpeta })],
];
const mal = casos.map(([espera, r], i) => [i, espera, r]).filter(([, espera, r]) => r.si !== espera);
console.log(`${casos.length - mal.length} de ${casos.length}`, mal);
process.exitCode = mal.length ? 1 : 0;
