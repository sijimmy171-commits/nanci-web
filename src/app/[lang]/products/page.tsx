import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getLocalizedProducts } from '@/lib/product-content';
import { productCards } from '@/lib/product-cards';
import { sampleProducts } from '@/lib/product-card-samples';
import { getCatalogDownloads } from '@/lib/catalog-downloads';
import { getSiteConfig } from '@/lib/site-config';
import CategoryCatalog from '../../products/catalog/CategoryCatalog';
import { getCatalogIndex, getCatalogSeries } from '@/lib/catalog';
import ProductList from '../../products/ProductList';
import ProductDocumentsSection from '../../products/ProductDocumentsSection';
import { getResolvedDictionary } from '@/lib/site-content';
import { getLocalizedPath, hasLocale, type Locale } from '@/lib/i18n';
import { isProductCategoryKey, type ProductCategoryKey } from '@/lib/product-taxonomy';

type SearchParams = Promise<{
  category?: string | string[] | undefined;
}>;

export default async function LocalizedProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: SearchParams;
}) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const locale = lang as Locale;
  const query = await searchParams;
  const category = Array.isArray(query.category) ? query.category[0] : query.category;
  const initialCategory: ProductCategoryKey | null = isProductCategoryKey(category) ? category : null;

  const showSamples = process.env.GLASS_PREVIEW === '1' && process.env.CATALOG_PREVIEW_PRODUCTS === '1';
  const [products, downloads] = await Promise.all([
    showSamples ? sampleProducts(locale) : getLocalizedProducts(locale),
    getCatalogDownloads(locale),
  ]);
  const cards = productCards(locale, products, initialCategory);
  if (initialCategory) {
    return <CategoryCatalog locale={locale} series={getCatalogSeries(locale, initialCategory)} products={cards} downloads={downloads} />;
  }

  const index = getCatalogIndex(locale);
  const config = await getSiteConfig();
  const dictionary = await getResolvedDictionary(locale, config);

  return (
    <div className="w-full bg-white text-gray-900 min-h-screen">
      <div className="bg-bmw-black text-white pt-[88px] pb-5 sm:pt-28 sm:pb-8 px-4">
        <div className="max-w-7xl mx-auto sm:px-2 lg:px-4">
          <p className="mb-3 hidden text-xs font-bold text-bmw-blue tracking-[0.3em] uppercase sm:block">{dictionary.products.eyebrow}</p>
          <h1 className="text-[26px] font-light tracking-tight text-white sm:mb-3 sm:text-4xl md:text-5xl">{dictionary.products.title}</h1>
          <p className="hidden max-w-3xl font-light text-gray-300 sm:block sm:text-base">{dictionary.products.description}</p>
        </div>
      </div>

      <div id="product-categories" className="scroll-mt-32">
        <ProductList
          categories={index}
          initialProducts={cards}
          locale={locale}
          dictionary={dictionary}
        />
      </div>

      <ProductDocumentsSection documents={downloads} copy={dictionary.products.documents} />

      <div className="max-w-7xl mx-auto px-4 pb-20">
        <div className="rounded-3xl bg-bmw-black text-white p-10 md:p-14 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <p className="text-bmw-blue text-xs font-bold tracking-[0.3em] uppercase mb-3">{dictionary.products.supportEyebrow}</p>
            <h3 className="text-3xl font-light">{dictionary.products.supportTitle}</h3>
          </div>
          <Link href={getLocalizedPath(locale, '/contact')} className="inline-flex items-center justify-center bg-white text-bmw-black px-8 py-4 text-xs font-bold uppercase tracking-widest hover:bg-bmw-lightgray transition-colors">
            {dictionary.products.supportCta}
          </Link>
        </div>
      </div>
    </div>
  );
}
