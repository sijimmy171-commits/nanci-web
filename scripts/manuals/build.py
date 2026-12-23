"""Build the two English SUCI PDF catalogs and their record-to-page index.
Run with --proof for local proofs. Without it, both guides must be complete.
"""
from collections import defaultdict
from math import ceil
from pathlib import Path
import json
import sys

from layout import Book, HERE, ROOT, PUBLIC, BRAND, BLUE, INK, MUTED, LIGHT, wrap, measure
from guide import guide_page

DATA = ROOT/'src/lib/catalog'
PROOF = ROOT/'.codex-temp/pdf'
proof = '--proof' in sys.argv
page_index = {}
files = {
    'epoxy': 'SUCI_Epoxy_Resin_Insulators_download.pdf',
    'transformer': 'SUCI_Transformer_and_Wall_Bushings_download.pdf',
}


def read(file):
    return json.loads(file.read_text())


def tables(name):
    return read(DATA / (name+'.json'))


def batches(items, size):
    # Keep a final single record with its neighbours when a series spans pages.
    count = ceil(len(items)/size)
    for index in range(count):
        n = min(size, len(items) - 2*(count-index-1))
        yield items[:n]
        items = items[n:]


def values(r):
    return r.get('enValues') or r['values']


def technical(book, s, records, group, outline, part, total):
    porcelain = s['id'].startswith('porcelain-')
    source = records[0]['page']
    fig = records[0]['media'][0] if porcelain else s['media'][0]
    suffix = f'   /   {part} of {total}' if total>1 else ''
    title = s['en']
    if porcelain:
        title = title.replace('Porcelain · ', 'Porcelain wall bushings  /  ') + '  ·  Fig. ' + Path(fig['src']).stem[3:]
    code = 'Figure reference' if porcelain else 'Product code'
    caption = 'Match the letter after the figure number to the terminal or mounting view.' if porcelain else 'Use the product code to match each model to its column in the table.'
    if porcelain and source==7:
        caption = 'The dimensions refer to the numbered drawing below.'
    book.start(group, title, caption + suffix, ('Porcelain' if porcelain else 'Bushing') + f' source   /   {source:02}', outline)
    book.line(45,144,471,color=BLUE,weight=1.15)
    book.text(45,164,'OUTLINE DRAWING' if porcelain else 'SERIES DRAWING',9.3,'Strong',BLUE,space=1.15)
    book.text(471,164,('Fig. '+Path(fig['src']).stem[3:]) if porcelain else 'Reference view',10,'Body',MUTED,'right')
    height = min(273, 350-17*len(records))
    book.image(PUBLIC/fig['src'][1:],45,174,426,height,True)
    y = 182+height
    book.rect(45,y,426,24,LIGHT)
    for x,spec in [(54,code),(196,'Model'),(376,'Current')]:
        book.text(x,y+16,spec,11,'Strong',BLUE)
    y+=24
    current = next(i for i,c in enumerate(s['columns']) if c['en'].startswith('Rated current ('))
    units = s['columns'][current]['en'].split('(')[1].rstrip(')')
    for r in records:
        book.register(r)
        a = values(r)
        book.text(54,y+15,a[1],11.4,'Strong',BLUE)
        book.text(196,y+15,a[0],11.4,'Strong',width=165)
        book.text(376,y+15,a[current]+' '+units,11.2,width=89)
        book.line(45,y+20,471)
        y+=20
    notes=[]
    if s.get('note') and (porcelain or s['note']['en'].startswith(('The page','The English'))):
        notes.append(s['note']['en'])
    notes.extend(r['note']['en'] for r in records if r.get('note'))
    if not notes:
        notes.append('Match dimensions to the selected code. Confirm the terminal arrangement and mounting details against the approved drawing before ordering.')
    y=book.para(46,y+18,' '.join(notes),422,10.25,MUTED)
    assert y < 640,(s['id'],y,notes)
    # One column per ordering code or original figure variant. Every dimension
    # stays attached to its original record, including blanks and split rows.
    labels=[c['en'] for c in s['columns']]
    first = [r['model'] if porcelain else values(r)[1] for r in records]
    keys = list(range(1 if porcelain else 2,len(labels)))
    x, w = 498,657
    n=len(records)
    keywidth = 212 if n<5 else 191
    cw=(w-keywidth)/n
    row_data=[]
    for i in keys:
        cells=[values(r)[i] for r in records]
        row_data.append([labels[i],*cells])
    size=min(12.2, 385/len(keys))
    h1=29 if not porcelain else 37
    for _ in range(16):
        rows=[[wrap(a,(keywidth if j==0 else cw)-10,size) for j,a in enumerate(row)] for row in row_data]
        extra=sum(max(map(len,row))-1 for row in rows)*size*1.12
        rh=(474-h1-extra)/len(rows)
        if rh>=size*1.2:
            break
        size-=.25
    assert rh>=size*1.17 and size>=9,(s['id'],rh,size)
    y=144
    book.rect(x,y,w,h1,LIGHT)
    book.line(x,y,x+w,color=BLUE,weight=1.3)
    book.text(x+7,y+h1/2+4,'Model' if porcelain else code,11,'Strong',BLUE)
    for i,a in enumerate(first):
        lines=[a]
        if porcelain and measure(a,10.5,'Strong')>cw-6:
            lines=a.split('/',1)
            if len(lines)>1:
                lines[0]+='/'
        for j,t in enumerate(lines):
            book.text(x+keywidth+cw*(i+.5),y+h1/2+3.6+(j-(len(lines)-1)/2)*11,t,10.8,'Strong',BLUE,'center',cw-4)
    y+=h1
    for i,row in enumerate(rows):
        hh=rh+(max(map(len,row))-1)*size*1.12
        if i%2==0:
            book.rect(x,y,w,hh,'#FFFFFF')
        for j,lines in enumerate(row):
            ax=x+7 if not j else x+keywidth+cw*(j-.5)
            for k,line in enumerate(lines):
                book.text(ax,y+hh/2+size*(.33+(k-(len(lines)-1)/2)*1.12),line,size,
                          'Strong' if i<2 and j else 'Body',INK if j else MUTED,
                          'center' if j else 'left',(cw if j else keywidth)-8)
        y+=hh
        book.line(x,y,x+w,weight=.4)
    for i in range(n):
        xx=x+keywidth+i*cw
        book.line(xx,144,xx,y,weight=.35)
    book.end()


def porcelain_intro(book):
    book.start('Wall bushings   /   Appendix','Porcelain wall bushings',
               'Conductor and busbar types for walls, partitions and enclosed bus ducts.',
               'Porcelain source   /   02-04','Porcelain wall bushings')
    book.text(45,169,'Type designations',17,'Body',BLUE)
    y=189
    for name,desc in [('C','Indoor, copper conductor'),('CL','Indoor, aluminium conductor'),
                      ('CWL','Outdoor to indoor, pollution-resistant, aluminium conductor'),
                      ('CW','Outdoor to indoor, copper conductor'),('CM','Indoor, busbar type'),
                      ('CMWW','Outdoor to indoor, pollution-resistant, busbar type')]:
        book.line(45,y,585)
        book.text(52,y+22,name,12,'Strong',BLUE)
        book.text(120,y+22,desc,12.3,width=452)
        y+=35
    y=book.para(45,y+18,'A number after the letters identifies the design sequence. For conductor types the numbers after the hyphen indicate rated voltage and rated current. For busbar types the three groups identify rated voltage, bore diameter and pollution class.',524,12.7)
    book.text(45,y+30,'Standards cited in the original catalog',16,'Body',BLUE)
    for i,s in enumerate(['GB 12944.1     Technical requirements for high-voltage wall bushings',
                          'GB 12944.2     Dimensions and characteristics of high-voltage wall bushings',
                          'GB 5273          Terminals for transformers, high-voltage equipment and bushings']):
        book.text(45,y+57+20*i,s,12,width=527)
    book.image(PUBLIC/'catalog/porcelain/porcelain.png',632,155,512,128,True)
    book.text(634,320,'Additional outline drawings',17,'Body',BLUE)
    book.image(BRAND/'fig9-10.png',629,333,527,180,True)
    book.para(634,542,'Figures 9 and 10 have no matching model rows in the dimension tables. Use them as reference views only.',505,12,MUTED)
    book.para(634,588,'The overview describes applications up to 35 kV. Separate dimension tables also list 40.5 kV models. Confirm the applicable rating when ordering.',505,11.4,MUTED)
    book.end()


def accessories(book,record):
    book.start('Epoxy resin   /   Auxiliary equipment','Circuit breaker insulation components',
               'Composite insulation set for outdoor AC high-voltage circuit breakers.',
               'Epoxy source   /   72, 50','Circuit breaker insulation components')
    book.register(record)
    book.line(45,145,1155,color=BLUE,weight=1.2)
    book.text(45,174,record['model'],20,'Strong')
    book.text(1155,173,'ZW SERIES',10,'Strong',BLUE,'right',space=1.05)
    book.image(PUBLIC/record['media'][0]['src'][1:],45,195,600,208,True)
    for i,(key,value) in enumerate(zip(['Application','Installation','Supply'],values(record)[1:])):
        y=217+i*51
        book.line(676,y,1155)
        book.text(685,y+30,key,14,'Body',MUTED)
        book.text(912,y+30,value,14,'Strong',INK)
    book.line(45,427,1155,color=BLUE,weight=1.2)
    book.text(45,457,'Surge arrester',18,'Strong')
    book.text(1155,456,'REFERENCE ONLY',10,'Strong',BLUE,'right',space=1.05)
    book.image(HERE/'references/surge-arrester.png',45,473,675,140,True)
    book.para(768,517,'This assembly is shown for reference. The original catalog gives no model number or electrical ratings for the arrester.',374,13,MUTED)
    book.end()


def plate(book,s,records,group,outline,part,total):
    if s['id']=='epoxy-zw':
        return accessories(book,records[0])
    source = sorted({r['page'] for r in records})
    src = f'{source[0]:02}' if len(source)==1 else f'{source[0]:02}-{source[-1]:02}'
    sub = s.get('note',{}).get('en','For outdoor AC high-voltage circuit breakers.')
    book.start('Epoxy resin   /   '+s['standard'] + (f'   /   {part:02} of {total:02}' if total>1 else ''),
               s['en'],sub, 'Epoxy source   /   '+src, outline)
    cols = 1 if len(records)<=2 else 2
    rows = ceil(len(records)/cols)
    w = 539 if cols==2 else 1110
    h = 228 if rows==2 else 472
    for i,r in enumerate(records):
        book.register(r)
        x = 45 + i%cols * 571
        y = 145 + i//cols * 245
        if i==2 and len(records)==3:
            w=1110
        a = values(r)
        book.line(x,y,x+w,color=BLUE,weight=1.2)
        book.text(x,y+25,a[0],18,'Strong',width=w-132)
        ref = 'REF.  ' + a[3]
        book.text(x+w,y+23,ref,9.4,'Strong',BLUE,'right',space=1.05)
        desc = a[1] if not r.get('nameOnly') else 'Specify the item by name and reference number.'
        if len(a)>4 and a[4]!='—':
            desc += '   /   '+a[4]+' A'
        book.text(x,y+44,desc,11.6,'Body',MUTED,width=w)
        image_height=h-63
        pw=w*.23
        book.rect(x,y+55,w,image_height,'#FFFFFF')
        book.image(PUBLIC/r['media'][0]['src'][1:],x+7,y+63,pw-14,image_height-17)
        book.line(x+pw,y+66,x+pw,y+image_height+44,color='#DEE7EB',weight=.5)
        book.image(PUBLIC/r['media'][1]['src'][1:],x+pw+9,y+59,w-pw-18,image_height-8)
        if r.get('note') and not r.get('nameOnly'):
            book.text(x,y+h+3,r['note']['en'],9,'Body',BLUE,width=w)
    book.end()


def create(kind):
    epoxy=kind=='epoxy'
    guide=HERE/('epoxy-guide.json' if epoxy else 'bushing-guide.json')
    pages=read(guide) if guide.exists() else []
    if not proof:
        required={2,70,71,72,73,74} if epoxy else {2,4,5,6,25,29,34,39,40}
        assert required.issubset({p['page'] for p in pages}),required-{p['page'] for p in pages}
    title='Epoxy Resin Insulators' if epoxy else 'Transformer & Wall Bushings'
    plan=[]
    def guide_pages(start,end):
        for page in pages:
            if start<=page['page']<=end:
                plan.append((page['title'],guide_page,(page,epoxy)))
    def series(s):
        porcelain=s['id'].startswith('porcelain-')
        if porcelain:
            figures=defaultdict(list)
            for r in s['records']:
                figures[r['media'][0]['src']].append(r)
            groups=[batch for entries in figures.values() for batch in batches(entries,5)]
        else:
            groups=list(batches(s['records'],4 if epoxy else 5))
        for part,records in enumerate(groups,1):
            label=s['en'] if part==1 else ''
            group = 'Porcelain wall bushings' if porcelain else 'OIP wall bushings' if records[0]['page']>=42 else 'Transformer bushings'
            plan.append((label,plate if epoxy else technical,(s,records,group,label,part,len(groups))))
    if epoxy:
        guide_pages(1,69)
        for s in tables('epoxy')+tables('zw'):
            series(s)
        guide_pages(70,74)
    else:
        entries=tables('transformer')+tables('oip-wall')
        for start,end in [(1,24),(25,28),(29,33),(34,38),(39,43)]:
            guide_pages(start,end)
            for s in entries:
                if start<=s['records'][0]['page']<=end:
                    series(s)
        plan.append(('Porcelain wall bushings',porcelain_intro,()))
        for s in tables('porcelain'):
            series(s)
    # The longer bushing index spans two pages. Each direct link remains
    # independent of the page numbers printed in the source catalogs.
    total_entries=sum(bool(p[0]) for p in plan)+1
    index_count=ceil(total_entries/28)
    entries=[(p[0],i+2+index_count) for i,p in enumerate(plan) if p[0]]
    count=len(plan)+index_count+2
    entries.append(('Suzhou Nanci / Contact',count))
    filename=(PROOF if proof else PUBLIC/'catalog'/kind)/files[kind]
    book=Book(filename,title,count)
    book.cover(epoxy)
    chunk_size=ceil(total_entries/index_count)
    for i,chunk in enumerate(batches(entries,chunk_size)):
        book.contents(chunk,i+1,index_count,i*chunk_size)
    for _,draw,args in plan:
        draw(book,*args)
    book.contact()
    mapping=book.save()
    assert len(mapping)==(309 if epoxy else 151)
    page_index.update(mapping)


if __name__=='__main__':
    PROOF.mkdir(parents=True,exist_ok=True)
    for kind in files:
        create(kind)
    dst=PROOF if proof else ROOT/'src/lib'
    (dst/'catalog-manual-pages.json').write_text(json.dumps(page_index, indent=2,sort_keys=True)+'\n')

