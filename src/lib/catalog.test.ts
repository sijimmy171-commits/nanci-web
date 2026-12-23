import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { catalogPath, matchCategory, matchSpecifications, selectedModel } from '../app/products/catalog/selection.ts';
import { getCatalogDetail, getCatalogIndex, getCatalogSeries } from './catalog.ts';
import { routeCatalogInquiry } from './catalog-inquiry.ts';
import type { ProductCategoryKey } from './product-taxonomy.ts';

const counts: Record<ProductCategoryKey, number> = {
  'suspension-disc-insulators': 265,
  'post-insulators': 290,
  'glass-insulators': 92,
  'wall-bushings': 92,
  'transformer-bushings': 89,
  'epoxy-resin-insulators': 309,
};

test('all six categories resolve to the same source row and pictures in English and Chinese', () => {
  const ids = new Set<string>();
  const books = new Set<string>();
  for (const category of getCatalogIndex('en')) {
    assert(existsSync('public' + category.cover));
    assert.equal(category.codes.length, counts[category.key]);
    const en = getCatalogSeries('en', category.key);
    for (const series of en) {
      assert(existsSync('public' + series.cover.src));
      assert(existsSync('public' + series.pdf));
      assert.equal(series.language, 'en');
      books.add(series.pdf);
      const labels = new Set<string>();
      for (const spec of series.specifications) {
        assert.match(spec.id, /^[a-z0-9-]+$/);
        assert(!ids.has(spec.id), spec.id);
        ids.add(spec.id);
        const detail = getCatalogDetail('en', spec.id)!;
        const zh = getCatalogDetail('zh', spec.id)!;
        assert.deepEqual(detail.selection, spec);
        assert.equal(detail.series.category, category.key);
        assert.equal(detail.series.key, series.key);
        assert.equal(zh.selection.page, spec.page);
        assert.equal(zh.series.pdf, series.pdf);
        assert(spec.page > 0 && spec.model && spec.facts.length === series.fields.length);
        const visible = [spec.model, spec.page, ...spec.facts, spec.glass?.coupling].join('|');
        assert(!labels.has(visible), 'Indistinguishable selection ' + spec.id);
        labels.add(visible);
        assert(detail.media.length > 0);
        assert.deepEqual(detail.media.map(m => m.src), zh.media.map(m => m.src));
        for (const image of detail.media) assert(image.caption && existsSync('public' + image.src), image.src);
        assert.deepEqual(detail.parameters.map(p => p.raw), zh.parameters.map(p => p.raw));
        assert.doesNotMatch([spec.model, detail.series.name, ...detail.parameters.map(p => p.value)].join(''), /[\u4e00-\u9fff]/);
      }
    }
  }
  assert.equal(books.size, 7);
  assert.equal(ids.size, 1137);
});

test('shed photos follow the load within a series and never replace a record drawing', () => {
  const detail = (id: string) => getCatalogDetail('en', id)!;
  const photo = (id: string) => detail(id).media.find(image => image.shedPhoto);
  assert.equal(photo('disc-08-05'), undefined); // Ordinary 120 kN
  assert.equal(photo('disc-16-01'), undefined); // Double-shed 70 kN with a 120 kN series cover
  assert.equal(photo('disc-24-03'), undefined); // Tri-shed 120 kN
  assert.equal(photo('susp-12-01')?.shedPhoto, 'double120');
  assert.equal(photo('susp-12-04')?.shedPhoto, 'double160');
  assert.equal(photo('disc-25-01')?.shedPhoto, 'triple160');
  for (const series of getCatalogSeries('en', 'suspension-disc-insulators')) {
    for (const spec of series.specifications) {
      const { media } = detail(spec.id);
      assert(media[0].drawing, spec.id);
      for (const image of media.filter(m => m.shedPhoto)) {
        assert(image.reference && image.caption.includes(spec.facts[0] + ' kN'), spec.id);
      }
    }
  }
});

test('retired indicators cannot be selected or quoted through a saved link', async () => {
  const form = new FormData();
  form.set('quantity', '20');
  for (const lang of ['en', 'zh'] as const) {
    const series = getCatalogSeries(lang, 'epoxy-resin-insulators');
    assert.equal(series.length, 19);
    assert.deepEqual(matchSpecifications(series, 'DXQ'), []);
    for (let i = 1; i <= 6; i++) {
      const id = `epoxy-p68-${i}`;
      assert.equal(getCatalogDetail(lang, id), null);
      assert(!existsSync(`public/catalog/epoxy/${id}.webp`));
      assert(!existsSync(`public/catalog/epoxy/${id}-drawing.webp`));
      form.set('specId', id);
      const result = await routeCatalogInquiry(form, false, async () => assert.fail('Retired item reached sales'));
      assert.equal(result.success, false);
    }
  }
});

test('model and alternate code search retain distinct records across tables, standards and manuals', () => {
  for (const lang of ['zh', 'en'] as const) {
    function find(key: ProductCategoryKey, code: string) {
      return matchSpecifications(getCatalogSeries(lang, key), code).map(({ spec }) => spec);
    }
    assert.deepEqual(find('suspension-disc-insulators', 'xwp4 420').map(s => s.facts[1]), ['545', '635']);
    assert.deepEqual(find('post-insulators', 'C4-95 II').map(s => s.facts[0]), ['34431', '34431W']);
    assert.deepEqual(find('post-insulators', '34431W').map(s => s.id), ['post-iec-p01-a-c2-34431w']);
    assert.deepEqual(find('wall-bushings', 'FCRG-L-40.5/630').map(s => s.facts[2]), ['910', '1060']);
    assert.deepEqual(find('wall-bushings', 'CRW3-252/2500-4').map(s => s.facts[0]), ['64611', '64613']);
    assert.deepEqual(find('transformer-bushings', 'BRDLW-550/1600-4').map(s => s.facts[0]), ['60860', '60818.5', '60860.3']);
    const variants = find('epoxy-resin-insulators', 'DXJ9-40.5');
    assert.deepEqual(variants.map(s => s.facts[2]), ['13.04', '15.04']);
    assert.notEqual(variants[0].page, variants[1].page);
    assert.deepEqual(find('epoxy-resin-insulators', '6 kV terminal').map(s => s.id), ['epoxy-p52-1','epoxy-p52-2','epoxy-p52-4']);
  }
});

test('preserve source gaps, original names and the distinction between assigned and reference drawings', () => {
  const product = (id: string) => getCatalogDetail('en', id)!;
  assert(product('epoxy-p50-1').selection.nameOnly);
  assert.match(product('epoxy-p33-3').note, /DXC23-12.*DXC14-12/);
  assert.match(product('epoxy-p42-3').note, /DXG2-40.5.*DXG4-12/);
  assert.equal(getCatalogDetail('en', 'epoxy-p50-5'), null);
  assert(product('disc-27-01').media[0].reference);
  assert(!product('post-iec-p01-a-c2-34431w').media[0].reference);
  assert(product('transformer-60860').media[0].reference);
  assert.equal(product('porcelain-p5-r15').parameters.find(p => p.en === 'Pollution class')?.raw, '');
  assert.equal(product('porcelain-p5-r23').selection.model, 'WWL-35/630-3');
  assert.match(product('porcelain-p5-r23').note, /prefix/);
  assert.equal(product('epoxy-p13-4').media[0].src, '/catalog/epoxy/epoxy-p13-4.webp');
});

test('preview never invokes the handler, live mapping uses only trusted records and fits existing limits', async () => {
  const input = new FormData();
  input.set('quantity', '9'.repeat(15));
  input.set('destination', 'a'.repeat(150));
  input.set('notes', 'n'.repeat(2000));
  input.set('productType', 'FORGED');
  input.set('message', 'FORGED');
  for (const category of getCatalogIndex('en')) {
    for (const series of getCatalogSeries('en', category.key)) {
      for (const spec of series.specifications) {
        input.set('specId', spec.id);
        if (spec.modelOptions) input.set('requestedModel', spec.modelOptions[0]);
        else input.delete('requestedModel');
        const preview = await routeCatalogInquiry(input, true, async () => assert.fail('Preview contacted handler'));
        assert(!preview.success);
        const mapped = await routeCatalogInquiry(input, false, async form => {
          const title = String(form.get('productType'));
          const body = String(form.get('message'));
          assert(title.length <= 200 && body.length <= 5000, spec.id);
          assert(title.includes(category.label) && title.includes(spec.modelOptions?.[0] ?? spec.model));
          assert(body.includes(spec.id) && body.includes(series.name) && body.includes('Page ' + spec.page));
          assert(body.includes('Quantity: 999999999999999 pcs'));
          assert.doesNotMatch(title + body, /FORGED/);
          for (const field of getCatalogDetail('en', spec.id)!.parameters) {
            if (field.raw) assert(body.includes(field.raw), spec.id + ' ' + field.en);
          }
          return { success: true };
        });
        assert(mapped.success);
      }
    }
  }
});

test('a merged source column requires an explicit choice without inventing a pairing of dimensions', async () => {
  const form = new FormData();
  form.set('quantity', '800');
  form.set('specId', 'disc-21-01');
  const fail = async () => assert.fail('Invalid selection reached the handler');
  assert.equal((await routeCatalogInquiry(form, false, fail)).success, false);
  form.set('requestedModel', 'XWP8-100');
  assert.equal((await routeCatalogInquiry(form, false, fail)).success, false);
  form.set('requestedModel', 'XWP9-70');
  assert((await routeCatalogInquiry(form, false, async data => {
    const body = String(data.get('message'));
    assert.match(body, /Requested model: XWP9-70/);
    assert.match(body, /146\/160/);
    return { success: true };
  })).success);
  form.append('requestedModel', 'XWP8-70');
  assert.equal((await routeCatalogInquiry(form, false, fail)).success, false);
});

test('overview and category search agree on handbook numbers, prefixes, names and measurements', () => {
  for (const lang of ['zh', 'en'] as const) {
    const index = getCatalogIndex(lang);
    function find(key: ProductCategoryKey, query: string) {
      const matches = matchSpecifications(getCatalogSeries(lang, key), query);
      assert.equal(matchCategory(index.find(c => c.key === key)!, query), matches.length, query);
      return matches.map(({ spec }) => spec.id);
    }
    const disc = 'suspension-disc-insulators';
    const glass = 'glass-insulators';
    const epoxy = 'epoxy-resin-insulators';
    for (const [number, ids] of Object.entries({
      'U550B/240': ['disc-15-02'],
      'U550BP/240D': ['disc-22-06', 'disc-39-06'],
      'U550BP/240T': ['disc-27-03', 'disc-41-02'],
      'U550BP/240H': ['disc-38-03'],
    })) {
      assert.deepEqual(find(disc, number), ids);
      assert.deepEqual(find(disc, 'IEC ' + number), ids);
    }
    assert.deepEqual(find(disc, 'U70BLP/U70BELP'), ['disc-21-01']);
    assert(find(disc, 'U70BELP').includes('disc-21-01'));
    assert.deepEqual(find(glass, 'IEC U70BP/146'), ['stain-1-lxwp4-70', 'stain-3-lxwp6-70']);
    assert.deepEqual(find(glass, 'ANSI 52-3'), ['ansi-1-u70b-146a']);
    assert.deepEqual(find('wall-bushings', 'ANSI 52-1'), []);
    for (const ref of ['22.01', 'REF. 22.01', 'Ref 22.01', 'ＤＸＴ２６－１２']) {
      assert.deepEqual(find(epoxy, ref), ['epoxy-p22-1']);
    }
    const label = lang === 'zh' ? '触头盒' : 'contact boxes';
    assert(find(epoxy, label).includes('epoxy-p29-1'));
    assert(find(epoxy, 'KYN28').includes('epoxy-p29-1'));
    assert(find(glass, '550 mm').includes('stain-3-lxwp6-70'));
    for (const category of index) assert.equal(find(category.key, category.label).length, counts[category.key]);
  }
});

test('all 52 order numbers bind to their printed head and zinc sleeve across search, detail and inquiry', async () => {
  const key = 'suspension-disc-insulators';
  const codes = new Set<string>();
  const fail = async () => assert.fail('Invalid configuration reached the handler');
  for (const lang of ['en', 'zh'] as const) {
    const series = getCatalogSeries(lang, key);
    const index = getCatalogIndex(lang).find(c => c.key === key)!;
    const rows = series.flatMap(s => s.specifications).filter(spec => /^disc-3[34]-/.test(spec.id));
    assert.equal(rows.length, 13);
    for (const spec of rows) {
      const printed = getCatalogDetail(lang, spec.id)!.parameters.filter(p => p.en.startsWith('Cat No.'));
      assert.equal(printed.length, 4);
      assert.deepEqual(spec.modelOptions, printed.map(p => p.raw));
      const form = new FormData();
      form.set('quantity', '100');
      form.set('specId', spec.id);
      form.set('configuration', 'FORGED HEAD');
      assert.equal(selectedModel(spec, ''), undefined);
      assert.equal(selectedModel(spec, '24'), undefined);
      assert(!catalogPath(lang, key, spec).includes('?'));
      assert(!(await routeCatalogInquiry(form, false, fail)).success);
      const foreign = rows.find(row => row.id !== spec.id)!.modelOptions![0];
      form.set('requestedModel', foreign);
      assert.equal(selectedModel(spec, foreign), undefined);
      assert(!(await routeCatalogInquiry(form, false, fail)).success);
      for (const column of printed) {
        const code = column.raw;
        codes.add(code);
        const matches = matchSpecifications(series, code);
        assert.equal(matches.length, matchCategory(index, code));
        const result = matches.find(item => item.spec.id === spec.id)!;
        assert.equal(result.requestedModel, code);
        const href = catalogPath(lang, key, result.spec, result.requestedModel);
        assert.equal(href, '/' + lang + '/products/' + key + '/' + spec.id + '?model=' + code);
        assert.equal(selectedModel(spec, 'Cat. No. ' + code.toLowerCase()), code);
        assert.equal(spec.modelDescriptions?.[code], column[lang].split(' · ').slice(1).join(' · '));
        form.set('requestedModel', code);
        assert((await routeCatalogInquiry(form, false, async data => {
          const title = String(data.get('productType'));
          const message = String(data.get('message'));
          assert(title.endsWith(' · ' + code + ' · ' + spec.id));
          assert(message.includes('Requested model: ' + code + '\n'));
          assert(message.includes('Requested configuration: ' + column.en.slice('Cat No. · '.length) + '\n'));
          assert(!message.includes('FORGED HEAD'));
          return { success: true };
        })).success);
      }
      form.append('requestedModel', printed[0].raw);
      assert(!(await routeCatalogInquiry(form, false, fail)).success);
    }
  }
  assert.equal(codes.size, 52);
});

test('CRLF transport line endings count once against the 2000-character notes limit', async () => {
  const form = new FormData();
  form.set('quantity', '1');
  form.set('specId', 'disc-33-01');
  form.set('requestedModel', '24942G');
  const notes = 'a\n'.repeat(999) + 'bc';
  form.set('notes', notes.replaceAll('\n', '\r\n'));
  assert((await routeCatalogInquiry(form, false, async data => {
    assert(String(data.get('message')).endsWith(notes));
    return { success: true };
  })).success);
  form.set('notes', notes + 'd');
  assert(!(await routeCatalogInquiry(form, false, async () => assert.fail('Overlong notes passed'))).success);
});
