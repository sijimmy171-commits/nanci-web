"""Read the published PDFs back. Verify internal links, printed IDs and data columns."""
from collections import defaultdict
import json
from pathlib import Path
import re

import pypdfium2 as pdf
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[2]
LIB = ROOT/'src/lib'


def compact(text):
    return ''.join(text.split())


def check_links(file):
    reader = PdfReader(file)
    page_ids = {p.indirect_reference.idnum: n for n, p in enumerate(reader.pages, 1)}
    index = set()
    count = 0
    for n, page in enumerate(reader.pages, 1):
        targets = []
        for ref in page['/Annots']:
            annotation = ref.get_object()
            assert annotation['/Subtype']=='/Link'
            targets.append(page_ids[annotation['/Dest'][0].idnum])
        if n!=2:
            assert 2 in targets, (file,n)
        if n in (2,3):
            index.update(targets)
        count+=len(targets)
    assert {reader.get_destination_page_number(d)+1 for d in reader.outline[1:]} <= index
    return count


def check_records(file, pages):
    links = check_links(file)
    checked = 0
    with pdf.PdfDocument(file) as doc:
        for n,page in enumerate(doc,1):
            tp = page.get_textpage()
            text = tp.get_text_bounded()
            assert 'SUCI' in text and '�' not in text, n
            if n==len(doc):
                assert 'insulatorschina@outlook.com' in text
            assert 'DXQ' not in text and 'voltage indicators' not in text.lower(), (file, n)
            marks = re.findall(r'[\u3400-\u9fff]+',text)
            if marks:
                assert 'Drawing key' in text and set(marks)=={'深','通','向','螺母','屏蔽'}, (n,marks)
            entries = pages.get(n,[])
            for j,(group, record) in enumerate(entries):
                rid = record['id']
                a = record.get('enValues',record['values'])
                assert compact(a[0]) in compact(text), (rid,n,a[0])
                if rid.startswith('epoxy-p'):
                    cols=1 if len(entries)<=2 else 2
                    x=45+(j%cols)*571
                    y=145+(j//cols)*245
                    width=1110 if cols==1 or (j==2 and len(entries)==3) else 539
                    caption=compact(tp.get_text_bounded(x-2,675-y-51,x+width+2,675-y))
                    assert compact(a[0]) in caption and 'REF.'+a[3] in caption, (rid,n,caption)
                    if len(a)>4 and a[4]!='—':
                        assert compact(a[4]+' A') in caption
                elif not rid.startswith('epoxy-'):
                    # Read each vertical product column as a single sequence, including
                    # wrapped dimension values and the product code or figure variant.
                    left=498+(212 if len(entries)<5 else 191)
                    w=(1155-left)/len(entries)
                    value=tp.get_text_bounded(left+j*w,55,left+(j+1)*w,531)
                    expected = a if rid.startswith('porcelain-') else a[1:]
                    assert compact(value)==compact(''.join(expected)),(rid,n,value,expected)
                    current=next(i for i,c in enumerate(group['columns']) if c['en'].startswith('Rated current ('))
                    unit=group['columns'][current]['en'].split('(')[1].rstrip(')')
                    key=compact(tp.get_text_bounded(45,55,471,531))
                    assert compact(a[1]+a[0]+a[current]+unit) in key,(rid,n,key)
                checked+=1
        assert checked==sum(map(len,pages.values()))
        print(file.name,len(doc),'pages,',links,'links,',checked,'records verified')


if __name__=='__main__':
    index=json.loads((LIB/'catalog-manual-pages.json').read_text())
    books=defaultdict(lambda: defaultdict(list))
    seen=set()
    for name in ['epoxy','zw','transformer','oip-wall','porcelain']:
        for table in json.loads((LIB/'catalog'/(name+'.json')).read_text()):
            assert table['language']=='en'
            for row in table['records']:
                assert row['id'] not in seen
                seen.add(row['id'])
                books[table['pdf']][index[row['id']]].append((table,row))
    assert len(books)==2 and len(seen)==460 and seen==set(index)
    for url, pages in books.items():
        check_records(ROOT/'public'/url.lstrip('/'),pages)
