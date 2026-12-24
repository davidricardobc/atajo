# -*- coding: utf-8 -*-
"""Crea los archivos de las cuatro personas de semana2.mjs en archivos/<id>/.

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


# ═════════════════════════════ 1. Anselmo (Zaragoza) ═════════════════════════════

FINCAS = [
    ('Local A', 'Royo Hermanos, C. B. (frutería)', 6.0), ('Local B', 'Concepción Laborda (mercería)', 5.0),
    ('1.º A', 'Fermín Escolano', 4.4), ('1.º B', 'Amparo Viñuales', 3.6), ('1.º C', 'Ángel Sediles', 3.6), ('1.º D', 'Teresa Marqueta', 4.4),
    ('2.º A', 'Jesús Ollés', 4.4), ('2.º B', 'Pilar Aznárez', 3.6), ('2.º C', 'Rubén Calvera', 3.6), ('2.º D', 'Milagros Lorente', 4.4),
    ('3.º A', 'Eusebio Tena', 4.4), ('3.º B', 'Blanca Gállego', 3.6), ('3.º C', 'Adoración Pueyo', 3.6), ('3.º D', 'Anselmo Berdejo', 4.4),
    ('4.º A', 'Julián Biescas', 4.4), ('4.º B', 'Ascensión Lahoz', 3.6), ('4.º C', 'Mihai Dobre', 3.6), ('4.º D', 'Nuria Cebollero', 4.4),
    ('5.º A', 'José Luis Abadía', 4.4), ('5.º B', 'Carmen Usón', 3.6), ('5.º C', 'Vicente Arruga', 3.6), ('5.º D', 'Inés Solanas', 4.4),
    ('Ático A', 'Marisa Broto', 4.8), ('Ático B', 'Óscar Latre', 4.2),
]
MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
# lo que de verdad se pagó cuando no fue el recibo entero
IMPAGOS = {('octubre', '2.º C'): 0, ('noviembre', '2.º C'): 0, ('diciembre', '2.º C'): 0,
           ('noviembre', '4.º D'): 0, ('diciembre', '4.º D'): 0, ('diciembre', 'Local B'): 65}
SALDO_FINAL = 9012.40


def anselmo():
    az = random.Random(SEMILLA + 1)
    dest = carpeta('anselmo')
    b = Libro()
    EUR = '#,##0.00 "€"'
    presupuesto = 31200

    p = b.hoja('Propietarios', (10, 34, 10, 14, 16, 34))
    p['A1'] = 'COMUNIDAD DE PROPIETARIOS ACEQUIA VIEJA, 14 (ZARAGOZA)'
    p['A1'].font = Font(bold=True, size=13)
    p['A2'], p['C2'] = 'Presupuesto anual 2026', presupuesto
    p['C2'].number_format = EUR
    b.titulos(p, 4, ['Finca', 'Propietario', 'Coef. %', 'Cuota al mes', 'Teléfono', 'Correo'])
    cuota = {}
    for i, (finca, quien, coef) in enumerate(FINCAS):
        r = 5 + i
        cuota[finca] = round(presupuesto * coef / 100 / 12, 2)
        p.cell(r, 1, finca), p.cell(r, 2, quien)
        p.cell(r, 3, coef).number_format = '0.00'
        b.f(p, f'D{r}', f'=ROUND($C$2*C{r}/100/12,2)', cuota[finca], EUR)
        p.cell(r, 5, f'976 555 0{az.randint(10, 99)}' if i % 3 else f'655 555 0{az.randint(10, 99)}')
        nombre = quien.split(' (')[0].split(',')[0].lower()
        for a, c in zip('áéíóúñü ', 'aeiounu.'):
            nombre = nombre.replace(a, c)
        p.cell(r, 6, f'{nombre}@example.com')
    b.f(p, 'C29', '=SUM(C5:C28)', 100, '0.00')
    b.f(p, 'D29', '=SUM(D5:D28)', round(sum(cuota.values()), 2), EUR)
    p['A29'] = 'TOTAL'

    r26 = b.hoja('Recibos 2026', (13, 10, 34, 12, 12, 15, 12))
    b.titulos(r26, 1, ['Mes', 'Finca', 'Propietario', 'Importe', 'Pagado', 'Fecha de pago', 'Pendiente'])
    r26.freeze_panes = 'A2'
    r, cobrado, pend = 1, 0, 0
    for m, mes in enumerate(MESES, 1):
        for finca, quien, _ in FINCAS:
            r += 1
            pago = IMPAGOS.get((mes, finca), cuota[finca])
            r26.cell(r, 1, mes), r26.cell(r, 2, finca)
            b.f(r26, f'C{r}', f'=VLOOKUP(B{r},Propietarios!$A$5:$D$28,2,FALSE)', quien)
            b.f(r26, f'D{r}', f'=VLOOKUP(B{r},Propietarios!$A$5:$D$28,4,FALSE)', cuota[finca], EUR)
            r26.cell(r, 5, pago).number_format = EUR
            if pago:
                tarde = az.random() < 0.05 and m < 12
                f = D(2026, m, az.randint(1, 8)) + dt.timedelta(days=az.randint(15, 30) if tarde else 0)
                f += dt.timedelta(days=max(0, 7 - f.weekday()) if f.weekday() > 4 else 0)
                r26.cell(r, 6, f).number_format = 'dd/mm/yyyy'
            resta = round(cuota[finca] - pago, 2)
            b.f(r26, f'G{r}', f'=D{r}-E{r}', resta, EUR)
            cobrado, pend = cobrado + pago, pend + resta
    ult_r = r

    gastos = []
    for m in range(1, 13):
        gastos += [(D(2026, m, 5), 'Limpieza de portal y escalera', 'Limpiezas La Noria', 605.00),
                   (D(2026, m, 12), 'Mantenimiento del ascensor', 'Elevaciones Torrubia, S.L.', 187.55),
                   (D(2026, m, 18), 'Luz de la escalera y del ascensor', 'Eléctrica del Ebro Medio', round(az.uniform(92, 148), 2)),
                   (D(2026, m, 20), 'Teléfono de emergencia del ascensor', 'Telefonía Cierzo', 14.52)]
        if m % 2 == 0:
            gastos.append((D(2026, m, 22), 'Agua (contador general)', 'Aguas del Municipio', round(az.uniform(130, 190), 2)))
        if m in (3, 6, 9, 12):
            gastos.append((D(2026, m, 30), 'Comisión de mantenimiento de la cuenta', 'Banco', 18.00))
        if m in (1, 2, 3, 4, 10, 11):
            gastos.append((D(2026, m, 27), 'Gas de la calefacción central', 'Gas Moncayo Bajo', round({1: 1850, 2: 1720, 3: 1390, 4: 940, 10: 780, 11: 1310}[m] * az.uniform(.96, 1.04), 2)))
    gastos += [(D(2026, 1, 14), 'Seguro del edificio, año 2026', 'Seguros La Almozara', 2914.30),
               (D(2026, 2, 9), 'Bombillas del garaje de bicicletas', 'Ferretería Lanuza', 37.80),
               (D(2026, 3, 11), 'Cambio de la cerradura del portal', 'Cerrajería Urrea', 163.35),
               (D(2026, 4, 16), 'Desatasco de la bajante del patio', 'Desatascos Gállego Bajo', 290.40),
               (D(2026, 5, 13), 'Revisión de extintores', 'Extintores Ruesta', 156.09),
               (D(2026, 6, 10), 'Pintura del portal y del zócalo', 'Pinturas Biel', 1452.00),
               (D(2026, 6, 24), 'Arreglo del portero automático', 'Porteros Sádaba', 184.30),
               (D(2026, 7, 7), 'Goteras en el ático B', 'Tejados Monegros Sur', 968.00),
               (D(2026, 9, 15), 'Revisión y limpieza de la caldera', 'Gas Moncayo Bajo', 508.20),
               (D(2026, 10, 14), 'Bomba nueva de la calefacción', 'Gas Moncayo Bajo', 423.50),
               (D(2026, 9, 21), 'Limpieza de canalones', 'Tejados Monegros Sur', 242.00),
               (D(2026, 10, 6), 'Papelería y buzoneo de la junta', 'Copistería Coso Alto', 21.45),
               (D(2026, 11, 17), 'Fuga en el cuarto de contadores', 'Fontanería Ainzón', 312.18)]
    gas_dic = round(8150 + cobrado - SALDO_FINAL - sum(g[3] for g in gastos), 2)
    assert 1200 < gas_dic < 2600, gas_dic
    gastos.append((D(2026, 12, 28), 'Gas de la calefacción central', 'Gas Moncayo Bajo', gas_dic))
    gastos.sort(key=lambda g: g[0])
    g = b.hoja('Gastos 2026', (13, 40, 30, 12))
    b.titulos(g, 1, ['Fecha', 'Concepto', 'Proveedor', 'Importe'])
    for r, fila in enumerate(gastos, 2):
        for c, v in enumerate(fila, 1):
            g.cell(r, c, v)
        g.cell(r, 1).number_format, g.cell(r, 4).number_format = 'dd/mm/yyyy', EUR
    ult_g = len(gastos) + 1

    s = b.hoja('Resumen', (48, 16))
    s['A1'] = 'Resumen del año 2026'
    s['A1'].font = Font(bold=True, size=13)
    for r, t in ((3, 'Saldo en el banco a 1 de enero de 2026'), (4, 'Cuotas cobradas en 2026'), (5, 'Gastos pagados en 2026'),
                 (6, 'Saldo en el banco a 31 de diciembre de 2026'), (8, 'Recibos de 2026 sin cobrar')):
        s.cell(r, 1, t)
    s['B3'] = 8150
    s['B3'].number_format = EUR
    b.f(s, 'B4', f"=SUM('Recibos 2026'!E2:E{ult_r})", round(cobrado, 2), EUR)
    b.f(s, 'B5', f"=SUM('Gastos 2026'!D2:D{ult_g})", round(sum(x[3] for x in gastos), 2), EUR)
    b.f(s, 'B6', '=B3+B4-B5', SALDO_FINAL, EUR)
    b.f(s, 'B8', f"=SUM('Recibos 2026'!G2:G{ult_r})", round(pend, 2), EUR)
    b.guardar(dest / 'CUENTAS COMUNIDAD 2026 (definitivo 2).xlsx')

    acta_anselmo(dest / 'Acta junta 14 dic 2026.docx')
    presupuesto_ascensor(dest / 'Presupuesto ascensor rev 28-12-26.pdf')


PARTIDAS = [
    ('1', 'Cuadro de maniobra nuevo, con variador de frecuencia', 9850.00),
    ('2', 'Puertas automáticas de cabina y sus operadores', 6240.00),
    ('3', 'Botoneras de cabina y de las siete plantas, con braille y señal acústica', 3180.00),
    ('4', 'Iluminación LED de cabina y sistema pesacargas', 1930.00),
    ('5', 'Adaptación del foso y línea telefónica de emergencia', 5800.00),
    ('6', 'Revestimiento interior de la cabina en acero inoxidable', 1600.00),
]


def acta_anselmo(ruta):
    doc = documento('Times New Roman', 11.5)
    pie_con_pagina(doc, 'Comunidad de Propietarios Acequia Vieja, 14 · Acta de 14 de diciembre de 2026 · Página')
    h = doc.add_heading('ACTA DE LA JUNTA GENERAL ORDINARIA', 1)
    h.alignment = WD_ALIGN_PARAGRAPH.CENTER
    P = doc.add_paragraph
    H = lambda t: doc.add_heading(t, 2)
    no_van = {'Local B', '1.º C', '2.º C', '4.º A', '4.º D', 'Ático B'}
    en_contra = {'Local A', '1.º B'}
    asisten = [f for f in FINCAS if f[0] not in no_van]
    suma = sum(f[2] for f in asisten)
    contra = sum(f[2] for f in FINCAS if f[0] in en_contra)
    pct = lambda x: f'{x:.2f}'.replace('.', ',') + ' %'
    P('Comunidad de Propietarios Acequia Vieja, 14, de Zaragoza.')
    P('En Zaragoza, a lunes 14 de diciembre de 2026, en el local de la Asociación de Vecinos La Noria, se reúne en segunda '
      'convocatoria, a las 19:30 horas, la Junta General Ordinaria de la Comunidad, convocada en tiempo y forma por su presidente, '
      'don Anselmo Berdejo Luna (3.º D). Actúa como secretaria doña Inés Solanas (5.º D). La Comunidad se administra por sí misma '
      'desde 2024, sin administrador externo, y el presidente lleva las cuentas.')
    P(f'Asisten, presentes o representados, {len(asisten)} propietarios, que suman el {pct(suma)} de las cuotas de participación, según '
      'la relación siguiente:')
    filas = [('Finca', 'Propietario', 'Coeficiente', 'Asistencia')]
    for finca, quien, coef in FINCAS:
        como = 'No asiste' if finca in no_van else 'Representada por el 3.º B' if finca == '2.º B' else 'Presente'
        filas.append((finca, quien, pct(coef), como))
    tabla_docx(doc, filas, (2.2, 7, 2.8, 4.2))
    P()
    P('Orden del día: 1. Lectura y aprobación del acta anterior. 2. Cuentas de 2026. 3. Presupuesto y cuotas de 2027. '
      '4. Modernización del ascensor. 5. Recibos pendientes. 6. Junta extraordinaria de enero. 7. Ruegos y preguntas.')
    H('Primero. Lectura y aprobación del acta anterior')
    P('La secretaria da lectura al acta de la junta de 15 de junio de 2026. Doña Milagros Lorente (2.º D) pide que conste que la '
      'reparación de la bajante del patio se hizo en abril y no en mayo. Con esa corrección, el acta se aprueba por asentimiento.')
    H('Segundo. Cuentas de 2026')
    P('El presidente presenta las cuentas hasta el 30 de noviembre y explica las partidas que se han apartado de lo previsto: las goteras '
      'del ático B, la pintura del portal y la fuga del cuarto de contadores. Don Vicente Arruga (5.º C) pregunta por el gasto del gas '
      'de la calefacción central; el presidente responde que es la partida mayor del año y que depende de lo que dure el frío. Las cuentas '
      'se aprueban por unanimidad de los asistentes. El cierre definitivo se hará a 31 de diciembre y quedará a disposición de todos los '
      'propietarios.')
    H('Tercero. Presupuesto y cuotas de 2027')
    P('Se presenta el presupuesto ordinario para 2027, que asciende a 32.760,00 €, un 5 % más que el de 2026 (31.200,00 €). La subida se '
      'explica por el gas y por la limpieza. El reparto se hará como siempre: según el coeficiente de cada finca y en doce mensualidades '
      'iguales, con las cuotas nuevas desde el recibo de enero de 2027.')
    P('Doña Amparo Viñuales (1.º B) propone que los locales paguen menos limpieza, puesto que no usan la escalera. Se recuerda que los '
      'estatutos no lo prevén y que cambiarlos requiere unanimidad. El presupuesto se aprueba con el voto favorable de todos los asistentes, '
      'salvo la abstención de doña Amparo Viñuales.')
    H('Cuarto. Modernización del ascensor')
    P('El ascensor es de 1987 y en el último año ha estado parado veintitrés días. La inspección periódica de octubre dio un plazo de seis '
      'meses para corregir los defectos. Se han pedido tres presupuestos y se estudian los tres. El más completo es el de Elevaciones '
      'Torrubia, S.L., que ya se ocupa del mantenimiento.')
    P('Tras el debate, la junta aprueba encargar la obra a Elevaciones Torrubia, S.L., con las partidas siguientes y ninguna más:')
    for n, t, _ in PARTIDAS[:5]:
        P(f'Partida {n}. {t}.', style='List Bullet')
    P('El importe aprobado es de 27.000,00 € más el 10 % de IVA, es decir, 29.700,00 € en total.')
    P('La empresa ofrecía además el revestimiento interior de la cabina en acero inoxidable. La junta lo descarta por innecesario: la cabina '
      'se pintó hace dos años y está en buen estado.')
    P('Para pagar la obra se aprueba una derrama extraordinaria de 29.700,00 €, repartida según el coeficiente de cada finca y dividida en '
      'cuatro mensualidades iguales, que se cobrarán junto con los recibos de febrero, marzo, abril y mayo de 2027.')
    P(f'Votan a favor propietarios que suman el {pct(suma - contra)}. Votan en contra la frutería Royo Hermanos (local A) y doña Amparo '
      f'Viñuales (1.º B), que suman el {pct(contra)}. El presidente queda autorizado a firmar el contrato por el importe aprobado.')
    H('Quinto. Recibos pendientes')
    P('El presidente informa de que hay recibos de 2026 sin pagar. Por respeto a los interesados, la junta acuerda que no consten en esta '
      'acta ni los nombres ni las fincas. Se les escribirá en enero, a cada uno por separado y en buen tono. Si a 31 de marzo de 2027 siguiera '
      'habiendo deuda, el asunto volverá a la junta para decidir si se reclama por otra vía.')
    H('Sexto. Junta extraordinaria de enero')
    P('Se convoca junta general extraordinaria para el jueves 21 de enero de 2027, a las 19:00 horas en primera convocatoria y a las 19:30 '
      'en segunda, en este mismo local. Tratará del calendario de la obra, de los días en que el edificio estará sin ascensor y de la ayuda a '
      'los vecinos con dificultades para subir escaleras.')
    P('Para que nadie alegue que no se enteró, se acuerda que la convocatoria se reparta en los buzones, a más tardar, el décimo día natural '
      'anterior al de la junta.')
    H('Séptimo. Ruegos y preguntas')
    P('Doña Marisa Broto (ático A) pide que se revise la puerta de la azotea, que da golpes cuando sopla el cierzo. El presidente toma nota.')
    P('Don Mihai Dobre (4.º C) se ofrece a cambiar las bombillas de la escalera sin coste, si la Comunidad las compra. Se le agradece y se '
      'acepta.')
    P('Doña Carmen Usón (5.º B) se queja de las bicicletas que se dejan en el rellano de la planta baja y pide un cartel. Se acuerda poner '
      'uno y recordar que hay un cuarto para ellas.')
    P('Don José Luis Abadía (5.º A) pregunta si el personal de limpieza podría venir los miércoles en lugar de los jueves. Se consultará con '
      'la empresa.')
    P('Don Eusebio Tena (3.º A) recuerda que no se deben sacar muebles viejos al portal y que el servicio municipal los recoge si se llama '
      'antes.')
    P('Sin más asuntos que tratar, se levanta la sesión a las 21:10 horas, de todo lo cual, como secretaria, doy fe.')
    P()
    P('La secretaria, Inés Solanas                                        V.º B.º del presidente, Anselmo Berdejo')
    guardar_docx(doc, ruta)


def presupuesto_ascensor(ruta):
    S = lambda t: Paragraph(t, SUB)
    P = lambda t: Paragraph(t, CUERPO)
    base = sum(p[2] for p in PARTIDAS)
    iva = round(base * .10, 2)
    filas = [['N.º', 'Partida', 'Importe']] + [[n, Paragraph(t, CHICO), eur(v)] for n, t, v in PARTIDAS]
    filas += [['', 'Base imponible', eur(base)], ['', 'IVA (10 %)', eur(iva)], ['', 'TOTAL', eur(base + iva)]]
    h = [
        Paragraph('Elevaciones Torrubia, S.L.', TIT),
        P('Polígono El Saso, nave 12 · Zaragoza · Tel. 976 555 014 · presupuestos@torrubia.example.com'),
        S('Presupuesto 2026/418, revisión de 28 de diciembre de 2026'),
        P('Cliente: Comunidad de Propietarios Acequia Vieja, 14, Zaragoza. A la atención de don Anselmo Berdejo, presidente.'),
        P('Muy señor nuestro: le agradecemos la confianza de su Comunidad. Tal como hablamos por teléfono, le remitimos la oferta revisada para '
          'la modernización del ascensor del edificio, un aparato eléctrico de 1987, para seis personas y 450 kg, con siete paradas (planta baja, '
          'cinco pisos y áticos).'),
        P('El objeto de los trabajos es corregir los defectos señalados en la inspección periódica de octubre de 2026 y mejorar la seguridad, el '
          'consumo y la accesibilidad del aparato. No se sustituyen las guías, el chasis ni el contrapeso, que se encuentran en buen estado.'),
        S('Situación actual'),
        P('El cuadro de maniobra es de relés y ya no se fabrican recambios. Las puertas de cabina son de cierre manual y no protegen a los '
          'viajeros durante el recorrido. La comunicación de emergencia depende de una línea antigua. El foso no tiene la señalización ni el '
          'interruptor de parada que hoy se exigen.'),
        P('En las visitas de mantenimiento de 2026 hemos atendido once averías; nueve se debieron al cuadro de maniobra y dos, a las puertas.'),
        S('Qué incluye la oferta'),
        P('Materiales, mano de obra, retirada de los elementos antiguos a un punto autorizado, puesta en marcha, legalización ante el organismo '
          'competente y la formación básica de dos vecinos para el rescate de personas encerradas.'),
        P('Los trabajos se harán de lunes a viernes, de 8:00 a 17:00 horas. Durante el montaje protegeremos con plásticos el portal y los '
          'rellanos y dejaremos el edificio barrido cada tarde.'),
        PageBreak(),
        S('Partidas y precio'),
        tabla_pdf(filas, (1.2, 12, 3.6), derecha=(2,)),
        Spacer(1, 8),
        P('<b>Partida 1.</b> Cuadro electrónico con variador de frecuencia, que suaviza la salida y la parada y reduce el consumo. Incluye el '
          'cableado nuevo del hueco y la nivelación en todas las plantas.'),
        P('<b>Partida 2.</b> Puertas telescópicas de dos hojas en la cabina, con cortina de infrarrojos que impide el cierre si hay un obstáculo. '
          'El ancho libre de paso queda en 80 centímetros.'),
        P('<b>Partida 3.</b> Botonera de cabina a la altura reglamentaria y pulsadores nuevos en las siete plantas, con relieve en braille, '
          'aviso acústico e indicador de posición en la planta baja.'),
        P('<b>Partida 4.</b> Techo con luz LED que se apaga cuando la cabina está parada y pesacargas que avisa del exceso de peso.'),
        P('<b>Partida 5.</b> Interruptor de parada, iluminación y escalera de acceso en el foso, y comunicación de emergencia por telefonía móvil, '
          'atendida las 24 horas.'),
        P('<b>Partida 6.</b> Forro de las tres paredes de la cabina en acero inoxidable con acabado de tela, pasamanos y rodapié.'),
        P('El tipo de IVA aplicado es el reducido, por tratarse de una obra de renovación en un edificio destinado principalmente a viviendas.'),
        PageBreak(),
        S('Forma de pago'),
        P('40 % a la firma del contrato, 40 % al comienzo de los trabajos y 20 % a su terminación, por transferencia bancaria. El pedido de '
          'materiales se cursa cuando se recibe el primer pago.'),
        S('Plazos'),
        P('El material tarda unas cuatro semanas desde la firma. El montaje dura cinco semanas, durante las cuales el ascensor estará fuera de '
          'servicio doce días laborables seguidos. Se avisará a la Comunidad con una semana de antelación.'),
        S('Validez de la oferta'),
        P('Esta oferta y sus precios son válidos hasta el viernes 8 de enero de 2027. Pasada esa fecha se aplicará la tarifa de 2027.'),
        S('Garantía y mantenimiento'),
        P('Tres años en piezas y mano de obra, contados desde la puesta en marcha. La garantía no cubre el vandalismo, las inundaciones ni las '
          'manipulaciones de terceros. El contrato de mantenimiento vigente sigue en las mismas condiciones.'),
        S('Qué no incluye'),
        P('Trabajos de albañilería fuera del hueco del ascensor, pintura de los rellanos, refuerzo de la instalación eléctrica general del '
          'edificio y cualquier partida que no figure en la tabla anterior.'),
        S('Aceptación'),
        P('Para aceptar la oferta basta con devolver firmada esta página. Quedamos a su disposición para cualquier aclaración.'),
        Spacer(1, 18),
        P('Elena Used<br/>Departamento comercial, Elevaciones Torrubia, S.L.'),
        Spacer(1, 18),
        P('Conforme, por la Comunidad: ______________________        Fecha: ____ / ____ / ______'),
    ]
    pdf(ruta, A4, h, 'Elevaciones Torrubia, S.L. · Presupuesto 2026/418 rev.', 'Presupuesto ascensor')


# ═════════════════════════════ 2. Nélida (Lago Ranco) ═════════════════════════════

CAB = {1: (2, 35000, 50000, 'sí'), 2: (4, 45000, 68000, 'no'), 3: (4, 45000, 68000, 'sí'),
       4: (6, 60000, 88000, 'no'), 5: (6, 62000, 90000, 'no'), 6: (8, 75000, 110000, 'no')}
VERANO27 = {1: 55000, 2: 75000, 3: 75000, 4: 95000, 5: 98000, 6: 120000}
APELL = ('Aburto Alvial Antilef Bahamonde Barra Bórquez Cárdenas Catalán Coñuecar Delgado Fierro Gallardo Garcés Gutiérrez Hott Inostroza Jaramillo '
         'Klagges Lefián Manquel Mansilla Matus Millán Montecinos Navarrete Ojeda Oporto Pailahueque Pérez Pinuer Quezada Reinoso Riquelme Saldivia '
         'Santibáñez Schwerter Soto Uribe Velásquez Vera Villalobos Yáñez Zúñiga').split()
# (cabaña, nombre, personas, entrada, salida, abono o None si pagó todo, estado, nota)
VERANO = [
    (1, 'Pareja Ojeda', 2, D(2026, 12, 18), D(2026, 12, 21), None, 'pagada', ''),
    (4, 'Familia Hott', 6, D(2026, 12, 19), D(2026, 12, 23), None, 'pagada', ''),
    (2, 'Familia Delgado', 4, D(2026, 12, 24), D(2026, 12, 28), None, 'pagada', ''),
    (3, 'Familia Matus', 4, D(2026, 12, 23), D(2026, 12, 27), None, 'pagada', 'perro chico'),
    (6, 'Familia Schwerter', 8, D(2026, 12, 24), D(2026, 12, 27), None, 'pagada', ''),
    (5, 'Familia Gallardo', 5, D(2026, 12, 26), D(2026, 12, 30), None, 'pagada', ''),
    (1, 'Pareja Lefián', 2, D(2026, 12, 28), D(2027, 1, 1), None, 'pagada', ''),
    (4, 'Familia Inostroza', 6, D(2026, 12, 29), D(2027, 1, 1), None, 'pagada', 'año nuevo'),
    (6, 'Familia Bórquez', 8, D(2026, 12, 29), D(2027, 1, 1), None, 'pagada', 'año nuevo'),
    (5, 'Familia Sandoval', 6, D(2027, 1, 1), D(2027, 1, 5), None, 'pagada', ''),
    (1, 'Pareja Tapia', 2, D(2027, 1, 2), D(2027, 1, 6), None, 'pagada', ''),
    (3, 'Familia Rubilar', 3, D(2027, 1, 3), D(2027, 1, 7), None, 'pagada', ''),
    (6, 'Grupo Neira', 8, D(2027, 1, 4), D(2027, 1, 9), 300000, 'abonada', ''),
    (4, 'Familia Barrientos', 6, D(2027, 1, 7), D(2027, 1, 11), 190000, 'abonada', ''),
    (1, 'Pareja Vidal', 2, D(2027, 1, 8), D(2027, 1, 10), None, 'pagada', 'aniversario'),
    (2, 'Familia Cárcamo', 4, D(2027, 1, 8), D(2027, 1, 13), 187500, 'abonada', 'la señora se llama Rosa'),
    (3, 'Familia Subiabre', 4, D(2027, 1, 8), D(2027, 1, 10), 0, 'ANULADA', 'se enfermó el niño'),
    (4, 'Familia Oyarzún', 5, D(2027, 1, 9), D(2027, 1, 12), 142500, 'abonada', ''),
    (6, 'Familia Troncoso', 7, D(2027, 1, 10), D(2027, 1, 17), 378000, 'abonada', ''),
    (3, 'Familia Alarcón', 4, D(2027, 1, 11), D(2027, 1, 16), 187500, 'abonada', ''),
    (5, 'Familia Mardones', 6, D(2027, 1, 13), D(2027, 1, 17), 196000, 'abonada', ''),
    (4, 'Familia Pinuer', 6, D(2027, 1, 15), D(2027, 1, 20), 237500, 'abonada', ''),
    (1, 'Pareja Aburto', 2, D(2027, 1, 16), D(2027, 1, 19), 82500, 'abonada', ''),
    (2, 'Familia Quezada', 4, D(2027, 1, 18), D(2027, 1, 23), 187500, 'abonada', ''),
    (6, 'Grupo Montecinos', 8, D(2027, 1, 22), D(2027, 1, 25), 180000, 'abonada', ''),
    (5, 'Familia Vera', 6, D(2027, 1, 23), D(2027, 1, 30), 308700, 'abonada', ''),
    (3, 'Familia Garcés', 4, D(2027, 1, 25), D(2027, 1, 30), 187500, 'abonada', 'perro grande'),
    (4, 'Familia Riquelme', 6, D(2027, 2, 1), D(2027, 2, 6), 237500, 'abonada', ''),
    (6, 'Familia Santibáñez', 8, D(2027, 2, 5), D(2027, 2, 12), 378000, 'abonada', ''),
    (2, 'Familia Jaramillo', 4, D(2027, 2, 8), D(2027, 2, 12), 150000, 'abonada', ''),
    (1, 'Pareja Millán', 2, D(2027, 2, 12), D(2027, 2, 15), 82500, 'abonada', ''),
]
# anuladas largas de 2026: si se cuentan, cambian la respuesta de cuál cabaña arrendó más
ANULADAS26 = [(4, 'Colegio Los Coigües', 6, D(2026, 2, 9), D(2026, 2, 23)), (4, 'Familia Uribe', 6, D(2026, 7, 10), D(2026, 7, 19)),
              (2, 'Familia Alvial', 4, D(2026, 9, 17), D(2026, 9, 20)), (6, 'Grupo Pérez', 8, D(2026, 10, 9), D(2026, 10, 12)),
              (1, 'Pareja Soto', 2, D(2026, 5, 20), D(2026, 5, 24))]


def nelida():
    az = random.Random(SEMILLA + 2)
    dest = carpeta('nelida')
    filas = []
    # huecos medios por mes: verano lleno, invierno flojo; la 3 es la más pedida y la 4 le sigue
    hueco = {1: 1, 2: 1, 3: 6, 4: 9, 5: 16, 6: 17, 7: 7, 8: 14, 9: 7, 10: 10, 11: 10, 12: 9}
    for c, extra in ((1, 1.5), (2, 1.3), (3, .8), (4, .95), (5, 1.45), (6, 1.8)):
        d = D(2026, 1, 2) + dt.timedelta(days=az.randint(0, 3))
        while d < D(2026, 12, 12):
            alta = d.month in (1, 2)
            n = az.choice((3, 4, 4, 5, 6, 7, 7, 8)) if alta else az.choice((2, 2, 2, 3, 3, 4, 5))
            sale = d + dt.timedelta(days=n)
            if sale > D(2026, 12, 14):
                break
            pers = az.randint(max(2, CAB[c][0] - 2), CAB[c][0])
            nom = f"{'Pareja' if c == 1 else az.choice(('Familia', 'Familia', 'Familia', 'Grupo'))} {az.choice(APELL)}"
            filas.append((c, nom, pers, d, sale, None, 'pagada', az.choice(('', '', '', '', '', 'pidió leña', 'vuelve el otro año', 'perro') if c in (1, 3) else ('', '', '', '', 'pidió leña'))))
            d = sale + dt.timedelta(days=int(az.uniform(0, 2) * hueco[sale.month] * extra))
    filas += [(c, n, p, e, s, 0, 'ANULADA', '') for c, n, p, e, s in ANULADAS26]
    filas = sorted(filas, key=lambda f: (f[3], f[0])) + VERANO

    b = Libro()
    CLP = '#,##0'
    ws = b.hoja('Reservas', (6, 9, 24, 15, 10, 12, 12, 8, 12, 12, 12, 12, 11, 26))
    b.titulos(ws, 1, ['N°', 'Cabaña', 'Nombre', 'Teléfono', 'Personas', 'Entrada', 'Salida', 'Noches', 'Precio noche', 'Total', 'Abono', 'Saldo', 'Estado', 'Nota'], 'E5F0DC')
    ws.freeze_panes = 'A2'
    for i, (c, nom, pers, e, s, abono, estado, nota) in enumerate(filas, 1):
        r = i + 1
        precio = VERANO27[c] if e >= D(2026, 12, 15) else CAB[c][2] if e.month in (1, 2) else CAB[c][1]
        n = (s - e).days
        total = round(n * precio * (.9 if n >= 7 else 1))
        abono = total if abono is None else abono
        for col, v in enumerate((i, c, nom, f'9 5555 0{az.randint(100, 999)}', pers, e, s), 1):
            ws.cell(r, col, v)
        ws[f'F{r}'].number_format = ws[f'G{r}'].number_format = 'dd-mm-yyyy'
        b.f(ws, f'H{r}', f'=G{r}-F{r}', n, '0')
        ws.cell(r, 9, precio).number_format = CLP
        b.f(ws, f'J{r}', f'=IF(H{r}>=7,H{r}*I{r}*0.9,H{r}*I{r})', total, CLP)
        ws.cell(r, 11, abono).number_format = CLP
        b.f(ws, f'L{r}', f'=J{r}-K{r}', total - abono, CLP)
        ws.cell(r, 13, estado), ws.cell(r, 14, nota or None)

    t = b.hoja('Tarifas', (10, 11, 16, 16, 12))
    b.titulos(t, 1, ['Cabaña', 'Personas', 'Temporada baja', 'Temporada alta', 'Perros'], 'E5F0DC')
    for r, (c, (pers, baja, alta, perro)) in enumerate(CAB.items(), 2):
        for col, v in enumerate((c, pers, baja, alta, perro), 1):
            t.cell(r, col, v).number_format = CLP if col in (3, 4) else 'General'

    gs = b.hoja('Gastos', (12, 34, 24, 12))
    b.titulos(gs, 1, ['Fecha', 'Qué', 'A quién', 'Monto'], 'E5F0DC')
    g = []
    for m in range(1, 13):
        g += [(D(2026, m, 6), 'luz', 'compañía de luz', az.randrange(48000, 132000, 100)), (D(2026, m, 15), 'gas, balones', 'don Lucho del gas', 24500 * az.randint(2, 6)),
              (D(2026, m, 11), 'cloro, detergente, papel', 'supermercado Futrono', az.randrange(18000, 47000, 10))]
    g += [(D(2026, 3, 20), 'leña, 10 metros', 'leñero Antilef', 380000), (D(2026, 4, 9), 'sábanas', 'feria de Paillaco', 164000), (D(2026, 6, 3), 'destapar cámara', 'gásfiter de Futrono', 45000),
          (D(2026, 8, 25), 'pintura interior 1 y 2', 'ferretería El Rauco', 87900), (D(2026, 11, 12), 'colchón cabaña 5', 'mueblería Paillaco', 119990), (D(2026, 12, 11), 'madera baranda cabaña 6', 'barraca Ignao', 68400),
          (D(2026, 12, 15), 'cortar pasto', 'sobrino de don Segundo', 20000), (D(2026, 12, 23), 'a cuenta', 'don Segundo', 30000)]
    g.sort(key=lambda x: x[0])
    for r, fila in enumerate(g, 2):
        for c, v in enumerate(fila, 1):
            gs.cell(r, c, v)
        gs.cell(r, 1).number_format, gs.cell(r, 4).number_format = 'dd-mm-yyyy', CLP
    gs.cell(len(g) + 3, 3, 'TOTAL 2026')
    b.f(gs, f'D{len(g) + 3}', f'=SUM(D2:D{len(g) + 1})', sum(x[3] for x in g), CLP)
    b.guardar(dest / 'RESERVAS QUILA MANSA 2026 2027.xlsx')

    texto = '''CABAÑAS QUILA MANSA - LAGO RANCO
PRECIOS VERANO 2027 (del 15 de diciembre al 28 de febrero)

cabaña 1    2 personas     55.000 la noche
cabaña 2    4 personas     75.000
cabaña 3    4 personas     75.000
cabaña 4    6 personas     95.000
cabaña 5    6 personas     98.000
cabaña 6    8 personas    120.000

7 noches o más, 10% de descuento
para guardar la cabaña: abono de la mitad. sin abono no se guarda nada
el resto se paga al llegar

ENTRADA desde las 3 de la tarde
SALIDA hasta las 12 del día
perros solo en la 1 y en la 3
la primera carga de leña va incluida, la segunda vale 5.000
silencio después de las 11 de la noche
'''
    (dest / 'precios verano 2027.txt').write_bytes(texto.replace('\n', '\r\n').encode('cp1252'))
    chat_segundo(dest / 'Chat de WhatsApp con Don Segundo Maestro.txt')


CHAT = '''
10 0914 N Buenos días don Segundo cómo está. le quería preguntar si tiene tiempo antes de la temporada pa verme unas cosas en las cabañas
10 0931 S Buenos días señora Neli. Bien gracias a Dios. Qué sería
10 0932 N la baranda de la seis está toda suelta me da miedo por los niños
10 0933 N <Multimedia omitido>
10 0947 S Uy sí, eso está podrido abajo. Hay que cambiar los pilares y como 4 tablas
10 0948 S La madera la pone usted?
10 0950 N si la madera la encargo yo en la barraca. cuánto me cobra por la mano de obra
10 1022 S Le cobraría 55 mil por la pega completa
10 1025 N uy don Segundo está carero jaja. le doy 40
10 1031 S No po señora Neli, son dos días de trabajo. Dejémoslo en 45 y se la dejo impeque
10 1033 N ya 45 entonces trato hecho
10 1034 S Ya. Le mando la lista de la madera a la tarde
10 1840 S 4 pilares de 4x4 de 1,20. 6 tablas de 1x5 de 3,20. Tornillos tengo yo
10 1852 N ya mañana lo encargo
11 1210 N ya quedó encargada la madera la traen el lunes
11 1233 S Perfecto. Yo empiezo el jueves entonces
12 1015 S Señora Neli, pasé por afuera y vi la canaleta de la 4, está descolgada en la esquina
12 1016 S Se la arreglo por 35 si quiere, aprovechando
12 1102 N cuánta agua bota
12 1105 S Con lluvia harta. Ahora en verano no pasa nada
12 1109 N entonces eso lo dejamos pa marzo don Segundo que ahora estoy corta de plata
12 1110 S Ya no hay problema, en marzo la vemos
13 2005 N don Segundo su sobrino el Matías todavía corta pasto
13 2018 S Sí po. Le digo que vaya?
13 2020 N dígale que sí que está como potrero
13 2021 S Jajaja ya, el martes va
15 1405 S Señora Neli, el Matías ya terminó. Son 20
15 1412 N si ya le pagué a él en la mano quedó bien bonito
15 1413 S Ah ya, buenísimo. Gracias
17 0822 S Buenos días, ya estoy en la seis
17 0825 N ya don Segundo ahí le dejé la llave donde siempre
17 1307 S <Multimedia omitido>
17 1308 S Los pilares quedaron listos. Mañana las tablas
17 1330 N qué lindo se ve
18 0840 S Hoy no alcanzo a ir, me salió una urgencia en Futrono. Mañana sábado termino
18 0902 N ya pero mire que la seis la tengo arrendada desde el 24
18 0903 S Tranquila, mañana queda
19 1655 S <Multimedia omitido>
19 1656 S Terminada la baranda señora Neli. Le di dos manos de protector
19 1720 N quedó preciosa don Segundo muchas gracias
19 1721 N después arreglamos la plata que ando cobrando los arriendos
19 1722 S No se preocupe
21 1110 N don Segundo un desastre. se quebró la llave adentro de la chapa de la uno
21 1111 N y los Ojeda están afuera con las maletas
21 1118 S Voy altiro. En 20 minutos estoy
21 1119 N gracias mijo me salvó
21 1212 S La abrí, pero la chapa no sirve más. Hay que cambiarla
21 1213 S Mañana la compro en Futrono y se la pongo
21 1220 N ya cuánto sería
21 1222 S 15 de mano de obra, más lo que valga la chapa
21 1223 N ya póngala no más
22 1015 S <Multimedia omitido>
22 1016 S Esta es la chapa. 12.500 con boleta, la pagué yo
22 1019 N ya yo se la devuelvo
22 1244 S Lista la uno. Le dejé las 3 llaves nuevas en el cajón de la cocina
22 1301 N perfecto don Segundo usted es un siete
22 1302 S Jajaja, para eso estamos
23 1740 N don Segundo le acabo de transferir 30 mil a cuenta
23 1741 N <Multimedia omitido>
23 1758 S Recibido señora Neli, muchas gracias
23 1759 S El resto cuando pueda
23 1801 N después de año nuevo le arreglo todo
24 1930 S Feliz Navidad señora Neli, que lo pase lindo con la familia
24 1947 N igualmente don Segundo saludos a la señora Hilda
25 1102 N <Multimedia omitido>
25 1130 S Qué rico ese cordero
28 0905 N buenos días don Segundo. se fue la gente de la dos y me dicen que el calefont se apaga solo
28 0906 N los Delgado se bañaron con agua fría qué vergüenza
28 0921 S Se apaga el piloto o la llama grande?
28 0924 N prende y a los dos minutos se corta todo
28 0925 S Puede ser la membrana o el termopar. Paso mañana a verlo
29 1610 S Señora Neli, ya lo vi. Es la membrana, está rota. Y el termopar está en las últimas
29 1611 S <Multimedia omitido>
29 1613 N ay no. y tiene arreglo
29 1615 S Sí, no hay que comprar otro. El repuesto lo mando a pedir a Valdivia
29 1616 S Le sale 60 mil todo, repuesto y mano de obra
29 1618 N todo todo
29 1618 S Todo. No le cobro nada más
29 1621 N ya hágalo. y cuánto se demora
29 1623 S Teniendo el repuesto me demoro unas dos horas
29 1624 N mire que el viernes 8 me llega gente a la dos y con niños
29 1626 S Para esa fecha está listo, no se preocupe
29 1627 N ya por mientras no la arriendo
30 1108 N la gente de la cinco pregunta si se puede pescar en el muelle del vecino
30 1125 S Sí, pero que le pidan permiso a don Eliseo. Es bien bueno pero le gusta que le pidan
30 1126 N ya les digo
31 1015 N don Segundo usted no tendrá una extensión larga que me preste pa las luces de esta noche
31 1031 S Tengo una de 20 metros. Se la dejo en el portón
31 1032 N se pasó gracias
31 1240 S Ahí quedó
31 2358 S Feliz año señora Neli!!!
01 0010 N feliz año don Segundo que sea un año de harta pega y salud
01 0012 S Amén
02 1003 S Buenos días. Me avisaron que el repuesto llega el lunes a Futrono
02 1005 S El martes 5 voy a ponerlo
02 1011 N ya el martes lo espero
02 1012 N a qué hora más o menos
02 1015 S En la mañana le confirmo
02 1530 N me devolvieron la extensión se la dejo en el mismo lado
02 1544 S Ya, yo la paso a buscar
03 1125 S Señora Neli, le tengo que cambiar el día. El martes me salió una pega en Futrono que no puedo soltar
03 1126 S El jueves 7 a las 9 de la mañana voy sin falta
03 1131 N ay don Segundo no me falle mire que el viernes llega la familia
03 1133 S El jueves queda listo, le doy mi palabra
03 1134 N ya el jueves a las nueve entonces
03 1135 S 👍
03 1812 S Una consulta, la baranda la barnizo de nuevo en marzo cuando venga por la canaleta?
03 1820 N si en marzo vemos eso con calma
03 1821 S Ya. Buenas noches
03 1822 N buenas noches que descanse
'''


def chat_segundo(ruta):
    out = ['10-12-26, 09:14 - Los mensajes y las llamadas están cifrados de extremo a extremo. Solo las personas en este chat pueden leerlos, escucharlos o compartirlos. Obtén más información.']
    quien = {'N': 'Neli Cabañas', 'S': 'Don Segundo Maestro'}
    for l in CHAT.strip().splitlines():
        dia, hora, q, texto = l.split(' ', 3)
        fecha = f'{dia}-12-26' if int(dia) >= 10 else f'{dia}-01-27'
        out.append(f'{fecha}, {hora[:2]}:{hora[2:]} - {quien[q]}: {texto}')
    ruta.write_bytes(('\n'.join(out) + '\n').encode('utf-8'))


# ═════════════════════════════ 3. Andre (Houston) ═════════════════════════════

# lado | familia | adultos | niños | respuesta en la hoja (Y, N o vacío)
FAMILIAS = '''
A|Batiste|Andre||Y
I|Okafor|Ifeoma||Y
A|Batiste|Harold,Vernell||Y
A|Batiste|Terrell||Y
A|Batiste|Marlon,Denita|Micah,Jada|Y
A|Joubert|Loretta||
A|Guidry|Calvin,Rochelle||
A|Hebert|Curtis,Yolanda||Y
A|Thibodeaux|Marcel,Janelle|Noah|
A|Broussard|Leon,Patrice|Jalen,Maya|Y
A|Arceneaux|Dominic,Keisha||Y
A|Whatley|Reggie,Monique|Tyson,Bria|Y
A|Coles|Renita||Y
A|Pryor|Otis,Geraldine||Y
A|Gaines|Marquis,Tasha|Zoe|Y
A|Sims|Darnell,Whitney||Y
A|Tolliver|Cedric,Alana||Y
A|Mayfield|Roderick,Sheila||N
A|Boudreaux|Travis,Nicole|Eli,Ava|Y
A|Fuselier|Grant,Camille||N
A|Ledet|Byron,Shauna||Y
A|Prejean|Alton||Y
A|Castille|Desmond,Erica||Y
A|Robichaux|Wade,Lynette||N
A|Dorsey|Jerome,Felicia||Y
A|Lockett|Tyrell||Y
A|Vaughn|Isaiah,Brianna||Y
A|Metoyer|Gerald,Odessa||Y
A|Chenier|Rene,Paulette||N
A|Haynes|Corey,Latoya||Y
A|Stroman|Vincent||Y
A|Yancey|Quentin,Dawn||Y
A|Bellard|Joseph,Marie||Y
I|Okafor|Emeka,Grace||Y
I|Okafor|Chidi,Amara|Kene,Zuri|Y
I|Eze|Chiamaka||
I|Ibe|Obiora,Nkechi||
I|Okoye|Uzo,Blessing||Y
I|Nwosu|Obinna,Adaeze|Somto|Y
I|Obi|Ikenna,Ngozi||Y
I|Mensah|Kofi,Abena||
I|Adeyemi|Tunde,Folake|Dayo|Y
I|Uche|Kelechi,Ifunanya||Y
I|Onuoha|Chuka,Oge||N
I|Anyanwu|Chinedu,Uju||Y
I|Chukwu|Ebuka,Nneka||N
I|Balogun|Segun,Yetunde||Y
I|Osei|Kwabena,Akosua||Y
I|Appiah|Yaw||Y
I|Okonkwo|Festus,Philomena||N
I|Udeh|Somadina||Y
I|Nnadi|Ugo,Ada||Y
I|Ezeh|Tobe,Chisom||N
I|Achebe|Lotanna||Y
I|Igwe|Dubem,Kosi||Y
I|Afolabi|Bayo,Simi||N
I|Madu|Zik,Ogechi||Y
I|Oduya|Femi||Y
I|Umeh|Ozioma,Cheta||Y
I|Kalu|Nnenna||Y
I|Olatunji|Wale,Toyin||N
I|Asante|Kojo,Efua||Y
I|Danjuma|Musa||N
A|Rideau|Kendrick,Celeste||N
A|Comeaux|Hollis,Renee||Y
A|Duhon|Percy,Lila||Y
A|Savoy|Antoine||Y
A|Richard|Elton,Bettye||Y
A|Zeno|Malik||Y
I|Nwachukwu|Ejike,Ruth||Y
I|Amadi|Chima,Stella||Y
I|Boateng|Kwesi,Ama||Y
I|Eneh|Ifeanyi||Y
I|Ogbu|Jude,Patience||Y
I|Sowande|Kunle||Y
A|Landry|Paul,Jeanette||N
'''
CAMBIAN = {'Curtis Hebert': 'N', 'Yolanda Hebert': 'N', 'Marcel Thibodeaux': 'Y', 'Janelle Thibodeaux': 'Y', 'Noah Thibodeaux': 'Y',
           'Chiamaka Eze': 'Y', 'Obiora Ibe': 'Y', 'Nkechi Ibe': 'Y'}
ALERGIAS = {'Noah Thibodeaux': 'peanut allergy', 'Adaeze Nwosu': 'shellfish allergy', 'Curtis Hebert': 'gluten free', 'Bria Whatley': 'dairy allergy'}


def andre():
    az = random.Random(SEMILLA + 3)
    dest = carpeta('andre')
    gente = []
    for l in FAMILIAS.strip().splitlines():
        lado, fam, ad, ni, resp = l.split('|')
        for nombre, tipo in [(x, 'Adult') for x in ad.split(',')] + [(x, 'Kid') for x in ni.split(',') if x]:
            gente.append(dict(lado='Andre' if lado == 'A' else 'Ify', fam=fam, n=nombre, tipo=tipo, hoja=resp, sitio=CAMBIAN.get(f'{nombre} {fam}', resp)))
    for g in gente:
        plato = 'Kids' if g['tipo'] == 'Kid' else az.choices(('Chicken', 'Beef', 'Veggie'), (48, 38, 14))[0]
        if f"{g['n']} {g['fam']}" == 'Renita Coles':
            g['mh'], g['ms'] = 'Chicken', 'Veggie'
        else:
            g['mh'] = plato if g['hoja'] == 'Y' else ''
            g['ms'] = plato if g['sitio'] == 'Y' else ''
    # mesas de 10, por familia, para los que la hoja tiene en sí o sin contestar
    mesa, puestos, previa = 1, 0, None
    familias = []
    for g in gente:
        clave = (g['fam'], g['lado'], g['hoja'])
        if clave != previa:
            familias.append([])
            previa = clave
        familias[-1].append(g)
    for fam in familias:
        if fam[0]['hoja'] == 'N':
            continue
        if puestos + len(fam) > 10:
            mesa, puestos = mesa + 1, 0
        for g in fam:
            g['mesa'] = mesa
        puestos += len(fam)

    b = Libro()
    ws = b.hoja('Guests', (5, 14, 14, 8, 8, 9, 10, 8, 30))
    b.titulos(ws, 1, ['#', 'First', 'Last', 'Side', 'Type', 'RSVP', 'Meal', 'Table', 'Notes'], 'F3E3EC')
    ws.freeze_panes = 'A2'
    notas = {'Loretta Joubert': 'auntie, call her she dont text', 'Terrell Batiste': 'best man', 'Rochelle Guidry': 'might be out of town', 'Harold Batiste': 'pops', 'Vernell Batiste': 'mama',
             'Grace Okafor': "Ify's mom", 'Emeka Okafor': "Ify's dad", 'Amara Okafor': 'matron of honor', 'Otis Pryor': 'wheelchair, needs aisle', 'Darnell Sims': 'groomsman', 'Tyrell Lockett': 'groomsman', 'Kofi Mensah': 'works weekends'}
    pal = {'Y': 'Yes', 'N': 'No', '': None}
    for r, g in enumerate(gente, 2):
        for c, v in enumerate((r - 1, g['n'], g['fam'], g['lado'], g['tipo'], pal[g['hoja']], g['mh'] or None, g.get('mesa'), notas.get(f"{g['n']} {g['fam']}")), 1):
            ws.cell(r, c, v)
    u = len(gente) + 1
    ct = b.hoja('Count', (26, 12))
    cuenta = lambda **k: sum(all(g[a] == v for a, v in k.items()) for g in gente)
    fr = f'Guests!F2:F{u}'
    lineas = [('Adults yes', f'=COUNTIFS({fr},"Yes",Guests!E2:E{u},"Adult")', cuenta(hoja='Y', tipo='Adult')), ('Kids yes', f'=COUNTIFS({fr},"Yes",Guests!E2:E{u},"Kid")', cuenta(hoja='Y', tipo='Kid')),
              ('TOTAL YES', '=B1+B2', cuenta(hoja='Y')), ('No', f'=COUNTIF({fr},"No")', cuenta(hoja='N')), ('Waiting on', f'=ROWS({fr})-B3-B4', cuenta(hoja='')), None]
    lineas += [(m, f'=COUNTIFS({fr},"Yes",Guests!G2:G{u},"{m}")', cuenta(hoja='Y', mh=m)) for m in ('Chicken', 'Beef', 'Veggie', 'Kids')]
    for r, l in enumerate(lineas, 1):
        if l:
            ct.cell(r, 1, l[0])
            b.f(ct, f'B{r}', l[1], l[2], '0')

    v = b.hoja('Vendors', (16, 24, 18, 15, 10, 10, 10, 12, 44))
    b.titulos(v, 1, ['What', 'Who', 'Contact', 'Phone', 'Total', 'Paid', 'Left', 'Due', 'Notes'], 'F3E3EC')
    vend = [('Hall + food', 'Cedar & Lark Hall', 'Marisol Teague', '713-555-0148', None, 5400, None, 'see contract. paid 2400 room + 3000 deposit'),
            ('DJ', 'DJ Quill', 'Quill', '832-555-0117', 900, 300, D(2027, 1, 23), ''), ('Flowers', 'Petal & Thorn Co', 'Bea', '713-555-0190', 1450, 500, D(2027, 1, 11), ''),
            ('Photographer', 'Nia Lark Photo', 'Nia', '281-555-0163', 2200, 1100, D(2027, 1, 30), 'pay day of'), ('Photo booth', 'SnapJoint', 'Corey', '832-555-0129', 550, 200, D(2027, 1, 16), 'can cancel thru 1/15, only lose the deposit'),
            ('Cake', 'Sweet Bayou Cakes', 'Ms. Opal', '713-555-0135', 620, 620, None, 'paid off'), ('Tuxes', 'Main St Formal', '', '713-555-0104', 780, 400, D(2027, 1, 25), '6 tuxes'),
            ('Officiant', 'Rev. Tillman', '', '832-555-0172', 250, 0, D(2027, 1, 30), 'cash')]
    for r, (que, quien, con, tel, tot, pag, vence, nota) in enumerate(vend, 2):
        for c, x in enumerate((que, quien, con, tel, tot, pag, None, vence, nota), 1):
            v.cell(r, c, x or (0 if c == 6 else None))
        v[f'H{r}'].number_format = 'm/d/yyyy'
        if tot:
            b.f(v, f'G{r}', f'=E{r}-F{r}', tot - pag, '#,##0')
    b.guardar(dest / 'wedding guest list v3 USE THIS ONE.xlsx')

    s = io.StringIO()
    w = csv.writer(s, lineterminator='\r\n')
    w.writerow(['Guest', 'Party', 'Attending', 'Entree', 'Allergies / Dietary', 'Responded On'])
    for g in sorted(gente, key=lambda g: (g['fam'], g['lado'])):
        nombre = f"{g['n']} {g['fam']}"
        cuando = '' if g['sitio'] == '' else (D(2027, 1, az.randint(1, 3)) if nombre in CAMBIAN or nombre == 'Renita Coles' else D(2026, 11, 20) + dt.timedelta(days=az.randint(0, 38))).strftime('%m/%d/%Y')
        w.writerow([nombre, f"{g['fam']} party", {'Y': 'Yes', 'N': 'No', '': 'No Response'}[g['sitio']], g['ms'], ALERGIAS.get(nombre, ''), cuando])
    (dest / 'rsvp export 01-03-27.csv').write_bytes(s.getvalue().encode('utf-8-sig'))
    contrato_salon(dest / 'Cedar and Lark contract SIGNED.pdf')


def contrato_salon(ruta):
    S = lambda t: Paragraph(t, SUB)
    P = lambda t: Paragraph(t, CUERPO)
    h = [
        Paragraph('CEDAR &amp; LARK HALL', TIT),
        Paragraph('Event Rental and Catering Agreement', SUB),
        P('This Agreement is made on August 14, 2026 between Cedar &amp; Lark Hall Events, LLC ("the Hall"), 4400 Old Cypress Ferry Road, Houston, Texas, and '
          'Andre Batiste ("the Client"). It sets out what each side has agreed to for the event described below.'),
        S('1. The event'),
        tabla_pdf([['Item', 'Detail'], ['Event', 'Wedding reception, Batiste and Okafor'], ['Date', 'Saturday, January 30, 2027'], ['Hours', '5:00 PM to 11:00 PM'], ['Rooms', 'Main hall, patio and bridal suite'],
                   ['Coordinator', 'Marisol Teague, 713-555-0148, events@cedarandlark.example.com']], (4, 13)),
        Spacer(1, 8),
        S('2. Room rental'),
        P('The rental fee is $2,400.00 and covers the main hall, the patio, the bridal suite from 11:00 AM, tables, chairs, white linens, china, glassware, setup and cleanup. '
          'The Client paid the rental fee in full on signing. It is not part of the food charges in Section 4.'),
        S('3. Capacity'),
        P('The main hall seats a maximum of 120 guests. The limit is set by the fire marshal and counts every seated person: the couple, the wedding party, adults and children. '
          'The Hall cannot make exceptions, add chairs in the aisles or seat guests on the patio during dinner.'),
        P('If more people arrive than the Hall may seat, the coordinator will ask the Client to choose who stays. Please do not put us, or your family, in that position.'),
        S('4. Food and prices'),
        P('Dinner is plated and includes salad, bread, one entree, iced tea, coffee and water. The Client has selected three entrees: herb chicken, braised beef and a veggie plate, plus a '
          'kids plate for children aged 3 to 11.'),
        PageBreak(),
        tabla_pdf([['Plate', 'Price'], ['Adult plate, any entree', '$62.00 per person'], ['Kids plate, ages 3 to 11', '$28.00 per child'], ['Service charge', '22% of the food total'],
                   ['Sales tax', '8.25% of the food total plus the service charge']], (9, 8)),
        Spacer(1, 8),
        P('The couple is counted as two adult plates. The minimum food total is $6,000.00 before service charge and tax. If the final food total is lower, the Client pays the minimum.'),
        P('The service charge is not a gratuity. Tips for the staff are welcome and are never required.'),
        S('5. Final guest count'),
        P('The Client must give the Hall the Final Guest Count in writing by 5:00 PM on Friday, January 8, 2027. The count must be emailed to the coordinator and must include:'),
        P('(a) the number of adults and the number of children;<br/>(b) the number of each entree, including kids plates;<br/>(c) the name of every guest with a food allergy, and the allergy.'),
        P('After that deadline the count may go up, if the kitchen agrees and the room limit allows it, but it may not go down. The Client will be billed for the Final Guest Count or '
          'for the number of guests served, whichever is higher.'),
        P('If the Hall does not receive a Final Guest Count on time, it will prepare and bill for 120 adult plates.'),
        S('6. Payments'),
        P('A deposit of $3,000.00 was paid on signing and will be taken off the food bill. The rest of the food bill is due on Wednesday, January 20, 2027, by card, check or bank transfer. '
          'A 3% fee applies to credit cards.'),
        S('7. Extra time'),
        P('The event may be extended to midnight for $450.00. The Client must ask for it by January 20. Music must stop at 11:00 PM, or at midnight if the extra hour was booked.'),
        PageBreak(),
        S('8. Setup and vendors'),
        P('Vendors may enter from 1:00 PM on the day of the event through the service door on the east side and must be out by midnight. Every vendor who brings electrical equipment, '
          'including DJs and photo booths, must bring its own extension cords and power strips.'),
        P('The Client is responsible for what the vendors do and for anything they leave behind. The Hall keeps lost property for thirty days.'),
        S('9. Decorations'),
        P('Candles are allowed only inside glass holders taller than the flame. Confetti, loose glitter, rice and smoke machines are not allowed. Sparklers may be used on the patio only. '
          'Nothing may be nailed, stapled or taped to the walls; the Hall lends hooks and ribbon at no cost.'),
        S('10. Cake and outside food'),
        P('The Client may bring a wedding cake and one table of family desserts from outside. There is no cutting fee. Other outside food needs written approval, because of our kitchen permit.'),
        S('11. Bar'),
        P('The bar is run by the Hall. The Client has chosen a cash bar, so guests pay for their own drinks. Outside alcohol is not allowed on the property, parking lot included. Bartenders will '
          'ask for ID and may refuse service.'),
        S('12. Parking'),
        P('Parking is free for up to 70 cars. Cars may stay overnight at the owner\'s risk and must be gone by 10:00 AM on Sunday.'),
        S('13. Children'),
        P('Children must be with an adult at all times, above all near the pond behind the patio. High chairs and booster seats are available if they are requested with the Final Guest Count.'),
        PageBreak(),
        S('14. Cancellation'),
        P('If the Client cancels more than ninety days before the event, the Hall returns the deposit. If the Client cancels later, the Hall keeps the deposit and the rental fee. If the Client '
          'cancels after the Final Guest Count is due, the full food bill is owed.'),
        P('If the Hall cannot hold the event, it will return every payment within ten days or offer another date, as the Client prefers.'),
        S('15. Damage'),
        P('The Client will pay for damage caused by guests or vendors, at the cost of repair. The Hall and the Client will walk through the rooms together before and after the event.'),
        S('16. Weather and emergencies'),
        P('If the county orders people to stay off the roads, the event will be moved to the next open date at no charge. The patio may be closed in case of lightning.'),
        S('17. Changes'),
        P('Changes to this Agreement are valid only in writing and signed by both sides. A phone call or a text message is not enough.'),
        Spacer(1, 16),
        P('Signed: <i>Andre Batiste</i>, Client &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Date: August 14, 2026'),
        P('Signed: <i>Marisol Teague</i>, for Cedar &amp; Lark Hall Events, LLC &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Date: August 14, 2026'),
    ]
    pdf(ruta, LETTER, h, 'Cedar & Lark Hall Events, LLC - Batiste / Okafor, January 30, 2027', 'Event agreement')


# ═════════════════════════════ 4. Bernie (Hull) ═════════════════════════════

FEST_UK = (D(2026, 12, 25), D(2026, 12, 28), D(2027, 1, 1))
CONTRATISTAS = [('Dobbs & Son Plumbing', 'Plumbing', 38.0, 'Gary Dobbs', '01482 555 0131'), ('Skelwith Heating', 'Heating', 46.0, 'Anita Skelwith', '01482 555 0177'),
                ('Lund Thwaite Electrical', 'Electrical', 42.0, 'Imran Lund', '01482 555 0109'), ('Stannard Joinery', 'Joinery', 34.0, 'Pete Stannard', '01482 555 0152'),
                ('Ousebank Roofing', 'Roofing', 44.0, 'Craig Ellerker', '01482 555 0168'), ('Keldgate Damp', 'Damp', 40.0, 'Jo Keldgate', '01482 555 0126')]
TARIFA = {c[1]: c[2] for c in CONTRATISTAS}
EMPRESA = {c[1]: c[0] for c in CONTRATISTAS}
AVERIAS = {
    'Plumbing': {'E': ['Burst pipe', 'Water through ceiling', 'Only toilet blocked'], 'U': ['Leak under bath', 'Leak under kitchen sink', 'Toilet not flushing', 'Washing machine valve leaking'],
                 'R': ['Kitchen tap dripping', 'Blocked sink', 'Low water pressure', 'Shower not draining', 'Overflow running outside', 'Stopcock seized']},
    'Heating': {'E': ['No heating, tenant over 75', 'No heating, baby in home', 'Boiler leaking badly'], 'U': ['No hot water', 'No heating', 'Boiler losing pressure'],
                'R': ['Radiator cold in bedroom', 'Thermostat not working', 'Boiler making noise']},
    'Electrical': {'E': ['No power to flat', 'Burning smell from socket'], 'U': ['Sockets dead in lounge', 'Cooker switch faulty', 'Smoke alarm bleeping'], 'R': ['Light out on landing', 'Extractor fan not working', 'Doorbell dead']},
    'Joinery': {'E': ['Front door will not lock', 'Door forced, make safe'], 'U': ['Back door will not open', 'Broken window catch'], 'R': ['Back door sticking', 'Kitchen unit door off', 'Letterbox broken', 'Bannister loose']},
    'Roofing': {'E': ['Tiles down on path'], 'U': ['Leak round chimney'], 'R': ['Slipped tile', 'Gutter blocked']},
    'Damp': {'U': ['Mould in child\'s bedroom'], 'R': ['Mould in bathroom', 'Damp patch in hall']},
}
CALLES = ['Haven Street', 'Teasel Court', 'Lapwing Drive', 'Samphire Road', 'Kingfisher Close', 'Saltmarsh Walk', 'Curlew Avenue', 'Sluice Lane', 'Fenwick Terrace', 'Marram Way', 'Osier Grove', 'Bulrush Road']
INQ = ('Adeyinka Allerton Barmby Bielecki Cawood Chaudhry Constable Dent Drewery Ellerby Farrow Foss Garside Gill Harker Holtby Ibrahim Jessop Kemp Kirkwood Langdale Leake Marshall Medforth Nowak '
       'Oxtoby Pashby Petrov Quinn Ransome Sahota Skelton Stathers Tasker Ullyott Varley Wardill Wray Yusuf').split()
# abiertos: fecha, prioridad, oficio, dirección, inquilino, avería, nota
ABIERTOS = [
    (D(2026, 11, 24), 'R', 'Joinery', '9 Rowan Garth', 'Mrs Holtby', 'Front door sticking, hard to lock', 'joiner off sick'),
    (D(2026, 12, 10), 'U', 'Electrical', '5 Teasel Court', 'Mr Nowak', 'Kitchen sockets dead', 'waiting for part'),
    (D(2026, 12, 14), 'U', 'Roofing', '48 Haven Street', 'Ms Cawood', 'Leak through landing ceiling', 'too windy, rebook'),
    (D(2026, 12, 14), 'R', 'Damp', '17 Saltmarsh Walk', 'Miss Tasker', 'Damp and mould in back bedroom', 'inspection not booked'),
    (D(2026, 12, 22), 'U', 'Plumbing', '3 Lapwing Drive', 'Mr Ibrahim', 'Kitchen tap will not shut off', ''),
    (D(2026, 12, 22), 'U', 'Electrical', '27 Samphire Road', 'Mrs Wardill', 'Bathroom light and fan out', 'no access 30/12'),
    (D(2026, 12, 15), 'R', 'Roofing', '31 Rowan Garth', 'Mr Petrov', 'Gutter hanging at back', ''),
    (D(2026, 12, 16), 'R', 'Joinery', '14 Curlew Avenue', 'Ms Gill', 'Bedroom window will not close', ''),
    (D(2026, 12, 17), 'R', 'Plumbing', '40 Marram Way', 'Mr Quinn', 'Low water pressure', ''),
    (D(2026, 12, 18), 'R', 'Electrical', '6 Sluice Lane', 'Mrs Foss', 'Extractor fan not working', ''),
    (D(2026, 12, 21), 'R', 'Joinery', '22 Osier Grove', 'Mr Sahota', 'Kitchen unit door off', ''),
    (D(2026, 12, 23), 'R', 'Heating', '8 Bulrush Road', 'Mrs Varley', 'Radiator cold in bedroom', ''),
    (D(2026, 12, 29), 'R', 'Plumbing', '51 Fenwick Terrace', 'Mr Leake', 'Stopcock seized', ''),
]


def habiles(d, n):
    while n:
        d += dt.timedelta(days=1)
        if d.weekday() < 5 and d not in FEST_UK:
            n -= 1
    return d


def bernie():
    az = random.Random(SEMILLA + 4)
    dest = carpeta('bernie')
    vecino = {a[3]: a[4] for a in ABIERTOS}
    jobs = []
    while len(jobs) < 223:
        pr = az.choices('EUR', (14, 36, 50))[0]
        d = D(2026, 10, 1) + dt.timedelta(days=az.randint(0, 89))
        if pr != 'E' and (d.weekday() > 4 or d in FEST_UK):
            continue
        of = az.choices(list(AVERIAS), (36, 19, 17, 14, 8, 6))[0]
        if pr not in AVERIAS[of] or pr == 'E' and D(2026, 12, 23) < d < D(2026, 12, 29):
            continue
        if pr == 'E':
            fin = d + dt.timedelta(days=az.choices((0, 1, 2, 3), (45, 46, 6, 3))[0])
        elif pr == 'U':
            fin = habiles(d, az.choices(range(1, 11), (12, 15, 16, 15, 13, 7, 7, 5, 3, 2))[0])
        else:
            fin = habiles(d, az.choices((az.randint(3, 20), az.randint(21, 27)), (89, 11))[0])
        if fin > D(2026, 12, 31):
            continue
        dire = f'{az.randint(1, 60)} {az.choice(CALLES)}'
        if dire == '22 Kingfisher Close':
            continue
        inq = vecino.setdefault(dire, f"{az.choice(('Mr', 'Mrs', 'Ms', 'Miss'))} {az.choice(INQ)}")
        horas = az.choice((1, 1, 1.5, 1.5, 2, 2, 2.5, 3, 4))
        jobs.append([d, dire, inq, of, pr, az.choice(AVERIAS[of][pr]), fin, horas, round(az.choice((0, az.uniform(4, 60), az.uniform(10, 140))), 2), ''])
    jobs += [[d, dire, inq, of, pr, av, None, None, None, nota] for d, pr, of, dire, inq, av, nota in ABIERTOS]
    jobs.sort(key=lambda j: (j[0], j[1]))
    for i, j in enumerate(jobs):
        j.insert(0, f'HV{801 + i:04d}')

    # la factura de Dobbs: todo lo de diciembre, con tres errores puestos a propósito
    dic = sorted((j for j in jobs if j[4] == 'Plumbing' and j[7] and j[7].month == 12), key=lambda j: (j[7], j[0]))
    doble, tarifa, material = dic[3], dic[7], dic[11]
    doble[8], doble[9] = 2, 12.40
    tarifa[8], tarifa[9] = 3, 21.75
    material[8], material[9] = 1.5, 48.50

    b = Libro()
    LIB, FE = '£#,##0.00', 'dd/mm/yyyy'
    ws = b.hoja('Log', (9, 12, 24, 16, 11, 9, 24, 32, 12, 12, 9, 10, 8, 9, 12, 11, 22))
    b.titulos(ws, 1, ['Job', 'Reported', 'Address', 'Tenant', 'Trade', 'Priority', 'Contractor', 'Fault', 'Target', 'Completed', 'Status', 'On target?', 'Hours', 'Rate', 'Materials', 'Cost', 'Notes'])
    ws.freeze_panes = 'B2'
    dias = {'E': 1, 'U': 7, 'R': 20}
    res = {p: [0, 0] for p in 'EUR'}
    gasto = 0
    for r, (n, d, dire, inq, of, pr, av, fin, horas, mat, nota) in enumerate(jobs, 2):
        for c, x in zip('ABCDEFGH', (n, d, dire, inq, of, pr, EMPRESA[of], av)):
            ws[f'{c}{r}'] = x
        meta = d + dt.timedelta(days=1) if pr == 'E' else habiles(d, dias[pr])
        b.f(ws, f'I{r}', f'=IF(F{r}="E",B{r}+Key!$B$2,WORKDAY(B{r},IF(F{r}="U",Key!$B$3,Key!$B$4),Key!$B$8:$B$10))', meta, FE)
        ws[f'J{r}'] = fin
        ws[f'B{r}'].number_format = ws[f'J{r}'].number_format = FE
        b.f(ws, f'K{r}', f'=IF(J{r}="","Open","Done")', 'Done' if fin else 'Open')
        b.f(ws, f'L{r}', f'=IF(J{r}="","",IF(J{r}<=I{r},"Y","N"))', ('Y' if fin <= meta else 'N') if fin else '')
        ws[f'M{r}'], ws[f'O{r}'], ws[f'Q{r}'] = horas, mat, nota or None
        b.f(ws, f'N{r}', f'=VLOOKUP(G{r},Contractors!$A$2:$C$7,3,FALSE)', TARIFA[of], LIB)
        coste = round(horas * TARIFA[of] + mat, 2) if fin else 0
        b.f(ws, f'P{r}', f'=M{r}*N{r}+O{r}', coste, LIB)
        ws[f'O{r}'].number_format = LIB
        if fin:
            res[pr][0] += 1
            res[pr][1] += fin <= meta
            gasto += coste
    u = len(jobs) + 1
    k = b.hoja('Key', (16, 14, 40))
    for fila in (('Priority', 'Days', ''), ('Emergency', 1, 'next day'), ('Urgent', 7, 'working days'), ('Routine', 20, 'working days'), (), (), ('Bank holidays', '', ''), ('Christmas Day', FEST_UK[0]), ('Boxing Day (sub)', FEST_UK[1]), ('New Year', FEST_UK[2])):
        k.append(fila or [None])
    for r in (8, 9, 10):
        k[f'B{r}'].number_format = FE
    c = b.hoja('Contractors', (26, 13, 16, 18, 16))
    b.titulos(c, 1, ['Contractor', 'Trade', 'Rate per hour', 'Contact', 'Phone'])
    for fila in CONTRATISTAS:
        c.append(fila)
    for r in range(2, 8):
        c[f'C{r}'].number_format = LIB
    s = b.hoja('Summary', (18, 14, 14, 12))
    b.titulos(s, 1, ['Priority', 'Completed', 'On target', '%'])
    for r, (p, t) in enumerate((('E', 'Emergency'), ('U', 'Urgent'), ('R', 'Routine')), 2):
        s.cell(r, 1, t)
        b.f(s, f'B{r}', f'=COUNTIFS(Log!F2:F{u},"{p}",Log!K2:K{u},"Done")', res[p][0], '0')
        b.f(s, f'C{r}', f'=COUNTIFS(Log!F2:F{u},"{p}",Log!L2:L{u},"Y")', res[p][1], '0')
        b.f(s, f'D{r}', f'=C{r}/B{r}', res[p][1] / res[p][0], '0.0%')
    s['A6'] = 'Total spend'
    b.f(s, 'B6', f'=SUM(Log!P2:P{u})', round(gasto, 2), LIB)
    b.guardar(dest / 'Repairs log Oct-Dec BA copy.xlsx')

    factura_dobbs(dest / 'Dobbs inv 2291.pdf', dic, doble, tarifa, material)
    politica(dest / 'Repairs Policy v4 FINAL.docx')
    correo = '''From: Dawn Pickersgill
Sent: 31 December 2026 15:12
To: Bernadette Ackroyd
Subject: Board summary - repairs

Hi Bernie

Hope you managed a proper break. Board papers go out next Friday, so I need your repairs summary by 12 noon on Friday 8 January. I can’t move that one, the printers collect at one.

One side of A4, in Word, nothing fancy. For each priority (emergency, urgent, routine):
- how many jobs were completed between 1 October and 31 December
- how many of those were on target
- the percentage, to one decimal place

And underneath, the total spend on those completed jobs, ex VAT.

No tenants’ names in board papers, please.

One more thing. Dobbs’ December invoice looks high to me. Can you go through it before it goes to Finance?

Thanks
Dawn

Dawn Pickersgill
Property Services Manager
Holderness Vale Homes
01482 555 0100
'''
    (dest / 'email from Dawn 31 Dec.txt').write_bytes(correo.replace('\n', '\r\n').encode('cp1252'))


def factura_dobbs(ruta, dic, doble, tarifa, material):
    lineas, neto = [['Job', 'Address', 'Work', 'Done', 'Hours', 'Rate', 'Materials', 'Total']], 0
    orden = list(dic)
    orden.insert(dic.index(doble) + 9, doble)
    for j in orden:
        rate = 42.0 if j is tarifa else 38.0
        mat = 84.50 if j is material else j[9]
        total = round(j[8] * rate + mat, 2)
        neto += total
        lineas.append([j[0], Paragraph(j[2], CHICO), Paragraph(j[6], CHICO), j[7].strftime('%d/%m/%y'), f'{j[8]:g}', f'{rate:.2f}', f'{mat:.2f}', f'{total:.2f}'])
    iva = round(neto * .2, 2)
    P = lambda t: Paragraph(t, CUERPO)
    h = [
        Paragraph('Dobbs &amp; Son Plumbing', TIT),
        P('Unit 4, Sluice Yard, Hull · 01482 555 0131 · accounts@dobbsandson.example.com'),
        Paragraph('INVOICE 2291', SUB),
        P('Date: 31 December 2026<br/>To: Holderness Vale Homes, Repairs, Hull<br/>For: plumbing repairs completed in December 2026'),
        P('Thank you for your work this month. Each line shows your job number, the address, the date we finished, the hours on site, the hourly rate and the materials used. All prices are '
          'in pounds and do not include VAT, which is added at the end.'),
        tabla_pdf(lineas, (1.6, 3.6, 4.3, 1.9, 1.3, 1.4, 1.8, 1.7), derecha=(4, 5, 6, 7)),
        Spacer(1, 10),
        tabla_pdf([['', 'Amount'], ['Net', f'£{neto:,.2f}'], ['VAT at 20%', f'£{iva:,.2f}'], ['Total to pay', f'£{neto + iva:,.2f}']], (5, 4), derecha=(1,)),
        Spacer(1, 10),
        P('Payment is due within 30 days of the invoice date, by bank transfer, quoting invoice number 2291. Any query should reach us within 14 days. Our standard rate for Holderness Vale '
          'Homes in 2026 is the one agreed in your contractor list. Parts carry a twelve month guarantee and labour is guaranteed for six months.'),
        P('Receipts for materials are kept for two years and can be sent on request. If anything on this invoice does not match your records, please tell Gary and we will put it right.'),
        P('Gary Dobbs'),
    ]
    pdf(ruta, A4, h, 'Dobbs & Son Plumbing - Invoice 2291', 'Invoice 2291')


def politica(ruta):
    doc = documento('Calibri', 11)
    pie_con_pagina(doc, 'Holderness Vale Homes · Repairs Policy v4 · Page')
    P = doc.add_paragraph
    H = lambda t: doc.add_heading(t, 2)
    B = lambda t: doc.add_paragraph(t, style='List Bullet')
    doc.add_heading('Repairs and Maintenance Policy', 1)
    P('Version 4. Approved by the Board on 17 September 2026. In force from 1 October 2026. This version replaces version 3 in full.')
    H('1. What this policy is for')
    P('Holderness Vale Homes lets and looks after homes in Hull and the villages to the east of the city. We want every home to be safe, dry and warm, and we want tenants to know what will '
      'happen when they report a fault. This policy says who does what, how quickly, and how we check that we have kept our word.')
    P('It covers repairs inside the home, to the outside of the building and in shared areas. It does not cover planned work such as new kitchens, or damage that a tenant has caused on purpose.')
    H('2. Reporting a repair')
    P('Tenants can report a repair by phone, by email or in person at the office. The repairs desk records the job on the day it is reported and gives it a number. Numbers run in order and are '
      'never used twice.')
    P('The person who takes the call asks who lives in the home, because the answer can change the priority (see section 4). Tenants are given the job number, the priority and the date by which '
      'the work will be done.')
    H('3. Priorities and target times')
    tabla_docx(doc, [('Priority', 'What it covers', 'Target'),
                     ('Emergency (E)', 'Danger to people or serious damage to the home: major leaks, no electricity, a door that cannot be secured, a blocked toilet when it is the only one', 'We attend within 24 hours of the report'),
                     ('Urgent (U)', 'Faults that make daily life difficult: no heating or hot water, a leak that can be contained, dead sockets, a faulty extractor in a room with no window', '5 working days'),
                     ('Routine (R)', 'Everything else: dripping taps, sticking doors, gutters, loose tiles that are not a danger', '20 working days')], (3, 9.4, 3.8))
    P()
    P('Working days are Monday to Friday, not counting bank holidays. We start to count on the working day after the report. For an emergency, the clock starts when the tenant calls, and '
      'weekends and bank holidays count.')
    H('4. Homes where the priority goes up')
    P('Loss of heating or hot water is urgent for most of the year. Between 1 November and 30 April it becomes an emergency if anyone living in the home:')
    for t in ('is under five years old;', 'is 75 or older;', 'is pregnant; or', 'has an illness or disability that the cold makes worse.'):
        B(t)
    P('The repairs desk does not need proof. If the tenant tells us, we believe them, and we note it on the job. If the heating cannot be mended on the first visit, the contractor leaves two '
      'electric heaters and the repairs desk arranges the second visit before the end of the next working day.')
    H('5. Damp and mould')
    P('Damp and mould can make people ill. We do not tell tenants to open a window and leave it at that. Every report is logged as routine to start with, and someone must inspect the home within '
      '10 working days of the report, whatever else is in the diary. After the inspection the priority may go up.')
    P('The tenant receives a copy of what we found, in plain words, within three working days of the inspection.')
    H('6. Appointments')
    P('We offer morning (8 to 12) and afternoon (12 to 5) appointments. The contractor phones the tenant when they are on their way. If we miss an appointment without giving a day\'s notice, we pay the '
      'tenant £20.')
    P('If the tenant is not at home, the contractor leaves a card and we try twice more. We close the job after the third visit and write to explain why. Jobs about safety are never closed in this way.')
    H('7. Contractors')
    P('Contractors are appointed for one year at an agreed hourly rate, which is on the contractor list kept by the repairs desk. That rate applies to all jobs during the year. Any different rate has to be '
      'agreed in writing before the work starts.')
    P('We pay for each job once, at the agreed rate, for the hours and materials on our log. If an invoice and the log disagree, the repairs desk asks the contractor for evidence, such as a receipt for '
      'materials, and corrects whichever is wrong before the invoice goes to Finance.')
    P('The repairs desk can approve a job of up to £500. The Property Services Manager approves anything above that.')
    H('8. How we measure our work')
    P('Every quarter we report to the Board how many jobs were completed and how many of those were on target, for each priority. The rules are:')
    B('a job counts in the quarter in which it was completed;')
    B('an urgent or routine job is on target if it was completed on or before its target date;')
    B('an emergency is on target if it was completed on the day it was reported or on the next calendar day;')
    B('open jobs are not counted, and are listed separately if the Board asks for them.')
    H('9. Records')
    P('The completion date in the log is the date on which the work was really finished. Nobody may change it to improve a figure. If a date was typed wrongly, it is corrected with a note that says who '
      'changed it, when and why. The Board and the auditor can ask to see the log at any time.')
    P('Tenants\' personal details stay inside the organisation, except where a contractor needs them to do the job.')
    H('10. Complaints')
    P('A tenant who is unhappy with a repair can complain to the repairs desk, which replies within five working days. If that does not settle it, the Property Services Manager looks at the case again '
      'and replies within ten. After that the tenant can go to the ombudsman.')
    H('11. Review')
    P('The Property Services Manager reviews this policy every two years, or sooner if the law changes. The next review is due in September 2028.')
    guardar_docx(doc, ruta)


if __name__ == '__main__':
    for hacer in (anselmo, nelida, andre, bernie):
        hacer()
    for f in sorted(BASE.rglob('*')):
        if f.is_file():
            print(f'{f.stat().st_size:>8}  {f.relative_to(BASE)}')
