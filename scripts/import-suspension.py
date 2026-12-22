"""Regenerate the suspension catalogue. Usage: python3 scripts/import-suspension.py /path/to/南瓷产品手册英文"""
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
URL = '/catalog/suspension/'
OUT = ROOT / 'public' / URL.strip('/')
TARGET = ROOT / 'src/lib/catalog/suspension.json'

# Only group tables from the same book, product family and schema. Numbers
# refer to the original Disc table IDs or the Suspension source pages.
DISC = [
    ([6], 'AC normal · Clevis', '交流普通型 · 槽型'),
    ([7, 8], 'AC normal · 70–120 kN', '交流普通型 · 70–120 kN'),
    ([9, 10], 'AC normal · 160–240 kN', '交流普通型 · 160–240 kN'),
    ([11], 'AC normal · 300 kN', '交流普通型 · 300 kN'),
    ([12, 13, 14], 'AC anti-pollution · Under-rib · 70–300 kN', '交流耐污型 · 伞下棱 · 70–300 kN'),
    ([15], 'AC anti-pollution · Under-rib · 420–840 kN', '交流耐污型 · 伞下棱 · 420–840 kN'),
    ([16, 17, 18], 'AC anti-pollution · Two outer ribs · 70–120 kN', '交流耐污型 · 双层伞 · 70–120 kN'),
    ([19], 'AC anti-pollution · Two outer ribs · 160 kN', '交流耐污型 · 双层伞 · 160 kN'),
    ([20], 'AC anti-pollution · Two outer ribs · 210–300 kN', '交流耐污型 · 双层伞 · 210–300 kN'),
    ([21, 22], 'AC anti-pollution · Two outer ribs · 70–550 kN', '交流耐污型 · 双层伞 · 70–550 kN'),
    ([23, 24, 25, 26, 27], 'AC anti-pollution · Three outer ribs', '交流耐污型 · 三层伞'),
    ([28, 29], 'Aerodynamic', '空气动力型'),
    ([30], 'ANSI · AC normal clevis', 'ANSI · 交流普通型槽型'),
    ([31], 'ANSI · AC normal · 52-3 / 52-5', 'ANSI · 交流普通型 · 52-3 / 52-5'),
    ([32], 'ANSI · AC normal · 52-8 to 52-12', 'ANSI · 交流普通型 · 52-8 至 52-12'),
    ([33], 'ANSI · AC anti-pollution', 'ANSI · 交流耐污型'),
    ([34], 'BS 137 · AC normal', 'BS 137 · 交流普通型'),
    ([35], 'Overhead ground wire', '架空地线用盘形悬式瓷绝缘子'),
    ([37, 38], 'DC anti-pollution · Under-rib', '直流耐污型 · 伞下棱'),
    ([39], 'DC anti-pollution · Two outer ribs', '直流耐污型 · 双层伞'),
    ([40, 41], 'DC anti-pollution · Three outer ribs', '直流耐污型 · 三层伞'),
]

SUSP = [
    ([3], 'Clevis', '槽型'),
    ([4, 5, 6, 8], 'Normal · 70–160 / 240–530 kN', '普通型 · 70–160 / 240–530 kN'),
    ([7], 'Normal · 210 kN', '普通型 · 210 kN'),
    ([9], 'Anti-pollution', '耐污型'),
    ([10, 12], 'Double-shed · 70 / 120 / 160 kN', '双伞耐污型 · 70 / 120 / 160 kN'),
    ([11, 13], 'Double-shed · 100 / 160–300 kN', '双伞耐污型 · 100 / 160–300 kN'),
    ([14], 'Double-shed · 500–545 mm creepage', '双伞耐污型 · 爬电距离 500–545 mm'),
    ([15, 16], 'Tri-shed', '三伞耐污型'),
    ([17], 'Aerodynamic', '空气动力型'),
    ([18], 'Overhead ground wire', '架空地线用盘形悬式瓷绝缘子'),
    ([20], 'ANSI · Clevis', 'ANSI · 槽型'),
    ([21], 'ANSI · Normal', 'ANSI · 普通型'),
    ([22], 'BS 137 · Normal', 'BS 137 · 普通型'),
]

LABELS = {
    'IEC Designation': 'IEC 代号', 'ANSI Designation': 'ANSI 代号',
    'Type': '产品型号', 'Cat No.': '工厂代号', 'Fig. No.': '图号',
    'Rated M&E Failing Load': '额定机电破坏负荷', 'Nominal Diameter': '公称直径',
    'Nominal Diameter D': '公称直径 D', 'Nominal Insulator Diameter': '绝缘子公称直径',
    'Nominal Unit Spacing': '公称结构高度', 'Nominal Unit Spacing H': '公称结构高度 H',
    'Nominal Creepage Distance': '公称爬电距离', 'Ball & Socket Size': '球窝连接尺寸',
    'Ball & Socket Coupling': '球窝连接标记', 'Locking Device': '锁紧销型式',
    'Routine Tensile Load': '逐个拉伸负荷', 'Impact Strength': '打击破坏负荷',
    'Dry': '干', 'Wet': '湿', 'Pos.': '正极性', 'Neg.': '负极性',
    'Positive': '正极性', 'Negative': '负极性', 'Critical Impulse': '冲击',
    'Power-frequency Puncture Voltage': '工频击穿电压',
    'Power-frequency Puncture Voltage (r.m.s.)': '工频击穿电压有效值',
    'Net Weight(approx.)': '净重（约）', 'Weight': '重量',
    'Coupling Designation': '连接标记', 'Mounting Arrangement': '悬挂方式',
    '1-hour Electromechanical Load': '1 小时机电负荷', 'Gap Adjustment Range': '间隙距离调整范围',
    'Power-frequency Dry Discharge Voltage at 20 mm Gap': '20 mm 间隙下工频干放电电压',
    'Power-frequency Wet Discharge Voltage at 20 mm Gap': '20 mm 间隙下工频湿放电电压',
    'Power-frequency Dry Flashover Voltage without Gap': '无间隙工频干闪络电压',
    'Power-frequency Wet Flashover Voltage without Gap': '无间隙工频湿闪络电压',
    '1 min Power-frequency Wet Withstand Voltage without Gap': '无间隙 1 分钟工频湿耐受电压',
    'Recovery Voltage': '恢复电压', 'Inductive Current (15 mm Gap)': '感性电流（间隙 15 mm）',
    'Capacitive Current (15 mm Gap)': '容性电流（间隙 15 mm）', 'Arc Extinction Time': '熄弧时间',
    'Arc Withstand Performance (2 times)': '耐电弧性能（2 次）',
    'Test Voltage to Ground': '对地试验电压', 'Max.RIV at 1MHz': '1 MHz 下最大无线电干扰电压',
    '': '', 'D': 'D', 'H': 'H', 'Dimensions': '尺寸',
    'Critical-impulse Flashover Voltage': '雷电冲击闪络电压',
    'Low-frequency Flashover Voltage': '工频闪络电压',
    'Minimum Flashover Voltage': '最小闪络电压',
    'Minimum Flashover Voltage / 50% Critical Impulse': '最小闪络电压 / 50% 雷电冲击',
    'Minimum Flashover Voltage / Power-frequency': '最小闪络电压 / 工频',
    'Radio-influence Voltage Data': '无线电干扰数据',
    'Withstand Voltage': '耐受电压', 'Withstand Voltage / Power-frequency': '耐受电压 / 工频',
    'Net Weight(approx)': '净重（约）',
}


def pair(en, zh):
    return {'en': en, 'zh': zh}


def column(row):
    # Keep all original cell text. Normalize only the presentation of headings.
    en = row.get('label_en') or row.get('label')
    group = (row.get('group_en') or row.get('group', '')).replace(' > ', ' / ')
    group = {'at No.': 'Cat No.', 'Net Weigh (approx)': 'Net Weight(approx)'}.get(group, group)
    en = {'Ball 8 SocketSize': 'Ball &Socket Size',
          '50%lighting impulse flashover voltage at 20mm gap':
              '50% lightning impulse flashover voltage at 20 mm gap'}.get(en, en)
    zh = LABELS.get(en) or row.get('label_zh')
    group_zh = row.get('group_zh') or LABELS[group]
    if row.get('values_zh') and en in ('Suspension mode', 'Mounting Arrangement'):
        zh += '（Suspension 悬垂 / Tension 耐张）'
    assert zh, row
    unit = f" ({row['unit']})" if row['unit'] else ''
    return pair(' · '.join(filter(None, [group, en])) + unit,
                ' · '.join(filter(None, [group_zh, zh])) + unit)


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def sources(base):
    disc = base / 'SUCI_Disc_重新制作_v1/full'
    tables = {int(t['id'][1:]): t for t in map(read, sorted((disc / 'data').glob('T*.json')))}
    pages = {(n, c): n + 9 for n, t in tables.items() for c in range(len(t['columns']))}
    yield 'disc', disc, 'SUCI_Disc_Insulators_download.pdf', tables, pages, DISC

    susp = base / 'SUCI_Suspension_完整手册_v1'
    batches = [read(path) for path in sorted((susp / 'data').glob('batch_*.json'))]
    tables = {t['source_pdf_page']: t for b in batches for t in (b['pages'] if isinstance(b, dict) else b)}
    pages = {(p['source_pdf_page'], c): p['new_page']
             for p in read(susp / 'data/page_mapping.json') for c in p['columns']}
    # In these three tables the designation or load appears only in the table header.
    for n in [20, 21, 22]:
        t = tables[n]
        label = 'Rated M&E Failing Load' if n == 22 else 'ANSI Designation'
        t['rows'].insert(0, dict(label=label, group='', unit='kN' if n == 22 else '', values=t['columns']))
    yield 'susp', susp, 'SUCI_Porcelain_Suspension_Insulators_download.pdf', tables, pages, SUSP

NOTES = {
    ('disc', 9, 6): pair('The printed reference is U160/146. Please confirm the designation.',
                        '原册参考型号为 U160/146，请确认代号。'),
    ('disc', 21, 2): pair('The IEC code UI00BELP has an ambiguous I/1 character. Please confirm.',
                         '原册 IEC 代号 UI00BELP 中 I 和 1 字形相近，请确认。'),
    ('disc', 26, 2): pair('Please verify the printed weights of 20.0 kg (cylindrical) and 15.4 kg (conical).',
                         '原册圆柱头重 20.0 kg、圆锥头重 15.4 kg，请确认。'),
    ('disc', 27, 5): pair('The handbook lists U840BP with reference U760BP/300T. Please confirm both codes.',
                         '手册的 IEC 代号 U840BP 与参考型号 U760BP/300T 不一致，请确认。'),
    ('disc', 38, 5): pair('The printed wet DC withstand voltage is ±170 kV. Please verify this value.',
                         '原册湿直流耐受电压为 ±170 kV，请确认。'),
    ('susp', 14, 7): pair('The printed routine tensile load is 105 kN. Please confirm.',
                         '原册逐个拉伸负荷为 105 kN，请确认。'),
    ('susp', 15, 5): pair('The closely spaced IEC code reads U120BM/LP. Please confirm.',
                         '原册 IEC 代号字间距较小，按 U120BM/LP 录入，请确认。'),
    ('susp', 21, 4): pair('No ANSI designation is printed for this column. Please use the catalogue number.',
                         '原册本列 ANSI 代号为空，请按工厂代号询价。'),
}

GROUP_NOTES = {
    ('disc', 33): pair('The ANSI headings are load figures. Each catalogue number specifies a head type and zinc sleeve option.',
                       '原册 ANSI 栏为负荷式数字。每个工厂代号对应一种头型和锌套配置。'),
    ('disc', 34): pair('This table is organized by load. Each catalogue number specifies a head type and zinc sleeve option.',
                       '本表按负荷分列。每个工厂代号对应一种头型和锌套配置。'),
    ('susp', 18): pair('Both rated load rows and the arc withstand notation are reproduced as printed.',
                       '原册有两行额定机电破坏负荷，均按原样保留。耐电弧性能按原册写法列示。'),
    ('susp', 21): pair('Routine tensile load is printed in kN with two figures per cell. Please confirm units.',
                       '逐个拉伸负荷在原册中标为 kN，每格列有两个数值，请确认单位。'),
    ('susp', 22): pair('This table gives loads and catalogue numbers. The catalogue number identifies each option.',
                       '原册按负荷分列，各规格以工厂代号标识。'),
}


def drawings(directory, book, n, table):
    images = []
    for i, fig in enumerate(table.get('drawings') or table['figures'], 1):
        match = re.fullmatch(r'Fig\. (\d+)', fig.get('label', ''))
        number = match[1] if match else str(fig.get('figure_number') or '')
        file = directory / fig['path']
        name = f'{book}-{n:02}-{i}{file.suffix}'
        shutil.copyfile(file, OUT / name)
        images.append((number, URL + name))
    return images


def image_options(images, number, page):
    # A numbered drawing can be shared by multiple variants. Only bind where
    # BOTH the cell and original drawing carry the same figure number.
    matched = [src for num, src in images if num == number and num]
    if matched:
        return [dict(src=src, kind='drawing',
                     en=f'Fig. {number} · p. {page}', zh=f'图 {number} · 手册第 {page} 页') for src in matched]
    return [dict(src=src, kind='reference',
                 en=f'Series drawing · p. {page}', zh=f'系列参考图 · 手册第 {page} 页')
            for num, src in images if not num]


def indexes(rows):
    ids = [r.get('id') or r['label'] for r in rows]
    types = ('type', 'Type', 'ansi', 'ANSI Designation', 'iec', 'IEC Designation', 'reference', 'Cat No.')
    aliases = [i for i, key in enumerate(ids) if key in types or key.startswith('cat')]
    highlights = []
    for options in [('rated', 'failing_load', 'Rated M&E Failing Load'),
                    ('creepage', 'Nominal Creepage Distance'),
                    ('diameter', 'Nominal Diameter', 'Nominal Diameter D', 'Nominal Insulator Diameter'),
                    ('spacing', 'Nominal Unit Spacing', 'Nominal Unit Spacing H')]:
        highlights.append(max(i for i, key in enumerate(ids) if key in options))
    return ids, aliases, highlights


def option_columns(book, n, ids):
    # These tables have no type field. The four order numbers identify
    # distinct configurations at each load, with a separate heading for each.
    if book == 'disc' and n in (33, 34):
        return [ids.index(key) for key in ('cat_conical_without', 'cat_conical_with',
                                           'cat_cylindrical_without', 'cat_cylindrical_with')]
    return []


def alias_codes(value, key):
    # Always retain the printed designation. Only split paired IEC codes
    # and paired factory numbers in their own fields (not e.g. U550B/240).
    for line in value.splitlines():
        line = line.strip().lstrip('/')
        if not re.search('[0-9A-Za-z]', line):
            continue
        yield line
        if key in ('iec', 'IEC Designation'):
            yield from re.split(r'/(?=U)', line)
        elif key.startswith('cat') or key == 'Cat No.':
            yield from re.split(r'/(?=24\d{3})', line)


def make_record(book, n, c, page, rows, images):
    ids, alias_indices, _ = indexes(rows)
    values = [row['values'][c] for row in rows]
    fields = dict(zip(ids, values))
    model = fields.get('type') or fields.get('Type') or fields.get('ANSI Designation') or fields.get('ansi')
    options = [values[i] for i in option_columns(book, n, ids)]
    if options:
        assert all(options) and len(set(options)) == 4
        model = ' / '.join(options)
    elif not model:
        model = 'Cat. ' + fields['Cat No.']
    names = model.splitlines()
    aliases = dict.fromkeys(code for i in alias_indices for code in alias_codes(values[i], ids[i]))
    notes = []
    if (book, n, c + 1) in NOTES:
        notes.append(NOTES[book, n, c + 1])
    if len(names) > 1:
        notes.append(pair('The handbook groups these models in one column. Please specify the model and catalogue number you need.',
                          '手册将这些型号合在一列，请在询价时注明所需型号和工厂代号。'))
    figure = fields.get('figure') or fields.get('Fig. No.')
    media = image_options(images, figure, page)
    assert media
    if figure and media[0]['kind'] == 'reference':
        notes.append(pair('The table cites Fig. 2. The second drawing is unnumbered and is shown for reference only.',
                          '本列图号为 2，原册第二张图未编号，仅供系列参考。'))
    # IDs are independent of translated labels, ordering in the UI, and PDF pagination.
    result = dict(id=f'{book}-{n:02}-{c + 1:02}', model=' / '.join(names), page=page,
                  values=values, aliases=list(aliases), media=media)
    if notes:
        result['note'] = {lang: ' '.join(note[lang] for note in notes) for lang in ('en', 'zh')}
    return result


def main(base):
    series = []
    OUT.mkdir(parents=True, exist_ok=True)
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    for book, directory, pdf, tables, pages, groups in sources(base):
        name = 'Disc' if book == 'disc' else 'Suspension'
        filename = name.lower() + '.pdf'
        shutil.copyfile(base / '网站上传_20261007' / pdf, OUT / filename)
        assert sorted(tables) == sorted(n for ids, *_ in groups for n in ids)
        for ids, en, zh in groups:
            first = ids[0]
            records = []
            for n in ids:
                table = tables[n]
                rows = table['rows']
                std = table.get('note_en') or table['notes'][0]
                cols = [column(row) for row in rows]
                if (book, n) == ('susp', 18):
                    # This handbook repeats its load row, first as a group heading.
                    cols[2] = pair('Rated M&E Failing Load · Group (kN)', '额定机电破坏负荷 · 分组 (kN)')
                keys, _, highlights = indexes(rows)
                if n == first:
                    schema, columns, standard = keys, cols, std
                assert schema == keys and standard == std and columns == cols, (book, n, [
                    (a, b) for a, b in zip(columns, cols) if a != b])
                images = drawings(directory, book, n, table)
                assert all(len(row['values']) == len(table['columns']) for row in rows)
                for c in range(len(table['columns'])):
                    records.append(make_record(book, n, c, pages[n, c], rows, images))
            first_img = records[0]['media'][0]['src']
            group = dict(id=f'{book}-group-{first:02}', en=f'{name} · {en}', zh=f'{name} 册 · {zh}',
                         standard=standard, pdf=URL + filename, language='en', columns=columns,
                         media=[dict(src=first_img, kind='reference', en='Series drawing', zh='系列参考图')],
                         highlights=highlights, records=records)
            options = option_columns(book, first, schema)
            if options:
                group['optionColumns'] = options
            notes = []
            if (book, first) in GROUP_NOTES:
                notes.append(GROUP_NOTES[book, first])
            if book == 'disc' and 30 <= first <= 33:
                notes.append(pair('The RIV frequency follows the English heading (1 MHz). The original Chinese heading is unclear.',
                                  '无线电干扰电压的频率按英文表头 1 MHz 列示，原中文表头不清晰。'))
            if notes:
                group['note'] = {lang: ' '.join(note[lang] for note in notes) for lang in ('en', 'zh')}
            series.append(group)
    records = [r for g in series for r in g['records']]
    assert len({r['id'] for r in records}) == len({tuple(r['values']) for r in records}) == 265
    for prefix, count, total in [('disc-', 160, 3598), ('susp-', 105, 2018)]:
        rows = [r for r in records if r['id'].startswith(prefix)]
        assert len(rows) == count and sum(len(r['values']) for r in rows) == total
    TARGET.write_text(json.dumps(series, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    drawings_used = {image['src'] for r in records for image in r['media']}
    print(f'{len(series)} groups, {len(records)} specifications, {len(drawings_used)} original drawings')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
