import type { CategoryIndex } from '@/lib/catalog';
import type { Locale } from '@/lib/i18n';
import type { ProductCard } from '@/lib/product-cards';
import { catalogPath, categoryNameMatches, matchCategory, normalize, normalizeCode } from './catalog/selection.ts';

export function filterProductCards(products: ProductCard[], query: string) {
  const text = normalize(query);
  if (!text) return products;
  const code = normalizeCode(query);
  return products.filter(product =>
    (product.productCategory && categoryNameMatches(product.productCategory, query)) ||
    (code === text ? normalizeCode(product.model).includes(code) : normalizeCode(product.model).startsWith(code)) ||
    [product.name, product.model, product.specs, product.category]
      .some(field => field && normalize(field).includes(text))
  );
}

export function filterCatalogCategories(categories: CategoryIndex[], query: string, locale: Locale) {
  return categories.map(category => {
    const filter = categoryNameMatches(category.key, query) ? '' : query.trim();
    const count = matchCategory(category, filter);
    const href = catalogPath(locale, category.key) + (filter ? '&q=' + encodeURIComponent(filter) : '');
    return { ...category, count, href };
  }).filter(item => item.count);
}
