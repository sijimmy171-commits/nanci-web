import assert from 'node:assert/strict';
import test from 'node:test';
import { getCatalogSeries } from './catalog.ts';
import { getGlassDetail, getGlassSeries } from './glass-catalog.ts';
import { routeCatalogInquiry } from './catalog-inquiry.ts';
import { matchSpecifications } from '../app/products/catalog/selection.ts';

const series = getGlassSeries('en');
const profiles = getCatalogSeries('en', 'glass-insulators');

function inquiry(specId: string) {
  const form = new FormData();
  form.set('name', 'Demo Buyer');
  form.set('email', 'buyer@example.invalid');
  form.set('specId', specId);
  form.set('quantity', '1200');
  form.set('destination', 'Sample port');
  form.set('notes', 'Include a drawing');
  form.set('productType', 'Untrusted label');
  form.set('message', 'Untrusted message');
  return form;
}

test('every source row has a bilingual, addressable specification and fits the existing inquiry limits', async () => {
  const items = series.flatMap(item => item.specifications);
  assert.equal(series.length, 11);
  assert.equal(new Set(items.map(item => item.id)).size, 92);
  let cells = 0;
  for (const spec of items) {
    const en = getGlassDetail('en', spec.id)!;
    const zh = getGlassDetail('zh', spec.id)!;
    assert.deepEqual(en.selection, zh.selection);
    assert.equal(en.selection.model, spec.model);
    cells += en.parameters.length;
    const request = inquiry(spec.id);
    request.set('destination', 'x'.repeat(150));
    request.set('notes', 'x'.repeat(2000));
    const result = await routeCatalogInquiry(request, false, async form => {
      const product = String(form.get('productType'));
      const message = String(form.get('message'));
      assert(product.length <= 200 && message.length <= 5000);
      assert(product.includes(spec.model) && product.includes(en.series.name));
      assert(message.includes(spec.id) && message.includes('Quantity: 1200 pcs'));
      assert.doesNotMatch(product + message, /Untrusted/);
      return { success: true };
    });
    assert.equal(result.success, true);
  }
  assert.equal(cells, 1564);
});

test('exact IEC lookups retain variants, including AC/DC and different couplings', async () => {
  const byCode = (code: string) => matchSpecifications(profiles, code).map(item => item.spec.glass!);
  assert.deepEqual(byCode('u210bp/170m').map(spec => spec.model), ['LXAP-210', 'LXAZP-210']);
  assert.deepEqual(byCode('U70BP/146').map(spec => spec.creepage), ['400', '550']);
  const pair = byCode('U240BP/170');
  assert.deepEqual(pair.map(spec => spec.coupling), ['24', '20']);
  for (const spec of pair) {
    const result = await routeCatalogInquiry(inquiry(spec.id), false, async data => {
      const message = String(data.get('message'));
      assert(message.includes('Size of Coupling (mm): ' + spec.coupling));
      assert(message.includes('Destination: Sample port') && message.includes('Include a drawing'));
      return { success: true };
    });
    assert(result.success);
  }
});

test('conflicts, blanks and unusual original values survive selection', () => {
  const detail = (model: string) => getGlassDetail('en', matchSpecifications(profiles, model)[0].spec.id)!;
  const double = detail('UG70B146/450D 16R');
  assert.equal(double.selection.load, '');
  assert.equal(double.selection.coupling, '');
  assert.deepEqual(double.parameters.slice(4, 6).map(p => p.raw), ['16', '70']);
  assert.equal(detail('U100B/146A').selection.grade, '');
  assert.equal(detail('U210B/156A').selection.strength, '220');
  assert.equal(detail('DCUG210B170/550T 20R').selection.diameter, '300');
  assert.equal(detail('LXP-420').selection.iec, 'U420/205');
  assert.equal(detail('LXDP-70CN').selection.coupling, '16C');
});

test('preview, unknown or ambiguous identifiers, and invalid quantities cannot reach the inquiry handler', async () => {
  const id = series[0].specifications[0].id;
  const fail = async () => assert.fail('Unexpected invocation');
  assert.equal((await routeCatalogInquiry(inquiry(id), true, fail)).success, false);
  for (const bad of ['', 'U240BP/170', 'standard-1-lxp1-70-other']) {
    assert.equal((await routeCatalogInquiry(inquiry(bad), false, fail)).success, false);
  }
  const duplicated = inquiry(id);
  duplicated.append('specId', id);
  assert.equal((await routeCatalogInquiry(duplicated, false, fail)).success, false);
  for (const quantity of ['', '0', '-1', '5e1', '1.5', '9'.repeat(16)]) {
    const request = inquiry(id);
    request.set('quantity', quantity);
    assert.equal((await routeCatalogInquiry(request, false, fail)).success, false);
  }
});
