import 'server-only';
import type { Locale } from './i18n';
import { catalogPreview } from './catalog-preview';
import { listProductDocuments, localizeProductDocument } from './product-documents';
import { catalogDocuments, previewPublications } from '@/app/products/catalog/documents';

export async function getCatalogDownloads(locale: Locale) {
  if (catalogPreview) {
    return catalogDocuments(process.env.GLASS_PREVIEW === '1' ? previewPublications() : [], locale === 'zh');
  }
  const documents = await listProductDocuments();
  const records = documents.map(document => ({
    ...localizeProductDocument(document, locale),
    titles: [document.title, document.translations.title.en, document.translations.title.zh],
    englishAttachment: document.translations.englishAttachment,
  }));
  return catalogDocuments(records, locale === 'zh');
}
