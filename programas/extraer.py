"""Pasa a texto los Word, Excel, PDF y PowerPoint que dejó cada asistente, igual para todos.
   python -I comparar/extraer.py <carpeta resultados>   -> escribe extraidos.json {huella: {abre, texto, paginas?}}
   Las páginas de los Word se cuentan en el PDF que saca Word (a-pdf.ps1): si no está instalado, quedan sin contar."""
import json, os, sys, re, subprocess
sys.stdout.reconfigure(encoding='utf-8')
base = sys.argv[1]
de = os.path.join(base, 'archivos')
queda = os.path.join(base, 'extraidos.json')
ya = json.load(open(queda, encoding='utf-8')) if os.path.exists(queda) else {}

def docx(f):
    import docx as D
    from docx.table import Table
    from docx.text.paragraph import Paragraph
    d = D.Document(f)
    partes, letras = [], []
    def parrafo(p):
        for r in p.runs:
            if r.font.size and r.text.strip(): letras.append(r.font.size.pt)
        return ('# ' if p.style and p.style.name and p.style.name.startswith(('Heading', 'Title')) else '') + p.text
    for s in d.sections:
        t = ' '.join(p.text for p in s.header.paragraphs if p.text.strip())
        if t: partes.append(f'[encabezado] {t}')
        break
    for hijo in d.element.body.iterchildren():
        if hijo.tag.endswith('}p'):
            t = parrafo(Paragraph(hijo, d))
            if t.strip(): partes.append(t)
        elif hijo.tag.endswith('}tbl'):
            for fila in Table(hijo, d).rows:
                celdas = []
                for c in fila.cells:
                    for p in c.paragraphs: parrafo(p)
                    celdas.append(' '.join(c.text.split()))
                partes.append('| ' + ' | '.join(celdas) + ' |')
    for s in d.sections:
        t = ' '.join(p.text for p in s.footer.paragraphs if p.text.strip())
        if t: partes.append(f'[pie] {t}')
        break
    normal = d.styles['Normal'].font.size
    return {'texto': '\n'.join(partes), 'letra': f"de {min(letras):g} a {max(letras):g} puntos" if letras else (f'{normal.pt:g} puntos' if normal else '')}

def xlsx(f):
    import openpyxl
    con, val = openpyxl.load_workbook(f), openpyxl.load_workbook(f, data_only=True)
    partes = []
    for h in con.worksheets:
        partes.append(f'[hoja {h.title}]')
        v = val[h.title]
        for fila in h.iter_rows():
            celdas = []
            for c in fila:
                if c.value is None: celdas.append(''); continue
                ya_dado = v[c.coordinate].value
                celdas.append(f'{c.value}' if not str(c.value).startswith('=') else f'{ya_dado if ya_dado is not None else "(fórmula sin calcular)"} <{c.value}>')
            if any(celdas): partes.append('| ' + ' | '.join(celdas) + ' |')
    return {'texto': '\n'.join(partes)}

def pdf(f):
    import pymupdf
    d = pymupdf.open(f)
    letras = [s['size'] for p in d for b in p.get_text('dict')['blocks'] for l in b.get('lines', []) for s in l['spans'] if s['text'].strip()]
    return {'texto': '\n'.join(p.get_text() for p in d), 'paginas': d.page_count, 'letra': f'de {min(letras):.0f} a {max(letras):.0f} puntos' if letras else ''}

def pptx(f):
    from pptx import Presentation
    return {'texto': '\n'.join(s.text_frame.text for d in Presentation(f).slides for s in d.shapes if s.has_text_frame)}

COMO = {'.docx': docx, '.xlsx': xlsx, '.pdf': pdf, '.pptx': pptx}
for n in sorted(os.listdir(de)) if os.path.isdir(de) else []:
    h, ext = os.path.splitext(n)
    if h in ya: continue
    if ext not in COMO: ya[h] = {'ext': ext, 'abre': None, 'texto': ''}; continue
    try: ya[h] = {'ext': ext, 'abre': True, **COMO[ext](os.path.join(de, n))}
    except Exception as e: ya[h] = {'ext': ext, 'abre': False, 'texto': '', 'por': f'{type(e).__name__}: {e}'[:200]}
    ya[h]['texto'] = re.sub(r'\n{3,}', '\n\n', ya[h]['texto'])[:12000]
# Las hojas de un Word son las que salen al pasarlo a PDF con Word: el conteo que Word dice sin imprimir no siempre es el mismo
pdfs = os.path.join(base, 'pdf')
if os.name == 'nt' and any(x['ext'] == '.docx' and x['abre'] and not x.get('paginas') for x in ya.values()):
    import pymupdf
    os.makedirs(pdfs, exist_ok=True)
    try:
        r = subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'a-pdf.ps1'), os.path.abspath(de), os.path.abspath(pdfs)], capture_output=True, text=True, errors='replace', timeout=60 + 8 * len(ya))
        print('Word a PDF:', (r.stdout or r.stderr).strip()[:300])
    except subprocess.TimeoutExpired:
        n = os.path.join(pdfs, 'word.pid')
        if os.path.exists(n): subprocess.run(['taskkill', '/f', '/pid', open(n).read().strip()], capture_output=True)
        print('Word se demoró demasiado: cerré el que abrí yo. Los que faltan quedan sin contar.')
    for h, x in ya.items():
        f = os.path.join(pdfs, h + '.pdf')
        if x['ext'] == '.docx' and os.path.exists(f): x['paginas'] = pymupdf.open(f).page_count
json.dump(ya, open(queda, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(ya), 'documentos;', sum(1 for x in ya.values() if x['abre'] is False), 'no abren')
