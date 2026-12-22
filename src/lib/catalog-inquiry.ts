import { validQuantity } from './catalog-fields.ts';
import { getCatalogDetail } from './catalog.ts';
import { getProductCategoryLabel } from './product-taxonomy.ts';

type InquiryResult = { success: boolean; error?: string };

// The browser supplies a reference, never authoritative product labels or parameters.
export async function routeCatalogInquiry(
  input: FormData,
  preview: boolean,
  createInquiry: (form: FormData) => Promise<InquiryResult>,
): Promise<InquiryResult> {
  if (preview) return { success: false, error: 'Submission is disabled in preview.' };

  const read = (key: string) => {
    const value = input.get(key);
    return typeof value === 'string' ? value.trim() : '';
  };
  const product = getCatalogDetail('en', read('specId'));
  if (!product || input.getAll('specId').length !== 1) {
    return { success: false, error: 'Select a valid specification.' };
  }
  const quantity = read('quantity');
  const destination = read('destination');
  const notes = read('notes').replace(/\r\n?/g, '\n');
  if (!validQuantity(quantity) || input.getAll('quantity').length !== 1 || destination.length > 150 || notes.length > 2000) {
    return { success: false, error: 'Check quantity, destination and requirements.' };
  }

  const { series, selection, parameters } = product;
  const requestedModel = read('requestedModel');
  if (selection.modelOptions
    ? !selection.modelOptions.includes(requestedModel) || input.getAll('requestedModel').length !== 1
    : input.has('requestedModel')) {
    return { success: false, error: 'Select a model from this catalog entry.' };
  }
  const category = getProductCategoryLabel(series.category, 'en');
  const configuration = selection.modelDescriptions?.[requestedModel];
  const variant = selection.glass?.iec || (selection.glass ? '' : selection.id);
  const lines = [
    `SUCI ${category} · ${series.name} · ${series.standard}`,
    `Specification ID: ${selection.id}`,
    ...(requestedModel ? ['Requested model: ' + requestedModel] : []),
    ...(configuration ? ['Requested configuration: ' + configuration] : []),
    `${series.pdf} · Page ${selection.page} · Series row ${selection.row}`,
    `Quantity: ${quantity} pcs`,
    ...(destination ? ['Destination: ' + destination] : []),
    '',
    ...parameters.map(({ id, en, zh, value, raw }, i) => {
      const label = id.startsWith('source_c') ? `C${i + 1} [conflicting headings, confirm] ${en} / ${zh}` : en;
      return `${label}: ${value || '[blank in catalog]'}${value !== raw ? ' (' + raw + ')' : ''}`;
    }),
    ...(product.note ? [product.note] : []),
    ...(series.key === 'complex' ? ['Confirm the 20 mm gap discharge unit and upper electrode test description.'] : []),
    ...(notes ? ['', 'Additional requirements:', notes] : []),
  ];

  const form = new FormData();
  form.set('clientName', read('name'));
  form.set('clientEmail', read('email'));
  form.set('companyName', read('company'));
  form.set('productType', `${category} · ${series.name} · ${requestedModel || selection.model}${variant ? ' · ' + variant : ''}`);
  form.set('message', lines.join('\n'));
  return createInquiry(form);
}
