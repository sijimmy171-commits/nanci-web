'use server';

import { createInquiry } from '@/app/contact/actions';
import { catalogRfqPreview } from '@/lib/catalog-preview';
import { routeCatalogInquiry } from '@/lib/catalog-inquiry';

export async function createCatalogInquiry(input: FormData) {
  return routeCatalogInquiry(input, catalogRfqPreview, form => {
    const id = input.get('requestId');
    if (typeof id !== 'string' || input.getAll('requestId').length !== 1) {
      return Promise.resolve({ success: false, error: 'Missing request ID.' });
    }
    form.set('requestId', id);
    return createInquiry(form);
  });
}
