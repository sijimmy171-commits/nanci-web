"""Regenerate SUCI Chinese catalogue records and extract the original illustrations.
Usage: python scripts/import-cn-catalog.py /path/to/苏州南瓷样册
Dependencies: pypdfium2, numpy, Pillow, reportlab. Original PDF pages are one based.
"""
from pathlib import Path
import json
import re
import sys

import numpy as np
import pypdfium2 as pdf
from PIL import Image
from manuals.epoxy_art import extract_epoxy_art

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'src/lib/catalog'
PUBLIC = ROOT / 'public/catalog'
SOURCE = Path(sys.argv[1])
TRANS = '变压器套管套管选型手册-苏州南瓷.pdf'
EPOXY = '环氧树脂绝缘子样册-苏州南瓷.pdf'


def open_book(name, book):
    target = PUBLIC / name
    target.mkdir(parents=True, exist_ok=True)
    return pdf.PdfDocument(SOURCE / book)


def write(name, series):
    ids = set()
    for s in series:
        assert s['media'] and s['records']
        assert all(0 < h < len(s['columns']) for h in s['highlights'])
        for r in s['records']:
            assert len(r['values']) == len(s['columns']), (r, len(s['columns']))
            assert r['id'] not in ids and re.fullmatch('[a-z0-9-]+', r['id'])
            assert r['values'][0] == r['model']
            assert all(r['values'])
            ids.add(r['id'])
    print(name, len(series), 'series,', len(ids), 'records')
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / (name+'.json')).write_text(json.dumps(series, ensure_ascii=False, indent=2)+'\n')


def runs(mask, gap=0):
    ix = np.where(mask)[0]
    if not ix.size:
        return []
    groups = np.split(ix, np.where(np.diff(ix) > gap+1)[0]+1)
    return [(int(r[0]), int(r[-1])) for r in groups]


def label(zh, en):
    return dict(zh=zh, en=en)


def save(pic, src, kind, **kw):
    pic.save(ROOT / 'public' / src[1:], quality=93, method=5)
    return dict(src=src, kind=kind, **kw)


# Data-row grid starts, in page points. Pages 31–33 have continuation tables.
TABLES = {
    8:[575],9:[576],10:[628],11:[367,716],12:[604],13:[604],14:[557],
    15:[558],16:[581],17:[581],18:[577],19:[577],20:[362,715],21:[614],
    22:[623],23:[623],24:[650],27:[567],28:[539],31:[453,657],32:[426,637],
    33:[479,641],36:[598],37:[638],38:[616],42:[578],43:[578]
}


def tables(page, n):
    """Read by glyph centres within rendered grid lines. PDF word order can join cells."""
    pic = page.render(scale=3).to_pil().convert('RGB')
    rgb = np.asarray(pic)
    ink = rgb[:, :, 0] < 192
    lines = runs(ink.sum(1) > 387*3, 1)
    tp = page.get_textpage()
    text = []
    for i in range(tp.count_chars()):
        c = tp.get_text_range(index=i, count=1).strip()
        if c:
            l,b,r,t = tp.get_charbox(i)
            text.append((1.5*(l+r), 3*page.get_height()-1.5*(b+t), c))
    # Blue engineering drawing panels, excluding short table bands
    red = rgb[:, :, 0]
    mask = (red<248) & (red>189) & (rgb[:, :, 2]>red+3)
    blue = [(i,j) for i,j in runs(mask.sum(1)>650, 6) if j-i>300]
    for index, h in enumerate(TABLES[n]):
        k = next(i for i,(v,w) in enumerate(lines) if v//3 == h)
        yy = [lines[k][0]]
        for y,_ in lines[k+1:]:
            if y-yy[-1]>75 or (n == 11 and y//3 == 428):
                break
            yy.append(y)
        xs = runs(ink[yy[0]+3:yy[-1]-2].mean(0)>.84)
        xx = [(l+r)//2 for l,r in xs if 58<l<1734]
        data = [[''.join(c for x,y,c in text if lo<x<=hi and y1<=y<y2)
                 for lo,hi in zip(xx,xx[1:])] for y1,y2 in zip(yy,yy[1:])]
        if n == 43:  # Printed flange hole diameter extends past the vertical rule.
            for row in data:
                assert row[16]=='16×Φ2' and row[17].startswith('2')
                row[16], row[17] = row[16]+'2', row[17][1:]
        y1,y2 = blue[min(index,len(blue)-1)]
        left,right = np.where(mask[y1+10])[0][[0,-1]]
        yield data, pic.crop((left-2, y1-2, right+3, y2+2))


# Dimension symbols follow the specific source table, including repeated symbols.
PREFIX = {
    'p': ('瓷件', 'Porcelain'), 'm': ('安装法兰', 'Mounting flange'),
    't': ('接线端子', 'Terminal'), 's': ('均压球', 'End shield'),
    'a': ('户外接线端子', 'Outdoor terminal'), 'b': ('油中接线端子', 'Oil-side terminal'),
    'd': ('导管', 'Tube'), 'o': ('油中最大直径', 'Max. oil-side diameter'),
    'c': ('油枕', 'Conservator'), 'j': ('引线接头', 'Lead connector'),
    'r': ('均压环', 'Grading ring'), 'i': ('浸油长度', 'Length in oil'),
    'u': ('均压罩', 'Shield'), 'f': ('SF₆ 侧法兰', 'SF₆ flange'),
    'g': ('SF₆ 侧端子', 'SF₆ terminal'), 'e': ('导电密封头', 'Sealing terminal'),
    'x': ('空气端端子', 'Air-side terminal'), 'y': ('变压器端端子', 'Transformer-side terminal'),
    'z': ('电缆引入', 'Cable lead'), 'h': ('户内端', 'Indoor end'),
}
FIELDS = {
    'model': ('型号','Model'), 'code': ('产品代号','Product code'),
    'kv': ('额定电压 (kV)','Rated voltage (kV)'), 'a': ('额定电流 (A)','Rated current (A)'),
    'ka': ('额定电流 (kA)','Rated current (kA)'), 'kg': ('重量 (kg)','Weight (kg)'),
    'L': ('总长 L','Total length L'), 'lead': ('引线 L1','Draw lead L1'),
    'cr': ('公称爬距','Nominal creepage distance'), 'nogr': ('无均压环总长 L1','Length without ring L1'),
    'dia': ('最大外径 D','Max. diameter D'), 'gap': ('绝缘距离 L1','Insulation distance L1'),
    'groove': ('密封槽直径 × 宽度 × 深度','Seal groove diameter × width × depth'),
    'gL5': ('SF₆ 侧长度 L5','SF₆ length L5'), 'gD5': ('高压端最大外径 D5','Max. HV end diameter D5'),
    'distance': ('法兰间距 L8','Flange distance L8'), 'distance9': ('法兰间距 L9','Flange distance L9'),
    'note': ('备注','Remarks'), 'fig1': ('接线端子图号','Terminal drawing'),
    'fig2': ('油中接线端子图号','Oil-side terminal drawing'), 'form': ('油中端子形式','Oil-side terminal shape'),
    'thick': ('油中端子厚度','Oil-side terminal thickness'), 'edge': ('厚度或对边','Thickness or width across flats'),
    'terminal': ('接线端子厚度','Terminal thickness'), 'outer': ('户外瓷件公称爬距','Outdoor creepage distance'),
    'inner': ('户内瓷件公称爬距','Indoor creepage distance'), 'gap2': ('户内瓷件绝缘距离 L2','Indoor insulation distance L2'),
    'ground': ('户内接地部分长度 L4','Indoor grounded length L4'),
    'height': ('安装法兰厚度 H','Flange thickness H'),
    'flanged': ('安装法兰外径 d1','Flange outer diameter d1'),
    'md1': ('安装法兰孔径 d1','Flange hole diameter d1'),
    'md2': ('安装法兰孔距 d2','Flange hole spacing d2'),
    'mn1': ('安装法兰孔数 n1','Flange hole count n1'),
    'fn1S': ('SF₆ 侧法兰孔数 n1S','SF₆ flange hole count n1S'),
    'tn2': ('接线端子孔数 n2','Terminal hole count n2'),
    'gn3': ('SF₆ 侧端子孔数 n3','SF₆ terminal hole count n3'),
    'xn2': ('空气端端子孔数 n2','Air-side terminal hole count n2'),
    'yn3': ('变压器端端子孔数 n3','Transformer-side terminal hole count n3'),
    'hL3': ('户内端总长 L3','Indoor end length L3'),
    'hd': ('户内端最大直径 d','Max. indoor end diameter d'),
    'cd3': ('油枕直径 d3','Conservator diameter d3'),
}


def column(token):
    if token in FIELDS:
        zh,en = FIELDS[token]
    elif token.startswith('ct'):
        zh,en = 'CT 长度 L'+token[2:], 'CT length L'+token[2:]
    else:
        zh,en = PREFIX[token[0]]
        zh,en = zh+' '+token[1:], en+' '+token[1:]
    if token not in 'model code kv a ka kg note fig1 fig2 form mn1 fn1S tn2 gn3 xn2 yn3'.split():
        zh += ' (mm)'
        en += ' (mm)'
    return label(zh,en)


A = 'model code kv a L '
B = A+'cr pL1 pD iL2 ct3 mL4 md ma1 mn1×d1 '
C = A+'cr pL2 pD iL3 ct4 mL5 md ma1 mn1×d1 mR mH '
D = A+'lead cr pL2 pD iL3 ct4 mL5 md ma1 mn1×d1 '
E = D.replace('pL2','pL1')
F = ' ta2 tn2×d2 sL6 sd3 sd4 dd5 '
G = A+'lead pL2 pD iL3 ct4 md ma1 mn1 md1 mR sd2 sd3 sL5 dd4 jd5 '
H = A+'gap dia iL2 ct3 flanged md2 mn1 md1 mR sd3 sd4 sL4 '
I = 'gL5 gD5 fD1S fd2S fn1S fd1S groove gD6 gL6 gD7 '
J = 'model code ka L iL1 ct2 cr pL3 pD1 oD2 mL4 mD3 mD4 mH mR mn1 md1 xL5 xA11 xA12 xB11 xB12 xC11 xn2 xd2 yL6 yD5 '
K = A+'gap outer pD gap2 inner hL3 hd height ground cd3 ma1 mn1×d1 ta2 tn2×d2'
COLUMNS = {
    8:B+'mH aa2 an2×d2 ba3 bn3×d3 od4 cd5',
    9:E+'mH mR'+F+'od4 cd5 jd8',
    10:B+'mH aA21 aA22 aa2 an2×d2 bA31 bA32 ba3 bn3×d3 sL5 sd4 sd5 od6 cd7',
    11:D+'mR mH'+F+'od4 cd5 jd8', 111:D+'mR mH'+F+'od6 cd7 jd8',
    12:D+'mH mR'+F+'od6 cd7 jd8',
    13:B+'mR mH ta2 tA21 tA22 tn2×d2 sL5 sd3 sd4 sL7 sh1 sh2 sh3 sb1 sb2 od6 cd7',
    15:E+'mR mH'+F+'od4 cd5 jd8',
    16:B+'mR mH ta2 tn2×d2 ta3 ta4 od4 sL6 sd3 sd4 thick bb1 bb2 bh1 bh2 bL7 bn3×d3 cd7',
    17:D+'mR mH ta2 tn2×d2 tA21 tA22 sL6 sd3 sd4 dd5 od6 cd7 jd8',
    18:C+'ta2 tn2×d2 tA21 tA22 sd3 sL6 sd7 od4 form edge bb1 bb2 bh1 bL7 bh2 bn3×d3',
    20:E+'mR mH'+F+'od6 cd5 jd8 rL7 rd9',
    201:E+'mR mH'+F+'od4 cd5 jd8 rL7 rd9',
    21:C+'fig1 ta2 ta3 tn2×d2 fig2 bd7 bd8 bh bh1 bh2 bn3×d3 sL6 sd3 sd4 od6 cd7 rL7 rd9',
    22:C+'ta2 tn2×d2 sL6 sd3 sd4 od6 thick bb1 bb2 bh1 bL7 bh2 bn3×d3 cd7 rL7 rd9',
    23:C+'ta2 tn2×d2 od4 cd5 rL6 rd6 fig2 edge bh bh1 bh2 bb2 bh4 bn3×d3',
    24:C.replace('L cr','L nogr cr')+'ta2 tn2×d2 od4 cd5 rL6 rd6 bd7 bd8 form bh bb1 bh1 bh2 bh4 bn3×d3',
    27:G+'td6 tL6 ta2 tn2 td7 ud8 ud9', 28:G+'ed6 eL6 ud8 ud9',
    31:H+'tn2×d2 tA×B terminal '+I+'gL7 distance uD8 kg note',
    32:H+'tn2×d2 tA×B terminal '+I+'gn3 gd3 gL7 distance uD8',
    33:H+I+'gn3 gd3 gL7 zd8 zL8 distance9 dD10',
    36:J+'yA21 yA22 yB21 yB22 yC21 yC22 yC23 yn3 yd3',
    38:J+'yB21 yB22 yC21 yC22 yC23 yn3 yd3',
    42:K,43:K,
}
for page, other in [(14,13),(19,15),(37,36)]:
    COLUMNS[page] = COLUMNS[other]


def translated(s):
    return (s.replace('分裂','Split ').replace('四面体','Four-sided')
            .replace('六面体对边78高34','Hexagonal, 78 across flats, height 34')
            .replace('拉杆式直接载流','Draw rod, bottom connected').replace('直接载流','Bottom connected'))


def transformer():
    doc = open_book('transformer', TRANS)
    result, wall = [], []
    for n in TABLES:
        panels = list(tables(doc[n-1], n))
        if n in (31,32,33):
            (rows,pic),(continued,_) = panels
            for row,extra in zip(rows, continued, strict=True):
                assert row[0] == extra[0]
                row.extend(extra[1:])
            panels = [(rows,pic)]
        for ix,(data,pic) in enumerate(panels):
            key = n if not ix else n*10+ix
            fields = COLUMNS[key].split()
            if 'kg' not in fields:
                fields.append('kg')
            series_id = f'transformer-p{n}-{ix+1}'
            draw = save(pic, f'/catalog/transformer/{series_id}.webp', 'drawing')
            records = []
            for row in data:
                code = row[0]
                model = row[1].replace('－','-')
                vals = [model,code]+[v or '—' for v in row[2:]]
                uid = 'transformer-'+code.lower().replace('.', '-')
                record = dict(id=uid, model=model, page=n, values=vals, aliases=[code])
                en = [translated(v) for v in vals]
                if en != vals:
                    record['enValues'] = en
                records.append(record)
            volts = sorted(set(row[2] for row in data), key=float) if n not in (36,37,38) else []
            voltage = ' / '.join(volts)+' kV'
            zh,en = '油纸电容式变压器套管','OIP condenser transformer bushings'
            if n >= 42:
                zh,en = '无油箱油纸电容式穿墙套管','Tankless OIP condenser wall bushings'
            elif n >= 36:
                voltage = '40.5 kV'
                zh,en = '大电流油纸电容式变压器套管','High-current OIP transformer bushings'
            elif n >= 31:
                zh,en = '油–SF₆ 套管（带压力报警）','Oil–SF₆ bushings with pressure alarm'
            elif n >= 27:
                zh,en = '油–油电容式变压器套管','Oil-to-oil OIP transformer bushings'
            if n in (9,11,17,33) or key==201:
                zh,en = zh+' · 穿缆式',en+' · Draw lead'
            if n in (8,13,14,16,18,32):
                zh,en = zh+' · 直接载流',en+' · Bottom connected'
            if n==12:
                zh,en = zh+' · 胶装法兰',en+' · Cemented flange'
            if n in (21,22):
                zh,en = zh+(' · 拉杆式' if n==21 else ' · 穿杆式'),en+' · Draw rod'
            if n in (11,13,14,21,22):
                currents = ' / '.join(sorted({row[3] for row in data},key=int))
                zh,en = zh+f' · {currents} A',en+f' · {currents} A'
            if key == 20:
                zh,en = zh+' · 均压环',en+' · Grading ring'
            if n in (37,38):
                zh,en = zh+f' · {data[0][2]} kA',en+f' · {data[0][2]} kA'
            note = {
                16:label('手册本页标题为 170 kV，代号 60555 的型号及电压栏为 145 kV。','The page heading says 170 kV. Code 60555 is listed at 145 kV.'),
                23:label('中英文标题电压不一致，按中文标题与表格保留 800 kV。','The English heading says 880 kV. The Chinese heading and data table both give 800 kV.'),
                201:label('中英文标题电压不一致，按中文标题与表格保留 550 kV。','The English heading differs. The Chinese heading and data table give 550 kV.'),
            }.get(key)
            item = dict(id=series_id,zh=voltage+' '+zh,en=voltage+' '+en,standard='OIP',
                        pdf='/catalog/transformer/SUCI_Transformer_and_Wall_Bushings_download.pdf',language='en',media=[draw],
                        columns=[column(k) for k in fields],highlights=[1,2,3,4],records=records)
            item['note'] = note or label(
                '如有爬电距离、互感器安装高度或端子镀层要求，请在询价时注明。',
                'Include any requirements for creepage distance, current transformer mounting height or terminal plating.')
            (wall if n>=42 else result).append(item)
    write('transformer', result)
    write('oip-wall', wall)


def extract_photo(image, t, b, right, title_left, title_top):
    """Extract only the photograph, excluding adjacent text and the coloured caption mark."""
    photo = image.crop((48, t, right, b))
    pixels = np.asarray(photo)
    ink = pixels.max(2) < 192
    # A few wide products extend underneath the caption. Their original photo
    # area is L-shaped, with the caption in the top right outside that area.
    start, height = title_left-48, title_top+12-t
    if right > title_left:
        ink[:height,start:] = False
        region = Image.new('RGBA', photo.size)
        region.paste(photo.crop((0,0,start,height)),(0,0))
        region.paste(photo.crop((0,height,photo.width,photo.height)),(0,height))
        photo = region
    # Keep white margins on all sides, especially for small products in tall rows.
    y = np.flatnonzero(ink.sum(1)>2)
    x = np.flatnonzero(ink.sum(0)>2)
    return photo.crop((max(0,x[0]-9),max(0,y[0]-9),
                       min(photo.width,x[-1]+10),min(photo.height,y[-1]+10)))


def epoxy():
    """Scanned catalogue. Each transcription carries the crop coordinates of its own row.
    Row format: model, Chinese/English name, printed amps, PDF page, position,
    row top/bottom, photo right, title left and title top (original bitmap pixels).
    """
    doc = open_book('epoxy', EPOXY)
    groups = json.loads((Path(__file__).parent/'catalog-cn/epoxy.json').read_text())
    seen = set()
    result = []
    page = None
    for group in groups:
        code = group['standard']
        records = []
        cols = [label('型号或原名称','Model or designation'),label('品名及用途','Product and application'),
                label('手册系列','Catalogue section'),label('图册索引','Reference')]
        if group['id']=='dxc-12':
            cols.append(label('额定电流 (A)','Rated current (A)'))
        note = label('具体尺寸以所选产品的原册图纸为准。','See the selected catalogue drawing for dimensions.')
        if code in ('DXJ','DXG'):
            note['zh'] += '询价请注明安装孔距、螺孔尺寸和高度。'
            note['en'] += ' Please specify the mounting hole spacing, tapped hole size and height.'
        if code=='DXT':
            note['zh'] += '询价请注明母排孔尺寸和是否需要热缩套管。'
            note['en'] += ' Specify the busbar opening and whether heat-shrink tubing is required.'
        if code=='DXC':
            note['zh'] += '询价请注明额定电压。'
            note['en'] += ' Please specify the rated voltage.'
        if code=='DXQ':
            note['zh'] += '询价请注明带电显示器所需功能。'
            note['en'] += ' Please specify the required voltage indicator functions.'
        for model,zh,en,amps,n,i,t,b,xp,xd,y in group.pop('rows'):
            # The site's six product categories exclude complete surge arresters.
            # TJH25-12 on p.47 is an insulating housing and remains selectable.
            if zh == '避雷器':
                continue
            if page!=n:
                page = n
                obj = list(doc[n-1].get_objects())[0]
                image = obj.get_bitmap().to_pil().convert('RGB')
            assert (n,i) not in seen
            seen.add((n,i))
            rid = f'epoxy-p{n}-{i}'
            base = '/catalog/epoxy/'+rid
            photo = extract_photo(image,t,b,xp,xd,y)
            media = [save(photo,base+'.webp','photo'),dict(src=base+'-drawing.webp',kind='drawing')]
            ref = f'{n:02}.{i:02}'
            values = [model or zh,zh,group['zh'],ref]
            english = [model.replace('KV接线子',' kV terminal') or en,en,group['en'],ref]
            if amps:
                values.append(amps)
                english.append(amps)
            item = dict(id=rid,model=values[0],page=n,values=values,enValues=english,media=media)
            if not model:
                item['nameOnly'] = True
                item['note'] = label('原册仅列名称，未列型号。请按品名、图纸和图册索引询价。','No model is printed. Quote by product name, drawing and reference number.')
                item['aliases'] = [en]
            elif '接线子' in model:
                item['aliases'] = [english[0]]
            if n==13 and i in [4,5]:
                item['note'] = label('此型号列在手册的 24 kV 栏内，与 40.5 kV 栏内同名产品分别保留。','Printed in the 24 kV section. The 40.5 kV section lists a separate item under the same model.')
            if n in [9,10] and model.endswith('-6'):
                item['note'] = label('手册将此型号列于 12 kV 栏，型号后缀保留为 -6。','Printed in the 12 kV section with the suffix -6.')
            drawing_code = {(33,3):'DXC14-12', (42,3):'DXG4-12', (42,4):'DXG5-12'}.get((n,i))
            if drawing_code:
                item['note'] = label(f'原册品名栏为 {model}，图中标为 {drawing_code}，订货前请确认。',
                                     f'The caption reads {model} but the drawing shows {drawing_code}. Confirm before ordering.')
            records.append(item)
        group.update(id='epoxy-'+group['id'],pdf='/catalog/epoxy/SUCI_Epoxy_Resin_Insulators_download.pdf',language='en',
                     note=note,media=records[0]['media'],columns=cols,highlights=list(range(1,len(cols))),records=records)
        result.append(group)
    assert len(seen)==314
    extract_epoxy_art(SOURCE)
    write('epoxy',result)


if __name__ == '__main__':
    transformer()
    epoxy()
