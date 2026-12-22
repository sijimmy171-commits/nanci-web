// Exercise real server actions and SQL against an isolated in-memory PostgreSQL.
// Only the modules listed here can load. No network, site database or SMTP.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import ts from 'typescript';
import test from 'node:test';
import * as mailConfig from '../src/lib/mail-config.ts';
import * as editions from '../src/app/products/catalog/documents.ts';
import * as locales from '../src/lib/i18n.ts';
import * as catalog from '../src/lib/catalog-inquiry.ts';

assert(process.env.GLASS_PREVIEW === '1' && !process.env.DATABASE_URL && !process.env.DIRECT_URL);
function load(path, stubs, env = {}, fetchStub = () => assert.fail('Unexpected fetch')) {
  const source = readFileSync(new URL('../src/' + path + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } });
  const exports = {};
  const require = name => {
    assert(Object.hasOwn(stubs, name), 'Unexpected dependency ' + name);
    return stubs[name];
  };
  new Function('exports', 'require', 'process', 'fetch', outputText)(exports, require, { env }, fetchStub);
  return exports;
}

// Load the actual sender with isolated configuration and only in-memory transports.
function createInquiryMailer({ env, fetch, createTransport }) {
  const fixture = { NODE_ENV: 'production', DATABASE_URL: 'fixture', ...env };
  const preview = load('lib/catalog-preview', { 'server-only': {} }, fixture);
  return load('lib/mail', {
    '@/lib/catalog-preview': preview,
    '@/lib/mail-config': mailConfig,
    nodemailer: { default: { createTransport } },
  }, fixture, fetch).sendInquiryNotification;
}

function inMemoryPrisma(db) {
  return {
    $executeRawUnsafe: async (sql, ...values) => (await db.query(sql, values)).affectedRows,
    $queryRawUnsafe: async (sql, ...values) => (await db.query(sql, values)).rows,
  };
}

function actions(preview, records, notify) {
  const base = { '@/lib/catalog-preview': preview };
  const contact = load('app/contact/actions', {
    ...base, 'next/cache': { revalidatePath() {} }, '@/lib/inquiries': records,
    '@/lib/mail': { sendInquiryNotification: notify },
  });
  const rfq = load('app/products/catalog/actions', {
    ...base, '@/app/contact/actions': contact, '@/lib/catalog-inquiry': catalog,
  });
  return { ...contact, ...rfq };
}

function makeForm(data) {
  const form = new FormData();
  for (const [key, value] of Object.entries(data)) form.set(key, value);
  return form;
}

const smtp = {
  SMTP_HOST: 'smtp.example.com', SMTP_USER: 'sender@example.com', SMTP_PORT: '587',
  SMTP_PASS: 'password', ADMIN_RECEIVE_EMAIL: 'sales@example.com',
};
const oauth = {
  ...smtp, SMTP_OAUTH_CLIENT_ID: 'client', SMTP_OAUTH_REFRESH_TOKEN: 'refresh',
};
const emailJs = {
  ...smtp, EMAILJS_SERVICE_ID: 'service', EMAILJS_TEMPLATE_ID: 'template', EMAILJS_PUBLIC_KEY: 'public',
};
const buyer = { name: 'Buyer\r\nExample', email: 'buyer@example.com', company: '<Example>', phone: '123' };
const inputs = [
  { ...buyer, product: 'Glass Insulators', message: 'Please send pricing.' },
  { ...buyer, product: 'Cat. 24942G', message: 'Specification ID: disc-33-01\nQuantity: 42 pcs' },
];

const old = makeForm({ clientName: 'Tester', clientEmail: 'old@example.test', productType: 'Glass', message: 'Local test' });
const sample = { specId: 'disc-33-01', requestedModel: '24942G', name: 'Tester', email: 'new@example.test', quantity: '20', notes: 'Line 1\r\nLine 2' };

test('both actions stop before database and notification in local development or preview', async () => {
  for (const env of [{ GLASS_PREVIEW: '1', NODE_ENV: 'production', DATABASE_URL: 'fixture' },
    { NODE_ENV: 'development', DATABASE_URL: 'fixture' }, { NODE_ENV: 'production' }]) {
    const preview = load('lib/catalog-preview', { 'server-only': {} }, env);
    const { createInquiry, createCatalogInquiry } = actions(preview, {}, null);
    for (const result of [await createInquiry(old), await createCatalogInquiry(makeForm(sample))]) {
      assert.equal(result.error, 'Submission is disabled in preview.');
    }
  }
});

test('concurrent catalog retries send once and only authenticated admin retry clears the saved failure', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`CREATE TABLE "Inquiry" (
    id TEXT PRIMARY KEY, "clientName" TEXT, "clientEmail" TEXT, "companyName" TEXT,
    "productType" TEXT, message TEXT, status TEXT, "createdAt" TIMESTAMP)`);
  const prisma = inMemoryPrisma(db);
  const records = load('lib/inquiries', { 'server-only': {}, crypto: { randomUUID }, '@/lib/prisma': { prisma } });
  const sent = [];
  const started = Promise.withResolvers();
  const mail = Promise.withResolvers();
  const { createInquiry, createCatalogInquiry } = actions({ catalogRfqPreview: false }, records, async item => {
    sent.push(item);
    if (item.email.startsWith('old')) return { success: false, error: 'Stub unavailable' };
    started.resolve();
    return mail.promise;
  });
  const input = makeForm({ ...sample, requestId: randomUUID() });
  assert.equal((await createCatalogInquiry(makeForm(sample))).success, false);
  const invalid = makeForm({ ...sample, requestId: 'bad' });
  assert.equal((await createCatalogInquiry(invalid)).success, false);
  const first = createCatalogInquiry(input);
  const second = createCatalogInquiry(input);
  await started.promise;
  assert.deepEqual(await Promise.race([first, second]), { success: true });
  const [pending] = await records.listInquiries();
  assert.equal(pending.notificationStatus, 'PENDING');
  mail.resolve({ success: true });
  assert((await Promise.all([first, second, createCatalogInquiry(input)])).every(row => row.success));
  assert.equal(sent.length, 1);
  assert.match(sent[0].product, /24942G/);
  assert.doesNotMatch(sent[0].product, /24142G/);
  assert.match(sent[0].message, /Requested configuration: .+/);
  assert.match(sent[0].message, /Line 1\nLine 2/);
  assert((await createInquiry(old)).success);
  assert.equal(sent.length, 2);
  const rows = await records.listInquiries();
  await assert.rejects(records.createInquiryRecord({
    clientName: 'Changed', clientEmail: sample.email, productType: 'Different', message: 'Other',
    requestId: input.get('requestId'),
  }), /already used/);
  assert.equal(rows.length, 2);
  const saved = rows.find(row => row.id === pending.id);
  assert.equal(saved.notificationStatus, 'SENT');
  assert.equal(saved.notificationAttempts, 1);
  assert.equal(saved.productType, sent[0].product);
  const legacy = rows.find(row => row.productType === 'Glass');
  assert.equal(legacy.notificationStatus, 'FAILED');
  assert.equal(legacy.notificationError, 'Stub unavailable');
  // Exercise the actual admin actions. A retry must use the existing row,
  // preserve its read state and never create another customer inquiry.
  const retriedMessages = [];
  const retry = createInquiryMailer({
    env: emailJs,
    createTransport: () => assert.fail('Unexpected SMTP'),
    fetch: async (_, request) => {
      retriedMessages.push(JSON.parse(request.body).template_params);
      return { ok: true, status: 200 };
    },
  });
  let authenticated = false;
  const admin = load('app/admin/inquiries/actions', {
    'next/cache': { revalidatePath() {} },
    '@/lib/admin-auth': { async requireAdminSession() {
      if (!authenticated) throw new Error('Unauthenticated');
    } },
    '@/lib/inquiries': records,
    '@/lib/mail': { sendInquiryNotification: retry },
  });
  await assert.rejects(admin.retryInquiryNotificationAction(legacy.id), /Unauthenticated/);
  assert.equal(retriedMessages.length, 0);
  authenticated = true;
  await admin.updateInquiryStatusAction(legacy.id, makeForm({ status: 'READ' }));
  await admin.retryInquiryNotificationAction(legacy.id);
  assert.equal(retriedMessages.length, 1);
  assert.equal(retriedMessages[0].email, legacy.clientEmail);
  assert.equal(retriedMessages[0].title, 'Glass - Tester');
  assert.match(retriedMessages[0].message, /Inquiry:\nLocal test$/);
  assert.equal((await records.listInquiries()).length, 2);
  const retried = await records.getInquiryById(legacy.id);
  assert.equal(retried.status, 'READ');
  assert.equal(retried.notificationStatus, 'SENT');
  assert.equal(retried.notificationError, null);
  assert(retried.notificationSentAt);
  assert.equal(retried.notificationAttempts, 2);
});

test('CMS create, edit, unpublish, delete and old upload mapping control the shared download list', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const documents = load('lib/product-documents', {
    'server-only': {}, '@/lib/catalog-preview': { catalogPreview: false },
    '@/lib/prisma': { prisma: inMemoryPrisma(db) },
    '@/lib/site-content-overrides': {
      createEmptyLocalizedField: () => ({ en: '', zh: '' }), getFallbackLocale: () => 'en',
    },
  });
  const stubs = { '@/app/products/catalog/documents': editions, '@/lib/i18n': locales };
  const mutations = load('app/admin/product-documents/actions', {
    ...stubs, 'next/cache': { revalidatePath() {} }, 'next/navigation': {}, '@/lib/product-documents': documents,
    '@/lib/translation': {}, '@/lib/uploads': {}, '@/lib/admin-auth': { async requireAdminSession() {} },
  });
  const { getCatalogDownloads } = load('lib/catalog-downloads', {
    ...stubs, 'server-only': {}, './catalog-preview': { catalogPreview: false }, './product-documents': documents,
  });
  const record = makeForm({
    edition: 'epoxy-en-v1', titleEn: 'Epoxy Resin Insulators', titleZh: '环氧树脂绝缘子',
    fileUrl: '/storage/product-documents/original-zh.pdf', published: 'on',
  });
  assert.deepEqual(await getCatalogDownloads('en'), []);
  assert((await mutations.createProductDocumentFormAction({}, record)).success);
  const [{ id }] = await documents.listProductDocuments();
  for (const locale of locales.publishedLocales) {
    const [download] = await getCatalogDownloads(locale);
    assert.equal(download.title, record.get(locale === 'en' ? 'titleEn' : 'titleZh'));
    assert.match(download.fileUrl, /SUCI_Epoxy_Resin_Insulators_download\.pdf$/);
  }
  record.delete('published');
  assert((await mutations.updateProductDocumentFormAction(id, {}, record)).success);
  assert.deepEqual(await getCatalogDownloads('zh'), []);
  record.set('published', 'on');
  record.set('edition', 'unknown');
  assert((await mutations.updateProductDocumentFormAction(id, {}, record)).error);
  record.delete('edition');
  record.set('fileUrl', '/uploads/product-documents/' + editions.editions[1].legacy[0]);
  record.set('titleEn', 'Glass');
  assert((await mutations.updateProductDocumentFormAction(id, {}, record)).success);
  assert.equal((await getCatalogDownloads('en'))[0].fileUrl, '/glass/suci-glass-en.pdf');
  await mutations.deleteProductDocumentAction(id);
  assert.deepEqual(await getCatalogDownloads('en'), []);
});

test('both server actions hand the saved product to all three stubbed notification transports', async () => {
  const recipient = { ADMIN_RECEIVE_EMAIL: 'sales@example.test' };
  const smtp = { ...recipient, SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_USER: 'sales@example.test' };
  for (const env of [
    { ...recipient, EMAILJS_SERVICE_ID: 'fake', EMAILJS_TEMPLATE_ID: 'fake', EMAILJS_PUBLIC_KEY: 'fake' },
    { ...smtp, SMTP_OAUTH_CLIENT_ID: 'fake', SMTP_OAUTH_REFRESH_TOKEN: 'fake' },
    { ...smtp, SMTP_PASS: 'fake' },
  ]) {
    const deliveries = [];
    const persisted = [];
    const statuses = [];
    const notify = createInquiryMailer({
      env, fetch: async (_, request) => {
        deliveries.push(JSON.parse(request.body).template_params.message);
        return { ok: true, status: 200 };
      },
      createTransport: () => ({ async sendMail(item) { deliveries.push(item.html); } }),
    });
    const { createInquiry, createCatalogInquiry } = actions({ catalogRfqPreview: false }, {
      async createInquiryRecord(row) {
        persisted.push(row);
        return { created: true, id: persisted.length };
      },
      async recordInquiryNotificationResult(id, result) { statuses.push([id, result.success]); },
    }, notify);
    assert((await createInquiry(old)).success);
    assert((await createCatalogInquiry(makeForm({ ...sample, requestId: randomUUID() }))).success);
    assert.deepEqual(statuses, [[1, true], [2, true]]);
    assert.equal(deliveries.length, 2);
    assert.equal(persisted[0].productType, 'Glass');
    assert.match(persisted[1].productType, /24942G/);
    for (const [i, row] of persisted.entries()) {
      assert(deliveries[i].includes(row.productType));
      assert(deliveries[i].includes(row.clientEmail));
    }
    assert(deliveries[1].includes('Requested model: 24942G'));
  }
});

test('only the deployed SMTP OAuth fields select authentication and override the token URL', () => {
  const unrelated = {
    SMTP_CLIENT_ID: 'ignored', SMTP_REFRESH_TOKEN: 'ignored',
    SMTP_OAUTH2_CLIENT_ID: 'ignored', SMTP_OAUTH2_REFRESH_TOKEN: 'ignored',
    SMTP_OAUTH_ACCESS_URL: 'https://unused.example.test',
  };
  const token = 'https://auth.example.test/token';
  const legacy = mailConfig.resolveMailConfig({ ...smtp, ...unrelated, SMTP_OAUTH_TOKEN_URL: token });
  assert(legacy.configured && legacy.config.provider === 'smtp');
  assert.equal(legacy.config.auth.type, 'password');
  assert.equal(mailConfig.resolveMailConfig({ ...smtp, SMTP_OAUTH_CLIENT_SECRET: 'partial' }).configured, false);
  const current = mailConfig.resolveMailConfig({
    ...oauth, ...unrelated, SMTP_OAUTH_TOKEN_URL: '  ' + token + '  ', SMTP_OAUTH_CLIENT_SECRET: ' ',
  });
  assert(current.configured && current.config.provider === 'smtp' && current.config.auth.type === 'oauth2');
  assert.equal(current.config.auth.clientSecret, undefined);
  assert.equal(current.config.auth.accessUrl, token);
});

test('incomplete EmailJS and OAuth2 settings cannot silently switch to legacy SMTP', () => {
  assert.equal(mailConfig.resolveMailConfig({ ...emailJs, EMAILJS_PUBLIC_KEY: '' }).configured, false);
  assert.equal(mailConfig.resolveMailConfig({ ...emailJs, ADMIN_RECEIVE_EMAIL: '' }).configured, false);
  assert.equal(mailConfig.resolveMailConfig({ ...oauth, SMTP_OAUTH_REFRESH_TOKEN: '' }).configured, false);
});

test('complete EmailJS takes priority and preserves both inquiry formats', async () => {
  const notify = createInquiryMailer({
    env: emailJs,
    createTransport: () => assert.fail('Unexpected SMTP'),
    fetch: async (url, init) => {
      assert.equal(url, 'https://api.emailjs.com/api/v1.0/email/send');
      assert.equal(init.method, 'POST');
      const body = JSON.parse(String(init.body));
      assert.equal(body.template_id, 'template');
      assert.equal(body.service_id, 'service');
      assert.equal(body.user_id, 'public');
      const params = body.template_params;
      assert.equal(params.to_email, smtp.ADMIN_RECEIVE_EMAIL);
      assert.deepEqual(Object.keys(params).sort(), ['email', 'message', 'name', 'time', 'title', 'to_email']);
      const input = inputs[calls++];
      assert.equal(params.name, input.name);
      assert.equal(params.email, buyer.email);
      assert.equal(params.title, input.product + ' - Buyer Example');
      const display = new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai',
      });
      assert([display.format(started), display.format(new Date())].includes(params.time));
      assert.equal(params.message, 'Email: buyer@example.com\nPhone: 123\nCompany: <Example>\nProduct: ' + input.product + '\n\nInquiry:\n' + input.message);
      return { ok: true, status: 200 };
    },
  });
  const started = new Date();
  let calls = 0;
  for (const input of inputs) assert.deepEqual(await notify(input), { success: true });
  assert.equal(calls, 2);
});

for (const env of [smtp, oauth]) {
  const useOauth = env === oauth;
  test('SMTP ' + (useOauth ? 'OAuth2' : 'password') + ' sends both formats and reports failure', async () => {
    let calls = 0;
    let connections = 0;
    const notify = createInquiryMailer({
      env,
      fetch: () => assert.fail('Unexpected EmailJS'),
      createTransport(options) {
        connections++;
        assert.deepEqual(options.auth, useOauth ? {
          type: 'OAuth2', user: smtp.SMTP_USER, clientId: 'client', clientSecret: undefined,
          refreshToken: 'refresh', accessUrl: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token',
        } : { user: smtp.SMTP_USER, pass: 'password' });
        return { async sendMail(message) {
          const input = inputs[calls++];
          if (!input) throw Object.assign(new Error('Sensitive upstream data'), { code: 'EAUTH' });
          assert.equal(message.to, smtp.ADMIN_RECEIVE_EMAIL);
          assert.equal(message.replyTo, input.email);
          assert.doesNotMatch(String(message.subject), /[\r\n]/);
          assert.ok(String(message.html).includes(input.product));
          assert.ok(String(message.html).includes(input.message));
          assert.match(String(message.html), /&lt;Example&gt;/);
        } };
      },
    });
    for (const input of inputs) assert.deepEqual(await notify(input), { success: true });
    assert.deepEqual(await notify(inputs[0]), { success: false, error: 'smtp delivery failed (EAUTH)' });
    assert.equal(calls, 3);
    assert.equal(connections, 1);
  });
}

test('preview suppresses all calls and a rejected EmailJS request never triggers a duplicate SMTP attempt', async () => {
  let attempts = 0;
  const transports = {
    createTransport: () => assert.fail('Unexpected SMTP'),
    fetch: async () => { attempts++; return { ok: false, status: 429 }; },
  };
  for (const settings of [{ GLASS_PREVIEW: '1' }, { NODE_ENV: 'development' }, { DATABASE_URL: '' }]) {
    const preview = createInquiryMailer({ ...transports, env: { ...emailJs, ...settings } });
    assert.deepEqual(await preview(inputs[0]), { success: false, error: 'Mail is disabled in preview.' });
  }
  assert.equal(attempts, 0);
  const notify = createInquiryMailer({ ...transports, env: emailJs });
  assert.deepEqual(await notify(inputs[1]), { success: false, error: 'EmailJS delivery failed (HTTP 429).' });
  assert.equal(attempts, 1);
});

test('a failed catalog notification stays failed when a client replays the same request', async () => {
  let attempts = 0;
  const notify = createInquiryMailer({
    env: emailJs,
    createTransport: () => assert.fail('Unexpected SMTP fallback'),
    fetch: async () => {
      attempts++;
      return { ok: false, status: 429, text: async () => 'Sensitive upstream data' };
    },
  });
  const statuses = [];
  const seen = new Set();
  const { createCatalogInquiry } = actions({ catalogRfqPreview: false }, {
    async createInquiryRecord({ requestId }) {
      const created = !seen.has(requestId);
      seen.add(requestId);
      return { id: requestId, created };
    },
    async recordInquiryNotificationResult(id, result) { statuses.push({ id, ...result }); },
  }, notify);
  const id = randomUUID();
  const input = makeForm({ ...sample, requestId: id });
  assert.deepEqual(await createCatalogInquiry(input), { success: true });
  assert.deepEqual(await createCatalogInquiry(input), { success: true });
  assert.equal(attempts, 1);
  assert.deepEqual(statuses, [{ id, success: false, error: 'EmailJS delivery failed (HTTP 429).' }]);
});
