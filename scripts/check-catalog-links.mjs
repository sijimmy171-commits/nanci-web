// Run against a separate, database-free local preview. Only GET local HTML
// and XML; canonical sitemap URLs are compared as strings, never fetched.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

assert.equal(process.env.GLASS_PREVIEW, '1', 'Set GLASS_PREVIEW=1 for the local preview check.');
assert(!('DATABASE_URL' in process.env || 'DIRECT_URL' in process.env), 'Unset DATABASE_URL and DIRECT_URL.');
const base = process.argv[2] ?? 'http://127.0.0.1:3273';
assert.match(base, /^http:\/\/127\.0\.0\.1(?::\d{1,5})?\/?$/, 'Only http://127.0.0.1[:port] is allowed.');
const { origin } = new URL(base);
const locales = ['en', 'zh'];
const sources = {
  'suspension-disc-insulators': ['catalog/suspension'],
  'post-insulators': ['catalog/post'],
  'glass-insulators': ['glass-catalog'],
  'wall-bushings': ['catalog/wall', 'catalog/porcelain', 'catalog/oip-wall'],
  'transformer-bushings': ['catalog/transformer'],
  'epoxy-resin-insulators': ['catalog/epoxy', 'catalog/zw'],
};

// Use the raw tables, independently of both sitemap and page builders.
const catalog = Object.entries(sources).map(([category, files]) => {
  const tables = files.flatMap(file => JSON.parse(readFileSync(new URL(`../src/lib/${file}.json`, import.meta.url), 'utf8')));
  return { category, ids: tables.flatMap(table => table.records.map(record => record.id)) };
});
const ids = catalog.flatMap(item => item.ids);
assert.equal(new Set(ids).size, ids.length, 'Duplicate specification ID in the source data.');

async function read(path, type) {
  const url = new URL(path, origin);
  assert.equal(url.origin, origin);
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60000) });
  assert.equal(response.status, 200, path);
  assert(response.headers.get('content-type')?.includes(type), path);
  return response.text();
}

async function anchors(path) {
  // Exclude hydration data and extra CMS cards. A missing model-list link
  // must not pass just because the same product appears in a separate card.
  const html = (await read(path, 'text/html'))
    .replace(/<(script|template)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<section\b[^>]*\bid="product-profiles"[^>]*>[\s\S]*?<\/section>/gi, '');
  const links = [];
  for (const [, href] of html.matchAll(/<a\b[^>]*\shref="([^"]+)"/gi)) {
    const url = new URL(href.replaceAll('&amp;', '&'), origin + path);
    if (url.origin === origin) links.push(url);
  }
  return links;
}

const xml = await read('/sitemap.xml', 'application/xml');
assert.match(xml, /<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => new URL(loc.replaceAll('&amp;', '&')));
assert.equal(locations.length, (xml.match(/<url>/g) ?? []).length, 'Malformed sitemap entries.');
const sitemap = new Set();
for (const url of locations) {
  assert.equal(url.protocol, 'https:');
  assert.equal(url.origin, locations[0].origin);
  assert(locales.includes(url.pathname.split('/')[1]), 'Unpublished locale ' + url.pathname);
  assert(!url.hash && !sitemap.has(url.pathname + url.search), 'Duplicate or fragmented URL ' + url.href);
  sitemap.add(url.pathname + url.search);
}

for (const lang of locales) {
  const root = `/${lang}/products`;
  const other = lang === 'en' ? 'zh' : 'en';
  // Both types of shared rows must keep the selected order number, never a
  // tracking parameter or an arbitrary first choice from an ambiguous URL.
  for (const [id, query, expected] of [
    ['disc-33-01', '?model=24942G&utm_source=test', '?model=24942G'],
    ['disc-21-01', '?model=XWP9-70', '?model=XWP9-70'],
    ['disc-33-01', '?model=24142G&model=24942G', ''],
    ['disc-33-01', '', ''],
  ]) {
    const detail = `/products/suspension-disc-insulators/${id}`;
    const links = await anchors(`/${lang}${detail}${query}`);
    const target = links.find(url => url.pathname === `/${other}${detail}`);
    assert.equal(target?.search, expected, `Wrong language link on ${lang}${detail}${query}`);
  }
  const expected = new Set([root]);
  for (const { category, ids } of catalog) {
    expected.add(root + '?category=' + category);
    for (const id of ids) expected.add(root + '/' + category + '/' + id);
  }
  const published = new Set([...sitemap].filter(path => path.split(/[/?]/)[2] === 'products' && path.startsWith('/' + lang + '/')));
  assert.deepEqual(published, expected, lang + ' sitemap does not match the catalog.');

  const overview = await anchors(root);
  let pages = 0;
  let count = 0;
  for (const { category, ids } of catalog) {
    const path = root + '?category=' + category;
    assert(overview.some(url => url.pathname + url.search === path), 'Missing overview link ' + path);
    const queue = new Set();
    const found = new Set();
    function discover(links) {
      for (const { pathname, searchParams, search } of links) {
        if (pathname !== root || searchParams.get('category') !== category || searchParams.get('view') !== 'models') continue;
        if (searchParams.has('q')) continue;
        queue.add(pathname + search);
      }
    }
    discover(await anchors(path));
    assert(queue.size, 'No model-list link on ' + path);
    // Set iteration visits pagination links as they are discovered.
    for (const page of queue) {
      assert(queue.size <= ids.length, 'Unbounded pagination on ' + path);
      const links = await anchors(page);
      discover(links);
      for (const url of links) {
        if (!url.pathname.startsWith(root + '/' + category + '/')) continue;
        assert(!url.search && !found.has(url.pathname), 'Duplicate or parameterized model link ' + url.href);
        found.add(url.pathname);
      }
    }
    assert.deepEqual(found, new Set(ids.map(id => root + '/' + category + '/' + id)), 'Unreachable model links ' + path);
    pages += queue.size;
    count += found.size;
  }
  console.log(`${lang}: ${catalog.length} categories, ${pages} model pages, ${count} distinct specification links in server HTML and sitemap.`);
}
console.log(`Verified ${sitemap.size} unique sitemap URLs on ${origin}. No scripts executed or external links followed.`);
