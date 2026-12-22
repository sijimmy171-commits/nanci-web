import Link from 'next/link';
import { ArrowRight, Package } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import type { ProductCard } from '@/lib/product-cards';
import { getProductCategoryLabel } from '@/lib/product-taxonomy';

export { filterProductCards } from './product-filters';

export default function ProductCards({ products, locale }: { products: ProductCard[]; locale: Locale }) {
  if (!products.length) return null;
  const zh = locale === 'zh';
  return (
    <section id="product-profiles" className="mt-10 scroll-mt-24">
      <h2 className="mb-4 text-xl font-semibold tracking-tight sm:text-2xl">{zh ? '产品资料' : 'Product profiles'}</h2>
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
        {products.map(product => (
          <Link key={product.id} href={product.href} prefetch={false}
            className="group flex min-w-0 flex-col border border-gray-200 bg-white wrap-anywhere hover:border-bmw-blue">
            <div className="relative h-36 overflow-hidden bg-[#f4f6f8] sm:h-44">
              {product.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.imageUrl} alt="" loading="lazy" className="h-full w-full object-contain p-3 mix-blend-multiply" />
              ) : (
                <div className="grid h-full place-items-center">
                  <Package className="size-14 text-bmw-silver/40" />
                </div>
              )}
            </div>
            <div className="flex flex-1 flex-col px-5 py-4">
              <div className="text-xs text-slate-600">{getProductCategoryLabel(product.productCategory, locale) || product.category}</div>
              <h3 className="mt-2 text-lg font-semibold leading-snug">{product.name}</h3>
              <div className="mt-1 font-medium">{product.model}</div>
              {(product.specs || product.description) && (
                <p className="mt-2 text-sm whitespace-pre-line text-slate-600">{product.specs || product.description}</p>
              )}
              <span className="mt-auto flex items-center justify-between gap-1 pt-4 text-sm font-semibold text-bmw-blue">
                {product.specCount === 0 ? (zh ? '联系销售' : 'Contact sales') :
                  product.specCount === 1 ? (zh ? '查看规格' : 'View specification') :
                    (zh ? `选择规格（${product.specCount} 项）` : `Choose from ${product.specCount} specifications`)}
                <ArrowRight size={18} className="shrink-0 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
