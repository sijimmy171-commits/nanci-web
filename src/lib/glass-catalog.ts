import tables from './glass-catalog.json' with { type: 'json' };
import type { Locale } from './i18n';

type Table = typeof tables[number];

function summarize(table: Table, record: Table['records'][number], index: number) {
  const { id, page, values } = record;
  const cells = Object.fromEntries(table.columns.map((column, i) => [column.id, values[i]]));
  return {
    id, page, row: index + 1, model: cells.type,
    iec: cells.iec_type ?? cells.iec ?? '', grade: cells.ansi_grade ?? '',
    diameter: cells.diameter ?? cells.diameter_mm,
    spacing: cells.spacing ?? cells.spacing_mm,
    creepage: cells.creepage ?? cells.creepage_mm,
    // Never derive load or coupling from conflicting C5/C6 columns or a model code.
    coupling: cells.coupling ?? '',
    load: cells.failing_load ?? cells.failing ?? '',
    strength: cells.electromechanical_kn ?? '',
    weight: cells.weight,
  };
}

export function getGlassSeries(locale: Locale) {
  return tables.map(table => ({
    key: table.key, name: locale === 'zh' ? table.zh : table.en,
    standard: table.standard, media: table.media,
    specifications: table.records.map((record, i) => summarize(table, record, i)),
  }));
}

export type Series = ReturnType<typeof getGlassSeries>[number];
export type Specification = Series['specifications'][number];

export function getGlassDetail(locale: Locale, spec: string) {
  const series = getGlassSeries(locale).find(item => item.specifications.some(record => record.id === spec));
  if (!series) return null;
  const table = tables.find(item => item.key === series.key)!;
  const selection = series.specifications.find(record => record.id === spec)!;
  const { values } = table.records[selection.row - 1];
  const translations: Record<string, string | undefined> = table.translations;
  const parameters = table.columns.map(({ id, en, zh }, i) => ({
    id, en, zh, raw: values[i],
    value: locale === 'zh' ? values[i] : translations[values[i]] ?? values[i],
  }));
  return { series, selection, parameters };
}

export type GlassDetail = NonNullable<ReturnType<typeof getGlassDetail>>;
