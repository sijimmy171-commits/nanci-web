"""Import the scanned porcelain wall bushing tables and ZW insulation set.
Usage: python scripts/import-porcelain.py <苏州南瓷样册 directory>
Requires pypdfium2 and Pillow. Coordinates are relative to a 395-unit-wide page.
"""
import json
from pathlib import Path
import sys
import pypdfium2 as pdf

source = Path(sys.argv[1])
out = Path('public/catalog/porcelain')
out.mkdir(parents=True, exist_ok=True)
book = source / '瓷穿墙套管样册-苏州南瓷.pdf'
doc = pdf.PdfDocument(book)


def extract(page, name, left, top, right, bottom):
    scale = page.get_width() / 395
    rect = (scale * left, page.get_height() - scale * bottom,
            page.get_width() - scale * right, scale * top)
    page.render(scale=3 / scale, crop=rect).to_pil().save(out / (name + '.png'))
    return '/catalog/porcelain/' + name + '.png'


figures = {
    1: (3, 31, 73, 207, 173), 2: (3, 208, 73, 371, 173),
    3: (3, 26, 182, 371, 283), 4: (3, 26, 288, 371, 391),
    5: (3, 26, 396, 371, 496), 6: (4, 14, 70, 370, 182),
    7: (4, 80, 183, 345, 291), 8: (4, 21, 293, 380, 389),
    11: (7, 30, 50, 345, 148), 12: (7, 30, 148, 345, 218),
    13: (7, 30, 219, 345, 312), 14: (7, 30, 313, 345, 394),
}
drawings = {n: extract(doc[pg-1], f'fig{n}', *coords)
            for n, (pg, *coords) in figures.items()}
photo = dict(src=extract(doc[1], 'porcelain', 35, 458, 380, 515),
             kind='reference', zh='瓷穿墙套管 · 通用实图', en='Porcelain wall bushings · Reference photo')

# Verbatim row values from physical pages 5–7. Repeated headings and merged
# installation / pollution class / altitude cells are expanded for each inquiry.
rows5 = """CL-10/630 1 10 630 530 330 130 40 8 – 1 13 20 40 2 95 14 175 2 115 – – 4
CWWL-10/400-2 1 10 400 520 360 158 40 5 – 1 11 15 30 2 75 14 175 2 115 230 II 4
CWWL-10/630-2 1 10 630 560 360 158 40 8 – 1 13 20 40 2 95 14 175 2 115 230 II 4
CWWL-10/1000-2 2.A 10 1000 520 360 158 63 12.5 – 1 14 15 30 4 75 14 150 4 150 230 II 4
CWWL-10/1600-2 2.B 10 1600 520 360 158 63 12.5 10 2 14 15 30 4 75 14 150 4 150 230 II 4
CWWL-10/2000-2 2.B 10 2000 600 365 158 100 10 10 2 18 25 50 4 115 14 200 4 200 230 II 8
CWWL-10/3150-2 2.C 10 3150 600 365 158 100 12.5 10 3 18 25 50 4 115 14 200 4 200 230 II 8
CWWL-10/400-4 1 10 400 680 515 235 40 5 – 1 11 15 30 2 75 14 175 2 115 360 IV 4
CWWL-10/630-4 1 10 630 720 515 235 40 8 – 1 13 20 40 2 95 14 175 2 115 360 IV 4
CWWL-10/1000-4 2.A 10 1000 680 515 235 63 12.5 – 1 14 15 30 4 75 14 150 4 150 360 IV 4
CWWL-10/1600-4 2.B 10 1600 680 515 235 63 12.5 10 2 14 15 30 4 75 14 150 4 150 360 IV 4
CWWL-20/2000-4 3.A 20 2000 835 590 255 100 10 10 2 18 25 50 4 115 15 220 4 250 744 IV 8
CWWL-20/3150-4 3.B 20 3150 930 685 335 100 12.5 10 3 18 25 50 4 115 15 220 4 250 744 IV 8
CWWL-20/4000-4 3.C 20 4000 950 685 335 125 12.5 10 3 18 25 60 4 125 16 220 4 250 744 IV 8
CWL-35/630 4 35 630 1020 815 372 40 8 – 1 13 20 40 2 95 15 200 4 225 595 _ 4
CWL-35/1000 5.A 35 1000 980 815 372 63 12.5 – 1 14 15 30 4 75 15 220 4 245 595 _ 4
CWL-35/1600 5.B 35 1600 980 815 372 63 12.5 10 2 14 15 30 4 75 15 220 4 245 595 _ 4
CWL-35/400 4 35 400 1200 1035 478 40 5 – 1 11 15 30 2 75 15 200 4 225 690 _ 4
CWWL-35/630 4 35 630 1240 1035 478 40 8 – 1 13 20 40 2 95 15 200 4 225 690 _ 4
CWWL-35/1000 5.A 35 1000 1200 1035 478 63 12.5 – 1 14 15 30 4 75 15 220 4 245 690 _ 4
CWWL-35/1600 5.B 35 1600 1200 1035 478 63 12.5 10 2 14 15 30 4 75 15 220 4 245 690 _ 4
CWWL-35/400-3 4 35 400 1085 920 440 40 5 – 1 11 15 30 2 75 15 200 4 225 1015 III 4
WWL-35/630-3 4 35 630 1125 920 440 40 8 – 1 13 20 40 2 95 15 200 4 225 1015 III 4
CWWL-35/1000-3 5.A 35 1000 1085 920 440 63 12.5 – 1 14 15 30 4 75 15 220 4 245 1015 III 4
CWWL-35/1600-3 5.B 35 1600 1085 920 440 63 12.5 10 2 14 15 30 4 75 15 220 4 245 1015 III 4"""

rows6 = """C-10/400 7 10 400 490 330 130 40 4 – 1 13 20 – 1 45 14 175 2 115 – – 4
C-10/630 7 10 630 530 330 130 40 6.3 – 1 18 20 – 1 45 14 175 2 115 – – 4
CWW-10/400-2 2 10 400 520 360 158 40 4 – 1 11 15 30 2 75 14 175 2 115 230 II 4
CWW-10/630-2 2 10 630 560 360 158 40 6.3 – 1 13 20 40 2 95 14 175 2 115 230 II 4
CWW-10/1000-2 3.a 10 1000 520 360 158 63 10 – 1 14 15 30 4 75 14 150 4 150 230 II 4
CWW-10/1600-2 3.b 10 1600 520 360 158 63 10 10 2 14 15 30 4 75 14 150 4 150 230 II 4
CWW-10/400-4 2 10 400 680 515 235 40 4 – 1 11 15 30 2 75 14 175 2 115 360 IV 4
CWW-10/630-4 2 10 630 720 515 235 40 6.3 – 1 13 20 40 2 95 14 175 2 115 360 IV 4
CWW-10/1000-4 3.a 10 1000 680 515 235 63 10 – 1 14 15 30 4 75 14 150 4 150 360 IV 4
CWW-10/1600-4 3.b 10 1600 680 515 235 63 10 10 2 14 15 30 4 75 14 150 4 150 360 IV 4
CWW-20/2000-4 5.a 20 2000 930 680 330 100 10 10 1 18 20 40 4 115 15 220 4 250 744 _ 4
CWW-20/3150-4 5.b 20 3150 930 680 330 100 10 10 2 18 25 50 4 115 15 220 4 250 744 _ 4
CWW-20/4000-4 5.b 20 4000 990 685 335 125 10 10 2 18 32.5 60 4 135 18 240 4 260 744 _ 4
CWW-35/400 5 35 400 980 815 372 40 4 – 1 11 15 30 2 75 15 200 4 225 595 I 4
CWW-35/630 5 35 630 1020 815 372 40 6.3 – 1 13 20 40 2 95 15 200 4 225 595 I 4
CWW-35/1000 6.a 35 1000 980 815 372 63 10 – 1 14 15 30 4 75 15 220 4 245 595 I 4
CWW-35/1600 6.b 35 1600 980 815 372 63 10 10 2 14 15 30 4 75 15 220 4 245 595 I 4
CWW-35/400-3 5 35 400 1085 920 440 40 4 – 1 11 15 30 2 75 15 200 4 225 1015 III 4
CWW-35/630-3 5 35 630 1125 920 440 40 6.3 – 1 20 20 40 2 95 15 200 4 225 1015 III 4
CWW-35/1000-3 6a 35 1000 1085 920 440 63 10 – 1 15 15 30 4 75 15 220 4 245 1015 III 4
CWW-35/1600-3 6b 35 1600 1085 920 440 63 10 10 2 15 15 30 4 75 15 220 4 245 1015 III 4
CWW-35/2000-3 8 35 2000 1438 920 440 – – – – 18 25 50 4 125 15 220 4 245 1015 III 4"""

rows7 = """CWW-40.5/2000-4 11 40.5 2000 1300 1100 560 100 220 15 30 80 10 250 15 17 – 1400
CWW-40.5/630-4 12 40.5 630 1150 960 490 95 220 20 40 40 6 225 15 14 – 1260
CWW-24/4000-4 13 24 4000 930 680 450 125 220 25 50 100 10 250 15 17 – 744
CWW-40.5/3150-4 14 40.5 3150 1190 960 490 115 220 25 50 100 10 250 15 17 – 1260"""

def labels(en, zh):
    assert len(en) == len(zh)
    return [dict(en=a, zh=b) for a, b in zip(en, zh)]


base = labels(['Model', 'Figure', 'Rated voltage (kV)', 'Rated current (A)'],
              ['套管型号', '图号', '额定电压 (kV)', '额定电流 (A)'])
columns = base + labels(
    ['Overall length L', 'End cap spacing l1', 'End length L2', 'Bar width b',
     'Bar thickness δ', 'Bar spacing S', 'Bar count', 'Terminal hole d1',
     'Terminal pitch a1', 'Terminal pitch a2', 'Holes per terminal', 'Projection l3',
     'Flange hole d2', 'Flange pitch a', 'Flange hole count', 'Wall opening d',
     'Outdoor creepage', 'Pollution class', 'Cantilever failing load (kN)', 'Installation', 'Notes'],
    ['总长 L','两端盖间长度 l1','一端长度 L2','导电排宽 b','导电排厚 δ','铜排间距 S','导电排片数',
     '接线端子孔径 d1','端子孔距 a1','端子孔距 a2','每端孔数','伸出 l3','法兰孔径 d2',
     '法兰孔距 a','法兰孔数','墙洞直径 d','户外端公称爬电距离','污秽等级','额定弯曲破坏负荷 (kN)','安装场所','备注'])
dims = ['L', 'L₁', 'L₂', 'L₃', 'a', 'a₁', 'a₂', 'b', 'δ', 'd', 'd₁', 'd₂']
other = base + labels([d + ' (mm)' for d in dims], [d + ' (mm)' for d in dims]) + labels(
    ['Cantilever failing load (kN)', 'Outdoor nominal value (catalog heading)'],
    ['弯曲破坏负荷 (kN)', '户外公称（原表表头）'])
series = []
for page, rows, title in [(5, rows5, ('CL / CWL / CWWL', 'CL / CWL / CWWL')),
                           (6, rows6, ('C / CWW · 10–35 kV', 'C / CWW · 10–35 kV')),
                           (7, rows7, ('CWW · 24 & 40.5 kV', 'CWW · 24、40.5 kV'))]:
    table = dict(id=f'porcelain-p{page}', en=f'Porcelain · {title[0]}', zh=f'瓷穿墙套管 · {title[1]}',
                 standard='GB 12944', language='en', pdf='/catalog/transformer/SUCI_Transformer_and_Wall_Bushings_download.pdf',
                 media=[photo], columns=other if page==7 else columns, highlights=[2,3,4,1],records=[])
    table['note'] = dict(
        en='The source does not state a unit for the length columns on this page. Check the figure and dimensions when ordering.',
        zh='此页原表未标注长度列的单位。订货前请核对图号和尺寸。') if page!=7 else dict(
        en='The last column is labelled “Outdoor nominal” without a complete parameter name. Confirm its meaning before use.',
        zh='末列表头仅标明“户外公称”，未给出完整参数名，请确认含义。')
    for row,line in enumerate(rows.splitlines(),1):
        # '_' is an empty printed cell, distinct from a printed dash.
        values=['' if token=='_' else token for token in line.split()]
        model,fig=values[:2]
        number=int(fig.split('.')[0].rstrip('ab'))
        english=values.copy()
        if page!=7:
            indoor=page==6 and row<=2
            location=('', '') if page==5 and row==1 else (('户内', 'Indoor') if indoor else ('户外—户内', 'Outdoor–indoor'))
            altitude=(page==5 and (8<=row<=11 or 18<=row<=21)) or (page==6 and 7<=row<=10)
            values+=[location[0], '适用于海拔3000米以下地区' if altitude else '']
            english+=[location[1], 'For altitudes below 3,000 m' if altitude else '']
        assert len(values)==len(table['columns']), (model,len(values))
        record=dict(id=f'porcelain-p{page}-r{row}',model=model,page=page,values=values,enValues=english,
                    media=[dict(src=drawings[number],kind='drawing',en='Catalog figure '+fig,zh='手册图 '+fig),photo])
        if model=='CL-10/630':
            record['note']=dict(en='The original catalog defines CL as an indoor aluminium conductor bushing but leaves the installation cell blank for this model.',
                                zh='原册将 CL 解释为户内铝导体穿墙套管，此条的安装场所栏为空。')
        if model=='WWL-35/630-3':
            record['note']=dict(en='The source prints WWL-35/630-3. Confirm the model prefix before ordering.',
                                zh='原表型号印作 WWL-35/630-3，订货前请确认型号前缀。')
        table['records'].append(record)
    series.append(table)

ep = pdf.PdfDocument(next(source.glob('环氧树脂绝缘子*.pdf')))
zw_photo = dict(src=extract(ep[71],'zw',70,393,255,485),kind='photo')
zw = dict(id='epoxy-zw',en='Circuit breaker insulation components',zh='断路器复合绝缘件',standard='ZW',
          pdf='/catalog/epoxy/SUCI_Epoxy_Resin_Insulators_download.pdf',language='en',media=[zw_photo],columns=labels(['Model','Application','Installation','Supply'],
          ['型号','适用设备','安装场所','电流类型']),highlights=[1,2,3],records=[
          dict(id='epoxy-zw-12-630-20',model='ZW-12/630-20',page=72,media=[zw_photo],
               values=['ZW-12/630-20','高压断路器','户外','交流'],
               enValues=['ZW-12/630-20','HV circuit breaker','Outdoor','AC'])])
for name,data in [('porcelain',series),('zw',[zw])]:
    Path(f'src/lib/catalog/{name}.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    print(name, sum(len(s['records']) for s in data))
