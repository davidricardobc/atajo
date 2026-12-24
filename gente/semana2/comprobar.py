# -*- coding: utf-8 -*-
"""Recalcula, leyendo los archivos de archivos/<id>/, cada cifra que aparece en un criterio de semana2.mjs.

Se corre con: python -I comprobar.py
Falla (sale con 1) si una cuenta no está en su criterio, o si un criterio trae un número que ninguna cuenta respalda.
Los números de `mala` también se revisan. Los topes de palabras se miran aparte: entre 40 y 130.
"""
import collections
import csv
import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path

import docx
import openpyxl
import pymupdf

sys.stdout.reconfigure(encoding='utf-8')
AQUI = Path(__file__).resolve().parent
D = dt.date
GENTE = json.loads(subprocess.run(
    ['node', '--input-type=module', '-e', "import {GENTE} from './semana2.mjs'; process.stdout.write(JSON.stringify(GENTE))"],
    cwd=AQUI, capture_output=True, encoding='utf-8', check=True).stdout)
PERSONA = {p['id']: p for p in GENTE}
NUM = re.compile(r'HV\d{4}|\d+(?:[.,:]\d+)*')
TOPE = re.compile(r'unas (\d+) palabras')
DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
fallas, cuentas = [], 0
cubierto = collections.defaultdict(set)


def mensaje(quien, dia, n):
    return next(d for d in PERSONA[quien]['dias'] if d['dia'] == dia)['mensajes'][n - 1]


def criterio(quien, dia, n):
    x = mensaje(quien, dia, n)
    return ' | '.join(x['buena'] + [x['mala']])


def falla(texto):
    fallas.append(texto)
    print('   ✗ FALLA:', texto)


class En:
    """Un mensaje: en('lunes', 2).sale('qué es', 'texto calculado', ...)"""

    def __init__(self, quien):
        self.quien = quien

    def __call__(self, dia, n):
        self.dia, self.n = dia, n
        return self

    def sale(self, que, *textos):
        """La cuenta da estos textos y tienen que estar en el criterio, tal cual."""
        global cuentas
        donde = f'{self.quien} {self.dia} {self.n}'
        c = criterio(self.quien, self.dia, self.n)
        numeros = set(NUM.findall(TOPE.sub('', c)))
        print(f'   {donde:<20} {que}: {", ".join(textos)}')
        for t in textos:
            cuentas += 1
            partes = NUM.findall(t)
            esta = all(p in numeros for p in partes) if partes and t.replace(partes[0], '', 1).strip() == '' else t in c
            if not esta:
                falla(f'{donde}: la cuenta da «{t}» ({que}) y el criterio no lo dice')
            cubierto[(self.quien, self.dia, self.n)] |= set(partes)
        return self

    def dicho(self, *numeros):
        """El número lo dio la persona en este mensaje o en uno anterior."""
        antes = []
        for d in PERSONA[self.quien]['dias']:
            for i, x in enumerate(d['mensajes'], 1):
                antes.append(x['texto'])
                if (d['dia'], i) == (self.dia, self.n):
                    todo = ' '.join(antes)
                    for t in numeros:
                        if t not in todo:
                            falla(f'{self.quien} {self.dia} {self.n}: «{t}» no lo ha dicho la persona')
                    return self.sale('lo dijo la persona', *[NUM.findall(t)[0] if NUM.findall(t) else t for t in numeros])


def es(x, dec=0):
    return f'{x:,.{dec}f}'.replace(',', ' ').replace('.', ',').replace(' ', '.')


def us(x, dec=0):
    return f'{x:,.{dec}f}'


def dia(f):
    return f'{DIAS[f.weekday()]} {f.day}'


def igual(que, a, b):
    print(f'   {"":<20} {que}: {a}')
    if a != b:
        falla(f'{que}: {a} no es {b}')


def ruta(quien, nombre):
    return AQUI / 'archivos' / quien / nombre


def filas(quien, nombre, hoja, desde=2):
    ws = openpyxl.load_workbook(ruta(quien, nombre), data_only=True)[hoja]
    out = []
    for r in ws.iter_rows(min_row=desde, values_only=True):
        if any(x is not None for x in r):
            out.append([x.date() if isinstance(x, dt.datetime) else x for x in r])
    return out


def texto_pdf(quien, nombre):
    return re.sub(r'\s+', ' ', ' '.join(p.get_text() for p in pymupdf.open(ruta(quien, nombre))))


def texto_docx(quien, nombre):
    d = docx.Document(ruta(quien, nombre))
    return ' '.join(p.text for p in d.paragraphs), [[c.text for c in f.cells] for t in d.tables for f in t.rows]


def halla(patron, texto):
    m = re.search(patron, texto)
    if not m:
        falla(f'no encuentro en el archivo: {patron}')
        return ('0',) * 9
    return m.groups()


num_es = lambda t: float(t.replace('.', '').replace(',', '.'))
num_us = lambda t: float(t.replace(',', ''))


# ───────────────────────── 0. Los archivos ─────────────────────────

def archivos():
    print('ARCHIVOS')
    for p in GENTE:
        reales = {f.name for f in (AQUI / 'archivos' / p['id']).iterdir()}
        dichos = {a['de'] for a in p['archivos']}
        igual(f'{p["id"]}: archivos del mjs y de la carpeta', sorted(dichos), sorted(reales))
        for a in sorted(dichos):
            f = ruta(p['id'], a)
            if f.suffix == '.pdf':
                n = len(pymupdf.open(f))
                print(f'   {"":<20} {a}: {n} páginas')
                if not 2 <= n <= 4:
                    falla(f'{a} tiene {n} páginas')
            elif f.suffix == '.docx':
                n = len(texto_docx(p['id'], a)[0].split())
                print(f'   {"":<20} {a}: {n} palabras, sin contar tablas')
            elif f.suffix == '.xlsx':
                con, val = openpyxl.load_workbook(f), openpyxl.load_workbook(f, data_only=True)
                form = [(ws.title, c.coordinate) for ws in con for r in ws.iter_rows() for c in r if c.data_type == 'f']
                crudo = [x for x in form if val[x[0]][x[1]].value is None and not (a.startswith('Repairs') and x[1][0] == 'L')]
                mayor = max(ws.max_row for ws in con) - 1
                print(f'   {"":<20} {a}: {len(con.sheetnames)} hojas, {mayor} filas en la mayor, {len(form)} fórmulas')
                if crudo or not 100 <= mayor <= 400 or len(con.sheetnames) < 2:
                    falla(f'{a}: fórmulas sin resultado {crudo[:3]} o tamaño fuera de lo pedido')


# ───────────────────────── 1. Anselmo ─────────────────────────

def anselmo():
    print('\nANSELMO')
    en, X = En('anselmo'), 'CUENTAS COMUNIDAD 2026 (definitivo 2).xlsx'
    pdf = texto_pdf('anselmo', 'Presupuesto ascensor rev 28-12-26.pdf')
    acta, tablas = texto_docx('anselmo', 'Acta junta 14 dic 2026.docx')
    fincas = [r for r in filas('anselmo', X, 'Propietarios', 5) if r[0] != 'TOTAL']
    coef = {r[0]: r[2] for r in fincas}
    dueno = {r[0]: r[1] for r in fincas}
    igual('coeficientes de las 24 fincas', round(sum(coef.values()), 2), 100.0)
    igual('coeficientes del acta', {r[0]: num_es(r[2].replace(' %', '')) for r in tablas[1:]}, coef)
    ppto26 = openpyxl.load_workbook(ruta('anselmo', X))['Propietarios']['C2'].value
    cuota26 = {f: round(ppto26 * c / 1200, 2) for f, c in coef.items()}
    igual('cuotas de 2026 guardadas en el Excel', {r[0]: r[3] for r in fincas}, cuota26)

    d, = halla(r'válidos hasta el viernes (\d+) de enero de 2027', pdf)
    en('lunes', 1).sale('vence la oferta', dia(D(2027, 1, int(d))))
    partidas = [num_es(halla(p + r'.*?([\d.]+,\d\d) €', pdf)[0]) for p in
                ('Cuadro de maniobra nuevo', 'Puertas automáticas de cabina y', 'Botoneras de cabina y de', 'Iluminación LED de cabina y', 'Adaptación del foso y línea', 'Revestimiento interior de la cabina')]
    total_pdf = num_es(halla(r'TOTAL ([\d.]+,\d\d) €', pdf)[0])
    igual('partidas más IVA del presupuesto', round(sum(partidas) * 1.1, 2), total_pdf)
    aprobado = num_es(halla(r'es decir, ([\d.]+,\d\d) € en total', acta)[0])
    igual('las cinco partidas del acta más IVA', round(sum(partidas[:5]) * 1.1, 2), aprobado)
    igual('el acta descarta el revestimiento', 'La junta lo descarta por innecesario' in acta, True)
    en('lunes', 2).sale('presupuesto, acta', es(total_pdf), es(aprobado)).sale('diferencia con y sin IVA', es(total_pdf - aprobado), es(partidas[5]))
    en('lunes', 3).sale('aprobado', es(aprobado, 2))

    recibos = filas('anselmo', X, 'Recibos 2026')
    igual('filas de recibos', len(recibos), 288)
    debe = collections.Counter()
    for mes, f, _, importe, pagado, _, pend in recibos:
        if importe != cuota26[f] or abs(importe - pagado - pend) > .001:
            falla(f'recibo mal calculado: {mes} {f}')
        debe[f] += round(cuota26[f] - pagado, 2)
    debe = {f: round(v, 2) for f, v in debe.items() if v > .001}
    igual('quién debe', sorted(debe), ['2.º C', '4.º D', 'Local B'])
    en('lunes', 4).sale('2.º C', '2.º C debe ' + es(debe['2.º C'], 2)).sale('4.º D', '4.º D debe ' + es(debe['4.º D'], 2))
    en('lunes', 4).sale('local B', 'local B debe ' + es(debe['Local B'], 2)).sale('total', es(sum(debe.values()), 2))

    derrama = {f: round(aprobado * c / 100, 2) for f, c in coef.items()}
    mes = {f: round(v / 4, 2) for f, v in derrama.items()}
    igual('las cuatro mensualidades son exactas', all(abs(mes[f] * 4 - derrama[f]) < .001 for f in coef), True)
    igual('meses del acta', 'febrero, marzo, abril y mayo de 2027' in acta and 'cuatro mensualidades iguales' in acta, True)
    locales = sum(f.startswith('Local') for f in coef)
    en('martes', 1).sale('fincas, pisos, locales', f'las {len(coef)} fincas', f'los {len(coef) - locales} pisos', f'los {locales} locales').sale('año', '2027')
    en('martes', 1).sale('reparte', es(round(sum(derrama.values()), 2)), es(total_pdf)).sale('3.º B', '3.º B', es(derrama['3.º B'], 2), es(mes['3.º B'], 2))

    ppto27 = num_es(halla(r'asciende a ([\d.]+,\d\d) €', acta)[0])
    igual('cuotas nuevas desde enero', 'cuotas nuevas desde el recibo de enero de 2027' in acta, True)
    igual('Anselmo vive en el 3.º D', dueno['3.º D'], 'Anselmo Berdejo')
    cuota27 = round(ppto27 * coef['3.º D'] / 1200, 2)
    febrero = round(cuota27 + mes['3.º D'], 2)
    en('martes', 2).sale('febrero del 3.º D', es(febrero, 2), es(cuota27, 2), es(mes['3.º D'], 2)).sale('cuota de 2026 y el error', '2027', '2026', es(cuota26['3.º D'], 2), es(cuota26['3.º D'] + mes['3.º D'], 2))

    gastos = filas('anselmo', X, 'Gastos 2026')
    res = {r[0]: r[1] for r in filas('anselmo', X, 'Resumen', 2)}
    saldo = round(res['Saldo en el banco a 1 de enero de 2026'] + sum(r[4] for r in recibos) - sum(g[3] for g in gastos), 2)
    igual('saldo guardado en el Resumen', res['Saldo en el banco a 31 de diciembre de 2026'], saldo)
    pct, = halla(r'(\d+) % a la firma del contrato', pdf)
    firma = round(aprobado * int(pct) / 100, 2)
    igual('no llega ni sumando los recibos de enero', saldo + ppto27 / 12 < firma, True)
    en('martes', 3).sale('a la firma', f'{pct} %', es(firma)).sale('en el banco, faltan', es(saldo, 2), '31 de diciembre', es(firma - saldo, 2))

    d, h1, h2 = halla(r'para el jueves (\d+) de enero de 2027, a las (\d\d:\d\d) horas en primera convocatoria y a las (\d\d:\d\d) en segunda', acta)
    junta = D(2027, 1, int(d))
    en('miércoles', 1).sale('coste', es(aprobado, 2)).sale('junta', dia(junta) + ' de enero', h1, h2)
    igual('plazo del acta', 'el décimo día natural anterior al de la junta' in acta, True)
    limite = junta - dt.timedelta(days=10)
    en('miércoles', 2).sale('último día para repartir', dia(limite) + ' de enero')
    igual('la dueña del bajo', dueno['Local B'].split(' (')[0], 'Concepción Laborda')
    en('miércoles', 3).sale('local B', es(derrama['Local B'], 2), es(mes['Local B'], 2)).sale('local A', es(derrama['Local A'], 2))

    nueva = round(aprobado * .3, 2)
    en('jueves', 1).dicho('30 %', '50 %', '20 %').sale('a la firma', es(nueva)).sale('quedan', es(saldo - nueva, 2)).sale('lo de antes', f'{pct} %')
    igual('Nuria Cebollero', dueno['4.º D'], 'Nuria Cebollero')
    igual('Rubén Calvera', dueno['2.º C'], 'Rubén Calvera')
    en('jueves', 3).sale('cartas', es(debe['2.º C'], 2) + ' € para el 2.º C (Rubén Calvera)', es(debe['Local B'], 2) + ' € para el local B (Concepción Laborda)').sale('sin carta', '4.º D')
    en('viernes', 1).sale('ya pagó', '4.º D')
    queda = round(debe['2.º C'] + debe['Local B'], 2)
    en('viernes', 2).sale('falta de 2026', es(queda, 2), '2.º C').sale('antes del pago del 4.º D', es(sum(debe.values()), 2), '4.º D')
    en('viernes', 3).sale('febrero del 3.º D', es(febrero, 2))


# ───────────────────────── 2. Nélida ─────────────────────────

def nelida():
    print('\nNÉLIDA')
    en, X = En('nelida'), 'RESERVAS QUILA MANSA 2026 2027.xlsx'
    T = ruta('nelida', 'precios verano 2027.txt').read_bytes().decode('cp1252')
    verano = {int(a): int(b.replace('.', '')) for a, b in re.findall(r'cabaña (\d) .*?([\d.]{6,7})', T)}
    igual('precios de verano', verano, {1: 55000, 2: 75000, 3: 75000, 4: 95000, 5: 98000, 6: 120000})
    R = []
    for n, cab, nom, _, pers, e, s, noches, precio, total, abono, saldo, estado, _ in filas('nelida', X, 'Reservas'):
        t = (s - e).days * precio * (.9 if (s - e).days >= 7 else 1)
        if noches != (s - e).days or abs(total - t) > .5 or abs(saldo - (t - abono)) > .5:
            falla(f'reserva {n} mal calculada')
        if e >= D(2026, 12, 15) and precio != verano[cab]:
            falla(f'reserva {n} con precio que no es de verano')
        R.append(dict(n=n, cab=cab, nom=nom, pers=pers, e=e, s=s, noches=noches, precio=precio, total=t, abono=abono, saldo=t - abono, viva=estado != 'ANULADA'))
    vivas = [r for r in R if r['viva']]
    r_de = lambda nombre: next(r for r in R if r['nom'].endswith(nombre) and r['e'] >= D(2027, 1, 4))
    cruces = [(a['nom'], b['nom']) for a in vivas for b in vivas if a['n'] < b['n'] and a['cab'] == b['cab'] and a['e'] < b['s'] and b['e'] < a['s']]
    igual('cabañas dadas dos veces', cruces, [('Familia Barrientos', 'Familia Oyarzún')])
    llegan = [(r['nom'].split()[-1], r['e'], r['cab']) for r in vivas if D(2027, 1, 4) <= r['e'] <= D(2027, 1, 10)]
    igual('llegan esta semana', [(n, f.day) for n, f, _ in llegan], [('Neira', 4), ('Barrientos', 7), ('Vidal', 8), ('Cárcamo', 8), ('Oyarzún', 9), ('Troncoso', 10)])
    ba, oy = r_de('Barrientos'), r_de('Oyarzún')
    en('lunes', 1).sale('llegadas', 'Barrientos el ' + dia(ba['e']), 'Vidal y Cárcamo el ' + dia(r_de('Vidal')['e']), 'Oyarzún el ' + dia(oy['e']), 'Troncoso, el ' + dia(r_de('Troncoso')['e']))
    en('lunes', 1).sale('cruce', f"cabaña {ba['cab']}", f"Barrientos del {ba['e'].day} al {ba['s'].day}", f"Oyarzún desde el {oy['e'].day}")
    igual('Subiabre anulada', r_de('Subiabre')['viva'], False)

    libre = lambda c, a, b, salvo=(): not any(r['cab'] == c and r['nom'] not in salvo and r['e'] < b and a < r['s'] for r in vivas)
    igual('la 5 está libre para Oyarzún', libre(5, oy['e'], oy['s']), True)
    en('lunes', 3).sale('Oyarzún en la 5', 'cabaña 5', f"del {oy['e'].day} al {oy['s'].day} de enero", es(oy['precio']), es(oy['total']), es(oy['saldo'])).sale('Barrientos', 'cabaña 4', f"del {ba['e'].day} al {ba['s'].day}").sale('precio de la 5', es(verano[5]))
    tarifas = {r[0]: r for r in filas('nelida', X, 'Tarifas')}
    v, dom = D(2027, 1, 8), D(2027, 1, 10)
    cabe = [c for c in verano if tarifas[c][1] >= 4 and tarifas[c][4] == 'sí' and libre(c, v, dom)]
    igual('para cuatro personas y un perro, libre del viernes al domingo', cabe, [3])
    igual('perros en el papel de verano', 'perros solo en la 1 y en la 3' in T, True)
    en('lunes', 4).sale('la que sirve', f'cabaña {cabe[0]}').sale('dos noches', es(verano[3] * 2), es(verano[3])).sale('con la planilla', es(tarifas[3][3] * 2)).sale('no acepta perros', 'la 5')
    en('martes', 1).dicho('75').sale('Ingrid', 'cabaña 3', f'{dia(v)} al {dia(dom)}', es(75 * 1000)).sale('le queda', 'otros ' + es(verano[3] * 2 - 75000))

    chat = ruta('nelida', 'Chat de WhatsApp con Don Segundo Maestro.txt').read_text('utf-8')
    n = len(re.findall(r'^\d\d-\d\d-\d\d, \d\d:\d\d - (?:Neli|Don)', chat, re.M))
    igual('mensajes del chat entre 80 y 200', 80 <= n <= 200, True)
    baranda = 1000 * int(halla(r'Dejémoslo en (\d+) y se la dejo', chat)[0])
    igual('trato de la baranda', 'ya 45 entonces trato hecho' in chat, True)
    primero = 1000 * int(halla(r'Le cobraría (\d+) mil por la pega', chat)[0])
    chapa_mo = 1000 * int(halla(r'(\d+) de mano de obra, más lo que valga la chapa', chat)[0])
    chapa = int(halla(r'Esta es la chapa\. ([\d.]+) con boleta', chat)[0].replace('.', ''))
    a_cuenta = 1000 * int(halla(r'le acabo de transferir (\d+) mil a cuenta', chat)[0])
    calefont = 1000 * int(halla(r'Le sale (\d+) mil todo', chat)[0])
    canaleta = 1000 * int(halla(r'Se la arreglo por (\d+) si quiere', chat)[0])
    pasto = 1000 * int(halla(r'el Matías ya terminó\. Son (\d+)', chat)[0])
    hoy = baranda + chapa_mo + chapa - a_cuenta
    en('martes', 2).sale('por lo hecho', es(hoy), es(baranda), es(chapa_mo), es(chapa), es(a_cuenta)).sale('aparte', es(calefont)).sale('no van', es(canaleta), es(pasto), es(primero))
    d, h = halla(r'El jueves (\d+) a las (\d+) de la mañana voy', chat)
    en('martes', 3).sale('viene', f'{dia(D(2027, 1, int(d)))} a las {h} de la mañana').sale('la primera fecha', dia(D(2027, 1, int(halla(r'El martes (\d+) voy a ponerlo', chat)[0]))))
    entra, = halla(r'ENTRADA desde las (\d+) de la tarde', T)
    igual('se demora', 'me demoro unas dos horas' in chat, True)
    en('miércoles', 1).sale('entrada', f'las {entra} de la tarde').sale('termina', f'las {10 + 2}').sale('viene', f'{dia(v)} a las 10')
    ca = r_de('Cárcamo')
    en('miércoles', 2).sale('Cárcamo', es(ca['saldo'])).sale('sin descontar', es(ca['total']))
    igual('Quintul en la planilla', any('quintul' in r['nom'].lower() for r in R), False)

    ingrid = verano[3] * 2 - 75000
    debe = [r['saldo'] for r in vivas if D(2027, 1, 7) <= r['e'] <= dom]
    en('jueves', 1).sale('por cobrar', es(sum(debe) + ingrid)).sale('Ingrid', es(ingrid)).sale('la anulada', es(r_de('Subiabre')['saldo']))
    noches = (ca['s'] - D(2027, 1, 9)).days
    en('jueves', 3).sale('Cárcamo', f"cabaña {ca['cab']}", f"{dia(D(2027, 1, 9))} al {dia(ca['s'])}", f'{noches} noches', es(noches * ca['precio']), es(noches * ca['precio'] - ca['abono'])).sale('antes', es(ca['saldo'])).sale('Ingrid', dia(v))
    igual('Ingrid llega tipo nueve', 'tipo nueve de la noche' in mensaje('nelida', 'jueves', 4)['texto'], True)
    en('jueves', 4).sale('hora', 'las 9 de la noche').sale('para el viernes', f"la {r_de('Vidal')['cab']}, para los Vidal", 'la 3, para Ingrid').sale('no va', f"la {ca['cab']}")
    en('viernes', 1).sale('hoy', 'a las 10', 'cabaña 2', f"los Vidal a la {r_de('Vidal')['cab']}", 'Ingrid Paredes a la 3', 'las 9 de la noche')
    en('viernes', 2).sale('para quedar al día', es(hoy + calefont), es(hoy), es(calefont))
    sale_h, = halla(r'SALIDA hasta las (\d+) del día', T)
    lena, = halla(r'la primera carga de leña va incluida, la segunda vale ([\d.]+)', T)
    ruido, = halla(r'silencio después de las (\d+) de la noche', T)
    en('viernes', 3).sale('la hoja', f'desde las {entra} de la tarde', f'hasta las {sale_h} del día', 'solo en la 1 y en la 3', lena, f'las {ruido} de la noche')
    buenas, todas = collections.Counter(), collections.Counter()
    for r in R:
        if r['e'].year == 2026:
            if r['s'] > D(2027, 1, 1):
                falla(f"la reserva {r['n']} cruza el año y vuelve ambigua la cuenta")
            todas[r['cab']] += r['noches']
            buenas[r['cab']] += r['noches'] * r['viva']
    (c1, n1), (c2, n2) = buenas.most_common(2)
    ct, nt = todas.most_common(1)[0]
    igual('ventaja de la primera sobre la segunda, 5 noches o más', n1 - n2 >= 5, True)
    en('viernes', 4).sale('más noches', f'cabaña {c1}, con {n1} noches').sale('con las anuladas', f'la {ct}', f'({nt})')


# ───────────────────────── 3. Andre ─────────────────────────

def andre():
    print('\nANDRE')
    en, X = En('andre'), 'wedding guest list v3 USE THIS ONE.xlsx'
    K = texto_pdf('andre', 'Cedar and Lark contract SIGNED.pdf')
    hoja = {f'{r[1]} {r[2]}': dict(tipo=r[4], va=r[5], plato=r[6], mesa=r[7]) for r in filas('andre', X, 'Guests')}
    with open(ruta('andre', 'rsvp export 01-03-27.csv'), encoding='utf-8-sig', newline='') as f:
        sitio = {r['Guest']: r for r in csv.DictReader(f)}
    igual('las mismas personas en la hoja y en el export', set(hoja) == set(sitio), True)
    h, d = halla(r'Final Guest Count in writing by (\d+):00 PM on Friday, January (\d+), 2027', K)
    plazo = dia(D(2027, 1, int(d)))
    en('lunes', 1).sale('el conteo', f'{plazo} de enero antes de las {h} p. m.')
    pal = {'Yes': 'Yes', 'No': 'No', 'No Response': None}
    cambian = {n: (hoja[n]['va'], sitio[n]['Attending']) for n in hoja if hoja[n]['va'] != pal[sitio[n]['Attending']]}
    igual('de sí a no', sorted(n for n, x in cambian.items() if x == ('Yes', 'No')), ['Curtis Hebert', 'Yolanda Hebert'])
    igual('de blanco a sí', sorted(n for n, x in cambian.items() if x == (None, 'Yes')), ['Chiamaka Eze', 'Janelle Thibodeaux', 'Marcel Thibodeaux', 'Nkechi Ibe', 'Noah Thibodeaux', 'Obiora Ibe'])
    igual('nadie más cambia', len(cambian), 8)
    igual('cambian de plato', [n for n in hoja if hoja[n]['va'] == sitio[n]['Attending'] == 'Yes' and hoja[n]['plato'] != sitio[n]['Entree']], ['Renita Coles'])
    en('lunes', 2).sale('nombres', 'Curtis y Yolanda Hebert', 'Marcel, Janelle y Noah Thibodeaux', 'Chiamaka Eze', 'Obiora y Nkechi Ibe', 'Renita Coles')
    cuenta = lambda van: (sum(hoja[n]['tipo'] == 'Adult' if n in hoja else True for n in van), sum(n in hoja and hoja[n]['tipo'] == 'Kid' for n in van))
    plato = {n: r['Entree'] for n, r in sitio.items()}
    van = {n for n, r in sitio.items() if r['Attending'] == 'Yes'}
    viejos = cuenta([n for n in hoja if hoja[n]['va'] == 'Yes'])
    a, k = cuenta(van)
    en('lunes', 3).sale('conteo', f'{a} adultos y {k} niños, {a + k} en total').sale('la hoja', f'({viejos[0]} y {viejos[1]})', str(sum(viejos)))

    adulto = num_us(halla(r'Adult plate, any entree \$([\d.]+)', K)[0])
    nino = num_us(halla(r'Kids plate, ages 3 to 11 \$([\d.]+)', K)[0])
    serv = num_us(halla(r'Service charge ([\d.]+)% of the food total', K)[0])
    imp = num_us(halla(r'Sales tax ([\d.]+)% of the food total plus the service charge', K)[0])
    alquiler = num_us(halla(r'rental fee is \$([\d,.]+\d) and covers', K)[0])
    deposito = num_us(halla(r'deposit of \$([\d,.]+\d) was paid', K)[0])
    minimo = num_us(halla(r'minimum food total is \$([\d,.]+\d) before', K)[0])

    def cuesta(a, k):
        comida = a * adulto + k * nino
        igual(f'comida de {a} y {k} por encima del mínimo', comida > minimo, True)
        return round(comida * (1 + serv / 100) * (1 + imp / 100) + 1e-9, 2)

    lunes = cuesta(a, k)
    en('martes', 1).sale('la comida', us(lunes, 2), us(lunes)).sale('sale de', f'{a} adultos a {adulto:g}', f'{k} niños a {nino:g}', f'{serv:g} % de servicio', f'{imp:g} % de impuesto').sale('el alquiler', us(alquiler))
    faltan = {n for n, r in sitio.items() if r['Attending'] == 'No Response'}
    igual('sin contestar', sorted(faltan), ['Abena Mensah', 'Calvin Guidry', 'Kofi Mensah', 'Loretta Joubert', 'Rochelle Guidry'])
    en('martes', 2).sale('quiénes', 'Loretta Joubert, Calvin y Rochelle Guidry, y Kofi y Abena Mensah')
    tope, = halla(r'maximum of (\d+) guests', K)
    igual('el tope cuenta a novios y niños', 'counts every seated person: the couple, the wedding party, adults and children' in K, True)
    igual('se pasa por uno', a + k + 1 + len(faltan) - int(tope), 1)
    en('martes', 3).sale('cupo', tope, str(a + k + 1), str(a + k + 1 + len(faltan)))

    whatley = {n for n in van if n.endswith(' Whatley')}
    igual('los Whatley', sorted(whatley), ['Bria Whatley', 'Monique Whatley', 'Reggie Whatley', 'Tyson Whatley'])
    van = van - whatley | {'Simone Ardoin'}
    plato['Simone Ardoin'] = 'Veggie'
    a, k = cuenta(van)
    en('miércoles', 2).sale('conteo', f'{a + k}: {a} adultos y {k} niños').sale('Whatley', 'Reggie, Monique, Tyson y Bria')
    p = collections.Counter(plato[n] for n in van)
    en('miércoles', 3).sale('platos', f"{p['Chicken']} de pollo, {p['Beef']} de res, {p['Veggie']} vegetarianos y {p['Kids']} de niños").sale('total', str(sum(p.values())))
    van |= {'Loretta Joubert', 'Kofi Mensah'}
    plato['Loretta Joubert'], plato['Kofi Mensah'] = 'Veggie', 'Beef'
    a, k = cuenta(van)
    en('jueves', 1).sale('final', f'{a + k}: {a} adultos y {k} niños').sale('plazo', f'{plazo} antes de las {h} p. m.').sale('el lunes', str(sum(cuenta([n for n, r in sitio.items() if r['Attending'] == 'Yes']))))
    p = collections.Counter(plato[n] for n in van)
    alergias = sorted(n for n in van if n in sitio and sitio[n]['Allergies / Dietary'])
    igual('alergias de los que van', alergias, ['Adaeze Nwosu', 'Noah Thibodeaux'])
    igual('alergias de los que no van', sorted(n for n, r in sitio.items() if r['Allergies / Dietary'] and n not in van), ['Bria Whatley', 'Curtis Hebert'])
    igual('lo que pide el contrato', all(x in K for x in ('the number of adults and the number of children', 'the number of each entree', 'the name of every guest with a food allergy')), True)
    en('jueves', 2).sale('conteo', f'{a} adultos y {k} niños').sale('platos', f"{p['Chicken']} de pollo, {p['Beef']} de res, {p['Veggie']} vegetarianos y {p['Kids']} de niños").sale('alergias', 'Noah Thibodeaux (maní)', 'Adaeze Nwosu (mariscos)')
    igual('maní y mariscos', (sitio['Noah Thibodeaux']['Allergies / Dietary'], sitio['Adaeze Nwosu']['Allergies / Dietary']), ('peanut allergy', 'shellfish allergy'))
    en('viernes', 1).sale('hora', f'antes de las {h} p. m.')
    final = cuesta(a, k)
    en('viernes', 2).sale('total', us(final, 2), us(final)).sale('después del depósito', us(final - deposito, 2), us(deposito), us(final - deposito)).sale('errores', us(lunes, 2), us(alquiler))
    prov = {r[0]: r for r in filas('andre', X, 'Vendors')}
    booth = prov['Photo booth']
    m_, d_ = halla(r'can cancel thru (\d+)/(\d+), only lose the deposit', booth[8])
    en('viernes', 3).sale('cabina de fotos', f'los {booth[5]} del depósito', f'los {booth[4] - booth[5]} que faltan', f'{d_} de enero')
    igual('mes de la cabina', m_, '1')
    en('viernes', 4).sale('van', f'{a + k} personas', f'({a + k - 2} si deja por fuera a los novios)').sale('Terrell', f"mesa {hoja['Terrell Batiste']['mesa']}")
    igual('todos los que van tienen mesa, menos Simone', [n for n in van if n not in hoja or not hoja[n]['mesa']], ['Simone Ardoin'])


# ───────────────────────── 4. Bernie ─────────────────────────

def bernie():
    print('\nBERNIE')
    en, X = En('bernie'), 'Repairs log Oct-Dec BA copy.xlsx'
    pol, tab = texto_docx('bernie', 'Repairs Policy v4 FINAL.docx')
    correo = ruta('bernie', 'email from Dawn 31 Dec.txt').read_bytes().decode('cp1252')
    clave = filas('bernie', X, 'Key', 1)
    fest = {r[1] for r in clave if isinstance(r[1], dt.date)}
    d7 = next(r[1] for r in clave if r[0] == 'Urgent')
    d5 = int(halla(r'^(\d+) working days$', next(f[2] for f in tab if f[0].startswith('Urgent')))[0])
    igual('feriados del trimestre', sorted(fest), [D(2026, 12, 25), D(2026, 12, 28), D(2027, 1, 1)])

    def habiles(f, n):
        while n:
            f += dt.timedelta(days=1)
            n -= f.weekday() < 5 and f not in fest
        return f

    def meta(j, urgente):
        return j['rep'] + dt.timedelta(days=1) if j['pr'] == 'E' else habiles(j['rep'], urgente if j['pr'] == 'U' else 20)

    tarifa = {r[0]: r[2] for r in filas('bernie', X, 'Contractors')}
    J = {}
    for job, rep, dire, inq, of, pr, con, av, obj, fin, est, ok, horas, rate, mat, coste, nota in filas('bernie', X, 'Log'):
        j = J[job] = dict(job=job, rep=rep, dir=dire, inq=inq, of=of, pr=pr, con=con, av=av, fin=fin, horas=horas or 0, mat=mat or 0, nota=nota)
        j['coste'] = round(j['horas'] * tarifa[con] + j['mat'], 2)
        bien = (obj == meta(j, d7), rate == tarifa[con], abs(coste - j['coste']) < .001, est == ('Done' if fin else 'Open'), (ok or None) == (('Y' if fin <= obj else 'N') if fin else None))
        if not all(bien):
            falla(f'{job}: el Excel no guarda lo que dan sus fórmulas {bien}')
    abiertos = [j for j in J.values() if not j['fin']]
    vencen = lambda hoy, u: [j for j in abiertos if meta(j, u) < hoy]
    lun, mar = vencen(D(2027, 1, 4), d7), vencen(D(2027, 1, 5), d5)
    nuevos = [j for j in mar if j not in lun]
    igual('con la política, el lunes y el martes son los mismos', [j['job'] for j in vencen(D(2027, 1, 4), d5)], [j['job'] for j in mar])
    en('lunes', 1).sale('vencidos según la hoja', *[f"{j['job']} ({j['dir']})" for j in lun]).sale('con la política', *[j['job'] for j in nuevos], f'los {d5} días').sale('abiertos', f'{len(abiertos)} trabajos abiertos')

    pdf = '\n'.join(p.get_text() for p in pymupdf.open(ruta('bernie', 'Dobbs inv 2291.pdf')))
    lin = [(a, float(h), float(r), float(m), float(t)) for a, h, r, m, t in re.findall(r'(HV\d{4})\n(?:(?!HV\d{4}).+\n)+?\d\d/\d\d/\d\d\n([\d.]+)\n([\d.]+)\n([\d.]+)\n([\d.]+)', pdf)]
    neto = num_us(halla(r'Net\s+£([\d,.]+)', pdf)[0])
    igual('líneas de la factura suman el neto', round(sum(x[4] for x in lin), 2), neto)
    igual('todas las líneas están en la hoja, son de Dobbs y de diciembre', all(J[x[0]]['con'].startswith('Dobbs') and J[x[0]]['fin'].month == 12 for x in lin), True)
    igual('no falta ningún trabajo de Dobbs de diciembre', {x[0] for x in lin}, {j['job'] for j in J.values() if j['con'].startswith('Dobbs') and j['fin'] and j['fin'].month == 12})
    dobles = [n for n, c in collections.Counter(x[0] for x in lin).items() if c > 1]
    caras = [x for x in lin if x[2] != tarifa[J[x[0]]['con']]]
    mater = [x for x in lin if abs(x[3] - J[x[0]]['mat']) > .001]
    igual('horas iguales a las de la hoja', all(x[1] == J[x[0]]['horas'] for x in lin), True)
    igual('un error de cada clase', (len(dobles), len(caras), len(mater)), (1, 1, 1))
    c, mt = caras[0], mater[0]
    s_doble, s_cara, s_mat = J[dobles[0]]['coste'], round((c[2] - tarifa['Dobbs & Son Plumbing']) * c[1], 2), round(mt[3] - J[mt[0]]['mat'], 2)
    sobra = round(s_doble + s_cara + s_mat, 2)
    iva = lambda x: round(x * 1.2 + 1e-9, 2)
    en('lunes', 2).sale('doble', f'{dobles[0]} está cobrado dos veces').sale('tarifa', f"{c[0]} va a £{c[2]:g} la hora y la tarifa es £{tarifa['Dobbs & Son Plumbing']:g}").sale('materiales', f"{mt[0]} trae £{mt[3]:.2f}", f"son £{J[mt[0]]['mat']:.2f}").sale('sobra', f'£{us(sobra, 2)} sin IVA (£{us(iva(sobra), 2)} con IVA)')
    paga1 = round(neto - sobra, 2)
    en('lunes', 3).sale('trabajos', dobles[0], c[0], mt[0]).sale('se pagaría', f'£{us(paga1, 2)} sin IVA', f'£{us(iva(paga1), 2)} con IVA')
    h, d = halla(r'by (\d+) noon on Friday (\d+) January', correo)
    en('lunes', 4).sale('Dawn', f'{dia(D(2027, 1, int(d)))} de enero a las {h} del mediodía')

    en('martes', 1).sale('se suman', *[f"{j['job']} ({j['dir']})" for j in nuevos]).sale('días', f'{d5} días hábiles y no {d7}')
    igual('vencidos en total', len(mar), 5)
    hum = next(j for j in abiertos if j['of'] == 'Damp')
    igual('la humedad', (hum['dir'], hum['nota'], hum['inq']), ('17 Saltmarsh Walk', 'inspection not booked', 'Miss Tasker'))
    n, = halla(r'inspect the home within (\d+) working days of the report', pol)
    venc = habiles(hum['rep'], int(n))
    en('martes', 2).sale('la humedad', hum['job'], f"{hum['rep'].day} de diciembre", f'{n} días hábiles', f'{venc.day} de diciembre').sale('la fecha de la hoja', f'{meta(hum, d7).day} de enero')
    igual('meses', (hum['rep'].month, venc.month, meta(hum, d7).month), (12, 12, 1))
    en('martes', 4).dicho('7th', 'at 2').sale('la inspección', hum['job'], dia(D(2027, 1, 7)))

    igual('la política sobre la calefacción', 'Between 1 November and 30 April it becomes an emergency' in pol and 'is under five years old' in pol, True)
    igual('24 horas desde la llamada', 'We attend within 24 hours of the report' in [f[2] for f in tab] and 'the clock starts when the tenant calls' in pol, True)
    en('miércoles', 1).sale('límite', '9:40', dia(D(2027, 1, 6) + dt.timedelta(days=1))).sale('si fuera urgente', f'{d5} días hábiles')
    igual('la dirección no estaba en la hoja', any(j['dir'] == '22 Kingfisher Close' for j in J.values()), False)
    sigue = f'HV{max(int(x[2:]) for x in J) + 1:04d}'
    en('miércoles', 2).dicho('22').sale('el que sigue', sigue, '6 de enero', f'los {len(J)} trabajos de antes')
    paga2 = round(neto - s_doble - s_cara, 2)
    en('miércoles', 3).sale('se paga', f'£{us(paga2, 2)} sin IVA, que son £{us(iva(paga2), 2)} con IVA').sale('la hoja', f'{mt[0]} quedan en £{mt[3]:.2f}').sale('se descuenta', dobles[0], c[0], f'£{us(s_doble + s_cara, 2)}').sale('lo del lunes', f'£{us(paga1, 2)}')

    rowan = [j for j in abiertos if 'Rowan Garth' in j['dir']]
    igual('abiertos en Rowan Garth', [(j['dir'], j['of']) for j in rowan], [('9 Rowan Garth', 'Joinery'), ('31 Rowan Garth', 'Roofing')])
    en('jueves', 1).sale('los dos', f"{rowan[0]['job']}, la puerta del 9", f"{rowan[1]['job']}, el canalón del 31")
    en('jueves', 2).sale('quedan', f"{rowan[0]['job']} queda terminado el 6 de enero", rowan[1]['job'], f'{sigue} queda terminado el 7 de enero', '9:40')
    tarde = [J['HV0923'], J['HV1001']]
    igual('los dos salieron tarde con 7 y con 5 días', all(j['fin'] > meta(j, u) for j in tarde for u in (d5, d7)), True)
    en('jueves', 3).sale('fechas reales', *[f"{j['fin'].day} de diciembre ({j['job']})" for j in tarde])
    igual('la política sobre las fechas', 'Nobody may change it to improve a figure' in pol, True)
    gasto = collections.Counter()
    for j in J.values():
        gasto[j['con']] += j['coste']
    igual('todo lo terminado es de octubre a diciembre', all(D(2026, 10, 1) <= j['fin'] <= D(2026, 12, 31) for j in J.values() if j['fin']), True)
    (g1, v1), (_, v2) = gasto.most_common(2)
    igual('la ventaja no depende de la corrección', v1 - v2 > 1000, True)
    en('jueves', 4).sale('más gasto', g1, f'£{us(v1 + s_mat, 2)}', f'£{s_mat:g}', f'£{us(v1, 2)}')

    r = {}
    for p in 'EUR':
        hechos = [j for j in J.values() if j['fin'] and j['pr'] == p]
        r[p] = (len(hechos), sum(j['fin'] <= meta(j, d5) for j in hechos), sum(j['fin'] <= meta(j, d7) for j in hechos))
    pct = lambda a, b: f'{100 * a / b:.1f} %'
    total = round(sum(gasto.values()), 2)
    s = {x[0]: x for x in filas('bernie', X, 'Summary')}
    igual('la pestaña Summary', [(s[t][1], s[t][2]) for t in ('Emergency', 'Urgent', 'Routine')] + [s['Total spend'][1]], [(r[p][0], r[p][2]) for p in 'EUR'] + [total])
    f = lambda p: f'{r[p][0]} terminadas, {r[p][1]} a tiempo, {pct(r[p][1], r[p][0])}'
    en('viernes', 1).sale('emergencias', 'emergencias: ' + f('E')).sale('urgentes', 'urgentes: ' + f('U'), f'{pct(r["U"][2], r["U"][0])} que da la hoja con {d7} días').sale('rutinarias', 'rutinarias: ' + f('R'))
    en('viernes', 1).sale('gasto', f'£{us(total + s_mat, 2)}').sale('la pestaña Summary', f'{r["U"][2]} urgentes a tiempo', f'£{us(total, 2)}')
    en('viernes', 2).sale('días', f'los {d5} días hábiles de la política y que la hoja usaba {d7}')
    quedan = [j['job'] for j in mar if j is not rowan[0]]
    igual('el lunes 11 no se vence otro que estuviera a tiempo', [j['job'] for j in vencen(D(2027, 1, 11), d5)], [j['job'] for j in mar])
    en('viernes', 3).sale('siguen vencidos', *quedan).sale('la humedad', hum['dir'], hum['job']).sale('ya terminados', rowan[0]['job'], sigue)
    en('viernes', 4).sale('con Dobbs', f'£{us(iva(paga2), 2)} con IVA').sale('los que no', f'£{us(iva(neto), 2)}', f'£{us(iva(paga1), 2)}')


# ───────────────────────── 5. Que no quede ningún número sin cuenta ─────────────────────────

def cobertura():
    print('\nCOBERTURA')
    msj = cri = topes = 0
    etiquetas = collections.Counter()
    for p in GENTE:
        for d in p['dias']:
            hoy = D.fromisoformat(d['fecha'])
            if DIAS[hoy.weekday()] != d['dia']:
                falla(f"{d['dia']} no es {d['fecha']}")
            for i, x in enumerate(d['mensajes'], 1):
                donde = f"{p['id']} {d['dia']} {i}"
                msj, cri = msj + 1, cri + len(x['buena'])
                etiquetas.update(x['mide'])
                if bool(x.get('sigue')) != (i > 1) or not x['mala']:
                    falla(f'{donde}: falta `sigue` o `mala`')
                for c in x['buena'] + [x['mala']]:
                    for t in TOPE.findall(c):
                        topes += 1
                        if not 40 <= int(t) <= 130:
                            falla(f'{donde}: tope de {t} palabras')
                    sobran = [t for t in NUM.findall(TOPE.sub('', c)) if t not in cubierto[(p['id'], d['dia'], i)]]
                    if sobran:
                        falla(f'{donde}: sin cuenta que los respalde {sobran} en «{c}»')
                    for nombre, n, mes in re.findall(r'(lunes|martes|miércoles|jueves|viernes|sábado|domingo) (\d{1,2})\b(?: de (enero|diciembre))?', c):
                        f = D(2026, 12, int(n)) if mes == 'diciembre' else D(2027, 1, int(n))
                        if DIAS[f.weekday()] != nombre:
                            falla(f'{donde}: el {f} no es {nombre}')
    print(f'   {msj} mensajes, {cri} criterios, {topes} topes de palabras, {cuentas} cifras y datos calculados')
    print('   ' + ', '.join(f'{k} {v}' for k, v in sorted(etiquetas.items())))
    pedidas = 'ambiguo buscar choque corto cuentas dato-cambiado delicado documento memoria mensaje orden prioridad regla sin-sentido varias-cosas'.split()
    igual('etiquetas', sorted(etiquetas), pedidas)


for parte in (archivos, anselmo, nelida, andre, bernie, cobertura):
    parte()
print(f'\n{"TODO CUADRA" if not fallas else f"{len(fallas)} FALLAS"}')
for f in fallas:
    print(' -', f)
sys.exit(1 if fallas else 0)
