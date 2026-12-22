'use server';

import { editions } from '@/app/products/catalog/documents';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { publishedLocales } from '@/lib/i18n';
import {
  createEmptyProductDocumentTranslations,
  createProductDocument,
  deleteProductDocument,
  getProductDocumentById,
  normalizeProductDocumentTranslations,
  updateProductDocument,
} from '@/lib/product-documents';
import { autoTranslateLocalizedFields } from '@/lib/translation';
import { createSignedUploadTarget, saveUploadedFile } from '@/lib/uploads';
import { requireAdminSession } from '@/lib/admin-auth';

export type ProductDocumentFormState = {
  error: string | null;
  success?: boolean;
};

export type ProductDocumentUploadInput = {
  filename: string;
  contentType: string;
  size: number;
};

function buildTranslations(formData: FormData, existing?: Awaited<ReturnType<typeof getProductDocumentById>>) {
  const defaults = createEmptyProductDocumentTranslations();
  return normalizeProductDocumentTranslations({
    englishAttachment: formData.get('englishAttachment') === 'on' && !formData.get('edition'),
    title: {
      ...(existing?.translations.title ?? defaults.title),
      zh: formData.get('titleZh'),
      en: formData.get('titleEn'),
    },
    summary: {
      ...(existing?.translations.summary ?? defaults.summary),
      zh: formData.get('summaryZh'),
      en: formData.get('summaryEn'),
    },
  });
}

async function maybeTranslate(translations: ReturnType<typeof normalizeProductDocumentTranslations>, enabled: boolean) {
  if (!enabled) return translations;

  try {
    const result = await autoTranslateLocalizedFields([
      { path: 'title', zh: translations.title.zh, en: translations.title.en },
      { path: 'summary', zh: translations.summary.zh, en: translations.summary.en },
    ]);

    if (!result.translations) return translations;

    return normalizeProductDocumentTranslations({
      englishAttachment: translations.englishAttachment,
      title: { ...translations.title, ...result.translations.title },
      summary: { ...translations.summary, ...result.translations.summary },
    });
  } catch (error) {
    console.error('Failed to auto-translate product document:', error);
    return translations;
  }
}

function selectedFile(form: FormData) {
  const id = form.get('edition');
  if (id) {
    const edition = editions.find(item => item.id === id);
    if (!edition) throw new Error('请选择有效的英文手册。');
    return edition.pdf;
  }
  const file = form.get('fileUrl');
  return typeof file === 'string' ? file : '';
}

function revalidateDocumentPages() {
  revalidatePath('/[lang]/products/[id]/[spec]', 'page');
  revalidatePath('/admin/product-documents');
  for (const locale of publishedLocales) {
    revalidatePath(`/${locale}/products`);
  }
}

function getActionErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Save failed. Please check the document details and try again.';
}

async function createProductDocumentMutation(formData: FormData) {
  await requireAdminSession();

  let fileUrl = selectedFile(formData);

  if (!fileUrl) {
    const file = formData.get('file');
    fileUrl = await saveUploadedFile({
      file: file instanceof File ? file : null,
      folder: 'product-documents',
      allowedExtensions: ['.pdf'],
    }) || '';
  }

  if (!fileUrl) {
    throw new Error('Please upload a PDF file.');
  }

  let translations = buildTranslations(formData);
  translations = await maybeTranslate(translations, formData.get('autoTranslate') === 'on');

  await createProductDocument(
    {
      id: crypto.randomUUID(),
      title: (formData.get('titleZh') as string) || '',
      summary: (formData.get('summaryZh') as string) || '',
      fileUrl,
      sortOrder: Number(formData.get('sortOrder') || 0),
      published: formData.get('published') === 'on',
    },
    translations
  );

  revalidateDocumentPages();
}

export async function createProductDocumentAction(formData: FormData): Promise<void> {
  await createProductDocumentMutation(formData);
  redirect('/admin/product-documents');
}

export async function createProductDocumentFormAction(
  _previousState: ProductDocumentFormState,
  formData: FormData
): Promise<ProductDocumentFormState> {
  try {
    await createProductDocumentMutation(formData);
  } catch (error) {
    return { error: getActionErrorMessage(error) };
  }

  return { error: null, success: true };
}

async function updateProductDocumentMutation(documentId: string, formData: FormData) {
  await requireAdminSession();

  const existing = await getProductDocumentById(documentId);
  if (!existing) {
    throw new Error('Product document does not exist.');
  }

  let fileUrl = selectedFile(formData);

  if (!fileUrl) {
    const file = formData.get('file');
    fileUrl = await saveUploadedFile({
      file: file instanceof File ? file : null,
      folder: 'product-documents',
      allowedExtensions: ['.pdf'],
      fallbackUrl: existing.fileUrl,
    }) || '';
  }

  let translations = buildTranslations(formData, existing);
  translations = await maybeTranslate(translations, formData.get('autoTranslate') === 'on');

  await updateProductDocument(
    {
      id: documentId,
      title: (formData.get('titleZh') as string) || '',
      summary: (formData.get('summaryZh') as string) || '',
      fileUrl: fileUrl || existing.fileUrl,
      sortOrder: Number(formData.get('sortOrder') || 0),
      published: formData.get('published') === 'on',
    },
    translations
  );

  revalidateDocumentPages();
}

export async function updateProductDocumentAction(documentId: string, formData: FormData): Promise<void> {
  await updateProductDocumentMutation(documentId, formData);
  redirect('/admin/product-documents');
}

export async function updateProductDocumentFormAction(
  documentId: string,
  _previousState: ProductDocumentFormState,
  formData: FormData
): Promise<ProductDocumentFormState> {
  try {
    await updateProductDocumentMutation(documentId, formData);
  } catch (error) {
    return { error: getActionErrorMessage(error) };
  }

  return { error: null, success: true };
}

export async function createProductDocumentUploadTargetAction(input: ProductDocumentUploadInput) {
  await requireAdminSession();

  return createSignedUploadTarget({
    filename: input.filename,
    contentType: input.contentType,
    size: input.size,
    folder: 'product-documents',
    allowedExtensions: ['.pdf'],
  });
}

export async function deleteProductDocumentAction(documentId: string) {
  await requireAdminSession();

  await deleteProductDocument(documentId);
  revalidateDocumentPages();
  return { success: true };
}
