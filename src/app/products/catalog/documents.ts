import { manualName, sourceLanguage } from './selection.ts';

export type DocumentLink = { id: string; title: string; summary: string; fileUrl: string };
export type Publication = DocumentLink & { published: boolean; englishAttachment?: boolean; titles?: string[] };

// Old CMS files were renamed on upload. These five object names are from the
// 2026-10-07 upload manifest. Only the reviewed local edition supplies the URL
// and page numbering, never a translated title or a remote file with that title.
export const editions = [
  { id: 'disc-en-v1', pdf: '/catalog/suspension/disc.pdf',
    legacy: ['1791421846950-d085b907-d4bb-4249-aafe-7a38e4efa286.pdf'] },
  { id: 'glass-en-v1', pdf: '/glass/suci-glass-en.pdf',
    legacy: ['1791421906064-516d6b70-a168-4ccb-b5d2-948de7d9e2a5.pdf'] },
  { id: 'post-en-v5', pdf: '/catalog/post/SUCI_Porcelain_Post_Insulators_download.pdf',
    legacy: ['1791421941597-ec1222db-07e1-48ee-b92d-e1e03ada1fa1.pdf'] },
  { id: 'suspension-en-v1', pdf: '/catalog/suspension/suspension.pdf',
    legacy: ['1791421972383-1566330d-223f-4a6e-9b84-bec1c4d94f9a.pdf'] },
  { id: 'wall-en-v1', pdf: '/catalog/wall/SUCI_Composite_Dry-Type_Wall_Bushings_download.pdf',
    legacy: ['1791422011531-6537166c-63b8-4d55-860b-027f4e60891f.pdf'] },
  { id: 'transformer-en-v1', pdf: '/catalog/transformer/SUCI_Transformer_and_Wall_Bushings_download.pdf',
    legacy: ['/catalog/transformer/manual.pdf', '/catalog/porcelain/porcelain.pdf'],
    en: 'Compare transformer bushings by product code, rating and dimensions. Includes OIP and porcelain wall bushings.',
    zh: '按产品代号、额定参数和尺寸查选变压器套管，另含油纸穿墙套管和瓷穿墙套管。英文版。' },
  { id: 'epoxy-en-v1', pdf: '/catalog/epoxy/SUCI_Epoxy_Resin_Insulators_download.pdf',
    legacy: ['/catalog/epoxy/manual.pdf'],
    en: 'Find insulators, contact boxes, bushings and accessories by model or reference number, with photos and dimension drawings.',
    zh: '按型号或图册索引查找绝缘子、触头盒、套管及配件，对照产品实图和尺寸图。英文版。' },
];

export function resolveEdition(fileUrl: string) {
  const path = fileUrl.split(/[?#]/)[0];
  return editions.find(item => item.pdf === path ||
    item.legacy.some(old => old.startsWith('/') ? path === old : path.endsWith('/' + old)));
}

export function previewPublications(): Publication[] {
  return editions.map(({ id, pdf }) => ({ id, fileUrl: pdf, title: '', summary: '', published: true }));
}

// Legacy CMS attachments with unknown language are not eligible. Check both
// translations so changing the site language never changes the set of files.
const manualTitles = new Set(editions.flatMap(item =>
  [manualName(item.pdf, true), manualName(item.pdf, false)].map(title => title.toLowerCase())));
const attachmentPath = /^(?:https:\/\/[^?#]+|\/uploads)\/product-documents\/\d+-[\da-f-]{36}\.pdf$/i;

export function eligibleAttachment(fileUrl: string, english: boolean | undefined, titles: string[]) {
  return english === true && attachmentPath.test(fileUrl) &&
    !titles.some(title => manualTitles.has(title.trim().toLowerCase()));
}

// A real empty CMS list means nothing is published. A current binding (even
// a draft) takes precedence over an older record for the same manual.
export function catalogDocuments(records: Publication[], zh: boolean): DocumentLink[] {
  const docs: DocumentLink[] = [];
  const seen = new Set<string>();
  const current = new Set(records.map(item => item.fileUrl.split(/[?#]/)[0]));
  for (const record of records) {
    if (!record.published) continue;
    const edition = resolveEdition(record.fileUrl);
    if (!edition) {
      if (eligibleAttachment(record.fileUrl, record.englishAttachment, record.titles ?? [record.title])) {
        const { id, title, summary, fileUrl } = record;
        docs.push({ id, title, summary, fileUrl });
      }
      continue;
    }
    const { id, pdf } = edition;
    if (seen.has(id) || (current.has(pdf) && record.fileUrl.split(/[?#]/)[0] !== pdf)) continue;
    seen.add(id);
    const retired = edition.legacy.some(path => path.startsWith('/') && record.fileUrl.split(/[?#]/)[0] === path);
    docs.push({
      id, fileUrl: pdf,
      title: (!retired && record.title) || manualName(pdf, zh),
      summary: (!retired && record.summary) || (zh ? edition.zh : edition.en) || sourceLanguage('en', zh),
    });
  }
  return docs;
}
