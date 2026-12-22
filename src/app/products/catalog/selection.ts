import type { CatalogSeries, CatalogSpec, CategoryIndex } from '@/lib/catalog';
import type { Locale } from '@/lib/i18n';
import type { ProductCategoryKey } from '@/lib/product-taxonomy';
import { PRODUCT_CATEGORIES } from '../../../lib/product-taxonomy.ts';
import { catalogTerms, normalize, normalizeCode } from '../../../lib/catalog-search.ts';
export { normalize, normalizeCode };

export function selectedModel(spec: CatalogSpec, query?: string | null) {
  if (!query || !spec.modelOptions) return undefined;
  const code = normalizeCode(query);
  return spec.modelOptions.find(option => normalizeCode(option) === code);
}

export function catalogPath(locale: Locale, category: ProductCategoryKey, spec?: CatalogSpec, requestedModel?: string) {
  if (!spec) return `/${locale}/products?category=${category}`;
  const model = selectedModel(spec, requestedModel);
  return `/${locale}/products/${category}/${spec.id}` + (model ? '?model=' + encodeURIComponent(model) : '');
}

function codesOf(spec: CatalogSpec) {
  return [spec.model, ...spec.aliases];
}

export function exactCode(spec: CatalogSpec, query: string) {
  const code = normalizeCode(query);
  return !!code && codesOf(spec).some(value => normalizeCode(value) === code);
}

// Keep all records sharing an exact code. Only fall back to partial codes
// and descriptive text when no exact code or reference exists.
function search<T>(items: T[], query: string, codes: (item: T) => string[], terms: (item: T, index: number) => string) {
  const text = normalize(query);
  if (!text) return items;
  const code = normalizeCode(query);
  const exact = items.filter(item => codes(item).some(value => normalizeCode(value) === code));
  if (exact.length) return exact;
  // Prefixed designations start at a code boundary (e.g. ANSI 52-1 must
  // not match a voltage/current fragment in FCRG-252/1250).
  return items.filter((item, index) =>
    codes(item).some(value => code === text ? normalizeCode(value).includes(code) : normalizeCode(value).startsWith(code))
    || terms(item, index).includes(text));
}

export function categoryNameMatches(key: ProductCategoryKey, query: string) {
  const text = normalize(query);
  const category = PRODUCT_CATEGORIES.find(item => item.key === key);
  return !!category && Object.values(category.label).some(label => normalize(label).includes(text));
}

export function matchCategory(category: CategoryIndex, query: string) {
  if (categoryNameMatches(category.key, query)) return category.codes.length;
  return search(category.codes, query, codes => codes, (_, index) => category.terms[index]).length;
}

export function matchSpecifications(series: CatalogSeries[], query: string) {
  const items = series.flatMap(profile => profile.specifications.map(spec => ({ profile, spec })));
  const filter = series.length && categoryNameMatches(series[0].category, query) ? '' : query;
  return search(items, filter, item => codesOf(item.spec), item => catalogTerms(item.profile, item.spec))
    .map(item => ({ ...item, requestedModel: selectedModel(item.spec, query) }));
}

export function secondaryCode(spec: CatalogSpec) {
  const glass = spec.glass;
  return glass?.iec ? 'IEC ' + glass.iec : glass?.grade ? 'ANSI ' + glass.grade : '';
}

export function coupling(spec: CatalogSpec) {
  // 16C is a designation even though the earth wire table has a unit in its heading.
  const value = spec.glass?.coupling ?? '';
  return /^\d+$/.test(value) ? value + ' mm' : value;
}

export function manualName(pdf: string, zh: boolean) {
  if (pdf.includes('/disc.pdf')) return zh ? '盘形悬式绝缘子' : 'Disc Insulators';
  if (pdf.includes('/suspension/')) return zh ? '悬式绝缘子' : 'Suspension Insulators';
  if (pdf.includes('/post/')) return zh ? '支柱绝缘子' : 'Post Insulators';
  if (pdf.includes('/wall/')) return zh ? '复合干式穿墙套管' : 'Composite Dry-Type Wall Bushings';
  if (pdf.includes('/transformer/')) return zh ? '变压器套管与穿墙套管' : 'Transformer & Wall Bushings';
  if (pdf.includes('/epoxy/')) return zh ? '环氧树脂绝缘子' : 'Epoxy Resin Insulators';
  return zh ? '玻璃绝缘子' : 'Glass Insulators';
}

export function sourceLanguage(language: string, zh: boolean) {
  if (language === 'zh') return zh ? '中文原册' : 'Chinese original';
  return zh ? '英文手册' : 'English catalog';
}
