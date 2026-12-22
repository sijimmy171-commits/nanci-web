import assert from 'node:assert/strict';
import test from 'node:test';
import { matchSpecifications } from '../app/products/catalog/selection.ts';
import { filterCatalogCategories, filterProductCards } from '../app/products/product-filters.ts';
import { getCatalogIndex, getCatalogSeries } from './catalog.ts';
import { sampleProducts } from './product-card-samples.ts';
import { productCards } from './product-cards.ts';

for (const locale of ['en', 'zh'] as const) {
  test(`${locale}: overview and category retain CMS-only products, link exact codes and offer all ambiguous matches`, () => {
    const samples = sampleProducts(locale);
    const overview = productCards(locale, samples);
    const glass = productCards(locale, samples, 'glass-insulators');
    assert.equal(overview.length, samples.length);
    assert.equal(glass.length, 3);
    assert.deepEqual(glass, overview.filter(p => p.productCategory === 'glass-insulators'));
    assert.equal(glass[0].href, `/${locale}/products/glass-insulators/standard-1-lxp1-70`);
    assert.equal(glass[0].name, samples[0].name);
    assert.equal(glass[0].imageUrl, samples[0].imageUrl);
    assert.equal(glass[1].specCount, 2);
    const link = new URL(glass[1].href, 'http://localhost');
    assert.equal(link.pathname, `/${locale}/products`);
    assert.equal(link.searchParams.get('category'), 'glass-insulators');
    assert.equal(link.searchParams.get('q'), 'U240BP/170');
    const candidates = matchSpecifications(getCatalogSeries(locale, 'glass-insulators'), link.searchParams.get('q')!);
    assert.deepEqual(candidates.map(item => item.spec.id), ['stain-16-lxwp3-240', 'stain-17-lxwp4-240']);
    assert.equal(glass[2].specCount, 0);
    assert.equal(glass[2].href, `/${locale}/contact`);
    assert.deepEqual(filterProductCards(overview, 'DEMO GLASS 01'), [glass[2]]);
    assert.deepEqual(filterProductCards(glass, locale === 'zh' ? '定制' : 'custom'), [glass[2]]);
    assert.deepEqual(filterProductCards(glass, 'IEC U240BP/170'), [glass[1]]);
    assert.deepEqual(filterProductCards(overview, '玻璃绝缘子'), glass);
    assert.deepEqual(filterProductCards(overview, 'Glass insulators'), glass);
    assert.equal(overview[3].href, `/${locale}/products/suspension-disc-insulators/disc-33-01?model=24942G`);
    assert.equal(overview[4].href, `/${locale}/products/post-insulators/post-iec-p01-a-c2-34431w`);
  });

  test(`${locale}: product edits cannot bind to a partial code, wrong category or a different model in the same series`, () => {
    const [sample] = sampleProducts(locale);
    const edited = { ...sample, name: 'Changed', imageUrl: '/replaced.jpg', specs: 'New details', model: 'LXP2-70' };
    const [card, ...others] = productCards(locale, [
      edited,
      { ...sample, model: 'LXP1' },
      { ...sample, productCategory: 'wall-bushings' },
      { ...sample, productCategory: null },
      { ...sample, model: ' ' },
    ]);
    assert.equal(card.href, `/${locale}/products/glass-insulators/standard-2-lxp2-70`);
    assert.equal(card.name, edited.name);
    assert.equal(card.imageUrl, edited.imageUrl);
    assert.equal(card.specs, edited.specs);
    assert(others.every(card => card.specCount === 0));
    assert.deepEqual(productCards(locale, []), []);
  });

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
