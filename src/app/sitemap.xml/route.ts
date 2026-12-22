import { publishedLocales } from '@/lib/i18n';
import { catalogPreview } from '@/lib/catalog-preview';
import { getCatalogSeries } from '@/lib/catalog';
import { PRODUCT_CATEGORIES } from '@/lib/product-taxonomy';
import { catalogPath } from '@/app/products/catalog/selection';
import { listEditorialRecords } from '@/lib/editorial';

const BASE_URL = (process.env.SITE_URL || 'https://insulatorschina.com').replace(/\/+$/, '');

export const dynamic = 'force-dynamic';

type SitemapEntry = {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: number;
};

function toXmlEntry(entry: SitemapEntry) {
  let xml = `  <url>\n    <loc>${entry.loc.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</loc>\n`;
  if (entry.lastmod) xml += `    <lastmod>${entry.lastmod}</lastmod>\n`;
  if (entry.changefreq) xml += `    <changefreq>${entry.changefreq}</changefreq>\n`;
  if (entry.priority !== undefined) xml += `    <priority>${entry.priority}</priority>\n`;
  xml += '  </url>';
  return xml;
}

export async function GET() {
  const entries: SitemapEntry[] = [];
  const now = new Date().toISOString().split('T')[0];

  // Static pages for each published locale
  for (const locale of publishedLocales) {
    entries.push({ loc: `${BASE_URL}/${locale}`, lastmod: now, changefreq: 'weekly', priority: 1.0 });
    entries.push({ loc: `${BASE_URL}/${locale}/about`, lastmod: now, changefreq: 'monthly', priority: 0.8 });
    entries.push({ loc: `${BASE_URL}/${locale}/products`, lastmod: now, changefreq: 'weekly', priority: 0.9 });
    entries.push({ loc: `${BASE_URL}/${locale}/news`, lastmod: now, changefreq: 'weekly', priority: 0.7 });
    entries.push({ loc: `${BASE_URL}/${locale}/contact`, lastmod: now, changefreq: 'monthly', priority: 0.6 });
    const seen = new Set<string>();
    for (const { key } of PRODUCT_CATEGORIES) {
      entries.push({ loc: BASE_URL + catalogPath(locale, key), changefreq: 'weekly', priority: 0.8 });
      for (const series of getCatalogSeries(locale, key)) {
        for (const spec of series.specifications) {
          if (seen.has(spec.id)) continue;
          seen.add(spec.id);
          entries.push({ loc: BASE_URL + catalogPath(locale, key, spec), changefreq: 'monthly', priority: 0.7 });
        }
      }
    }
  }

  // Dynamic news pages
  try {
    const news = catalogPreview ? [] : await listEditorialRecords('news-article', true);
    for (const item of news) {
      for (const locale of publishedLocales) {
        entries.push({
          loc: `${BASE_URL}/${locale}/news/${encodeURIComponent(item.slug)}`,
          lastmod: item.updatedAt.toISOString().split('T')[0],
          changefreq: 'monthly',
          priority: 0.6,
        });
      }
    }
  } catch (error) {
    console.error('Sitemap: failed to load news articles', error);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(toXmlEntry).join('\n')}
</urlset>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
