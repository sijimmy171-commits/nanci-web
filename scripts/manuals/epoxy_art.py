"""Extract the plates for the epoxy catalog from the original scanned PDF.

Usage: python scripts/manuals/epoxy_art.py /path/to/苏州南瓷样册
Requires pypdfium2, numpy, Pillow and reportlab. All rectangles are measured
on the original embedded scan, with (0,0) at the top left of the bitmap.
"""
from pathlib import Path
import io
import json
import sys

import numpy as np
from PIL import Image
import pypdfium2 as pdf
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[2]
SCANS = ROOT / 'scripts/catalog-cn/epoxy.json'
PUBLIC = ROOT / 'public/catalog/epoxy'
BOOK = '环氧树脂绝缘子样册-苏州南瓷.pdf'

# First horizontal rule of the separate busbar-opening table in each plate.
# Numeric cells stay in their printed positions, including split columns.
BUSBAR = {
    17: [(645,168,712),(646,331,713),(646,530,713),None,(648,858,715)],
    18: [(599,185,664),(600,318,664),(600,485,665),(600,656,665),(581,847,691)],
    19: [(632,207,713),(632,382,714),None,(610,696,715),(630,859,697)],
    20: [(625,188,690),(623,326,689),(624,546,690),(624,666,689),None],
    21: [(647,205,714),(646,379,713),(647,507,713),None,(647,862,713)],
    22: [(623,184,689),(624,335,689),None,(626,675,691),(626,871,692)],
    23: [(647,163,715),(648,324,715),(653,506,716),None,None],
    24: [None,None,(624,542,688),(624,724,689),None],
    25: [None,(647,373,713),None,None,None],
}

# Most row boundaries in the photo manifest refer to the dotted separator.
# For these entries the illustration ends elsewhere. On p.51 the inset at
# the foot of the drawing even extends through the rule into the gutter.
BOTTOM = {
    (16, 3): 649, (20, 1): 307, (32, 3): 646, (32, 4): 816, (42, 1): 305, (42, 3): 710,
    (42, 4): 892, (44, 2): 478, (45, 1): 309, (47, 2): 484, (48, 3): 647,
    (48, 4): 815, (49, 1): 307, (49, 2): 509, (49, 3): 701, (51, 4): 839,
    (55, 1): 512, (55, 2): 907, (57, 3): 659, (60, 1): 307, (63, 1): 321,
    (63, 2): 538, (63, 4): 937, (69, 1): 318, (69, 2): 524, (69, 4): 916,
}

# Freestanding labels outside the drawing linework. Keep the tiny inline
# depth and thread callouts intact. No numeric cells are retyped.
NOTES = {
    (18, 2): [(636, 436, 665, 447, '(max.)')],
    (19, 1): [(668, 223, 713, 235, '(cross)'), (666, 236, 713, 247, '(cross)')],
    (19, 2): [(668, 398, 713, 409, '(cross)'), (666, 411, 713, 422, '(cross)')],
    (31, 3): [(585, 548, 619, 556, 'View K'), (585, 631, 619, 641, 'View K')],
    (49, 2): [(452, 458, 507, 468, 'Section B-B')],
    (49, 3): [(438, 658, 492, 668, 'Section A-A')],
    (68, 1): [(472, 261, 518, 270, 'Cutout')],
    (68, 2): [(496, 406, 541, 415, 'Cutout')],
    (68, 3): [(521, 553, 565, 562, 'Cutout')],
    (68, 4): [(580, 692, 638, 705, 'Cutout')],
    (68, 6): [(506, 975, 556, 987, 'Cutout')],
}


def legend(width, height, words):
    """Typeset an English caption in place of the Chinese table heading."""
    buffer = io.BytesIO()
    canvas = Canvas(buffer, pagesize=(width, height))
    font = 'Helvetica-Bold'
    size = min(height * 0.8, (width - 1) / canvas.stringWidth(words, font, 1))
    canvas.setFont(font, size)
    canvas.drawCentredString(width/2, (height - size * 0.72)/2, words)
    canvas.showPage()
    canvas.save()
    with pdf.PdfDocument(buffer.getvalue()) as d:
        return d[0].render().to_pil().convert('L')


def plate(page, row):
    model, zh, en, amps, n, i, t, b, xp, xd, y = row
    data = np.asarray(page.convert('L'))
    # Locate the edge of the caption independently of the dimension leaders
    # beside it. A full-width horizontal cut could lose their top labels.
    ink = np.flatnonzero((data[y:y+11, xd:742] < 192).any(axis=0)) + xd
    end = np.split(ink, np.where(np.diff(ink) > 18)[0]+1)[0][-1] + 3
    # The upper dimension label abuts the model on p.36; p.65 has an
    # unusually wide gap between the product name and the model number.
    end = {(36, 1): 453, (65, 4): 442}.get((n, i), end)
    last = y + (14 if (n, i) == (6, 2) else 13)
    left, right = xp, 751
    top = y - 3 if (n, i) in {(18, 3), (18, 4), (38, 3)} else y
    bottom = BOTTOM.get((n, i), 1008 if b >= 1000 else b - 2)
    layer = data[top:bottom,left:right].copy()
    layer[:last-top, :max(0,end-left)] = 255
    if (n, i) == (51, 4):
        # Keep the full detail where the original separator cuts through
        # it, but crop away the rest of that separator on either side.
        layer[829-top:, :471-left] = 255
        layer[829-top:, 539-left:] = 255
    # Extract the line-art channel. The scan has a pale grey background
    # pattern. Preserve all grey levels darker than that paper background.
    gray = np.minimum(255, layer.astype(float)*255/218).astype('uint8')
    img = Image.fromarray(gray)
    def typeset(x1,y1,x2,y2,text):
        assert left<=x1<x2<=right and top<=y1<y2<=bottom
        img.paste(legend(x2-x1,y2-y1,text), (x1-left,y1-top))
    table = BUSBAR[n][i-1] if n in BUSBAR else None
    if table:
        x1,y1,x2=table
        typeset(x1,y1+2,x2+1,y1+13,"Busbar opening")
    for note in NOTES.get((n, i), ()):
        typeset(*note)
    # Clip to lines and their margin, discarding isolated scanner dust.
    mask = np.asarray(img) < 223
    yy = np.flatnonzero(mask.sum(axis=1) > 1)
    xx = np.flatnonzero(mask.sum(axis=0) > 1)
    return img.crop((max(0,xx[0]-6), max(0,yy[0]-4),
                     min(img.width,xx[-1]+7), min(img.height,yy[-1]+5)))


def extract_epoxy_art(source):
    """Write only the art referenced by the 314 in-scope catalog records."""
    source = Path(source)
    PUBLIC.mkdir(exist_ok=True, parents=True)
    rows = [r for g in json.loads(SCANS.read_text()) for r in g['rows'] if r[1] != '避雷器']
    assert len(rows) == 314
    with pdf.PdfDocument(source / BOOK) as doc:
        number = None
        for row in rows:
            n, i = row[4:6]
            if n != number:
                number = n
                page = list(doc[n-1].get_objects())[0].get_bitmap().to_pil().convert('RGB')
                assert page.size == (805, 1099), 'Unexpected scan size. Check crop coordinates.'
            if n == 55:
                # Front and rear photos share a column. End the clip below
                # the rear view but before the printed rear-view caption.
                t = row[6]
                photo = page.crop((84, t, 185, t+332))
                photo.save(PUBLIC / f'epoxy-p{n}-{i}.webp', lossless=True)
            drawing = plate(page, row)
            drawing.save(PUBLIC / f'epoxy-p{n}-{i}-drawing.webp', lossless=True)
    print('Plates extracted:', len(rows))


if __name__ == '__main__':
    extract_epoxy_art(Path(sys.argv[1]))
