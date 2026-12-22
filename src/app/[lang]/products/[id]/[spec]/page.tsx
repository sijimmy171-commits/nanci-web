import { notFound } from 'next/navigation';
import { hasLocale } from '@/lib/i18n';
import { catalogRfqPreview } from '@/lib/catalog-preview';
import { getCatalogDetail } from '@/lib/catalog';
import { selectedModel } from '@/app/products/catalog/selection';
import { getCatalogDownloads } from '@/lib/catalog-downloads';
import CatalogProduct from '@/app/products/catalog/CatalogProduct';

type Params = Promise<{ lang: string; id: string; spec: string }>;

type PageProps = { params: Params; searchParams: Promise<{ model?: string | string[] }> };

async function resolveProduct({ params, searchParams }: PageProps) {
  const { lang, id, spec } = await params;
  if (!hasLocale(lang)) notFound();
  const product = getCatalogDetail(lang, spec);
  if (!product || product.series.category !== id) notFound();
  const { model } = await searchParams;
  const requestedModel = selectedModel(product.selection, typeof model === 'string' ? model : undefined);
  return { locale: lang, product, requestedModel };
}

export async function generateMetadata(props: PageProps) {
  const { product, requestedModel } = await resolveProduct(props);
  return { title: `${requestedModel || product.selection.model} | ${product.series.name} | SUCI` };
}

export default async function CatalogProductPage(props: PageProps) {
  const { locale, product, requestedModel } = await resolveProduct(props);
  const downloads = await getCatalogDownloads(locale);
  const manualUrl = downloads.find(doc => doc.fileUrl === product.series.pdf)?.fileUrl;
  return <CatalogProduct simulate={catalogRfqPreview} key={product.selection.id + ':' + (requestedModel ?? '')}
    locale={locale} product={product} requestedModel={requestedModel} manualUrl={manualUrl} />;
}
