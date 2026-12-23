import type { CategoryIndex } from '@/lib/catalog';
import type { Locale } from '@/lib/i18n';
import { catalogPath, categoryNameMatches, matchCategory } from './catalog/selection.ts';

export function filterCatalogCategories(categories: CategoryIndex[], query: string, locale: Locale) {
  return categories.map(category => {
    const filter = categoryNameMatches(category.key, query) ? '' : query.trim();
    const count = matchCategory(category, filter);
    const href = catalogPath(locale, category.key) + (filter ? '&q=' + encodeURIComponent(filter) : '');
    return { ...category, count, href };
  }).filter(item => item.count);
}
