import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { catalogDocuments, editions, previewPublications, resolveEdition } from '../app/products/catalog/documents.ts';
import manualPages from './catalog-manual-pages.json' with { type: 'json' };
import { getCatalogDetail, getCatalogIndex, getCatalogSeries } from './catalog.ts';

test('preview explicitly lists seven English editions, with every translated row mapped to its page', () => {
  assert.equal(Object.keys(manualPages).length, 466);
  const translated = /^\/catalog\/(transformer|epoxy)\/SUCI_.*_download\.pdf$/;
  for (const [id, page] of Object.entries(manualPages)) {
    const detail = getCatalogDetail('en', id)!;
    assert.equal(detail.selection.page, page);
    assert.match(detail.series.pdf, translated);
  }
  for (const lang of ['en', 'zh'] as const) {
    const all = catalogDocuments(previewPublications(), lang === 'zh');
    assert.equal(all.length, 7);
    const found = new Set<string>();
    for (const category of getCatalogIndex(lang)) {
      for (const series of getCatalogSeries(lang, category.key)) {
        const doc = all.find(item => item.fileUrl === series.pdf);
        assert(doc && doc.id.includes('-en-v'));
        found.add(doc.id);
        if (translated.test(series.pdf)) {
          for (const spec of series.specifications) assert(Object.hasOwn(manualPages, spec.id));
        }
      }
    }
    assert.equal(found.size, 7);
  }
});

test('publication is explicit, ordered, language independent and cannot be replaced by title', () => {
  const records = previewPublications();
  const epoxy = records.find(item => item.id === 'epoxy-en-v1')!;
  const old = { ...epoxy, id: 'old', fileUrl: '/catalog/epoxy/manual.pdf?old=1' };
  const wrong = { ...old, id: 'other', title: 'Epoxy Resin Insulators', fileUrl: '/storage/product-documents/original-zh.pdf' };
  const legacy = editions.slice(0, 5).map((item, i) => ({
    ...records[i], fileUrl: 'https://storage.example/product-documents/' + item.legacy[0],
  }));
  for (const zh of [true, false]) {
    const all = catalogDocuments(records, zh);
    assert.deepEqual(catalogDocuments([], zh), []);
    assert.deepEqual(catalogDocuments([wrong, ...records, old], zh), all);
    assert.deepEqual(catalogDocuments([wrong, old, { ...epoxy, published: false }], zh), []);
    assert.deepEqual(catalogDocuments([{ ...wrong, englishAttachment: true }], zh), []);
    assert.deepEqual(catalogDocuments([old], zh), [all.at(-1)]);
    assert.deepEqual(catalogDocuments(legacy, zh), all.slice(0, 5));
    assert.deepEqual(catalogDocuments(records.filter(r => r.id !== epoxy.id), zh), all.slice(0, 6));
    const extra = { ...wrong, title: 'Maintenance guide', fileUrl: '/uploads/product-documents/123-11111111-2222-4333-8444-555555555555.pdf' };
    assert.deepEqual(catalogDocuments([extra], zh), []);
    assert.deepEqual(catalogDocuments([{ ...extra, englishAttachment: true,
      titles: ['Maintenance guide', '环氧树脂绝缘子'] }], zh), []);
    assert.equal(catalogDocuments([{ ...extra, englishAttachment: true }], zh)[0].fileUrl, extra.fileUrl);
  }
  for (const path of ['/catalog/epoxy/manual.pdf', '/catalog/transformer/manual.pdf', '/catalog/porcelain/porcelain.pdf']) {
    assert(!existsSync('public' + path));
    assert.match(resolveEdition(path + '#page=3')!.pdf, /_download\.pdf$/);
  }
});
