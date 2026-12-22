import { catalogPath, exactCode } from '../app/products/catalog/selection.ts';
import { getCatalogSeries, type CatalogSpec } from './catalog.ts';
import type { Locale } from './i18n';
import type { LocalizedProductRecord } from './product-content';
import type { ProductCategoryKey } from './product-taxonomy';

export type PublicProduct = Pick<LocalizedProductRecord,
  'id' | 'name' | 'model' | 'category' | 'productCategory' | 'specs' | 'description' | 'imageUrl'
>;
export type ProductCard = PublicProduct & { href: string; specCount: number };

// Only a complete model or a printed alias within the same category can bind
// a CMS card to a specification. Keep unmatched cards and ambiguous choices.
export function productCards(locale: Locale, products: PublicProduct[], category: ProductCategoryKey | null = null): ProductCard[] {
  const byCategory = new Map<ProductCategoryKey, CatalogSpec[]>();
  return products.filter(product => !category || product.productCategory === category)
    .map(({ id, name, model, category, productCategory, specs, description, imageUrl }) => {
      const card = { id, name, model, category, productCategory, specs, description, imageUrl };
      const fallback = { ...card, href: `/${locale}/contact`, specCount: 0 };
      if (!productCategory || !model.trim()) return fallback;

      let rows = byCategory.get(productCategory);
      if (!rows) {
        rows = getCatalogSeries(locale, productCategory).flatMap(series => series.specifications);
        byCategory.set(productCategory, rows);
      }
      const matches = rows.filter(spec => exactCode(spec, model));
      if (!matches.length) return fallback;
      const href = matches.length === 1
        ? catalogPath(locale, productCategory, matches[0], model)
        : catalogPath(locale, productCategory) + '&q=' + encodeURIComponent(model.trim()) + '#catalog-matches';
      return { ...card, href, specCount: matches.length };
    });
}
