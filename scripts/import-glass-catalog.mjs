// Run from the project root with the approved English manual's "full" folder.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import assert from 'node:assert/strict';

const root = process.argv[2];
if (!root) throw new Error('Usage: node scripts/import-glass-catalog.mjs <full>');
const read = (file) => JSON.parse(readFileSync(join(root, 'data', file + '.json'), 'utf8'));
const pages = read('page_map');
const profiles = [
  ['standard', 'Standard Profile', '标准型'],
  ['stain', 'Stain-resistant Profile', '耐污型'],
  ['ordinary', 'Open Air Profile / AC', '空气动力型 / 交流'],
  ['dc', 'DC Profile', '直流型'],
  ['double', 'Double-Umbrella Profile', '双伞型'],
  ['open_dc', 'Open Air Profile / DC', '空气动力型 / 直流'],
  ['three_ac', 'Three-Shells Profile / AC', '三伞型 / 交流'],
  ['three_dc', 'Three-Shells Profile / DC', '三伞型 / 直流'],
  ['railway', 'Railway Catenary', '铁路接触网型'],
  ['ansi', 'ANSI / AC System', 'ANSI / 交流系统'],
  ['complex', 'Earth Wire', '地线型'],
];

mkdirSync('public/glass', { recursive: true });
function asset(path) {
  const name = basename(path);
  copyFileSync(join(root, 'assets', name), join('public/glass', name));
  return '/glass/' + name;
}

const ids = new Set();
let total = 0;
const catalog = profiles.map(([key, en, zh]) => {
  const source = read(key);
  const { columns, rows, value_translations = {}, group_headers_zh = {} } = source;
  const media = [
    ...(source.photos ?? []).map(photo => ({ src: asset(photo.path), figure: '' })),
    ...source.figures?.map(f => ({ src: asset(f.path ?? f.asset), figure: f.figure ?? f.caption.replace('Figure ', '') })) ?? [],
  ];
  if (key === 'ordinary') {
    media.push({ src: asset('ordinary_photo.png'), figure: '' }, { src: asset('ordinary_drawing.png'), figure: '7' });
  }

  const records = rows.map(({ model, values }, index) => {
    assert.equal(model, values[0]);
    assert.equal(columns.length, values.length);
    const page = pages.find(p => p.key === key && (!p.records || (index >= p.records[0] && index < p.records[1])));
    assert.ok(page);
    // The table and original row identify a specification even when codes overlap.
    const id = [key.replaceAll('_', '-'), index + 1, model.toLowerCase().replace(/[^a-z0-9]+/g, '-')].join('-');
    assert(!ids.has(id));
    ids.add(id);
    total += values.length;
    return { id, page: page.page, values };
  });

  return {
    key, en, zh, standard: key === 'ansi' ? 'ANSI' : 'GB & IEC', media,
    columns: columns.map(({ id, en, zh, unit, group }) => {
      if (key === 'ansi' && group) {
        const label = group_headers_zh[group].replace(/\(.*\)$/, '');
        en = en === unit ? group + ' (' + unit + ')' : group + ' · ' + en;
        zh = label + (group.startsWith('Critical') ? ' · ' + zh : '') + ' (' + unit + ')';
      }
      if (key === 'complex') {
        if (group) {
          en = group + ' · ' + en;
          zh = group_headers_zh[group] + ' · ' + zh;
        }
        if (unit && !en.includes('(' + unit + ')')) en += ' (' + unit + ')';
        if (unit && !zh.includes('（' + unit + '）')) zh += ' (' + unit + ')';
      }
      return { id, en, zh };
    }),
    translations: value_translations, records,
  };
});
assert.equal(ids.size, 92);
assert.equal(total, 1564);
asset('overview_glass_string.png');
copyFileSync(join(root, 'SUCI_Glass_完整产品手册_v1.pdf'), 'public/glass/suci-glass-en.pdf');
writeFileSync('src/lib/glass-catalog.json', JSON.stringify(catalog, null, 2) + '\n');
console.log(profiles.length, 'tables,', ids.size, 'specifications,', total, 'source cells');
