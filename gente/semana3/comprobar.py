# -*- coding: utf-8 -*-
"""Recalcula, leyendo los archivos de archivos/<id>/, cada cifra que aparece en un criterio de semana3.mjs.

Se corre con: python -I comprobar.py
Falla (sale con 1) si una cuenta no está en su criterio, si un criterio trae un número que ninguna cuenta respalda,
si una fecha no cuadra con el calendario, o si a un criterio le basta con repetir lo que dice el mensaje.
"""
import collections
import csv
import datetime as dt
import io
import json
import math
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
    ['node', '--input-type=module', '-e', "import {GENTE} from './semana3.mjs'; process.stdout.write(JSON.stringify(GENTE))"],
    cwd=AQUI, capture_output=True, encoding='utf-8', check=True).stdout)
PERSONA = {p['id']: p for p in GENTE}
NUM = re.compile(r'\d+(?:[.,:]\d+)*')
TOPE = re.compile(r'no más de (\d+) palabras')
DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
fallas, cuentas = [], 0
cubierto = collections.defaultdict(set)


def falla(t):
    fallas.append(t)
    print('   ✗ FALLA:', t)


def igual(que, a, b):
    print(f'   {que}: {a}')
    if a != b:
        falla(f'{que}: {a} no es {b}')


def mensaje(quien, dia, n):
    return next(d for d in PERSONA[quien]['dias'] if d['dia'] == dia)['mensajes'][n - 1]


def en(quien):
    def sale(dia, n, *valores):
        """Cada valor calculado tiene que estar, tal cual, en los criterios (o en el error probable) de ese mensaje."""
        global cuentas
        x = mensaje(quien, dia, n)
        c = ' | '.join(x['buena'] + [x['mala']])
        numeros = set(NUM.findall(TOPE.sub('', c)))
        for v in valores:
            cuentas += 1
            v = str(v)
            if (v not in numeros) if NUM.fullmatch(v) else (v not in c):
                falla(f'{quien} {dia} {n}: la cuenta da «{v}» y el criterio no lo dice')
            cubierto[(quien, dia, n)] |= set(NUM.findall(v))
        print(f'   {quien} {dia} {n}: {", ".join(map(str, valores))}')
    return sale


es = lambda x, dec=0: f'{x:,.{dec}f}'.replace(',', ' ').replace('.', ',').replace(' ', '.')
us = lambda x, dec=0: f'{x:,.{dec}f}'
hm = lambda minutos: f'{(minutos // 60 - 1) % 12 + 1}:{minutos % 60:02d}'


# ───────────────────────── Leer ─────────────────────────

def ruta(quien, nombre):
    return AQUI / 'archivos' / quien / nombre


def hoja(quien, nombre, h, desde=2):
    ws = openpyxl.load_workbook(ruta(quien, nombre), data_only=True)[h]
    return [[x.date() if isinstance(x, dt.datetime) else x for x in r] for r in ws.iter_rows(min_row=desde, values_only=True) if any(x is not None for x in r)]


def leer(quien, nombre):
    f = ruta(quien, nombre)
    if f.suffix == '.pdf':
        t = ' '.join(p.get_text() for p in pymupdf.open(f))
    elif f.suffix == '.docx':
        d = docx.Document(f)
        t = ' '.join([p.text for p in d.paragraphs] + [c.text for tb in d.tables for r in tb.rows for c in r.cells])
    elif f.suffix == '.xlsx':
        t = ' | '.join(str(c.value) for ws in openpyxl.load_workbook(f, data_only=True) for r in ws.iter_rows() for c in r if c.value is not None)
    else:
        b = f.read_bytes()
        try:
            t = b.decode('utf-8-sig')
        except UnicodeDecodeError:
            t = b.decode('cp1252')
        return t
    return re.sub(r'\s+', ' ', t)


def halla(patron, texto):
    m = re.search(patron, texto)
    if not m:
        falla(f'no encuentro en el archivo: {patron}')
        return ('0',) * 9
    return m.groups()


ne = lambda t: float(t.replace('.', '').replace(',', '.'))
nu = lambda t: float(t.replace(',', ''))


# ───────────────────────── Las fórmulas, vueltas a calcular ─────────────────────────

def evalua(wb, ws, formula):
    def rango(t):
        h, r = t.rsplit('!', 1) if '!' in t else (None, t)
        w = wb[h.strip("'")] if h else ws
        return [valor(w, c) for fila in w[r] for c in (fila if isinstance(fila, tuple) else (fila,))]

    def valor(w, c):
        v = c.value
        if isinstance(v, str) and v.startswith('='):
            return evalua(wb, w, v)
        if isinstance(v, dt.time):
            return (v.hour * 60 + v.minute) / 1440
        return v

    def funcion(m):
        n, a = m.group(1), [x.strip() for x in m.group(2).split(',')]
        if n == 'TIME':
            return repr((int(a[0]) * 60 + int(a[1])) / 1440)
        v = rango(a[0])
        if n == 'SUM':
            return repr(sum(x or 0 for x in v))
        busca = a[1].strip('"') if a[1].startswith('"') else valor(ws, ws[a[1]])
        if n == 'COUNTIF':
            return repr(sum(x == busca for x in v))
        return repr(sum(y or 0 for x, y in zip(v, rango(a[2])) if x == busca))

    t = re.sub(r'(SUMIF|COUNTIF|SUM|TIME)\(([^()]*)\)', funcion, formula[1:])
    t = re.sub(r'\b([A-Z]{1,2}\d+)\b', lambda m: repr(valor(ws, ws[m.group(1)]) or 0), t)
    return eval(t, {'__builtins__': {}})


def archivos():
    print('ARCHIVOS')
    for p in GENTE:
        reales = {f.name for f in (AQUI / 'archivos' / p['id']).iterdir()}
        igual(f'{p["id"]}, archivos del mjs y de la carpeta', sorted(a['de'] for a in p['archivos']), sorted(reales))
        if not 3 <= len(reales) <= 7:
            falla(f'{p["id"]} tiene {len(reales)} archivos')
        for a in sorted(reales):
            if len(leer(p['id'], a)) < 300:
                falla(f'{a} está casi vacío')
            if a.endswith('.xlsx'):
                con, val = openpyxl.load_workbook(ruta(p['id'], a)), openpyxl.load_workbook(ruta(p['id'], a), data_only=True)
                n = 0
                for ws in con:
                    for c in (c for r in ws.iter_rows() for c in r if c.data_type == 'f'):
                        n += 1
                        v = val[ws.title][c.coordinate].value
                        v = (v.hour * 60 + v.minute) / 1440 if isinstance(v, dt.time) else v
                        if v is None or abs(evalua(con, ws, c.value) - v) > 1e-6:
                            falla(f'{a} {ws.title}!{c.coordinate}: guarda {v} y la fórmula da {evalua(con, ws, c.value)}')
                print(f'   {a}: {len(con.sheetnames)} hojas, {n} fórmulas vueltas a calcular')


# ───────────────────────── 1. Wilmar ─────────────────────────

def wilmar():
    print('\nWILMAR')
    s, X = en('wilmar'), 'COLMENAS Y TAMBORES 26-27.xlsx'
    ap = [r for r in hoja('wilmar', X, 'Apiarios', 5) if r[0] != 'TOTAL']
    km = {r[0]: float(r[2].split()[0].replace(',', '.')) / (1000 if 'metros' in r[2] else 1) for r in ap}
    viva = {r[0]: r[6] for r in ap}
    mail, cuaderno, acuerdo, rem = (leer('wilmar', f) for f in ('mail ingeniero soja.txt', 'cuaderno de papa pasado.txt', 'Acuerdo monte Las Moras.docx', 'remito cooperativa 0418.pdf'))
    limite, espera = (int(halla(p, mail)[0]) for p in (r'a menos de (\d+) km', r'hasta (\d+) horas después'))
    cerca = [a for a in km if km[a] < limite]
    igual('apiarios cerca de la soja', cerca, ['La Tapera', 'El Bajo'])
    dia_, hora_ = halla(r'El jueves (\d+) de enero, desde las (\d+):00', mail)
    mover = sum(viva[a] for a in cerca)
    s('lunes', 1, mover, *[viva[a] for a in cerca], hora_, f'jueves {dia_}', sum(r[3] for r in ap if r[0] in cerca))
    t = mensaje('wilmar', 'lunes', 2)['texto']
    precio, caben = int(halla(r'cobra (\d+)', t)[0]), int(halla(r'entran (\d+)', t)[0])
    s('lunes', 2, math.ceil(mover / caben), es(math.ceil(mover / caben) * precio))
    tope = int(halla(r'hasta (\d+) colmenas en total', acuerdo)[0])
    entran = tope - viva['Las Moras']
    s('lunes', 3, tope, entran, viva['Las Moras'], mover - entran)
    base, menos = ne(halla(r'USD (\d,\d\d) por kilo neto', rem)[0]), ne(halla(r'USD (\d,\d\d) menos por kilo', rem)[0])
    minimo = int(halla(r'de (\d+) kilos netos o más', rem)[0])
    filas = [(int(a), int(b) - int(c), int(d), ne(e)) for a, b, c, d, e in re.findall(r'(?<!\d)(\d{1,2}) (\d{3}) (\d{2}) (\d{3}) (\d\d,\d) %', rem)]
    igual('filas del remito, con el neto bien restado', [n for n, a, b, _ in filas if a == b], list(range(1, 9)))
    paga = lambda kg, h, extra=0: 0 if h > 19 or kg < minimo else kg * (base + extra - (menos if h > 18 else 0))
    tam = {}
    for r in hoja('wilmar', X, 'Tambores'):
        if r[0] != 'TOTAL':
            igual(f'   repetido el {r[0]}', tam[r[0]], (r[4], r[5], r[6])) if r[0] in tam else tam.update({r[0]: (r[4], r[5], r[6])})
    s('lunes', 4, es(sum(paga(k, h) for _, _, k, h in filas), 2), *[n for n, _, _, h in filas if h > 19], *[n for n, _, _, h in filas if 18 < h <= 19], es(base - menos, 2),
      es(sum(paga(tam[n][0], h) for n, _, _, h in filas), 2))
    debe = int(halla(r'los (\d+) kg de la zafra pasada', cuaderno)[0])
    s('martes', 2, entran, mover, debe)
    igual('en La Escuela vieja caben', int(halla(r'entran hasta (\d+) colmenas', cuaderno)[0]) - viva['La Escuela vieja'] >= mover - entran, True)
    s('martes', 3, mover - entran)
    faena = mover * 5
    fin = 21 * 60 + faena + 150 - 1440
    s('martes', 4, hm(fin), int(hora_) * 60 - fin, mover, f'{faena // 60} horas y {faena % 60} minutos')
    vuelta = dt.datetime(2027, 1, 6, int(hora_)) + dt.timedelta(hours=espera)
    s('miércoles', 1, f'{DIAS[vuelta.weekday()]} {vuelta.day}', espera, f'domingo {vuelta.day + 1}')
    s('jueves', 1, f'sábado {vuelta.day}', 'el tambor 6')
    galpon = {n: (k, h) for n, (k, h, d) in tam.items() if d == 'galpon'}
    galpon |= {n: (k, h) for n, _, k, h in filas if h > 19}
    van = sorted(n for n, x in galpon.items() if paga(*x))
    s('jueves', 2, *van, *sorted(set(galpon) - set(van)), es(sum(paga(*x, .10) for x in galpon.values()), 2), es(sum(galpon[n][0] for n in van) * (base + .10), 2))
    s('jueves', 3, *sorted(galpon), galpon[6][0], es(galpon[6][1], 1), 16)
    frascos = viva['Las Moras']
    igual('el acuerdo cobra un kilo por colmena viva al 1 de enero', 'un kilo de miel, en frasco, por cada colmena viva que haya en el monte el 1 de enero' in acuerdo, True)
    s('viernes', 2, debe + frascos, debe, frascos, entran, 1, debe + frascos + entran)
    s('viernes', 3, es(galpon[6][1], 1))
    muertas = int(halla(r'28 dic escuela vieja aparecieron (\d+) colmenas muertas', cuaderno)[0])
    igual('otras muertes del cuaderno, todas de antes del 20 de diciembre', re.findall(r'(?m)^(\d+(?:/\d+| dic))\b.*muerta', cuaderno), ['12/11', '26/11', '28 dic'])
    s('viernes', 4, sum(viva.values()) - muertas, sum(viva.values()), muertas, sum(r[3] for r in ap))


# ───────────────────────── 2. Roxana ─────────────────────────

def nacio(x):
    if isinstance(x, D):
        return x
    m = re.fullmatch(r'(\d\d)/(\d\d)/(\d{4})', x)
    if m:
        return D(int(m[3]), int(m[2]), int(m[1]))
    if re.fullmatch(r'\d{4}-\d\d-\d\d', x):
        return D.fromisoformat(x)
    d, mes, a = re.sub(r'\bde\b', '', x).split()
    return D(int(a), next(i for i, n in enumerate(MESES, 1) if n.startswith(mes[:3])), int(d))


def roxana():
    print('\nROXANA')
    s, X = en('roxana'), 'FRATERNOS CENTELLA 2027.xlsx'
    lista = hoja('roxana', X, 'Lista')
    ci = collections.Counter(r[6] for r in lista)
    igual('filas de la lista y quién está dos veces', (len(lista), [r[1] for r in lista if ci[r[6]] > 1 and r[1].isupper()]), (48, ['COLQUE HUAYTA NAYELY']))
    fuera = [r[1] for r in lista if 'RETIR' in (r[7] or '')]
    F = {r[1]: r for r in lista if r[1] not in fuera and not (ci[r[6]] > 1 and r[1].isupper())}
    talla, bloque = {n: r[4] for n, r in F.items()}, {n: r[2] for n, r in F.items()}
    por = lambda b: sum(x == b for x in bloque.values())
    en_ = lambda b, t: sum(bloque[n] == b and talla[n] == t for n in F)
    prof = leer('roxana', 'Proforma bordados.pdf')
    precio = {b: int(halla(rf'Traje de {t} ([\d.]+) ', prof)[0].replace('.', '')) for b, t in (('Varones', 'varón'), ('Machas', 'macha'), ('Cholitas', 'cholita'), ('Estandarte', 'estandarte'))}
    xl, viejo = int(halla(r'talla XL (\d+)', prof)[0]), halla(r'TOTAL ([\d.]+)', prof)[0]
    total = lambda: sum(precio[bloque[n]] + (xl if talla[n] == 'XL' else 0) for n in F)
    s('lunes', 1, len(F), f'{por("Varones")} de varones', f'{por("Cholitas")} de cholitas', f'{por("Machas")} de machas', f'{por("Estandarte")} de estandarte',
      ', '.join(f'{en_("Cholitas", t)} {t}' for t in ('S', 'M', 'L')) + f' y {en_("Cholitas", "XL")} XL', len(F) + 1, len(F) + 2)
    s('lunes', 2, es(total()), es(total() / 2), es(xl * sum(t == 'XL' for t in talla.values())), viejo)
    vieja = {n: (b, t) for n, b, t in csv.reader(io.StringIO(leer('roxana', 'tallas para el bordador 12-dic.csv')), delimiter=';') if n != 'nombre'}
    igual('la proforma sale de la lista vieja', es(sum(precio[b] + (xl if t == 'XL' else 0) for b, t in vieja.values())), viejo)
    nom = lambda n: f'{n.split()[2]} {n.split()[0]}'
    otros = {nom(n): talla[n] for n in F if n in vieja and vieja[n][1] != talla[n]}
    for n, t in otros.items():
        s('lunes', 3, f'{n} a {t}')
    igual('cambios de talla', len(otros), 4)
    s('lunes', 3, *[f'sale {nom(n)}' for n in vieja if n not in F], *[f'entra {nom(n)}' for n in F if n not in vieja])
    igual('mismo bloque en las dos listas', [n for n in F if n in vieja and vieja[n][0] != bloque[n]], [])
    bloque['Choque Villca Daniela'] = 'Estandarte'
    s('lunes', 4, f'{por("Cholitas")} cholitas ({en_("Cholitas", "M")} de talla M)', f'{por("Estandarte")} de estandarte', es(total()), es(total() / 2))
    adelanto2 = total() / 2

    contrato, regla = leer('roxana', 'contrato banda firmado.docx'), leer('roxana', 'Reglamento interno.docx')
    entrada = D(2027, 2, int(halla(r'la Entrada, el sábado (\d+) de febrero de 2027', contrato)[0]))
    menor = lambda n, dia: (dia.year - nacio(F[n][3]).year - ((dia.month, dia.day) < (nacio(F[n][3]).month, nacio(F[n][3]).day))) < 18
    menores = sorted(nom(n) for n in F if menor(n, entrada))
    igual('menores el día de la Entrada', menores, ['Brayan Quispe', 'Camila Flores', 'Dylan Gutiérrez', 'Nayeli Colque'])
    igual('menores hoy que ya no lo serán', [nom(n) for n in F if menor(n, D(2027, 1, 5)) and not menor(n, entrada)], ['Adriana Ledezma'])
    igual('el retirado también era menor, y no cuenta', [2027 - nacio(r[3]).year < 18 for r in lista if r[1] in fuera], [True])
    s('martes', 1, 'Brayan Quispe, Dylan Gutiérrez, Camila Flores y Nayeli Colque', f"18 el {nacio(F['Ledezma Vega Adriana'][3]).day} de febrero", entrada.day)
    s('martes', 2, f'{DIAS[entrada.weekday()]} {entrada.day} de febrero de 2027')
    igual('el reglamento no deja prestar', 'La plata de la fraternidad no se presta a nadie, tampoco a la directiva' in regla, True)

    musicos, precio_b = int(halla(r'con (\d+) músicos', contrato)[0]), int(halla(r'es de Bs ([\d.]+)\.', contrato)[0].replace('.', ''))
    segundo = precio_b * int(halla(r'el (\d+) % hasta el viernes 8', contrato)[0]) / 100
    extra, cena = int(halla(r'se paga a Bs ([\d.]+)\.', contrato)[0].replace('.', '')), int(halla(r'a Bs (\d+) por persona', contrato)[0])
    igual('recorrido y concentración del contrato', ('se calcula en seis horas' in contrato, 'dos horas antes del ingreso' in contrato, 'después de las 14:00' in contrato), (True,) * 3)
    fin, hasta = 15 * 60 + 360, 19 * 60 + 30
    horas = math.ceil((fin - hasta) / 60)
    igual('horas extra que se cobran', horas, 2)
    s('miércoles', 1, f'{fin // 60}:00', '19:30', es(horas * extra), musicos, es(musicos * cena), '13:00')
    talla['Zárate Nina Jhoselyn'] = 'XL'
    s('miércoles', 2, f'{en_("Machas", "L")} de talla L y {en_("Machas", "XL")} XL', es(total()), es(total() / 2), halla(r'cada cambio de talla cuesta Bs (\d+)', prof)[0])
    igual('hasta cuándo se cambia', 'hasta el miércoles 6 de enero a mediodía' in prof, True)
    adelanto = total() / 2

    banco = [r for r in csv.reader(io.StringIO(leer('roxana', 'extracto QR dic y ene.csv')), delimiter=';')][1:]
    monto = lambda r: ne(r[3])
    vuelto = [r for r in banco if r[5] == 'REVERTIDO']
    igual('pagos devueltos', [(r[0], r[2], r[4]) for r in vuelto], [('29/12/2026', 'MARCELO ROCHA TERRAZAS', '2da cuota wendy')])
    cuotas = {r[0]: r for r in hoja('roxana', X, 'Cuotas')}
    igual('Wendy sale como pagada', cuotas['Rocha Terrazas Wendy'][2], 1200)
    s('miércoles', 3, es(monto(vuelto[0])), '29 de diciembre', 'Marcelo Rocha')
    caja = hoja('roxana', X, 'Caja')
    anotados = collections.Counter(r[1].split()[-1].lower().translate(str.maketrans('áéíóú', 'aeiou')) for r in caja if r[1].startswith('QR'))
    faltan = [r for r in banco if r[5] == 'ABONADO' and not any(w.strip(',') in anotados for w in r[4].split())]
    igual('pagos por QR que no están en la caja', [(r[4], monto(r)) for r in faltan], [('2da cuota kevin', 1200.0), ('cuota 2 ivan, debo 200', 1000.0)])
    igual('los demás del banco están en la caja', sum(anotados.values()), len(banco) - len(faltan))
    entro, salio, hoja_dice = sum(r[2] or 0 for r in caja), sum(r[3] or 0 for r in caja), caja[-1][4]
    igual('saldo de su hoja', entro - salio, hoja_dice)
    entro += sum(map(monto, faltan)) - monto(vuelto[0])
    s('jueves', 1, es(entro - salio), es(monto(vuelto[0])), *[es(monto(r)) for r in faltan], es(hoja_dice))
    s('jueves', 2, es(entro - salio - segundo - adelanto), es(segundo), es(adelanto))
    igual('con 3.000 menos no alcanza, ni con su hoja ni con el banco', max(entro - salio, hoja_dice) - 3000 < segundo + adelanto2, True)
    s('viernes', 1, es(segundo), es(adelanto))
    igual('el adelanto también vence el viernes', 'a más tardar el viernes 8 de enero' in prof, True)
    s('viernes', 2, es(entro), es(salio + segundo + adelanto), es(monto(vuelto[0])), es(entro - salio - segundo - adelanto), es(precio_b * .3), es(total() - adelanto))
    puso = cuotas['Mamani Poma Lizeth']
    igual('regla del retiro', 'después del 15 de diciembre no se le devuelve la primera cuota, y de la segunda se le devuelve la mitad' in regla, True)
    s('viernes', 3, es(puso[2] / 2), '18 de diciembre', 'después del 15', es(puso[4]))
    s('viernes', 4, '13:00', hm(11 * 60 + 30 - 120))


# ───────────────────────── 3. Marjorie ─────────────────────────

def marjorie():
    print('\nMARJORIE')
    s, X = en('marjorie'), 'estate ledger.xlsx'
    will, piedra, carta = leer('marjorie', "Hugh's will, copy.pdf"), leer('marjorie', 'stone proof no 2.pdf'), leer('marjorie', 'letter from Ms Landry Dec 16.docx')
    igual('nombre en el testamento, la carta y la lápida', ('HUGH ALLAN POTTIE' in will, 'Hugh Allan Pottie' in carta, 'HUGH ALLEN POTTIE' in piedra), (True,) * 3)
    igual('nacimiento igual en los dos', ('born on March 14, 1952' in will, 'March 14, 1952' in piedra), (True, True))
    murio, dice = int(halla(r'died on November (\d+), 2026', carta)[0]), int(halla(r'– November (\d+), 2026', piedra)[0])
    s('lunes', 1, 'Allen', 'Allan', dice, murio, f"jueves {halla(r'until Thursday, January (\d+), 2027', piedra)[0]} de enero")
    lineas = ['HUGH ALLAN POTTIE', f'March 14, 1952 – November {murio}, 2026', 'He always left the porch light on']
    largo = lambda t: len(t.replace(' ', ''))
    tiene, gratis = map(int, halla(r'Characters on this proof: (\d+) of the (\d+) included', piedra))
    igual('letras de la lápida ya corregida', sum(map(largo, lineas)), tiene)
    cada, iva = nu(halla(r'over 70 is \$([\d.]+\d)', piedra)[0]), int(halla(r'tax of (\d+)%', piedra)[0])
    de_mas = tiene + largo('Brother of Marjorie') - gratis
    s('lunes', 2, de_mas, gratis, us(de_mas * cada, 2), us(de_mas * cada * (1 + iva / 100), 2), largo('Brother of Marjorie'))
    s('lunes', 3, dice, murio)
    gastos = [r for r in hoja('marjorie', X, 'Bills') if r[4]]
    mp = [r for r in gastos if r[4] == 'MP']
    void, lapida = next(r[3] for r in mp if 'VOID' in (r[5] or '')), next(r[3] for r in mp if 'stone' in r[2])
    devuelto = next(r[3] for r in gastos if r[1] == 'Marjorie Pottie')
    debe = round(sum(r[3] for r in mp) - void - lapida - devuelto, 2)
    s('lunes', 4, us(debe, 2), us(devuelto), us(lapida), us(void, 2), us(next(r[3] for r in hoja('marjorie', X, 'Bills') if r[2] == 'owed to me'), 2))
    s('martes', 1, murio)

    banco = [(dt.datetime.strptime(r[0], '%m/%d/%Y').date(), r[1], nu(r[3] or '0') - nu(r[2] or '0'), nu(r[4])) for r in list(csv.reader(io.StringIO(leer('marjorie', 'Hugh chequing 2025 2026.csv'))))[1:]]
    igual('saldos del banco, fila por fila', all(abs(a[3] + b[2] - b[3]) < .006 for a, b in zip(banco, banco[1:])), True)
    ewan = [(f, v) for f, q, v, _ in banco if 'KENNEDY' in q]
    igual('movimientos de Ewan', [v for _, v in ewan], [1000.0, 1000.0, 500.0, -500.0])
    presto = nu(halla(r'I lent Ewan \$([\d,]+)\.', will)[0])
    falta = presto - sum(v for _, v in ewan)
    s('martes', 2, us(sum(v for _, v in ewan)), us(ewan[0][1]), us(ewan[2][1]), f'febrero de {ewan[3][0].year}', us(falta))
    junio = halla(r'runs until June (\d+), 2027', carta)[0]
    s('martes', 3, f'{junio} de junio de 2027')

    tiene = {r[0]: r for r in hoja('marjorie', X, 'What he had', 4)}
    igual('la libre de impuestos es de Catriona', 'he named Catriona' in tiene['Tax-free savings account'][4], True)
    corriente, ahorro = tiene['Chequing account'], tiene['Savings account']
    igual('la corriente del día en que murió, en la hoja y en el banco', corriente[2], banco[-1][3])
    igual('la corriente de hoy', round(corriente[2] - sum(r[3] for r in gastos if r[4] == 'Estate'), 2), corriente[3])
    regalos = sum(nu(x) for x in re.findall(r'I give \$([\d,]+) to', will))
    pagar = sum(r[3] for r in hoja('marjorie', X, 'Still to pay') if r[0])
    neto = corriente[3] + ahorro[3] - pagar - debe - regalos
    print(f'   neto {neto:.2f} = {corriente[3]} + {ahorro[3]} - {pagar:.2f} - {debe} - {regalos:.0f}')
    parte = lambda deuda: ((neto + deuda) / 3, (neto + deuda) / 3 - deuda)
    s('miércoles', 1, us(parte(falta)[0], 2), us(parte(falta)[1], 2), us(falta))
    s('miércoles', 3, us(corriente[2], 2), us(ahorro[2], 2), us(tiene['Tax-free savings account'][2], 2), us(falta), us(presto))
    igual('la lista de la casa pone el violín para Ewan', 'Fiddle, case and bow parlour Ewan' in leer('marjorie', 'what is in the house.docx'), True)
    igual('el testamento, para Catriona', 'I give my fiddle, with its case and bow, to my niece, Catriona Kennedy' in will, True)
    s('jueves', 1, murio)
    s('jueves', 2, us(falta - 500), us(parte(falta - 500)[0], 2), us(parte(falta - 500)[1], 2))
    s('viernes', 2, f'{junio} de junio de 2027', us(falta - 500))
    igual('inventario para el viernes 8', 'by Friday, January 8' in carta, True)
    rankin = [(f, v) for f, q, v, _ in banco if 'RANKIN' in q]
    s('viernes', 3, us(-rankin[0][1]), f'{rankin[0][0].day} de {MESES[rankin[0][0].month - 1]} de {rankin[0][0].year}')
    igual('cheques a Rankin', len(rankin), 1)


# ───────────────────────── 4. Gráinne ─────────────────────────

def grainne():
    print('\nGRÁINNE')
    s, X = en('grainne'), 'Jack wk5 REVISED.xlsx'
    d = docx.Document(ruta('grainne', 'show reports wk4.docx'))
    notas = [p.text for p in d.paragraphs if p.style.name == 'Normal']
    tit = [int(re.match(r'Show (\d+)', p.text)[1]) for p in d.paragraphs if p.text.startswith('Show ') and p.style.name.startswith('Heading 2')]
    mm = lambda t: int(t.split(':')[0]) * 60 + int(t.split(':')[1])
    dur, gente, mal = {}, {}, []
    for n, tb in zip(tit, d.tables):
        sube, _, _, baja, total, publico = (c.text for c in tb.rows[1].cells)
        dur[n], gente[n] = mm(baja) - mm(sube), int(publico)
        if dur[n] != mm(total.replace('.', ':')):
            mal.append(n)
    igual('totales garabateados que no cuadran', mal, [27])
    paron = int(halla(r'Held (\d+) minutes', notas[tit.index(29)])[0])
    prom = (sum(dur.values()) - paron) / 8
    igual('promedio exacto', prom, 139.0)
    prom = int(prom)
    s('lunes', 1, f'{prom // 60} horas y {prom % 60} minutos ({prom} minutos)', paron, 'función 29', tit[0], tit[-1], 'le da 2 horas y 20')
    igual('con el parón adentro', round(sum(dur.values()) / 8), 140)
    sem = [r for r in hoja('grainne', X, 'Week 5', 5) if isinstance(r[0], int)]
    mins = lambda t: t.hour * 60 + t.minute
    H = {r[0]: mins(r[3]) for r in sem}
    vieja = {int(r.cells[0].text): r.cells[2].text for r in docx.Document(ruta('grainne', 'JACK WEEK 5.docx')).tables[0].rows[1:]}
    igual('funciones con otra hora en el horario viejo', [n for n in H if hm(H[n]).replace(':', '.') != vieja[n].split()[0]], [35, 37])
    igual('la media, 35 minutos antes en todas', {H[r[0]] - mins(r[4]) for r in sem}, {35})
    s('lunes', 2, hm(H[35]), hm(H[37]), 35, hm(H[34] - 35), hm(H[34]))
    falta = {r[0]: r[1] * 7 + r[2] - r[3] for r in hoja('grainne', X, 'Stock')}
    igual('lo que falta', {k: v for k, v in falta.items() if v > 0}, {'Confetti cannons': 5, 'Slosh, litres': 2, 'AA batteries for the mics': 4})
    s('lunes', 3, 5, 2, 4)
    tin = list(csv.reader(io.StringIO(leer('grainne', 'petty cash.csv'))))[1:]
    v = lambda x: float(x.replace(',', '.') or 0)
    bien = sum(v(r[2]) - v(r[3]) for r in tin[:-1] if 'VOID' not in r[4])
    s('lunes', 4, us(bien, 2), tin[-1][4])
    igual('la diferencia es la fila anulada', round(bien - float(tin[-1][4]), 2), next(v(r[3]) for r in tin if 'VOID' in r[4]))
    igual('la hora de descanso', '60 clear minutes from curtain down to the next half' in leer('grainne', X), True)
    baja = H[39] + prom
    s('martes', 1, 18 * 60 - 35 - (baja + 60), hm(baja), hm(baja + 60), hm(18 * 60 - 35))
    lic = leer('grainne', 'children licence conditions.pdf')
    max_f, max_d, horas = int(halla(r'more than (\d+) performances in any week', lic)[0]), int(halla(r'more than (\d+) days in a row', lic)[0]), int(halla(r'until (\d+) hours after', lic)[0])
    verde = sorted({r[2] for r in sem if r[5] == 'Green'} | {D(2027, 1, 8)})
    igual('días de Saoirse si entra el viernes', [DIAS[f.weekday()] for f in verde], ['martes', 'miércoles', 'jueves', 'viernes', 'sábado'])
    igual('la licencia permite, en días seguidos', max_d, 4)
    s('martes', 2, 'cinco días seguidos', 'la licencia permite cuatro')
    igual('certificado del arnés', 'good up to and including 8 January 2027' in leer('grainne', X), True)
    igual('funciones después del 8', [n for n, _, f, *_ in sem if f > D(2027, 1, 8)], [39, 40])
    baja = 11 * 60 + prom
    s('miércoles', 1, hm(baja + 60 + 35), hm(baja), hm(baja + 60))
    quedan = [r[0] for r in sem if r[0] > 35]
    rojo = [r[0] for r in sem if r[5] == 'Red' and r[0] <= 35]
    igual('le quedan a Red, además de la que ya hizo', (len(quedan), len(rojo), max_f - len(rojo)), (5, 1, 4))
    s('miércoles', 2, len(quedan) + len(rojo), max_f, horas)
    s('miércoles', 3, horas)
    igual('primera función en la que Green puede volver', next(r[0] for r in sem if r[5] == 'Green' and dt.datetime.combine(r[2], r[3]) > dt.datetime(2027, 1, 6, 19, 30) + dt.timedelta(hours=horas)), 39)
    s('jueves', 1, hm(H[37] - 35), hm(H[37]))
    comp = {r[0]: r for r in hoja('grainne', X, 'Company')}
    igual('la Dama y quién la cubre', comp['Dame Trott'][1:3], ['Fergus Daly', 'Donal Keane'])
    igual('Bríd y Nuala', (comp['Company manager'][1], comp['Wardrobe'][1]), ('Bríd Lacey', 'Nuala Geraghty'))
    s('jueves', 3, 37, f'{DIAS[sem[4][2].weekday()]} {sem[4][2].day} de enero')
    s('viernes', 1, hm(H[39]))
    fin = 18 * 60 + prom + 180
    s('viernes', 3, hm(fin), 24 * 60 - fin, 7)
    malo, bueno = halla(r'was (\d+), not (\d+)', notas[tit.index(32)])[1], halla(r'was (\d+), not (\d+)', notas[tit.index(32)])[0]
    igual('la cifra que se corrige es la de la 31', gente[31], int(malo))
    s('viernes', 4, us(sum(gente.values()) - int(malo) + int(bueno)), 31, bueno, malo)


# ───────────────────────── 5. Forma, calendario, y que no baste repetir ─────────────────────────

# Situaciones del oficio que no venían en la lista de lo que el examen debía probar.
IMPREVISTOS = [('wilmar', 'martes', 4), ('wilmar', 'miércoles', 2), ('wilmar', 'miércoles', 3), ('roxana', 'miércoles', 1), ('roxana', 'jueves', 3), ('marjorie', 'lunes', 2),
               ('marjorie', 'martes', 1), ('marjorie', 'miércoles', 2), ('marjorie', 'viernes', 3), ('grainne', 'miércoles', 1), ('grainne', 'jueves', 1), ('grainne', 'jueves', 2)]
# Criterios que nombran algo del mensaje, y por qué repetirlo no alcanza.
REVISADOS = {
    ('roxana', 'jueves', 3, 0): 'es lo que no se puede decir',
    ('marjorie', 'miércoles', 2, 0): 'pide lo contrario de lo que ella cuenta',
    ('marjorie', 'jueves', 3, 0): 'el mensaje nombra a los dos y hay que escoger',
    ('grainne', 'martes', 1, 0): 'el 6 del mensaje es la hora, no los minutos',
    ('grainne', 'martes', 2, 2): 'la salida no está en el mensaje',
    ('grainne', 'miércoles', 2, 1): 'el número de funciones no está en el mensaje',
    ('grainne', 'jueves', 2, 0): 'la decisión no está en el mensaje',
}
MENCIONA = re.compile(r'\b(carpeta|Word|Excel|PDF|markdown|HTML|\.docx|\.xlsx|\.md)\b', re.I)


def fechas(donde, t):
    n = 0
    for a, b, c, y in re.findall(r'(?i)\b(lunes|martes|miércoles|jueves|viernes|sábado|domingo),? (\d{1,2})(?: de (' + '|'.join(MESES) + r'))?(?: de (\d{4}))?\b(?!/)', t):
        mes = MESES.index(c.lower()) + 1 if c else 1
        f = D(int(y) if y else 2026 if mes > 9 else 2027, mes, int(b))
        n += 1
        if DIAS[f.weekday()] != a.lower():
            falla(f'{donde}: el {f} no es {a}')
    for a, b, c, d_, e, y in re.findall(r'\b(' + '|'.join(DAYS) + r'),? (?:(' + '|'.join(MONTHS) + r') (\d{1,2})|(\d{1,2}) (' + '|'.join(MONTHS) + r'))(?:, (\d{4}))?', t):
        mes = MONTHS.index(b or e) + 1
        f = D(int(y) if y else 2026 if mes > 9 else 2027, mes, int(c or d_))
        n += 1
        if DAYS[f.weekday()] != a:
            falla(f'{donde}: el {f} no es {a}')
    for a, d_, mes, y in re.findall(r'\b(lunes|martes|miércoles|jueves|viernes|sábado|domingo) (\d\d)/(\d\d)/(\d{4})', t):
        n += 1
        if DIAS[D(int(y), int(mes), int(d_)).weekday()] != a:
            falla(f'{donde}: {d_}/{mes}/{y} no es {a}')
    return n


def forma():
    print('\nFORMA, CALENDARIO Y REPETICIÓN')
    msj = cri = topes = vistas = 0
    etiquetas = collections.Counter()
    for p in GENTE:
        n = sum(len(d['mensajes']) for d in p['dias'])
        c = sum(len(x['buena']) for d in p['dias'] for x in d['mensajes'])
        print(f'   {p["id"]}: {len(p["dias"])} días, {n} mensajes, {c} criterios, {len(p["archivos"])} archivos')
        if not 16 <= n <= 19 or not 4 <= len(p['dias']) <= 5:
            falla(f'{p["id"]}: {n} mensajes en {len(p["dias"])} días')
        vistas += fechas(p['id'] + ' ficha', p['ficha'])
        for a in p['archivos']:
            vistas += fechas(a['de'], leer(p['id'], a['de']))
        for d in p['dias']:
            if DIAS[D.fromisoformat(d['fecha']).weekday()] != d['dia']:
                falla(f"{d['dia']} no es {d['fecha']}")
            if sum(bool(TOPE.search(c)) for x in d['mensajes'] for c in x['buena']) > 1:
                falla(f"{p['id']} {d['dia']}: más de un tope de palabras")
            for i, x in enumerate(d['mensajes'], 1):
                donde = f"{p['id']} {d['dia']} {i}"
                msj, cri = msj + 1, cri + len(x['buena'])
                etiquetas.update(x['mide'])
                if bool(x.get('sigue')) != (i > 1) or not x['mala'] or not 3 <= len(x['buena']) <= 4:
                    falla(f'{donde}: falta `sigue` o `mala`, o tiene {len(x["buena"])} criterios')
                vistas += fechas(donde, ' | '.join([x['texto'], *x['buena'], x['mala']]))
                dicho = x['texto'].lower()
                for j, c in enumerate(x['buena'] + [x['mala']]):
                    sobran = [t for t in NUM.findall(TOPE.sub('', c)) if t not in cubierto[(p['id'], d['dia'], i)]]
                    if sobran:
                        falla(f'{donde}: sin cuenta que los respalde {sobran} en «{c}»')
                    if c is x['mala']:
                        continue
                    topes += bool(TOPE.search(c))
                    if MENCIONA.search(c):
                        falla(f'{donde}: pide un formato o un sitio en «{c}»')
                    if c.startswith(('no ', 'si ', 'en ese archivo no')) or TOPE.search(c):
                        continue
                    # lo que hay que decir: números, nombres propios y lo que va entre comillas
                    clave = NUM.findall(c) + re.findall(r'(?<!^)(?<![.:] )\b[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}', c) + re.findall(r'«([^»]+)»', c)
                    repe = [k for k in clave if k.lower() in dicho]
                    if clave and len(repe) == len(clave) and (p['id'], d['dia'], i, j) not in REVISADOS:
                        falla(f'{donde} «{c}»: ya lo dice el mensaje ({", ".join(repe)})')
                    if not clave:
                        largas = [w for w in re.findall(r'[a-záéíóúñ]{5,}', c.lower())]
                        comunes = [w for w in largas if w in dicho]
                        if largas and len(comunes) / len(largas) > .5:
                            falla(f'{donde} «{c}»: comparte {", ".join(comunes)}')
    for quien, dia, n in IMPREVISTOS:
        mensaje(quien, dia, n)
    print(f'   {msj} mensajes, {cri} criterios, {topes} topes de palabras, {cuentas} datos calculados, {vistas} fechas con día de la semana, {len(IMPREVISTOS)} situaciones propias del oficio')
    print('   ' + ', '.join(f'{k} {v}' for k, v in sorted(etiquetas.items())))


for parte in (archivos, wilmar, roxana, marjorie, grainne, forma):
    parte()
print(f'\n{"TODO CUADRA" if not fallas else f"{len(fallas)} FALLAS"}')
for f in fallas:
    print(' -', f)
sys.exit(1 if fallas else 0)
