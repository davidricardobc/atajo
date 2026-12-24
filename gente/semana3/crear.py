# -*- coding: utf-8 -*-
"""Crea los archivos de las cuatro personas de semana3.mjs en archivos/<id>/.

Se corre con: python -I crear.py
Semilla fija: dos corridas dan el mismo contenido. Todo es inventado.
"""
import csv
import datetime as dt
import io
import random
import re
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.enums import TA_JUSTIFY
from reportlab.lib.pagesizes import A4, LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

SEMILLA = 20270104
BASE = Path(__file__).resolve().parent / 'archivos'
D = dt.date
SELLO = dt.datetime(2026, 12, 31, 9, 0, 0)


def carpeta(quien):
    p = BASE / quien
    p.mkdir(parents=True, exist_ok=True)
    return p


# ───────────── Excel: fórmulas con su resultado guardado, como los deja Excel al cerrar ─────────────

class Libro:
    def __init__(self):
        self.wb = Workbook()
        self.wb.remove(self.wb.active)
        self.val = {}

    def hoja(self, nombre, anchos=()):
        ws = self.wb.create_sheet(nombre)
        for i, a in enumerate(anchos, 1):
            ws.column_dimensions[get_column_letter(i)].width = a
        return ws

    def f(self, ws, ref, formula, valor, formato=None):
        ws[ref] = formula
        if formato:
            ws[ref].number_format = formato
        self.val[(ws.title, ref)] = valor

    def titulos(self, ws, fila, textos, color='DDE6F0'):
        for i, t in enumerate(textos, 1):
            c = ws.cell(fila, i, t)
            c.font = Font(bold=True)
            c.fill = PatternFill('solid', fgColor=color)
            c.alignment = Alignment(wrap_text=True, vertical='center')

    def guardar(self, ruta):
        self.wb.properties.created = self.wb.properties.modified = SELLO
        self.wb.properties.creator = ''
        self.wb.calculation.fullCalcOnLoad = True
        crudo = io.BytesIO()
        self.wb.save(crudo)
        puestos = 0
        with zipfile.ZipFile(crudo) as entra, zipfile.ZipFile(ruta, 'w', zipfile.ZIP_DEFLATED) as sale:
            hojas = {f'xl/worksheets/sheet{i}.xml': n for i, n in enumerate(self.wb.sheetnames, 1)}
            for info in entra.infolist():
                datos = entra.read(info)
                if info.filename == 'docProps/core.xml':  # openpyxl pone la hora de hoy al guardar
                    datos = re.sub(rb'(<dcterms:modified[^>]*>)[^<]*', rb'\g<1>2026-12-31T09:00:00Z', datos)
                if info.filename in hojas:
                    titulo = hojas[info.filename]

                    def pone(m):
                        nonlocal puestos
                        ref, attrs, formula = m.groups()
                        v = self.val[(titulo, ref)]
                        puestos += 1
                        if isinstance(v, str):
                            return f'<c r="{ref}"{attrs} t="str"><f>{formula}</f><v>{escape(v)}</v></c>'
                        if isinstance(v, dt.date):
                            v = (v - D(1899, 12, 30)).days
                        return f'<c r="{ref}"{attrs}><f>{formula}</f><v>{v!r}</v></c>'

                    datos = re.sub(
                        r'<c r="([A-Z]+\d+)"([^>]*)><f>(.*?)</f><v\s*(?:/>|></v>)</c>',
                        pone, datos.decode('utf-8')).encode('utf-8')
                sale.writestr(zipfile.ZipInfo(info.filename, SELLO.timetuple()[:6]), datos, zipfile.ZIP_DEFLATED)
        assert puestos == len(self.val), (ruta, puestos, len(self.val))


def pie_con_pagina(doc, texto):
    p = doc.sections[0].footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run(texto + ' ')
    r = p.add_run()
    for tipo, txt in (('begin', None), (None, 'PAGE'), ('end', None)):
        if tipo:
            e = OxmlElement('w:fldChar')
            e.set(qn('w:fldCharType'), tipo)
        else:
            e = OxmlElement('w:instrText')
            e.set(qn('xml:space'), 'preserve')
            e.text = txt
        r._r.append(e)


def documento(fuente, tam):
    doc = Document()
    doc.styles['Normal'].font.name = fuente
    doc.styles['Normal'].font.size = Pt(tam)
    s = doc.sections[0]
    s.page_width, s.page_height = Cm(21), Cm(29.7)
    s.left_margin = s.right_margin = Cm(2.5)
    s.top_margin = s.bottom_margin = Cm(2.3)
    doc.core_properties.created = doc.core_properties.modified = SELLO
    doc.core_properties.author = ''
    return doc


def tabla_docx(doc, filas, anchos):
    t = doc.add_table(rows=0, cols=len(anchos))
    t.style = 'Table Grid'
    for i, fila in enumerate(filas):
        celdas = t.add_row().cells
        for c, texto, a in zip(celdas, fila, anchos):
            c.width = Cm(a)
            c.text = ''
            r = c.paragraphs[0].add_run(str(texto))
            r.font.size = Pt(9.5)
            r.bold = i == 0
    return t


def guardar_docx(doc, ruta):
    crudo = io.BytesIO()
    doc.save(crudo)
    with zipfile.ZipFile(crudo) as entra, zipfile.ZipFile(ruta, 'w', zipfile.ZIP_DEFLATED) as sale:
        for info in entra.infolist():
            sale.writestr(zipfile.ZipInfo(info.filename, SELLO.timetuple()[:6]), entra.read(info), zipfile.ZIP_DEFLATED)


EST = getSampleStyleSheet()
CUERPO = ParagraphStyle('cuerpo', parent=EST['Normal'], fontSize=10, leading=14, spaceAfter=7, alignment=TA_JUSTIFY)
CHICO = ParagraphStyle('chico', parent=EST['Normal'], fontSize=8.5, leading=11)
TIT = ParagraphStyle('tit', parent=EST['Heading1'], fontSize=15, leading=19, spaceAfter=8)
SUB = ParagraphStyle('sub', parent=EST['Heading2'], fontSize=11.5, leading=15, spaceBefore=8, spaceAfter=4)


def pdf(ruta, tamano, historia, pie, titulo):
    def pinta(c, d):
        c.setFont('Helvetica', 8)
        c.drawString(2 * cm, 1.2 * cm, pie)
        c.drawRightString(tamano[0] - 2 * cm, 1.2 * cm, str(d.page))

    SimpleDocTemplate(str(ruta), pagesize=tamano, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=1.8 * cm,
                      bottomMargin=2 * cm, title=titulo, author='', invariant=1).build(
        historia, onFirstPage=pinta, onLaterPages=pinta)


def tabla_pdf(filas, anchos, derecha=()):
    t = Table([[Paragraph(str(x), CHICO) if isinstance(x, str) and len(x) > 18 else x for x in f] for f in filas],
              colWidths=[a * cm for a in anchos], repeatRows=1)
    estilo = [('FONTSIZE', (0, 0), (-1, -1), 8.5), ('GRID', (0, 0), (-1, -1), 0.4, colors.grey),
              ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#E3E8EE')), ('VALIGN', (0, 0), (-1, -1), 'MIDDLE')]
    estilo += [('ALIGN', (c, 1), (c, -1), 'RIGHT') for c in derecha]
    t.setStyle(TableStyle(estilo))
    return t


def eur(x):
    return f'{x:,.2f}'.replace(',', ' ').replace('.', ',').replace(' ', '.') + ' €'


MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
CENTRO = ParagraphStyle('centro', parent=EST['Normal'], fontSize=17, leading=30, alignment=1, fontName='Times-Roman')


def texto(ruta, t, codigo='utf-8'):
    ruta.write_bytes(t.strip('\n').replace('\n', '\r\n').encode(codigo))


def parrafos(doc, *ps):
    for p in ps:
        doc.add_paragraph(p)


def pon(ws, fila, *valores):
    for i, v in enumerate(valores, 1):
        if v not in (None, ''):
            ws.cell(fila, i, v)
            if isinstance(v, dt.date):
                ws.cell(fila, i).number_format = 'dd/mm/yyyy'


# ═════════════════════════════ 1. Wilmar (cerca de Young, Uruguay) ═════════════════════════════

APIARIOS = [  # nombre, campo, lejos de la soja, octubre, muertas, núcleos que pasaron
    ('La Tapera', 'Etcheverry', '300 metros', 42, 3, 2, 'al lado del tajamar'),
    ('El Bajo', 'Etcheverry', '1,8 km', 30, 1, 0, 'la portera de abajo se tranca'),
    ('Las Moras', 'Sra. Cabral', '7 km', 36, 4, 3, ''),
    ('La Escuela vieja', 'intendencia', '11 km', 24, 0, 0, 'eucaliptus'),
]
TAMBORES = [  # nº, día en que se llenó, cómo quedó escrito, bruto, tara, humedad, dónde, nota
    (1, D(2026, 11, 28), None, 320, 16, 17.4, 'coperativa', ''),
    (2, D(2026, 11, 30), '30/11', 315, 17, 17.8, 'coperativa', ''),
    (3, D(2026, 12, 3), None, 317, 16, 18.5, 'coperativa', ''),
    (4, D(2026, 12, 5), '5 dic', 312, 16, 17.1, 'coperativa', ''),
    (5, D(2026, 12, 8), None, 328, 16, 17.9, 'coperativa', 'tara al tanteo'),
    (6, D(2026, 12, 10), None, 315, 16, 's/medir', 'coperativa', 'quedo medio verde'),
    (7, D(2026, 12, 12), '12/12', 322, 17, 17.6, 'coperativa', ''),
    (8, D(2026, 12, 15), None, 316, 16, 18.0, 'coperativa', ''),
    (9, D(2026, 12, 19), None, 322, 16, 17.6, 'galpon', ''),
    (10, D(2026, 12, 21), '21 dic', 316, 17, 17.9, 'galpon', ''),
    (11, D(2026, 12, 23), None, 319, 16, 18.4, 'galpon', ''),
    (12, D(2026, 12, 26), None, 313, 16, 17.2, 'galpon', ''),
    (13, D(2026, 12, 27), '27/12', 317, 16, 19.2, 'galpon', 'alzas mojadas, llovio'),
    (12, D(2026, 12, 26), '26/12', 313, 16, 17.2, 'galpon', ''),
    (14, D(2026, 12, 29), None, 321, 16, 17.8, 'galpon', ''),
    (15, D(2026, 12, 30), '30 dic', 158, 16, 18.0, 'galpon', 'sin llenar'),
]
REMITO = [(1, 320, 16, 17.4), (2, 315, 17, 17.8), (3, 317, 16, 18.6), (4, 312, 16, 17.2), (5, 328, 26, 17.9), (6, 315, 16, 19.4), (7, 322, 17, 17.6), (8, 316, 16, 18.0)]


def wilmar():
    az = random.Random(SEMILLA + 1)
    dest = carpeta('wilmar')
    b = Libro()
    a = b.hoja('Apiarios', (20, 16, 18, 13, 10, 18, 10, 32))
    a['A1'], a['A2'] = 'COLMENAS WILMAR TECHERA zafra 26/27', 'la hizo Rosina, al dia el 20/12'
    b.titulos(a, 4, ['apiario', 'campo de', 'a cuanto de la soja', 'colm. octubre', 'muertas', 'nucleos q pasaron', 'VIVAS', 'obs'])
    for i, (n, campo, lejos, octubre, muertas, nuevas, obs) in enumerate(APIARIOS, 5):
        pon(a, i, n, campo, lejos, octubre, None, None, None, obs)
        a[f'E{i}'], a[f'F{i}'] = muertas, nuevas
        b.f(a, f'G{i}', f'=D{i}-E{i}+F{i}', octubre - muertas + nuevas)
    a['A9'] = 'TOTAL'
    b.f(a, 'D9', '=SUM(D5:D8)', sum(x[3] for x in APIARIOS))
    a['G9'], a['H9'] = 132, 'contadas en octubre'

    c = b.hoja('Cosecha', (12, 18, 8, 9, 9, 26))
    b.titulos(c, 1, ['dia', 'de donde', 'alzas', 'kg', 'tambor', 'nota'])
    fila, vistos = 2, set()
    for n, lleno, _, bruto, tara, *_ in TAMBORES:
        if n in vistos:
            continue
        vistos.add(n)
        queda, partes = bruto - tara, 2 if n == 15 else 6
        for j in range(partes):
            kg = queda if j == partes - 1 else (bruto - tara) // partes + az.randint(-7, 7)
            queda -= kg
            f = lleno - dt.timedelta(days=(partes - 1 - j) // 2)
            pon(c, fila, f if fila % 3 else f'{f.day}/{f.month}', APIARIOS[(n + j // 3) % 4][0], max(1, round(kg / 13)), kg, n, 'se corto la luz' if fila == 31 else '')
            fila += 1
    c.cell(fila, 1, 'suma')
    b.f(c, f'D{fila}', f'=SUM(D2:D{fila - 1})', sum(x[3] - x[4] for i, x in enumerate(TAMBORES) if i != 13))

    t = b.hoja('Tambores', (6, 14, 9, 9, 9, 11, 13, 26))
    b.titulos(t, 1, ['Nº', 'dia q se lleno', 'bruto', 'tara', 'neto', 'humedad', 'donde esta', 'nota'])
    for i, (n, lleno, dice, bruto, tara, hum, donde, nota) in enumerate(TAMBORES, 2):
        pon(t, i, n, dice or lleno, bruto, tara, None, hum, donde, nota)
        b.f(t, f'E{i}', f'=C{i}-D{i}', bruto - tara)
    t['A19'], t['E19'], t['H19'] = 'TOTAL', 3921, 'a mano, al 28/12'
    b.guardar(dest / 'COLMENAS Y TAMBORES 26-27.xlsx')

    filas = [['Tambor', 'Bruto kg', 'Tara kg', 'Neto kg', 'Humedad', 'Resultado']]
    for n, bruto, tara, hum in REMITO:
        filas.append([str(n), str(bruto), str(tara), str(bruto - tara), f'{hum:.1f} %'.replace('.', ','),
                      'DEVUELTO' if hum > 19 else 'Recibido con descuento' if hum > 18 else 'Recibido'])
    P = Paragraph
    pdf(dest / 'remito cooperativa 0418.pdf', A4, [
        P('Cooperativa Apícola del Litoral Norte', TIT), P('Remito de recepción 0418. Entrega del 22 de diciembre de 2026', SUB),
        P('Productor: Wilmar Techera. Transporte propio. Recibió: M. Ansín, sala de recepción.', CUERPO), Spacer(1, 8),
        tabla_pdf(filas, (2, 2.4, 2.4, 2.4, 2.4, 5), (1, 2, 3, 4)), Spacer(1, 10),
        P('El tambor devuelto queda a la orden del productor y se retiró en el mismo viaje. En el tambor 5 se corrigió la tara con el envase vacío.', CUERPO),
        PageBreak(), P('Condiciones de compra de la zafra 2026-2027', SUB),
        P('1. Precio: USD 2,05 por kilo neto para miel de hasta 18,0 % de humedad.', CUERPO),
        P('2. De 18,1 % a 19,0 % de humedad se pagan USD 0,10 menos por kilo.', CUERPO),
        P('3. Con más de 19,0 % no se recibe: el tambor se le devuelve al productor.', CUERPO),
        P('4. Solo se reciben tambores completos, de 280 kilos netos o más.', CUERPO),
        P('5. Valen el peso y la humedad medidos por la Cooperativa.', CUERPO),
        P('6. Se paga por transferencia a los 30 días corridos de la entrega.', CUERPO),
        P('7. Este remito no es una factura ni un certificado de calidad para terceros.', CUERPO)], 'Remito 0418', 'Remito 0418')

    texto(dest / 'mail ingeniero soja.txt', '''
De: Martín Olascoaga (Ing. Agr.)
Para: Wilmar Techera
Fecha: miércoles 30/12/2026 18:22
Asunto: Aviso de aplicación aérea, campo Etcheverry

Estimados vecinos:

El jueves 7 de enero, desde las 6:00, vamos a aplicar insecticida con avión en la soja de los potreros 4 y 5 del campo Etcheverry.

Las colmenas que estén a menos de 4 km de esos potreros tienen que estar retiradas antes de esa hora. No las vuelvan a poner hasta 72 horas después de la hora de inicio de la aplicación.

Si cambia el tiempo se cambia el día, y en ese caso les aviso por teléfono.

Saludos,
Martín
''', 'cp1252')
    texto(dest / 'cuaderno de papa pasado.txt', '''
CUADERNO DE PAPA, lo pase yo (Rosina) hasta fin de año

12/11  la tapera, 2 muertas por polilla
18 nov  el bajo la 7 con reina nueva
26/11 las moras otra muerta, quedan los cajones
a la sra cabral todavia le debemos los 36 kg de la zafra pasada!!!! llevarselos
3-12 el fierro de la prensa se rompio, lo soldo el Tito, 800 pesos
9 dic  La escuela vieja: dijo Juan de la intendencia que ahi entran hasta 80 colmenas sin problema
15-12 en casa hay 5 nucleos, todavia no son colmena
19/12  comprar azucar y tapas
22/12 entrega coperativa, se fueron 8 tambores y volvio 1
28 dic escuela vieja aparecieron 2 colmenas muertas. quemar los cajones
30/12 filtro nuevo
papa: los frascos de 1 kg estan arriba del ropero
''')
    d = documento('Calibri', 11)
    d.add_heading('Acuerdo por el monte de Las Moras', 1)
    parrafos(d, 'Entre la señora Elvira Cabral, dueña del campo, y Wilmar Techera, apicultor, se acuerda lo siguiente para la zafra 2026-2027.',
             '1. Wilmar puede tener en el monte de Las Moras hasta 60 colmenas en total.',
             '2. Como pago le entrega a la señora Cabral un kilo de miel, en frasco, por cada colmena viva que haya en el monte el 1 de enero de 2027. Se entrega antes del 31 de enero.',
             '3. Para traer o para sacar colmenas le avisa a la señora Cabral a más tardar el día antes, porque hay que encerrar los caballos.',
             '4. La portera queda siempre cerrada. En verano no se prende el ahumador sin un balde de agua al lado.',
             '5. Si la señora vende el campo, avisa con sesenta días.',
             'Firmado en Young, el 2 de octubre de 2026.')
    guardar_docx(d, dest / 'Acuerdo monte Las Moras.docx')


# ═════════════════════════════ 2. Roxana (Oruro, Bolivia) ═════════════════════════════

TROPA = {
    'Varones': {'S': ['Quispe Mamani Brayan', 'Gutiérrez Loza Dylan'],
                'M': ['Poma Chura Kevin', 'Flores Ticona Álvaro', 'Canaviri Rojas Josué', 'Mollo Villca Rubén', 'Arce Tapia Cristhian', 'Lazarte Colque Iván', 'Vargas Nina Grover'],
                'L': ['Choquetopa Luna Edwin', 'Huarachi Soto Limbert', 'Zenteno Cruz Marco', 'Apaza Condori Ronald', 'Fuentes Marca Omar', 'Ocaña Silva Gonzalo'],
                'XL': ['Barrientos Paco Willy', 'Morales Ayma Freddy']},
    'Cholitas': {'S': ['Flores Canqui Camila', 'Rocha Terrazas Wendy', 'Veizaga Lima Carla', 'Tola Fernández Micaela', 'Mejía Ayma Paola', 'Cáceres Ibarra Lucía'],
                 'M': ['Choque Villca Daniela', 'Mamani Quiroga Marisol', 'Ledezma Vega Adriana', 'Condori Arias Shirley', 'Paredes Solíz Natalia', 'Nina Callisaya Gabriela', 'Orellana Pinto Fabiola', 'Escobar Luna Verónica'],
                 'L': ['Lafuente Rojas Patricia', 'Torrico Mejía Silvia', 'Huanca Flores Elizabeth', 'Rivero Soto Janeth'],
                 'XL': ['Aguilar Mendoza Teresa']},
    'Machas': {'S': ['Colque Huayta Nayeli', 'Salinas Rocha Melany'], 'M': ['Cruz Mamani Rocío', 'Villca Poma Andrea', 'Tapia Loza Brenda'],
               'L': ['Zárate Nina Jhoselyn', 'Martínez Copa Claudia', 'Ramos Quispe Noemí']},
    'Estandarte': {'M': ['Alvarado Ríos Miriam'], 'L': ['Peñaranda Cortez Sonia']},
}
RETIRADA, NUEVA = 'Mamani Poma Lizeth', 'Salinas Rocha Melany'
NACIO = {'Quispe Mamani Brayan': D(2010, 8, 14), 'Gutiérrez Loza Dylan': D(2009, 2, 9), 'Flores Canqui Camila': D(2009, 3, 3),
         'Colque Huayta Nayeli': D(2011, 11, 27), 'Ledezma Vega Adriana': D(2009, 2, 4), RETIRADA: D(2010, 5, 21)}
ESCRITO = {'Quispe Mamani Brayan': '14/08/2010', 'Gutiérrez Loza Dylan': '09/02/2009', 'Flores Canqui Camila': '3 de marzo de 2009', 'Ledezma Vega Adriana': '04/02/2009'}
ANTES = {'Poma Chura Kevin': 'L', 'Veizaga Lima Carla': 'M', 'Torrico Mejía Silvia': 'M', 'Villca Poma Andrea': 'S'}
PRECIO = {'Varones': 1680, 'Machas': 1590, 'Cholitas': 1420, 'Estandarte': 1180}
XL = 90
CUOTA = 1200
SIN_TILDE = str.maketrans('áéíóúñÁÉÍÓÚÑ', 'aeiounAEIOUN')


def roxana():
    az = random.Random(SEMILLA + 2)
    dest = carpeta('roxana')
    gente = [(n, bl, t) for bl, ts in TROPA.items() for t, ns in ts.items() for n in ns]
    gente.append((RETIRADA, 'Cholitas', 'M'))
    az.shuffle(gente)
    gente.sort(key=lambda g: g[0] == NUEVA)
    ficha = {n: (NACIO.get(n) or D(az.randint(1987, 2005), az.randint(1, 12), az.randint(1, 28)), 70000000 + az.randint(1000000, 9999999), f'{az.randint(3000000, 7999999)} OR') for n, _, _ in gente}
    obs = {RETIRADA: 'SE RETIRÓ 18 dic', NUEVA: 'entró 20 dic', 'Mamani Quiroga Marisol': 'guía', 'Choquetopa Luna Edwin': 'guía', 'Cruz Mamani Rocío': 'guía', 'Fuentes Marca Omar': 'viene de Llallagua los viernes'}
    b = Libro()
    l = b.hoja('Lista', (6, 32, 13, 20, 8, 13, 14, 30))
    b.titulos(l, 1, ['N°', 'APELLIDOS Y NOMBRES', 'BLOQUE', 'F. NAC', 'talla', 'Celular', 'C.I.', 'obs'])
    filas = [(n, bl, ESCRITO.get(n) or (ficha[n][0] if i % 4 else ficha[n][0].isoformat() if i % 8 else f'{ficha[n][0].day} {MES3[ficha[n][0].month - 1]} {ficha[n][0].year}'), t, *ficha[n][1:], obs.get(n, '')) for i, (n, bl, t) in enumerate(gente)]
    n0 = next(i for i, f in enumerate(filas) if f[0].startswith('Colque Huayta'))
    filas.insert((n0 + 19) % 44, ('COLQUE HUAYTA NAYELY', 'Machas', '27/11/2011', 'S', *ficha['Colque Huayta Nayeli'][1:], ''))
    for i, f in enumerate(filas, 2):
        pon(l, i, i - 1, *f)

    qr_ene = {'Poma Chura Kevin': (D(2027, 1, 2), 'RUTH CHURA DE POMA', '2da cuota kevin', 1200), 'Lazarte Colque Iván': (D(2027, 1, 3), 'IVAN LAZARTE COLQUE', 'cuota 2 ivan, debo 200', 1000)}
    libres = [n for n, _, _ in gente if n not in qr_ene and n not in (RETIRADA, NUEVA, 'Rocha Terrazas Wendy', 'Morales Ayma Freddy')]
    az.shuffle(libres)
    qr = libres[:19]
    efectivo = [RETIRADA] + libres[19:27], [NUEVA] + libres[27:34]
    segunda = {**{n: CUOTA for n in qr + efectivo[0] + efectivo[1] + ['Rocha Terrazas Wendy']}, 'Morales Ayma Freddy': 600}
    c = b.hoja('Cuotas', (32, 12, 12, 12, 12, 12, 26))
    b.titulos(c, 1, ['APELLIDOS Y NOMBRES', '1ra (nov)', '2da (dic)', '3ra (ene)', 'PAGADO', 'DEBE', 'nota'])
    for i, (n, _, _) in enumerate(gente, 2):
        pon(c, i, n, CUOTA, segunda.get(n), None, None, None, 'retirada' if n == RETIRADA else 'la mitad, el resto en enero' if n == 'Morales Ayma Freddy' else '')
        b.f(c, f'E{i}', f'=SUM(B{i}:D{i})', CUOTA + segunda.get(n, 0))
        b.f(c, f'F{i}', f'=3600-E{i}', 3600 - CUOTA - segunda.get(n, 0))
    fin = len(gente) + 2
    c.cell(fin, 1, 'TOTAL')
    b.f(c, f'E{fin}', f'=SUM(E2:E{fin - 1})', CUOTA * len(gente) + sum(segunda.values()))

    dias = sorted(D(2026, 12, az.randint(7, 28)) for _ in qr)
    corto = lambda n: ' '.join((n.split()[0], n.split()[2]))
    movs = [(D(2026, 11, 15), 'efectivo ensayo, 20 primeras cuotas', 20 * CUOTA, 0), (D(2026, 11, 20), 'inscripción a la Asociación', 0, 4500),
            (D(2026, 11, 22), 'efectivo ensayo, 15 primeras cuotas', 15 * CUOTA, 0), (D(2026, 11, 29), 'efectivo ensayo, 11 primeras cuotas', 11 * CUOTA, 0),
            (D(2026, 11, 30), 'BANDA primer pago', 0, 31200), (D(2026, 12, 4), 'local de ensayos nov y dic', 0, 2400), (D(2026, 12, 6), 'kermés, lo que quedó', 3480, 0),
            (D(2026, 12, 10), 'sonido', 0, 1350), (D(2026, 12, 13), 'efectivo ensayo, 9 segundas cuotas', 9 * CUOTA, 0), (D(2026, 12, 14), 'muestra de tela', 0, 480),
            (D(2026, 12, 19), 'refrigerio ensayo', 0, 735), (D(2026, 12, 20), 'efectivo ensayo, 8 segundas cuotas', 8 * CUOTA, 0), (D(2026, 12, 20), '1ra cuota Salinas Melany', CUOTA, 0),
            (D(2026, 12, 21), 'media cuota Morales Freddy', 600, 0), (D(2026, 12, 28), 'sombreros y cascabeles, pagado todo', 0, 6000),
            (D(2026, 12, 29), 'QR 2da cuota Rocha Wendy', CUOTA, 0)]
    movs += [(f, f'QR 2da cuota {corto(n)}', CUOTA, 0) for f, n in zip(dias, qr)]
    movs.sort(key=lambda m: m[0])
    k = b.hoja('Caja', (13, 40, 12, 12, 13, 26))
    b.titulos(k, 1, ['fecha', 'detalle', 'ENTRA', 'SALE', 'SALDO', ''])
    saldo = 0
    for i, (f, que, entra, sale) in enumerate(movs, 2):
        saldo += entra - sale
        pon(k, i, f if i % 5 else f'{f.day} {MES3[f.month - 1]}', que, entra or None, sale or None)
        b.f(k, f'E{i}', f'=C{i}-D{i}' if i == 2 else f'=E{i - 1}+C{i}-D{i}', saldo)
    k['F18'] = 'contado a mano: 38.000 y pico'
    b.guardar(dest / 'FRATERNOS CENTELLA 2027.xlsx')

    sale = io.StringIO(newline='')
    w = csv.writer(sale, delimiter=';')
    w.writerow(['nombre', 'bloque', 'talla'])
    vieja = [(n, bl, ANTES.get(n, t)) for n, bl, t in sorted(gente) if n != NUEVA]
    w.writerows(vieja)
    (dest / 'tallas para el bordador 12-dic.csv').write_bytes(sale.getvalue().encode('utf-8-sig'))

    filas = [(f, az.choice(['LOZA', 'MARCA', 'ROJAS', 'SOTO']) and (n if j % 3 else f"{az.choice(['Rosa', 'Juana', 'Félix', 'Martha', 'Elías'])} {n.split()[0]}"), n, j) for j, (f, n) in enumerate(zip(dias, qr))]
    movqr = [(f, quien.upper().translate(SIN_TILDE), f"{['2da cuota', 'cuota 2', 'caporales dic'][j % 3]} {n.split()[2].lower().translate(SIN_TILDE)}", 'ABONADO', CUOTA) for f, quien, n, j in filas]
    movqr += [(D(2026, 12, 29), 'MARCELO ROCHA TERRAZAS', '2da cuota wendy', 'REVERTIDO', CUOTA), *[(f, quien, glosa, 'ABONADO', bs) for f, quien, glosa, bs in qr_ene.values()]]
    sale = io.StringIO(newline='')
    w = csv.writer(sale, delimiter=';')
    w.writerow(['FECHA', 'HORA', 'ORDENANTE', 'IMPORTE BS', 'GLOSA', 'ESTADO', 'NRO TRANSACCIÓN'])
    for f, quien, glosa, estado, bs in sorted(movqr):
        w.writerow([f.strftime('%d/%m/%Y'), f'{az.randint(7, 22):02d}:{az.randint(0, 59):02d}', quien, f'{bs},00', glosa, estado, az.randint(10**9, 10**10 - 1)])
    (dest / 'extracto QR dic y ene.csv').write_bytes(sale.getvalue().encode('cp1252'))

    cuenta = {bl: sum(1 for _, x, _ in vieja if x == bl) for bl in PRECIO}
    grandes = sum(1 for *_, t in vieja if t == 'XL')
    viejo = sum(PRECIO[bl] * n for bl, n in cuenta.items()) + XL * grandes
    P = Paragraph
    m = lambda x: f'{x:,}'.replace(',', '.')
    nombre = {'Varones': 'Traje de varón', 'Machas': 'Traje de macha', 'Cholitas': 'Traje de cholita', 'Estandarte': 'Traje de estandarte'}
    pdf(dest / 'Proforma bordados.pdf', LETTER, [
        P('Bordados Fermín Achá', TIT), P('Proforma 61, del 14 de diciembre de 2026', SUB), P('Para: Fraternidad Caporales Centella Andina. Carnaval 2027.', CUERPO), Spacer(1, 6),
        tabla_pdf([['Traje', 'Precio Bs', 'Cantidad', 'Importe Bs']] + [[nombre[bl], m(p), str(cuenta[bl]), m(p * cuenta[bl])] for bl, p in PRECIO.items()]
                  + [['Recargo por talla XL', m(XL), str(grandes), m(XL * grandes)], ['TOTAL', '', '', m(viejo)]], (6, 3, 3, 3.5), (1, 2, 3)), Spacer(1, 8),
        P('Cantidades según la lista de tallas del 12 de diciembre. El total final sale de la lista definitiva.', CUERPO), PageBreak(), P('Condiciones', SUB),
        P('1. La lista definitiva se recibe hasta el miércoles 6 de enero a mediodía. Después, cada cambio de talla cuesta Bs 150.', CUERPO),
        P('2. Adelanto: la mitad del total, con la lista definitiva o a más tardar el viernes 8 de enero. La otra mitad, al entregar.', CUERPO),
        P('3. Entrega de los trajes: viernes 29 de enero de 2027.', CUERPO), P('4. El arreglo de un traje ya cortado se cobra aparte.', CUERPO)], 'Proforma 61', 'Proforma 61')

    d = documento('Times New Roman', 11)
    d.add_heading('Contrato de la banda', 1)
    parrafos(d, 'La Fraternidad Caporales Centella Andina, representada por su presidente, Hernán Villarroel, contrata a la Banda Súper Estaño para el Carnaval de Oruro 2027.',
             'PRIMERA. La Banda toca con 55 músicos en el último convite, el domingo 31 de enero, y en la Entrada, el sábado 6 de febrero de 2027.',
             'SEGUNDA. El precio total es de Bs 78.000. Se paga el 40 % a la firma, el 30 % hasta el viernes 8 de enero de 2027 y el 30 % restante el día de la Entrada, antes de ingresar.',
             'TERCERA. Si el segundo pago se atrasa más de tres días, la Banda queda libre de tomar otro contrato.',
             'CUARTA. La hora de ingreso prevista es las 11:30. El recorrido se calcula en seis horas. La Banda y los fraternos se concentran dos horas antes del ingreso.',
             'QUINTA. El día de la Entrada la Banda toca hasta las 19:30. Cada hora o fracción de hora después de las 19:30 se paga a Bs 1.400.',
             'SEXTA. La Fraternidad pone el almuerzo. Si el ingreso es después de las 14:00, pone también la cena de los músicos, a Bs 25 por persona.',
             'SÉPTIMA. El transporte de los instrumentos corre por cuenta de la Banda.', 'Oruro, 30 de noviembre de 2026.')
    guardar_docx(d, dest / 'contrato banda firmado.docx')
    d = documento('Arial', 10.5)
    d.add_heading('Reglamento interno', 1)
    parrafos(d, 'Fraternidad Caporales Centella Andina. Aprobado en asamblea el 25 de octubre de 2026.',
             '1. Son fraternos quienes se inscriben y pagan sus cuotas.', '2. La cuota del Carnaval 2027 es de Bs 3.600, en tres pagos de Bs 1.200: 30 de noviembre, 30 de diciembre y 20 de enero.',
             '3. Quien no tenga pagada la segunda cuota no recibe su traje hasta ponerse al día.', '4. Tres faltas seguidas al ensayo sin aviso se tratan en directiva.',
             '5. Quien tenga menos de 18 años el día de la Entrada presenta, hasta el 15 de enero, una autorización firmada por su padre, su madre o su tutor.',
             '6. Los guías responden por su bloque y por la puntualidad.',
             '7. Quien se retire hasta el 15 de diciembre recupera lo pagado, menos Bs 300 de inscripción. A quien se retire después del 15 de diciembre no se le devuelve la primera cuota, y de la segunda se le devuelve la mitad.',
             '8. No se consume alcohol en los ensayos.', '9. La plata de la fraternidad no se presta a nadie, tampoco a la directiva. Todo gasto se anota en la caja el mismo día, con recibo.',
             '10. La directiva se reúne cada segundo viernes del mes.')
    guardar_docx(d, dest / 'Reglamento interno.docx')


# ═════════════════════════════ 3. Marjorie (Antigonish, Canadá) ═════════════════════════════

GASTOS = [  # fecha, a quién, de qué, cuánto, quién pagó, nota
    (D(2026, 11, 10), 'Harbour Funeral Home', 'deposit', 2000.00, 'MP', ''), (D(2026, 11, 12), 'Main Street Florist', 'flowers', 184.30, 'MP', ''),
    (D(2026, 11, 13), 'Lochaber Hall', 'reception', 350.00, 'MP', 'cash, receipt in envelope'), (D(2026, 11, 13), 'Co-op', 'sandwiches and tea', 212.86, 'MP', ''),
    (D(2026, 11, 16), 'The weekly paper', 'obituary', 276.00, 'MP', ''), (D(2026, 11, 20), 'Harbour Funeral Home', 'balance', 5640.00, 'Estate', ''),
    (D(2026, 11, 24), 'Power company', 'October', 143.17, 'Estate', ''), (D(2026, 11, 27), 'Veterinary clinic', 'Skipper, shots', 128.80, 'MP', ''),
    (D(2026, 12, 1), 'Locksmith', 'new lock, back door', 96.60, 'MP', ''), (D(2026, 12, 3), 'Telephone', 'November', 61.24, 'Estate', ''),
    (D(2026, 12, 7), 'Highland Fuels', 'furnace oil', 482.55, 'MP', ''), (D(2026, 12, 8), 'Highland Fuels', 'furnace oil', 482.55, 'MP', 'VOID, I entered it twice'),
    (D(2026, 12, 10), 'Tracadie Monument Works', 'deposit on the stone', 1000.00, 'MP', ''), (D(2026, 12, 14), 'Probate Court', 'filing fee', 435.50, 'Estate', ''),
    (D(2026, 12, 15), 'Home insurance', 'to March', 318.00, 'Estate', ''), (D(2026, 12, 18), 'Marjorie Pottie', 'part of what I am owed', 1500.00, 'Estate', 'cheque to me'),
    (D(2026, 12, 21), 'Power company', 'November', 158.92, 'Estate', ''), (D(2026, 12, 22), 'Angus Chisholm', 'snow clearing', 90.00, 'MP', ''),
    (D(2026, 12, 29), 'Post office', 'postage and copies', 47.15, 'MP', ''), (D(2027, 1, 2), 'County dump', 'two loads', 65.00, 'MP', ''),
]
POR_PAGAR = [(D(2027, 1, 20), 'Power company', 'final bill', 186.42), (D(2027, 1, 29), 'County', 'property tax', 264.08), (D(2027, 1, 31), 'Ms. Landry', 'first account', 1437.50)]
CORRIENTE, AHORRO, AHORRO_HOY = 11482.17, 23960.55, 24012.30


def ingles(f):
    return f'{f:%B} {f.day}, {f.year}'


def marjorie():
    az = random.Random(SEMILLA + 3)
    dest = carpeta('marjorie')
    P = Paragraph
    pdf(dest / "Hugh's will, copy.pdf", LETTER, [
        P('Last Will of Hugh Allan Pottie', TIT),
        P('This is the last will of me, HUGH ALLAN POTTIE, of Lochaber, in the County of Antigonish, Nova Scotia, born on March 14, 1952. I cancel every will I made before this one.', CUERPO),
        P('1. I name my sister, Marjorie Pottie, as my executor.', CUERPO), P('2. My debts and the cost of my funeral are to be paid first.', CUERPO),
        P('3. I give my truck to my nephew, Ewan Kennedy.', CUERPO), P('4. I give my fiddle, with its case and bow, to my niece, Catriona Kennedy. It was her grandfather\'s and she knows why.', CUERPO),
        P('5. I give $1,500 to my neighbour, Angus Chisholm, for the care of my dog, Skipper.', CUERPO), P('6. I give $2,000 to the Lochaber Volunteer Fire Department.', CUERPO), PageBreak(),
        P('7. Everything else I own is to be divided into three equal shares: one for my sister Marjorie, one for my niece Catriona and one for my nephew Ewan.', CUERPO),
        P('8. On May 3, 2024 I lent Ewan $6,000. Whatever he has not paid back on the day I die is to be counted as part of what is divided under clause 7, and is to be taken off his share.', CUERPO),
        P('9. If one of the three dies before me, that share is divided between the other two.', CUERPO), P('Signed at Antigonish on September 9, 2024, before two witnesses.', CUERPO)], 'Will of Hugh Allan Pottie', 'Will')

    lineas = ['HUGH ALLEN POTTIE', 'March 14, 1952 \u2013 November 9, 2026', 'He always left the porch light on']
    letras = sum(len(x.replace(' ', '')) for x in lineas)
    marco = Table([[P(x, CENTRO)] for x in lineas], colWidths=[13 * cm])
    marco.setStyle(TableStyle([('BOX', (0, 0), (-1, -1), 1.5, colors.black), ('TOPPADDING', (0, 0), (-1, -1), 10), ('BOTTOMPADDING', (0, 0), (-1, -1), 10)]))
    pdf(dest / 'stone proof no 2.pdf', LETTER, [
        P('Tracadie Monument Works', TIT), P('Proof no. 2, December 30, 2026. Upright stone, grey granite. For: M. Pottie', SUB), Spacer(1, 14), marco, Spacer(1, 16),
        P(f'Characters on this proof: {letras} of the 70 included. Letters, figures and punctuation marks count. Spaces do not.', CUERPO),
        P('Price: $2,850.00, with up to 70 characters. Each character over 70 is $8.50. Sales tax of 14% is added to everything.', CUERPO),
        P('Please read every letter. Corrections are free until Thursday, January 7, 2027. After that day the stone is cut as shown, and a cut letter cannot be put back.', CUERPO),
        P('R. Boudreau', CUERPO)], 'Proof no. 2', 'Proof')

    b = Libro()
    a = b.hoja('What he had', (30, 26, 16, 14, 52))
    a['A1'] = "HUGH'S ESTATE, kept by M. Pottie"
    b.titulos(a, 3, ['What', 'Where', 'Nov 8, 2026', 'Today', 'Note'])
    estate = round(sum(g[3] for g in GASTOS if g[4] == 'Estate'), 2)
    filas = [('Chequing account', 'credit union', CORRIENTE, None, 'the estate account since December'), ('Savings account', 'credit union', AHORRO, AHORRO_HOY, ''),
             ('Tax-free savings account', 'credit union', 18250.00, 18250.00, 'he named Catriona on the form. Goes straight to her, NOT the estate (Ms. Landry)'),
             ('Truck, 2017', 'yard', 14500.00, 14500.00, 'dealer\'s figure for November'), ('Boat and trailer', 'Angus\'s barn', 3200.00, 3200.00, ''),
             ('Fiddle', 'parlour', 4000.00, 4000.00, 'appraised by letter, Nov 30'), ('Things in the house, not the fiddle', 'house', 2350.00, 2350.00, ''),
             ('Loan to Ewan', '', 6000.00, 6000.00, 'less whatever he has paid back, look it up')]
    for i, f in enumerate(filas, 4):
        pon(a, i, *f)
        a[f'C{i}'].number_format = a[f'D{i}'].number_format = '#,##0.00'
    hasta = len(GASTOS) + 1
    b.f(a, 'D4', f"=C4-SUMIF('Bills'!E2:E{hasta},\"Estate\",'Bills'!D2:D{hasta})", round(CORRIENTE - estate, 2), '#,##0.00')
    a['A13'], a['C13'], a['E13'] = 'total, roughly', 83000, 'guessed in November, before I had the letters'
    g = b.hoja('Bills', (14, 28, 26, 12, 12, 30))
    b.titulos(g, 1, ['date', 'to', 'what for', 'amount', 'paid by', 'note'])
    for i, (f, *resto) in enumerate(GASTOS, 2):
        pon(g, i, f if i % 3 else ingles(f), *resto)
        g[f'D{i}'].number_format = '#,##0.00'
        if isinstance(g[f'A{i}'].value, dt.date):
            g[f'A{i}'].number_format = 'yyyy-mm-dd'
    g['C24'], g['D24'], g['F24'] = 'owed to me', round(sum(x[3] for x in GASTOS if x[4] == 'MP'), 2), 'added up by hand, before Christmas'
    p = b.hoja('Still to pay', (14, 24, 22, 12))
    b.titulos(p, 1, ['due', 'to', 'what for', 'amount'])
    for i, f in enumerate(POR_PAGAR, 2):
        pon(p, i, *f)
        p[f'A{i}'].number_format, p[f'D{i}'].number_format = 'yyyy-mm-dd', '#,##0.00'
    b.f(p, 'D6', '=SUM(D2:D4)', round(sum(x[3] for x in POR_PAGAR), 2), '#,##0.00')
    b.guardar(dest / 'estate ledger.xlsx')

    movs = []
    for anio, mes in [(2025, m) for m in range(1, 13)] + [(2026, m) for m in range(1, 12)]:
        movs += [(D(anio, mes, 3), 'POWER BILL PAYMENT', -round(az.uniform(88, 176), 2)), (D(anio, mes, 6), 'CO-OP GROCERY', -round(az.uniform(61, 148), 2))]
        if (anio, mes) < (2026, 11):
            movs += [(D(anio, mes, 12), 'TELEPHONE', -61.24), (D(anio, mes, 19), 'CO-OP GROCERY', -round(az.uniform(58, 139), 2)), (D(anio, mes, 24), 'FUEL', -round(az.uniform(45, 92), 2)),
                     (D(anio, mes, 27), 'PENSION DEPOSIT', 2148.60), (D(anio, mes, 28), 'TRANSFER TO SAVINGS', -az.choice([1200.0, 1350.0, 1500.0]))]
    movs += [(D(2025, 6, 12), 'E-TRANSFER FROM E KENNEDY', 1000.0), (D(2025, 9, 2), 'E-TRANSFER FROM E KENNEDY', 1000.0), (D(2026, 2, 16), 'E-TRANSFER FROM E KENNEDY', 500.0),
             (D(2026, 2, 18), 'RETURNED ITEM E KENNEDY', -500.0), (D(2025, 11, 20), 'CHEQUE 112 HALL DUES', -40.0), (D(2026, 5, 11), 'CHEQUE 115 A CHISHOLM HAY', -220.0),
             (D(2026, 9, 14), 'CHEQUE 118 D RANKIN MOTOR', -900.0), (D(2026, 10, 9), 'CHEQUE 119 FIDDLE STRINGS', -64.35)]
    movs.sort(key=lambda m: m[0])
    saldo = round(CORRIENTE - sum(m[2] for m in movs), 2)
    sale = io.StringIO(newline='')
    w = csv.writer(sale)
    w.writerow(['Date', 'Description', 'Withdrawals', 'Deposits', 'Balance'])
    w.writerow([D(2025, 1, 1).strftime('%m/%d/%Y'), 'OPENING BALANCE', '', '', f'{saldo:.2f}'])
    for f, que, v in movs:
        saldo = round(saldo + v, 2)
        w.writerow([f.strftime('%m/%d/%Y'), que, f'{-v:.2f}' if v < 0 else '', f'{v:.2f}' if v > 0 else '', f'{saldo:.2f}'])
    (dest / "Hugh chequing 2025 2026.csv").write_bytes(sale.getvalue().encode('utf-8'))

    texto(dest / 'message from Ewan.txt', '''
From: Ewan Kennedy
To: Aunt Marjorie
Date: Saturday, January 2, 2027 9:41 PM
Subject: the estate

Hi Aunt Marjorie,

Happy New Year. I hope you are getting some rest.

I've been going over the loan. I paid Uncle Hugh back 2,500 of it by e-transfer, two of a thousand and one of five hundred, so it isn't the full amount any more. I wanted you to have that right.

We have found a house. If I could have my share by the end of January it would make all the difference for the down payment. I know you're doing your best with all of it.

And I'd love to have the fiddle. I'm the one who plays, and I used to play it with him.

Love,
Ewan
''')
    d = documento('Garamond', 11.5)
    d.sections[0].page_width, d.sections[0].page_height = Cm(21.59), Cm(27.94)
    parrafos(d, 'M. Landry, Barrister and Solicitor', 'December 16, 2026', 'Re: Estate of Hugh Allan Pottie, who died on November 8, 2026', 'Dear Marjorie,',
             'Thank you for coming in. Here is what I need from you, and what I need you not to do.',
             '1. Please send me an inventory by Friday, January 8. List everything Hugh owned on the day he died, with what it was worth on that day, not what it is worth now. Include any money that was owed to him. '
             'Anything that goes straight to a person he named on a form belongs on a separate list, outside the total. If you do not know what something is worth, write that you do not know. Please do not guess.',
             '2. Do not pay anyone a share, or part of one, until I tell you in writing that you may. The notice to creditors runs until June 16, 2027. If you pay early and a debt turns up afterwards, you may have to cover it yourself.',
             '3. If someone says that Hugh owed them money, ask them to put it in writing and send it to me. Please do not pay anyone at the door, however honest they look.',
             '4. Keep every receipt, including the small ones. The estate owes you what you have paid on its behalf.', 'Yours truly,', 'M. Landry')
    guardar_docx(d, dest / 'letter from Ms Landry Dec 16.docx')
    d = documento('Garamond', 11.5)
    d.sections[0].page_width, d.sections[0].page_height = Cm(21.59), Cm(27.94)
    d.add_heading('What is in the house, and who has asked for it', 1)
    cosas = [('Fiddle, case and bow', 'parlour', 'Ewan', 'he plays'), ("Father's mantel clock", 'parlour', 'Catriona', 'does not go'), ('Two quilts', 'front bedroom', 'me', ''), ('Records, four boxes', 'parlour', 'Ewan', ''),
             ('Kitchen table', 'kitchen', '', 'too big for anybody'), ('Snowshoes', 'porch', 'Catriona', ''), ('Tools', 'shed', 'Angus?', 'ask him'), ('Photographs', 'everywhere', 'all of us', 'copy them first'),
             ('Radio', 'kitchen', 'me', ''), ('Chest freezer', 'cellar', '', 'EMPTY IT')]
    tabla_docx(d, [('What', 'Where', 'Who asked', 'Note'), *cosas], (6, 4, 3, 4))
    d.add_paragraph('I have not looked in the back bedroom cupboard yet.')
    guardar_docx(d, dest / 'what is in the house.docx')


# ═════════════════════════════ 4. Gráinne (Athlone, Irlanda) ═════════════════════════════

SEMANA5 = [(33, D(2027, 1, 5), (19, 0), 'Green', ''), (34, D(2027, 1, 6), (10, 30), 'Red', 'schools'), (35, D(2027, 1, 6), (14, 30), 'Green', 'was 2.00'),
           (36, D(2027, 1, 7), (10, 30), 'Red', 'schools'), (37, D(2027, 1, 7), (19, 0), 'Green', 'was 7.30'), (38, D(2027, 1, 8), (19, 0), 'Red', ''),
           (39, D(2027, 1, 9), (14, 0), 'Green', ''), (40, D(2027, 1, 9), (19, 0), 'Red', 'LAST ONE, then get-out')]
NINOS = {'Red': ['Aoibhín Tuohy', 'Cathal Nolan', 'Saoirse Egan', 'Oisín Farrell', 'Méabh Kilduff', 'Tadhg Rohan', 'Ella Quigley', 'Fionn Geoghegan'],
         'Green': ['Saoirse Fallon', 'Cian Hanley', 'Róisín Keogh', 'Darragh Moran', 'Kate Lennon', 'Senan Rushe', 'Clodagh Byrne', 'Rían Cox']}
STOCK = [('Confetti cannons', 2, 4, 13, 'loads'), ('Slosh, litres', 3, 3, 22, 'made Sunday, keeps the week'), ('Haze fluid, litres', 0.5, 0.5, 5, ''), ('Golden eggs, breakable', 1, 1, 10, ''),
         ('Magic beans, bags', 1, 1, 9, ''), ('AA batteries for the mics', 8, 8, 60, 'new every show'), ('Gaffer tape, rolls', 0.5, 1, 6, 'hide it from LX'), ('Sweets to throw, kg', 2, 3, 18, '')]
INFORMES = [  # función, día, hora anunciada, sube, baja 1, sube 2, baja, total garabateado, público, notas
    (25, D(2026, 12, 29), '2.00', '2:03', '3:11', '3:32', '4:24', '2.21', 388, 'Saoirse Fallon lost a shoe in the market scene. Shoe found in the well.'),
    (26, D(2026, 12, 29), '7.00', '7:02', '8:08', '8:29', '9:20', '2.18', 402, 'LX cue 41 late, my fault.'),
    (27, D(2026, 12, 30), '2.00', '2:04', '3:12', '3:33', '4:24', '2.10', 371, 'Tadhg Rohan waved at his granny. Twice.'),
    (28, D(2026, 12, 30), '7.00', '7:03', '8:09', '8:29', '9:20', '2.17', 409, 'Good house, loud.'),
    (29, D(2026, 12, 31), '2.00', '2:02', '3:19', '3:40', '4:32', '2.30', 356, 'Beanstalk jammed at 2:41. Held 11 minutes, house lights up, Fergus sang to them. Fixed by Des with a broom.'),
    (30, D(2027, 1, 2), '2.00', '2:05', '3:11', '3:31', '4:21', '2.16', 395, 'Short interval, bar was quiet.'),
    (31, D(2027, 1, 2), '7.00', '7:04', '8:13', '8:35', '9:26', '2.22', 338, 'Standing at the end.'),
    (32, D(2027, 1, 3), '3.00', '3:02', '4:09', '4:30', '5:21', '2.19', 412, 'FOH correction for last night: the house was 383, not 338. Full house today.')]
CAJA = [  # fecha escrita como salga, qué, entra, sale, nota
    ('01/12', 'float from Bríd', '200', '', ''), ('01/12', 'safety pins, thread', '', '8.40', ''), ('2 Dec', 'milk, tea, biscuits', '', '11.25', ''), ('03/12', 'gaffer tape x2', '', '23.80', ''),
    ('03/12', 'gaffer tape x2', '', '23.80', 'VOID, in twice'), ('05/12', 'AA batteries', '', '17.99', ''), ('6 Dec', 'parking, the van', '', '6.00', ''), ('2026-12-08', 'hairspray, grips', '', '14.65', ''),
    ('10/12', 'throat sweets', '', '4.50', ''), ('10/12', 'taxi, the wig to Mullingar', '', '28.00', "don't ask"), ('12/12', 'top up', '150', '', ''), ('13 Dec', 'stuff for the slosh', '', '9.90', ''),
    ('15/12', 'plasters, ice packs', '', '19.35', ''), ('2026-12-16', 'milk', '', '2.30', ''), ('18/12', 'birthday cake, Red team', '', '16,50', ''), ('19/12', 'glow tape', '', '12.75', ''),
    ('20 Dec', 'lunch, chaperones', '', '34.20', ''), ('22/12', 'bulbs for the mirrors', '', '13.60', ''), ('23/12', 'bulbs back, wrong fitting', '13.60', '', ''), ('27/12', 'top up', '150', '', ''),
    ('28/12', 'safety pins', '', '3.80', ''), ('29 Dec', 'glue, cow eyelashes', '', '7.45', ''), ('2026-12-29', 'milk, tea', '', '5.15', ''), ('30/12', 'Fergus, borrowed', '', '20.00', 'IOU in tin'),
    ('30/12', "dry cleaning, giant's coat", '', '26.00', ''), ('31/12', 'sweets, ran out', '', '31.20', ''), ('02/01', 'Fergus paid back', '20.00', '', ''), ('2 Jan', 'throat sweets', '', '4.50', ''),
    ('03/01', 'pizza between shows', '', '38.70', '')]


def grainne():
    az = random.Random(SEMILLA + 4)
    dest = carpeta('grainne')
    HORA = 'h:mm AM/PM'
    b = Libro()
    s = b.hoja('Week 5', (8, 12, 12, 11, 11, 10, 9, 26))
    s['A1'], s['A2'] = 'JACK week 5 REVISED 30 Dec', 'Company gets 60 clear minutes from curtain down to the next half. No exceptions. Bríd'
    b.titulos(s, 4, ['Show', 'Day', 'Date', 'Up', 'The half', 'Kids', 'Sold', 'Notes'])
    for i, (n, f, (h, mi), equipo, nota) in enumerate(SEMANA5, 5):
        pon(s, i, n, f'{f:%A}', f, None, None, equipo, az.randint(231, 398), nota)
        s[f'D{i}'] = dt.time(h, mi)
        s[f'D{i}'].number_format = HORA
        b.f(s, f'E{i}', f'=D{i}-TIME(0,35,0)', (h * 60 + mi - 35) / 1440, HORA)
    s['A13'], s['G13'] = 'sold', None
    b.f(s, 'G13', '=SUM(G5:G12)', sum(s[f'G{i}'].value for i in range(5, 13)))
    k = b.hoja('Children', (14, 14, 13, 9, 14, 14, 9, 9))
    b.titulos(k, 1, ['First name', 'Surname', 'born', 'team', 'mam/dad', 'mobile', 'wk 4', 'wk 5'])
    ninos = [(n, e) for e, ns in NINOS.items() for n in ns]
    for i, (n, e) in enumerate(ninos, 2):
        nac = D(az.randint(2013, 2017), az.randint(1, 12), az.randint(1, 28))
        pon(k, i, *n.split(), nac if i % 4 else f'{nac.day} {nac:%b} {nac.year}', e, az.choice(['Sinéad', 'Paul', 'Áine', 'Declan', 'Maeve', 'Noel']), f'08{az.randint(5, 9)} 555 {az.randint(1000, 9999)}', 4)
        b.f(k, f'H{i}', f"=COUNTIF('Week 5'!F5:F12,D{i})", 4)
    t = b.hoja('Stock', (28, 11, 11, 14, 30))
    b.titulos(t, 1, ['what', 'per show', 'last night', 'in the box Sun', 'note'])
    for i, f in enumerate(STOCK, 2):
        pon(t, i, *f)
    c = b.hoja('Company', (22, 22, 22, 44))
    b.titulos(c, 1, ['what', 'who', 'cover', 'note'])
    for i, f in enumerate([('Dame Trott', 'Fergus Daly', 'Donal Keane', 'on the wire at the top of Act 2'), ('Jack', 'Ruairí Tighe', 'Sam Oduya', ''), ('Giant', 'Donal Keane', 'Paddy Whelan', ''),
                           ('Fairy', 'Orla Ging', 'Lucy Brehon', ''), ('Cow, front', 'Lucy Brehon', '', 'Buttercup'), ('Cow, back', 'Paddy Whelan', '', 'bad knee'), ('Company manager', 'Bríd Lacey', '', 'anything to do with people'),
                           ('Wardrobe', 'Nuala Geraghty', '', ''), ('Rigging', 'Des Molloy', '', 'harness and wire: certificate good up to and including 8 January 2027'), ('Stage manager', 'me', '', '')], 2):
        pon(c, i, *f)
    b.guardar(dest / 'Jack wk5 REVISED.xlsx')

    d = documento('Calibri', 12)
    d.add_heading('JACK AND THE BEANSTALK, WEEK 5', 1)
    vieja = {35: '2.00 pm', 37: '7.30 pm'}
    hora = lambda h, mi: f'{h if h < 13 else h - 12}.{mi:02d} {"am" if h < 12 else "pm"}'
    tabla_docx(d, [('Show', 'Day', 'Up', 'Kids'), *[(n, f'{f:%A} {f.day} January', vieja.get(n) or hora(*h), e) for n, f, h, e, _ in SEMANA5]], (2.5, 6, 3.5, 3))
    d.add_paragraph('Monday 4 January: dark. Put up 19 December. G.')
    guardar_docx(d, dest / 'JACK WEEK 5.docx')

    d = documento('Calibri', 11)
    d.add_heading('Show reports, week 4', 1)
    for n, f, anunciada, sube, baja1, sube2, baja, total, publico, notas in INFORMES:
        d.add_heading(f'Show {n}, {f:%A} {f.day} {f:%B}, {anunciada}', 2)
        tabla_docx(d, [('Up', 'Act 1 down', 'Act 2 up', 'Down', 'Total', 'House'), (sube, baja1, sube2, baja, total, publico)], (2.4, 2.8, 2.6, 2.4, 2.4, 2.4))
        d.add_paragraph(notas)
    guardar_docx(d, dest / 'show reports wk4.docx')

    sale = io.StringIO(newline='')
    w = csv.writer(sale)
    w.writerow(['date', 'what', 'in', 'out', 'note'])
    w.writerows(CAJA)
    num = lambda x: float(x.replace(',', '.') or 0)
    w.writerow(['', 'IN THE TIN (me, Sunday, tired)', '', '', f'{sum(num(x[2]) - num(x[3]) for x in CAJA):.2f}'])
    (dest / 'petty cash.csv').write_bytes(sale.getvalue().encode('utf-8-sig'))

    P = Paragraph
    pdf(dest / 'children licence conditions.pdf', A4, [
        P('Licence for children taking part in a performance', TIT), P('Jack and the Beanstalk, Quay Street Theatre, Athlone. 27 November 2026 to 9 January 2027', SUB),
        P('The licence is given on these conditions. The stage manager keeps a copy at the prompt desk.', CUERPO),
        P('1. No child takes part in more than 5 performances in any week, Monday to Sunday.', CUERPO), P('2. No child performs on more than 4 days in a row.', CUERPO),
        P('3. A child may do two performances in one day if there are at least 90 minutes between them.', CUERPO), P('4. Every child is out of the building by 10.00 pm.', CUERPO), PageBreak(),
        P('5. There is one chaperone for every 8 children, or part of 8.', CUERPO),
        P('6. A child who has been sick or has had diarrhoea stays away until 48 hours after the last time.', CUERPO),
        P('7. The children\'s full names are not given to the press, the public or other families.', CUERPO), P('8. Any accident to a child is written down the same day and the parents are told.', CUERPO)], 'Licence conditions', 'Licence')


if __name__ == '__main__':
    for hacer in (wilmar, roxana, marjorie, grainne):
        hacer()
    for f in sorted(BASE.rglob('*')):
        if f.is_file():
            print(f'{f.stat().st_size:>8}  {f.relative_to(BASE)}')
