import assert from 'node:assert/strict';
import test from 'node:test';
import { matchSpecifications } from '../app/products/catalog/selection.ts';
import { filterCatalogCategories } from '../app/products/product-filters.ts';
import { getCatalogIndex, getCatalogSeries } from './catalog.ts';

for (const locale of ['en', 'zh'] as const) {
  test(`${locale}: overview counts match the results for each category link, including printed prefixes and product names`, () => {
    const index = getCatalogIndex(locale);
    for (const query of ['', '24942G', 'U550B/240', 'U550BP/240D', 'REF. 22.01', '22.01', 'IEC U70BP/146', 'ANSI 52-3', 'XWP4-420',
      getCatalogSeries(locale, 'glass-insulators')[0].name, index[0].label]) {
      const results = filterCatalogCategories(index, query, locale);
      assert(results.length, query);
      for (const { key, count, href } of results) {
        const { searchParams } = new URL(href, 'http://localhost');
        assert.equal(searchParams.get('category'), key);
        const matches = matchSpecifications(getCatalogSeries(locale, key), searchParams.get('q') ?? '');
        assert.equal(matches.length, count, query + ' ' + key);
      }
    }
  });
}
