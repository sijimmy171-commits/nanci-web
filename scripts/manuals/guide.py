"""Flow bilingual-source technical notes and performance tables into the SUCI page grid."""
import json
from layout import HERE, M, BLUE, INK, LIGHT, LINE, wrap, measure
from PIL import Image

REFS=HERE/'references'
LABELS=json.loads((REFS/'labels.json').read_text()) if (REFS/'labels.json').exists() else {}


def illustration(book,file,x,y,w,h):
    ox,oy,k=book.image(REFS/file,x,y,w,h,True)
    for left,top,width,height,label in LABELS.get(file,[]):
        l,t,a,b=ox+k*left,oy+k*top,k*width,k*height
        book.rect(l,t,a,b,'#FFFFFF')
        book.text(l+a/2,t+b*.83,label,min(b*.9,12),'Body',INK,'center',a)

def widths(section,w):
    cols=section['columns']
    rows=section['rows']
    assert all(len(row)==len(cols) for row in rows), section
    need=[]
    for j,col in enumerate(cols):
        longest=max(measure(str(row[j]),11) for row in rows)
        need.append(max(60,min(155,longest+18),min(125,measure(col,11)*.58)))
    return [a*w/sum(need) for a in need]


def section(book,block,x,y,w,size,scale):
    def write(*args,**kwargs):
        if book: book.text(*args,**kwargs)
    def rule(*args,**kwargs):
        if book: book.line(*args,**kwargs)
    if block.get('heading'):
        write(x,y+size*1.2,block['heading'],min(18,size*1.32),'Body',BLUE,width=w)
        y+=size*2
    if block.get('images'):
        images=block['images']
        cell=(w+12)/len(images)
        target=325 if any('cutout' in f for f in images) else 215 if 'outline' in images[0] else 194
        h=min(target*scale,max((cell-12)*ratio(f) for f in images))
        for i,file in enumerate(images):
            if book: illustration(book,file,x+i*cell,y,cell-12,h)
        y+=h+12
    if block.get('items'):
        for j,item in enumerate(block['items']):
            rule(x,y,x+w)
            write(x+2,y+size*1.35,f'{j+1:02}',size*.78,'Strong',BLUE)
            y+=size*1.36
            for line in wrap(item,w-33,size):
                write(x+31,y,line,size,'Body',INK,width=w-32)
                y+=size*1.32
            y-=.5*size
        y+=size*.4
    if block.get('columns'):
        symbols=block.get('symbols',[])
        sw=min(72,w*.085) if symbols else 0
        ws=widths(block,w-sw)
        sz=min(size,13.5)
        for k,row in enumerate([block['columns'], *block['rows']]):
            font = 'Strong' if k==0 else 'Body'
            cs = sz*.91 if not k else sz
            parts=[wrap(v,cw-10,cs,font) for v,cw in zip(row,ws)]
            h=cs*(1.17*max(map(len,parts))+.82)
            if book:
                book.rect(x,y,w,h,LIGHT if not k else '#FFFFFF' if k%2 else '#F5F7F8')
                rule(x,y,x+w,color=LINE if k else BLUE,weight=.5 if k else 1.2)
                if symbols:
                    if k==0:
                        write(x+sw/2,y+h/2+4,'Symbol',cs,'Strong',BLUE,'center',sw-4)
                    elif symbols[k-1]:
                        book.image(REFS/symbols[k-1],x+3,y+2,sw-6,h-4,True)
                left=x+sw
                for j,(lines,cw) in enumerate(zip(parts,ws)):
                    if j or sw: rule(left,y,left,y+h,weight=.4)
                    for a,line in enumerate(lines):
                        write(left+cw/2,y+h/2+cs*(.34+(a-(len(lines)-1)/2)*1.17),line,cs,font,BLUE if not k else INK,'center',cw-7)
                    left+=cw
            y+=h
        rule(x,y,x+w)
    return y+min(22,1.3*size)


def ratio(filename):
    with Image.open(HERE/'references'/filename) as im:
        return im.height/im.width


def column(book,blocks,x,w,size,scale,y=145):
    for s in blocks:
        y=section(book,s,x,y,w,size,scale)
    return y-min(22,1.3*size)


def guide_page(book,page,epoxy):
    blocks=page['sections']
    ref=page['page']
    chapter='Auxiliary equipment   /   Reference' if epoxy and ref>69 else 'Ordering information' if epoxy else 'Technical information'
    title=page['title']
    source=page.get('source',f'{ref:02}')
    note = ('Use the REF. number to identify a specific drawing, especially if two products share a model. '
            'The two numbers indicate the original page and item position.') if epoxy and ref==2 else ''
    book.start(chapter,title,note,source=('Epoxy' if epoxy else 'Bushing')+' source   /   '+source,outline=title)
    # Preserve reading order when choosing the best column break.
    options = []
    if len(blocks)>1 and not blocks[0].get('symbols'):
        options=[(i,w) for i in range(1,len(blocks)) for w in [532,611,453,675,389]]
    options.append((len(blocks),1110))
    if 'cutout' in str(blocks[-1].get('images',[])):
        options=[(len(blocks)-1,675),(len(blocks)-1,611)]
    def needed(layout,sz,scale):
        split,w=layout
        return max(column(None,blocks[:split],M,w,sz,scale),
                   column(None,blocks[split:],M+w+46,1064-w,sz,scale) if split<len(blocks) else 0)
    for i in range(36):
        size=max(10,15-i*.22)
        factor=max(.42,1.1-i*.02)
        fits=[option for option in options if needed(option,size,factor)<=619]
        if fits: break
    assert fits, (title, [(k,needed(k,size,factor)) for k in options])
    split,w=min(fits,key=lambda opt: needed(opt,size,factor)+(95 if opt[1]==1110 and len(blocks)>1 else 0)+abs(532-opt[1])*.1)
    bottom=column(book,blocks[:split],M,w,size,factor)
    if split<len(blocks):
        bottom=max(bottom,column(book,blocks[split:],M+w+46,1064-w,size,factor))
        book.line(M+w+23,145,M+w+23,bottom,weight=.7)
    print('Guide:',ref, title, split,w,'font',round(size,1),'last y',round(bottom))
    book.end()
