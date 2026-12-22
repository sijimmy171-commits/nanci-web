"""Shared layout for the two SUCI site catalogs. All dimensions are PDF points."""
import re
from io import BytesIO
from pathlib import Path
from functools import lru_cache
from os import environ
from reportlab.pdfgen.canvas import Canvas
from reportlab import rl_config
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from PIL import Image

rl_config.useA85 = False

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PUBLIC = ROOT/'public'
BRAND = HERE/'brand'
W, H = 1200, 675
M = 45
BLUE, INK, MUTED = '#265DA6', '#152732', '#536C7C'
LIGHT, LINE, BG = '#E9F0F6', '#BBCBD5', '#F8F8F5'
FONTDIR = Path(environ.get('SUCI_FONTS', '/System/Library/Fonts/Supplemental'))
for ref, file in [('Body', 'Arial'), ('Strong', 'Arial Bold'), ('Display', 'Arial Black'), ('Symbols', 'Arial Unicode')]:
    pdfmetrics.registerFont(TTFont(ref, str(FONTDIR/(file+'.ttf'))))

@lru_cache(maxsize=14000)
def font_for(text, font):
    if all(ord(c) in pdfmetrics.getFont(font).face.charWidths for c in text):
        return font
    assert all(ord(c) in pdfmetrics.getFont('Symbols').face.charWidths for c in text), text
    return 'Symbols'


def measure(text, size, font='Body'):
    return pdfmetrics.stringWidth(text, font_for(text, font), size)


def wrap(text, width, size, font='Body'):
    lines = []
    for paragraph in str(text).splitlines():
        line = ''
        for word in paragraph.split():
            joined = (line + ' ' + word).strip()
            if line and measure(joined, size, font) > width:
                lines.append(line)
                line = word
            else:
                line = joined
        lines.append(line)
    return lines or ['']


@lru_cache(maxsize=128)
def asset(file):
    if file.endswith('.jpg'):
        return ImageReader(file)
    im = Image.open(file)
    if file.endswith('.webp') and '-drawing.' not in file:
        # Embed photos and high-resolution color plates as DCT, preserving
        # the full pixel size. Keep the small scanned line drawings lossless.
        buffer=BytesIO()
        im.convert('RGB').save(buffer,format='JPEG',quality=94,optimize=True,subsampling=0)
        buffer.seek(0)
        return ImageReader(buffer)
    if '-drawing.webp' in file:
        return ImageReader(im.convert('L'))
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
    return ImageReader(im)


def link(n):
    return 'p' + str(n)


class Book:
    def __init__(self, path, title, count):
        self.c = Canvas(str(path), pagesize=(W, H), pageCompression=1, invariant=1)
        self.c.setTitle(title + ' | SUCI Product Selection Guide')
        self.c.setAuthor('Suzhou Nanci Electronic Appliance & Porcelain Co., Ltd.')
        self.c.setSubject('Product selection, outline drawings and technical data')
        self.c.setCreator('SUCI | Suzhou Nanci')
        self.title = title
        self.count = count
        self.n = 0
        self.pages = {}
        self.smallest = 999
        self.used = set()

    def text(self, x, y, s, size=12, font='Body', color=INK, align='left', width=None, space=0):
        s = str(s)
        if not s:
            return
        # The only ideographs in the text layer are symbols in the
        # English key to the moulded parts' original dimension callouts.
        assert s in {'深','通','向','螺母','屏蔽'} or not re.search('[\u3400-\u9fff]',s), s
        font = font_for(s, font)
        extra = space*(len(s)-1)
        w = measure(s, size, font) + extra
        if width and w > width:
            size *= (width - extra)/(w - extra)
            w = width
        self.smallest = min(size,self.smallest)
        assert size >= 7.2, (self.n, s, size)
        x -= w if align == 'right' else w/2 if align == 'center' else 0
        assert -0.5 <= x <= W-w+0.5 and 0 < y < H, (self.n,x,y,w,s)
        t = self.c.beginText(x, H-y)
        t.setFont(font, size)
        t.setFillColor(HexColor(color))
        t.setCharSpace(space)
        t.textOut(s)
        t.setCharSpace(0)
        self.c.drawText(t)

    def para(self, x, y, text, width, size=12, color=INK, font='Body', lead=1.35):
        for line in wrap(text,width,size,font):
            self.text(x,y,line,size,font,color,width=width)
            y += size*lead
        return y

    def line(self,x,y,end,y2=None,color=LINE,weight=.6):
        self.c.setStrokeColor(HexColor(color))
        self.c.setLineWidth(weight)
        self.c.line(x,H-y,end,H-(y if y2 is None else y2))

    def rect(self,x,y,w,h,color):
        self.c.setFillColor(HexColor(color))
        self.c.rect(x,H-y-h,w,h,stroke=0,fill=1)

    def image(self,path,x,y,w,h,blend=False):
        pic=asset(str(path))
        iw,ih=pic.getSize()
        scale=min(w/iw,h/ih)
        dw,dh=iw*scale,ih*scale
        self.c.saveState()
        if blend:
            self.c.setBlendMode('Multiply')
        self.c.drawImage(pic,x+(w-dw)/2,H-y-(h+dh)/2,dw,dh,mask='auto')
        self.c.restoreState()
        self.used.add(str(path))
        return x+(w-dw)/2, y+(h-dh)/2, scale

    def logo(self,x,y):
        self.text(x,y,'SUCI',24,'Strong',BLUE,space=-1)
        self.text(x+64,y,'SUZHOU NANCI',8,'Strong',INK,space=1.3)

    def jump(self,page,x,y,w,h):
        assert 1 <= page <= self.count
        self.c.linkRect('',link(page),(x,H-y-h,x+w,H-y),thickness=0)

    def start(self, chapter='', heading='', sub='', source='', outline=''):
        self.n += 1
        self.c.bookmarkPage(link(self.n))
        if outline:
            self.c.addOutlineEntry(outline,link(self.n),level=0)
        self.rect(0,0,W,H,BG)
        if self.n == 1:
            return
        self.logo(M,46)
        self.text(W-M,43,chapter.upper(),9,'Strong',BLUE,'right',space=1.5)
        self.text(M,95,heading,30,'Body',width=W-2*M,space=-.55)
        if sub:
            self.text(M,119,sub,12,'Body',MUTED,width=W-2*M)
        self.line(M,632,W-M)
        self.text(M,652,self.title.upper(),8.1,'Strong',MUTED,space=1.2)
        if self.n!=2:
            self.text(W/2,652,'CONTENTS',8.5,'Strong',BLUE,'center',space=1.2)
            self.jump(2,W/2-56,635,112,32)
        if source:
            self.text(1068,652,source.upper(),8,'Body',MUTED,'right',space=.7)
        self.text(1110,652,f'{self.n:02d}',11,'Strong',BLUE,'right')
        self.text(1118,652,'/  '+str(self.count),9,'Body',MUTED)

    def register(self,record):
        assert record['id'] not in self.pages
        self.pages[record['id']] = self.n

    def end(self):
        self.c.showPage()

    def save(self):
        assert self.n==self.count
        self.c.save()
        print(self.title, self.n, 'pages,', len(self.pages), 'linked records,', len(self.used), 'images, minimum type',round(self.smallest,1))
        return self.pages

    def cover(self, epoxy):
        self.start(outline=self.title)
        self.rect(0,0,W,H,'#F6F5F0')
        self.c.saveState()
        self.c.setFillAlpha(.12)
        pic=asset(str(BRAND/'paper_texture.png'))
        for x in range(0,W,240):
            for y in range(0,H,240):
                self.c.drawImage(pic,x,y,240,240,mask='auto')
        self.c.restoreState()
        self.text(48,52,'01   /   PRODUCT SELECTION GUIDE',10,'Strong',BLUE,space=1.75)
        self.logo(992,56)
        self.text(49,182, 'SWITCHGEAR COMPONENTS' if epoxy else 'OIL-IMPREGNATED PAPER  /  PORCELAIN',12,'Strong',BLUE,space=1.45)
        self.text(45,273,'Epoxy Resin' if epoxy else 'Transformer &',68,'Display',INK,width=508,space=-2.6)
        self.text(45,344,'Insulators.' if epoxy else 'Wall Bushings.',68,'Display',BLUE,width=508,space=-2.6)
        self.text(49,407,'Product Selection Guide',24,'Body')
        self.text(49,439,'Insulators, bushings and accessories' if epoxy else 'OIP condenser and porcelain types',20,'Body',MUTED)
        self.line(49,552,389,color='#8298A4')
        self.text(49,578,'SUZHOU NANCI',10,'Strong',space=1)
        self.text(49,601,'Epoxy resin insulation' if epoxy else 'Transformer and wall bushings',12)
        self.text(49,625,'ENGLISH EDITION',8.5,'Strong',MUTED,space=1.25)
        self.text(1155,637,'01',11,'Strong',INK,'right')
        if epoxy:
            self.image(BRAND/'epoxy-40.png',733,116,306,363,True)
            self.image(BRAND/'epoxy-24.png',594,235,200,264,True)
            self.image(BRAND/'epoxy-12.png',955,318,193,206,True)
        else:
            # Clip the original studio photograph to its outline on the cover.
            self.c.saveState()
            self.c.translate(852,H-350)
            self.c.rotate(39)
            pic=asset(str(PUBLIC/'catalog/covers/transformer.png'))
            self.c.scale(.90,.90)
            self.c.translate(-421,-128)
            p=self.c.beginPath()
            p.moveTo(15,149)
            for x,y in [(29,149),(33,158),(47,158),(49,179),(55,192),(148,191),(149,155),
                        (375,187),(416,187)]:
                p.lineTo(x,y)
            p.curveTo(425,235,470,236,485,182)
            p.lineTo(490,182)
            p.curveTo(504,243,557,237,574,179)
            for x,y in [(605,179),(617,183),(647,180),(795,148)]:
                p.lineTo(x,y)
            p.curveTo(825,155,829,112,800,111)
            for x,y in [(792,112),(672,84),(638,81),(623,75),(573,78)]:
                p.lineTo(x,y)
            p.curveTo(557,14,504,14,485,73)
            p.curveTo(469,13,429,18,414,67)
            for x,y in [(385,68),(150,99),(146,64),(53,60),(46,65),(43,96),(29,96),(27,107),(15,107)]:
                p.lineTo(x,y)
            p.curveTo(12,116,12,140,15,149)
            p.close()
            self.c.clipPath(p,stroke=0)
            self.c.drawImage(pic,0,0,843,256,mask='auto')
            self.c.restoreState()
        self.jump(2,0,0,W,H)
        self.end()

    def contents(self,entries,number,total,offset):
        suffix=f'   /   {number} of {total}' if total>1 else ''
        self.start('Product navigation','Product Selection Index'+suffix,
                   'Select a section to open its first page. Use the Contents link at the foot of each page to return.',outline='Contents'+suffix)
        if number<total:
            self.text(1155,116,'Continue to page '+str(self.n+1).zfill(2)+'  >',12,'Strong',BLUE,'right')
            self.jump(self.n+1,1000,89,155,38)
        half=(len(entries)+1)//2
        dy=min(67,474/half)
        for i,(heading,p) in enumerate(entries):
            x=45+(i//half)*570
            y=143+(i%half)*dy
            if i%half%2==0:
                self.rect(x,y,540,dy,'#EDF2F6')
            self.line(x,y,x+540,color=BLUE if i%half==0 else LINE,weight=1 if i%half==0 else .5)
            self.text(x+9,y+dy/2+3.2,f'{offset+i+1:02}',9,'Strong',BLUE)
            self.text(x+39,y+dy/2+4.2,heading,13,'Body',width=435)
            self.text(x+526,y+dy/2+4.2,f'{p:02}',12,'Strong',BLUE,'right')
            self.jump(p,x,y,540,dy)
        self.end()

    def contact(self):
        self.start('Product selection guide','Suzhou Nanci / Contact',outline='Contact')
        entries = [('Company','Suzhou Nanci Electronic Appliance & Porcelain Co., Ltd.'),
                   ('Address','Building 3, Shuangyin International Financial City, Wuzhong District, Suzhou, China'),
                   ('Email','insulatorschina@outlook.com'),('Phone','+86 15250100662, +86 13584820320'),
                   ('Website','www.insulatorschina.com')]
        y=157
        for label, value in entries:
            self.text(M,y,label.upper(),10,'Strong',BLUE,space=1.4)
            y=self.para(M,y+25,value,494,18)+30
        self.image(BRAND/'world_map.jpg',560,132,595,341,True)
        self.line(568,502,1155)
        self.para(568,532,'Confirm the selected product code, dimensions and installation requirements with the factory before ordering. Final specifications follow the approved drawing.',560,13,MUTED)
        self.end()

