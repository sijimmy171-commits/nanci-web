'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, ChevronDown, ChevronRight, Link2, ListFilter } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import type { CatalogDetail } from '@/lib/catalog';
import { getProductCategoryLabel } from '@/lib/product-taxonomy';
import { catalogPath, matchSpecifications, secondaryCode } from './selection';
import { ModelList, SearchField } from './ModelList';
import Gallery from './Gallery';
import Modal from './Modal';
import QuoteDialog from './QuoteDialog';
import TechnicalData from './TechnicalData';

export default function CatalogProduct({ product, locale, simulate, requestedModel: initialModel, manualUrl }: {
  product: CatalogDetail; locale: Locale; simulate: boolean; requestedModel?: string; manualUrl?: string;
}) {
  const zh = locale === 'zh';
  const { series, selection: spec } = product;
  const [requestedModel, setRequestedModel] = useState(initialModel);
  const model = requestedModel || spec.model;
  const description = requestedModel ? spec.modelDescriptions?.[requestedModel] : undefined;
  const [draft, setDraft] = useState(false);
  const [panel, setPanel] = useState<'quote' | 'select' | null>(null);
  const [query, setQuery] = useState('');
  const [share, setShare] = useState<'copied' | 'manual' | null>(null);
  const [url, setUrl] = useState('');

  function chooseModel(value: string) {
    setRequestedModel(value);
    // Update language and share links without remounting the inquiry draft.
    const current = new URL(window.location.href);
    current.searchParams.set('model', value);
    window.history.replaceState(null, '', current);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShare('copied');
      window.setTimeout(() => setShare(null), 2200);
    } catch {
      setUrl(window.location.href);
      setShare('manual');
    }
  }

  const category = getProductCategoryLabel(series.category, locale);
  const categoryUrl = catalogPath(locale, series.category);
  const multiple = series.specifications.length > 1;

  return (
    <div className="bg-white text-[#101820]">
      <div className="h-20 bg-[#08151e]" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <nav aria-label={zh ? '当前位置' : 'Breadcrumb'} className="flex items-center gap-1.5 py-4 text-xs text-slate-600 sm:gap-3 sm:py-7 sm:text-sm">
          <Link href={`/${locale}/products`} className="hover:text-bmw-blue">{zh ? '产品' : 'Products'}</Link>
          <ChevronRight size={13} />
          <Link className="hover:text-bmw-blue" href={categoryUrl}>{category}</Link>
          <ChevronRight size={13} className="hidden sm:block" /><span className="hidden text-slate-900 sm:block">{series.name}</span>
        </nav>
        <div className="grid items-start gap-5 lg:grid-cols-[1.06fr_1fr] lg:gap-14 xl:gap-20">
          <Gallery name={model} media={product.media} zh={zh} />
          <section className="min-w-0 lg:pt-2">
            <div className="flex items-center gap-2 text-[10px] font-bold tracking-[0.09em] sm:text-[11px] sm:tracking-[0.16em] text-bmw-blue uppercase">
              <span className="hidden h-[2px] w-6 bg-bmw-blue sm:block" />{series.standard} <span aria-hidden> / </span>
              {category}
            </div>
            <h1 className={`mt-2 font-semibold leading-[1.14] tracking-[-0.035em] wrap-anywhere ${series.name.length > 34 ? "text-[24px] sm:text-[32px] xl:text-[36px]" : "text-[29px] sm:text-[40px] xl:text-[44px]"}`}>{series.name}</h1>
            <div className="mt-3 mb-2 flex justify-between text-sm lg:mt-7">
              <span className="font-medium">{spec.modelOptions && !requestedModel ? (zh ? '可选型号' : 'Available models') : spec.nameOnly ? (zh ? '已选品名' : 'Selected item') : (zh ? '已选型号' : 'Selected model')}</span>
              <span className="text-slate-500">{zh ? `共 ${series.specifications.length} 项规格` : `${series.specifications.length} specification${multiple ? 's' : ''}`}</span>
            </div>
            {multiple ? <button type="button" aria-haspopup="dialog" onClick={() => { setQuery(''); setPanel('select'); }}
              className="flex min-h-14 sm:min-h-16 w-full cursor-pointer items-center justify-between gap-2 border border-slate-300 px-4 py-3 text-left hover:border-bmw-blue">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 wrap-anywhere">
                <strong className="text-lg leading-6">{model}</strong>
                <span className="text-sm text-slate-600">{description || secondaryCode(spec)}</span>
              </div>
              <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-bmw-blue">
                {zh ? '切换' : 'Change'}<ChevronDown size={17} />
              </span>
            </button> : (
              <div className="flex min-h-16 items-center justify-between gap-3 border border-slate-300 px-4 py-3">
                <div><strong className="text-lg wrap-anywhere">{model}</strong>{description && <p className="text-sm text-slate-600">{description}</p>}</div>
                <Link href={categoryUrl + '&view=models'} className="shrink-0 text-sm font-medium text-bmw-blue hover:underline">
                  {zh ? '其他型号' : 'All models'}
                </Link>
              </div>
            )}
            <dl className="my-4 grid grid-cols-2 gap-y-2.5 sm:my-7 sm:gap-y-5">
              {series.fields.map((label, i) => {
                const value = spec.facts[i];
                const unit = label.match(/\((mm|kV|A|kA|kN|in|kg|lb\.)\)$/)?.[1];
                return (
                  <div key={label} className={i % 2 ? 'border-l border-slate-200 pl-4 sm:pl-8' : 'pr-3'}>
                    <dt className="text-xs leading-[1.35] text-slate-600 sm:text-sm">{unit ? label.slice(0, -unit.length - 2).trim() : label}</dt>
                    <dd className={`mt-0.5 font-semibold leading-tight tracking-tight wrap-anywhere whitespace-pre-line tabular-nums ${value.length > 12 ? 'text-base sm:text-lg' : 'text-[21px] sm:text-[26px]'}`}>
                      {value || '—'} {unit && value && <span className="text-base font-medium">{unit}</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
            <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white px-4 pt-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] sm:static sm:border-0 sm:p-0">
              <div className="flex gap-3">
                <button type="button" aria-haspopup="dialog" onClick={() => { setDraft(true); setPanel('quote'); }}
                  className="flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-3 bg-bmw-blue px-2 font-semibold text-white transition-colors hover:bg-[#004d88] sm:min-h-14">
                  {zh ? '按型号询价' : 'Request a quote'}<ArrowRight size={19} />
                </button>
                <button type="button" aria-label={zh ? '复制规格链接' : 'Copy specification link'} title={zh ? '复制规格链接' : 'Copy specification link'}
                  onClick={copyLink} className="grid w-12 cursor-pointer place-items-center border border-slate-300 hover:border-bmw-blue hover:text-bmw-blue sm:w-14">
                  {share === 'copied' ? <Check size={20} /> : <Link2 size={20} />}
                </button>
              </div>
              {share === 'manual' && <input readOnly aria-label={zh ? '规格链接' : 'Specification link'} onFocus={event => event.target.select()} value={url} className="mt-2 w-full border p-2" />}
              <p role="status" className="mt-2 text-center text-[11px] leading-4 wrap-anywhere text-slate-600 sm:text-left sm:text-xs">
                {share === 'copied' ? (zh ? '已复制当前规格链接' : 'Specification link copied') :
                  <><strong className="sm:hidden">{model} · </strong>{simulate ? (zh ? '本地预览，询价不会外发' : 'Local preview · Nothing will be sent') : (zh ? '询价将附上所选规格' : 'Selected specification included')}</>}
              </p>
            </div>
          </section>
        </div>
        <TechnicalData product={product} zh={zh} manualUrl={manualUrl} />
      </div>
      {panel === 'select' && (
        <Modal wide title={zh ? '选择型号' : 'Select a model'} zh={zh} close={() => setPanel(null)}>
          <div className="px-4 pt-4 pb-7 sm:px-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-2 font-medium"><ListFilter size={17} />{series.name}</span>
              <div className="w-full sm:w-80"><SearchField zh={zh} value={query} change={setQuery} /></div>
            </div>
            <Link href={categoryUrl + '&view=models'} className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-bmw-blue hover:underline">
              {zh ? '查看本类别全部型号' : 'All models in this category'} <ArrowRight size={15} />
            </Link>
            <ModelList key={query} locale={locale} close={() => setPanel(null)} current={spec.id} currentModel={requestedModel} matches={matchSpecifications([series], query)} />
          </div>
        </Modal>
      )}
      {draft && <QuoteDialog simulate={simulate} product={product} zh={zh} active={panel === 'quote'}
        chosen={requestedModel ?? ''} onChoose={chooseModel} close={() => setPanel(null)}
        done={() => { setDraft(false); setPanel(null); }} />}
    </div>
  );
}
