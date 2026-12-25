// Un gh de mentira para las pruebas: contesta por GitHub con lo que haya en gh.json, junto a este archivo,
// y apunta en gh.txt cada orden que le llega. Lo que Atajo no debe pedir nunca (unir, aprobar) lo rechaza.
import fs from 'node:fs';
import path from 'node:path';

const casa = path.dirname(process.env.ATAJO_GH);
const [mundo, bitacora] = [path.join(casa, 'gh.json'), path.join(casa, 'gh.txt')];
const orden = process.argv.slice(2);
const hoy = JSON.parse(fs.readFileSync(mundo, 'utf8'));
const de = (opcion) => orden[orden.indexOf(opcion) + 1];
const contesta = (x) => {
  console.log(typeof x === 'string' ? x : JSON.stringify(x));
  process.exit(0);
};
const falla = (dice, codigo = 1) => {
  console.error(dice);
  process.exit(codigo);
};

fs.appendFileSync(bitacora, `${JSON.stringify(orden)}\n`);
if (hoy.sinSesion) falla('To get started with GitHub CLI, please run:  gh auth login', 4);
if (hoy.noContesta) falla('error connecting to api.github.com');
const [que, accion] = orden;
if (que === 'api') contesta(/\/rules\//.test(accion) ? (hoy.reglas ?? []) : String(Boolean(hoy.protegida)));
if (que !== 'pr') falla(`gh ${que}: aquí no`, 99);
if (accion === 'list')
  contesta(orden.includes('--head') ? hoy.prs.filter((x) => x.rama === de('--head') && x.state === 'OPEN') : hoy.prs);
if (accion === 'create' && hoy.noAbre) falla('pull request create failed');
if (accion === 'create') {
  const url = `https://github.com/${de('--repo')}/pull/${hoy.prs.length + 1}`;
  hoy.prs.push({
    url,
    rama: de('--head'),
    base: de('--base'),
    titulo: de('--title'),
    cuerpo: fs.readFileSync(de('--body-file'), 'utf8'),
    state: 'OPEN',
    reviewDecision: 'REVIEW_REQUIRED',
  });
  fs.writeFileSync(mundo, JSON.stringify(hoy));
  contesta(`Creating pull request for ${de('--head')} into ${de('--base')} in ${de('--repo')}\n\n${url}`);
}
if (accion === 'edit') {
  hoy.prs.find((x) => x.url === orden[2]).cuerpo = fs.readFileSync(de('--body-file'), 'utf8');
  fs.writeFileSync(mundo, JSON.stringify(hoy));
  contesta(orden[2]);
}
falla(`gh pr ${accion}: aquí no`, 99);
