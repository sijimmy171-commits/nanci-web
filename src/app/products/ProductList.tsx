'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { normalize } from './catalog/selection';
import ProductCards, { filterProductCards } from './ProductCards';
import { filterCatalogCategories } from './product-filters';
import type { ProductCard } from '@/lib/product-cards';
import { SearchField } from './catalog/ModelList';
import type { CategoryIndex } from '@/lib/catalog';
import { ArrowRight } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import type { SiteDictionary } from '@/lib/site-content';

export default function ProductList({
  initialProducts,
  categories,
  locale,
  dictionary,
}: {
  initialProducts: ProductCard[];
  categories: CategoryIndex[];
  locale: Locale;
  dictionary: SiteDictionary;
}) {
  const zh = locale === 'zh';
  const [searchQuery, setSearchQuery] = useState('');
  const query = normalize(searchQuery);
  const results = filterCatalogCategories(categories, searchQuery, locale);
  const filteredProducts = filterProductCards(initialProducts, searchQuery);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 pb-14 sm:px-6 sm:pt-7 lg:px-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 sm:mb-6">
        <h2 className="hidden text-xl font-semibold tracking-tight sm:block sm:text-2xl">{zh ? '选择产品类别' : 'Select a product category'}</h2>
        <div className="w-full sm:w-96">
          <SearchField zh={zh} value={searchQuery} change={setSearchQuery} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3">
        {results.map(({ key, label, cover, seriesCount, count, href }) => (
          <Link key={key} href={href} aria-label={label} prefetch={false}
            className="group flex flex-col overflow-hidden border border-gray-200 hover:border-bmw-blue sm:block">
            <div className="relative h-[clamp(82px,11svh,124px)] overflow-hidden bg-[#f4f6f8] sm:h-40">
              <Image src={cover} alt="" fill loading="eager" sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 47vw"
                className="object-contain p-2 mix-blend-multiply transition-transform duration-500 motion-safe:group-hover:scale-105 sm:p-4" />
            </div>
            <div className="flex flex-1 flex-col justify-between px-2.5 py-2.5 sm:px-5 sm:py-4">
              <h3 className="flex items-center justify-between gap-1 text-[15px] leading-tight font-semibold tracking-tight sm:text-xl">
                {label}<ArrowRight size={20} className="hidden shrink-0 text-bmw-blue sm:block transition-transform group-hover:translate-x-1" />
              </h3>
              <p className="mt-1 text-xs text-slate-600 sm:mt-2 sm:text-sm" role="status">
                {!query && <span className="hidden sm:inline">{zh ? `${seriesCount} 个系列 · ` : `${seriesCount} series · `}</span>}
                {zh ? `${count} 项规格` : `${count} specification${count === 1 ? '' : 's'}`}
              </p>
            </div>
          </Link>
        ))}
      </div>
      <ProductCards products={filteredProducts} locale={locale} />
      {filteredProducts.length === 0 && results.length === 0 && (
        <div className="py-28 text-center text-sm font-light uppercase tracking-widest text-gray-400">
          {dictionary.products.emptyState}
        </div>
      )}
    </div>
  );
}
