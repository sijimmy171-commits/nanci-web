import suspension from './catalog/suspension.json' with { type: 'json' };
import post from './catalog/post.json' with { type: 'json' };
import wall from './catalog/wall.json' with { type: 'json' };
import porcelain from './catalog/porcelain.json' with { type: 'json' };
import oilWall from './catalog/oip-wall.json' with { type: 'json' };
import transformer from './catalog/transformer.json' with { type: 'json' };
import epoxy from './catalog/epoxy.json' with { type: 'json' };
import zw from './catalog/zw.json' with { type: 'json' };
import manualPages from './catalog-manual-pages.json' with { type: 'json' };
import { getGlassDetail, getGlassSeries, type Specification, type Series } from './glass-catalog.ts';
import { getProductCategories, type ProductCategoryKey } from './product-taxonomy.ts';
import { catalogTerms } from './catalog-search.ts';
import type { Locale } from './i18n';

type Label = { en: string; zh: string };
// Source data keeps original page numbers for re-import. Links and quotes
// use the English edition generated from the same stable record IDs.
const englishPages: Record<string, number> = manualPages;
type SourceImage = { src: string; kind: string } & Partial<Label>;
type SourceRecord = {
  id: string; model: string; nameOnly?: boolean; page: number; aliases?: string[];
  values: string[]; enValues?: string[]; note?: Label; media?: SourceImage[];
};
type SourceTable = Label & {
  id: string; standard: string; pdf: string; language: string; note?: Label;
  columns: Label[]; highlights: number[]; optionColumns?: number[]; media: SourceImage[]; records: SourceRecord[];
};
type OtherCategory = Exclude<ProductCategoryKey, 'glass-insulators'>;
const sources: Record<OtherCategory, SourceTable[]> = {
  'suspension-disc-insulators': suspension,
  'post-insulators': post,
  'wall-bushings': [...wall, ...porcelain, ...oilWall],
  'transformer-bushings': transformer,
  'epoxy-resin-insulators': [...epoxy, ...zw],
};

const covers: Record<ProductCategoryKey, string> = {
  'suspension-disc-insulators': '/catalog/covers/disc.jpg',
  'post-insulators': '/catalog/covers/post.png',
  'glass-insulators': '/glass/standard_photo.png',
  'wall-bushings': '/catalog/wall/photo_p4.png',
  'transformer-bushings': '/catalog/covers/transformer.png',
  'epoxy-resin-insulators': '/catalog/covers/epoxy.png',
};

// Factory photos identify a shed profile and a load, not a model, standard or AC/DC rating.
const shedPhotos = {
  double120: { src: covers['suspension-disc-insulators'], load: '120' },
  double160: { src: '/catalog/covers/disc-double-160.jpg', load: '160' },
  triple160: { src: '/catalog/covers/disc-triple-160.jpg', load: '160' },
};
type ShedPhoto = keyof typeof shedPhotos;
const seriesPhotos: Record<string, ShedPhoto[]> = {
  'disc-group-16': ['double120'],
  'disc-group-19': ['double160'],
  'disc-group-21': ['double160'],
  'disc-group-23': ['triple160'],
  'disc-group-39': ['double160'],
  'disc-group-40': ['triple160'],
  'susp-group-10': ['double120', 'double160'],
  'susp-group-11': ['double160'],
  'susp-group-14': ['double160'],
  'susp-group-15': ['triple160'],
};

export type CatalogImage = { src: string; caption: string; reference: boolean; drawing: boolean; shedPhoto?: ShedPhoto };

function shedReference(table: SourceTable, locale: Locale, record?: SourceRecord): CatalogImage | undefined {
  const candidates = seriesPhotos[table.id];
  if (!candidates) return;
  const column = table.columns.findIndex(c => c.en === 'Rated M&E Failing Load (kN)');
  const rows = record ? [record] : table.records;
  const shedPhoto = candidates.find(key => rows.some(row => row.values[column] === shedPhotos[key].load));
  if (!shedPhoto) return;
  const { src, load } = shedPhotos[shedPhoto];
  const caption = (locale === 'zh' ? '系列实拍参考' : 'Series reference photo') + ' · ' + load + ' kN';
  return { src, caption, reference: true, drawing: false, shedPhoto };
}

export type CatalogSpec = {
  id: string; model: string; nameOnly?: boolean; page: number; row: number; aliases: string[];
  facts: string[]; glass?: Specification; modelOptions?: string[]; modelDescriptions?: Record<string, string>;
};
export type CatalogSeries = {
  key: string; category: ProductCategoryKey; name: string; standard: string;
  pdf: string; language: string; cover: CatalogImage;
  fields: string[]; specifications: CatalogSpec[];
};
export type CatalogDetail = {
  series: CatalogSeries; selection: CatalogSpec; media: CatalogImage[]; note: string;
  parameters: { id: string; en: string; zh: string; raw: string; value: string }[];
};

function describeImage(image: SourceImage, locale: Locale, shared: boolean): CatalogImage {
  const zh = locale === 'zh';
  const drawing = image.kind === 'drawing' || (image.kind === 'reference' && !!image.en?.includes('drawing'));
  const reference = shared || image.kind === 'reference';
  const caption = image[zh ? 'zh' : 'en'] || (drawing
    ? (zh ? '手册图纸' : 'Catalog drawing') : (zh ? '手册实图' : 'Catalog photo'));
  return { src: image.src, caption, reference, drawing };
}

function glassMedia(source: Series, locale: Locale): CatalogImage[] {
  const zh = locale === 'zh';
  if (!source.media.length) return [{
    src: '/glass/overview_glass_string.png', caption: zh ? '玻璃绝缘子通用实图' : 'General glass insulator photo',
    reference: true, drawing: false,
  }];
  return source.media.map(({ src, figure }) => ({
    src, reference: true, drawing: !!figure,
    caption: figure ? (zh ? '系列参考图 · 图 ' : 'Series drawing · Fig. ') + figure : zh ? '系列实图' : 'Series photo',
  }));
}

function glassSummary(source: Series, locale: Locale): CatalogSeries {
  const zh = locale === 'zh';
  const first = source.specifications[0];
  const load = first.load ? (zh ? '机械破坏负荷 (kN)' : 'Failing load (kN)') :
    first.strength ? (zh ? '机电强度 (kN)' : 'Electromechanical strength (kN)') : (zh ? '单片重量 (kg)' : 'Unit weight (kg)');
  return {
    category: 'glass-insulators', key: source.key, name: source.name, standard: source.standard,
    pdf: '/glass/suci-glass-en.pdf', language: 'en', cover: glassMedia(source, locale)[0],
    fields: zh ? [load, '爬电距离 L (mm)', '公称直径 D (mm)', '结构高度 H (mm)'] :
      [load, 'Creepage distance (mm)', 'Diameter (D) (mm)', 'Spacing (H) (mm)'],
    specifications: source.specifications.map(glass => ({
      id: glass.id, model: glass.model, row: glass.row, page: glass.page, glass,
      aliases: [glass.iec, glass.grade].filter(Boolean),
      facts: [glass.load || glass.strength || glass.weight, glass.creepage, glass.diameter, glass.spacing],
    })),
  };
}

function summarize(table: SourceTable, category: OtherCategory, locale: Locale): CatalogSeries {
  const lang = locale === 'zh' ? 'zh' : 'en';
  const reference = table.columns.findIndex(column => column.en === 'Reference');
  return {
    category, key: table.id, name: table[lang], standard: table.standard, language: table.language,
    pdf: table.pdf, cover: shedReference(table, locale) ?? describeImage(table.media[0], locale, true),
    fields: table.highlights.map(index => table.columns[index][lang]),
    specifications: table.records.map((record, index) => {
      const values = lang === 'en' && record.enValues ? record.enValues : record.values;
      const model = category === 'epoxy-resin-insulators' ? values[0] : record.model;
      const aliases = new Set(record.aliases);
      aliases.add(record.model);
      if (reference >= 0 && values[reference]) aliases.add(values[reference]);
      if (category === 'epoxy-resin-insulators' && record.enValues) aliases.add(record.enValues[0]);
      aliases.delete(model);
      const modelDescriptions = table.optionColumns && Object.fromEntries(table.optionColumns.map(i =>
        [values[i], table.columns[i][lang].replace(/^[^·]+·\s*/, '')]));
      return {
        id: record.id, model, nameOnly: record.nameOnly, page: englishPages[record.id] ?? record.page,
        row: index + 1, aliases: [...aliases],
        // Keep the printed order, even when all the catalogue numbers are numeric.
        modelDescriptions,
        modelOptions: table.optionColumns?.map(i => values[i]) ??
          (category === 'suspension-disc-insulators' && model.includes(' / ') ? model.split(' / ') : undefined),
        facts: table.highlights.map(i => values[i]),
      };
    }),
  };
}

export function getCatalogSeries(locale: Locale, category: ProductCategoryKey): CatalogSeries[] {
  if (category === 'glass-insulators') return getGlassSeries(locale).map(source => glassSummary(source, locale));
  return sources[category].map(table => summarize(table, category, locale));
}

// Record IDs are global. Keep each original row, including variants sharing a printed model.
const lookup = new Map<string, { category: OtherCategory; table: SourceTable; index: number }>();
for (const category of Object.keys(sources) as OtherCategory[]) {
  for (const table of sources[category]) {
    table.records.forEach((record, index) => lookup.set(record.id, { category, table, index }));
  }
}

export function getCatalogDetail(locale: Locale, id: string): CatalogDetail | null {
  const found = lookup.get(id);
  if (!found) {
    const glass = getGlassDetail(locale, id);
    if (!glass) return null;
    const series = glassSummary(glass.series, locale);
    return {
      series, selection: series.specifications[glass.selection.row - 1], parameters: glass.parameters,
      media: glassMedia(glass.series, locale), note: '',
    };
  }
  const { category, table, index } = found;
  const series = summarize(table, category, locale);
  const record = table.records[index];
  const lang = locale === 'zh' ? 'zh' : 'en';
  const media = (record.media ?? table.media).map(image => describeImage(image, locale, !record.media));
  const photo = shedReference(table, locale, record);
  if (photo) media.push(photo);
  return {
    series, selection: series.specifications[index], media,
    note: [table.note?.[lang], record.note?.[lang]].filter(Boolean).join(' '),
    parameters: table.columns.map(({ en, zh }, i) => ({
      id: 'field-' + i, en, zh, raw: record.values[i],
      value: lang === 'en' ? record.enValues?.[i] ?? record.values[i] : record.values[i],
    })),
  };
}

export function getCatalogIndex(locale: Locale) {
  return getProductCategories(locale).map(({ key, label }) => {
    const series = getCatalogSeries(locale, key);
    return {
      key, label, cover: covers[key], seriesCount: series.length,
      manuals: [...new Map(series.map(s => [s.pdf, s.language]))],
      codes: series.flatMap(s => s.specifications.map(spec => [spec.model, ...spec.aliases])),
      terms: series.flatMap(s => s.specifications.map(spec => catalogTerms(s, spec))),
    };
  });
}

export type CategoryIndex = ReturnType<typeof getCatalogIndex>[number];
