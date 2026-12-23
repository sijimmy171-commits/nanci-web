'use client';

import { useSearchParams } from 'next/navigation';
import CatalogImage from './CatalogImage';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, ChevronLeft, FileText, LayoutGrid, List } from 'lucide-react';
import type { CatalogSeries as Series } from '@/lib/catalog';
import { getProductCategoryLabel } from '@/lib/product-taxonomy';
import type { Locale } from '@/lib/i18n';
import { catalogPath, manualName, matchSpecifications, sourceLanguage } from './selection';
import { ModelList, SearchField } from './ModelList';
import ShedPhoto from './ShedPhoto';
import type { DocumentLink } from './documents';

const pageSize = 30;

function SeriesLink({ profile, locale, eager }: { profile: Series; locale: Locale; eager: boolean }) {
  const zh = locale === 'zh';
  const { category, name, specifications, cover, standard } = profile;
  const distances = specifications.map(spec => Number(spec.glass?.creepage));
  const min = Math.min(...distances);
  const max = Math.max(...distances);
  const examples = [...new Set(specifications.map(spec => spec.model))];
  const fallback = cover.src === '/glass/overview_glass_string.png';
  const suspension = category === 'suspension-disc-insulators';
  const badge = cover.shedPhoto ? (
    <>
      <span className="sm:hidden">{zh ? '系列实拍参考' : 'Series photo'}</span>
      <span className="hidden sm:inline">{cover.caption}</span>
    </>
  ) : fallback ? (zh ? '通用实图' : 'General photo') : cover.drawing ? (zh ? '系列参考图' : 'Series drawing') : null;
  return (
    <Link id={suspension ? profile.key : undefined} href={catalogPath(locale, category, specifications[0])}
      prefetch={false} className="group grid scroll-mt-24 grid-cols-[33%_1fr] wrap-anywhere overflow-hidden border border-gray-200 transition-colors hover:border-bmw-blue sm:block">
      <div className="relative min-h-32 overflow-hidden bg-[#f4f6f8] sm:aspect-[1.76]">
        {cover.shedPhoto ? <ShedPhoto image={cover} view="card" /> : <CatalogImage src={cover.src} alt="" fill loading={eager ? 'eager' : 'lazy'}
          sizes="(min-width: 1024px) 395px, (min-width: 640px) 48vw, 33vw"
          className={`transition-transform duration-500 motion-safe:group-hover:scale-105 ${!fallback ? 'object-contain p-2 mix-blend-multiply sm:p-5' : 'object-cover'}`} />}
        {badge && <span className="absolute bottom-0 left-0 bg-white/90 px-2 py-1 text-[10px] text-gray-600">
          {badge}
        </span>}
      </div>
      <div className="p-4 max-[360px]:px-2.5 sm:p-6">
        <div className={`flex items-center gap-2 text-[11px] font-semibold tracking-wide max-[360px]:gap-1 max-[360px]:tracking-normal text-bmw-blue ${suspension && !zh ? 'max-sm:flex-col max-sm:items-start max-sm:gap-0' : ''}`}>
          <span>{standard}</span>
          <span className={`size-0.5 bg-slate-400 ${suspension && !zh ? 'max-sm:hidden' : ''}`} />
          <span>{zh ? `${specifications.length} 项规格` : `${specifications.length} specification${specifications.length === 1 ? '' : 's'}`}</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-1">
          <h2 className="text-base leading-snug font-semibold tracking-tight max-sm:text-pretty sm:text-xl">{name}</h2>
          <ArrowRight className="size-5 shrink-0 text-bmw-blue transition-transform group-hover:translate-x-1" />
        </div>
        <p className="mt-2 text-xs text-slate-600 sm:text-sm">
          {category === 'glass-insulators' ? <>{zh ? '爬电距离' : 'Creepage'} {min}{max !== min ? '–' + max : ''} mm</> :
            examples.slice(0, 2).join(' · ') + (examples.length > 2 ? ' …' : '')}
        </p>
      </div>
    </Link>
  );
}

export default function CategoryCatalog({ series, locale, downloads }: {
  series: Series[]; locale: Locale; downloads: DocumentLink[];
}) {
  const zh = locale === 'zh';
  const params = useSearchParams();
  const category = series[0].category;
  const manuals = downloads.filter(doc => series.some(s => s.pdf === doc.fileUrl));
  const singleManual = series.every(item => item.pdf === series[0].pdf);
  const glass = category === 'glass-insulators';
  const query = params.get('q') ?? '';
  const byModel = !!query.trim() || params.get('view') === 'models';
  const matches = matchSpecifications(series, query);
  const pages = Math.ceil(matches.length / pageSize);
  const requestedPage = Number(params.get('page'));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= pages ? requestedPage : 1;
  const start = (page - 1) * pageSize;
  function modelPage(n: number) {
    const next = new URLSearchParams({ category, view: 'models' });
    if (query) next.set('q', query);
    if (n > 1) next.set('page', String(n));
    return `/${locale}/products?${next}#catalog-matches`;
  }
  function update(search: string, models: boolean) {
    const next = new URLSearchParams({ category });
    if (search) next.set('q', search);
    if (models) next.set('view', 'models');
    window.history.replaceState(null, '', '?' + next.toString());
  }

  return (
    <div className="bg-white text-[#111820]">
      <div className="relative isolate overflow-hidden bg-[#08151e] text-white">
        <CatalogImage src={glass ? '/glass/overview_glass_string.png' : '/home-hero-power-lines.png'} alt="" fill preload sizes="(min-width: 640px) 59vw, 75vw"
          className="absolute -z-20 ml-auto max-w-[75%] object-cover object-[center_52%] sm:max-w-[59%]" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#08151e_27%,#08151ecc_55%,#08151e22),linear-gradient(#030a10cb,transparent_65%)] sm:bg-[linear-gradient(90deg,#08151e_41%,transparent_80%),linear-gradient(#030a10dc,transparent_70%)]" />
        <div className="mx-auto max-w-7xl px-4 pt-[92px] pb-7 sm:px-6 sm:pt-28 sm:pb-12 lg:px-8">
          <Link href={`/${locale}/products`} className="inline-flex items-center gap-1.5 text-sm text-gray-200 hover:text-white">
            <ChevronLeft size={15} />{zh ? '全部产品' : 'All products'}
          </Link>
          <h1 className="mt-3 text-[34px] leading-tight font-medium tracking-tight sm:text-5xl lg:text-[56px]">
            {getProductCategoryLabel(category, locale)}
          </h1>
          <p className="mt-2 max-w-[17rem] text-sm text-slate-100 sm:max-w-none sm:text-base">{zh ? '选择型号，查看参数并询价。' : 'Choose a model and request a quote.'}</p>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="flex flex-col-reverse gap-4 border-b border-gray-200 pt-5 sm:flex-row sm:items-end sm:justify-between sm:pt-8">
          <div className="flex gap-7">
            {[{ label: zh ? '按系列' : 'By series', Icon: LayoutGrid }, { label: zh ? '按型号' : 'By model', Icon: List }].map(({ label, Icon }, i) => (
              <Link key={label} aria-current={byModel === !!i ? 'page' : undefined} prefetch={false}
                href={i ? modelPage(1) : catalogPath(locale, category)} scroll={false}
                className="flex cursor-pointer items-center gap-2 border-b-[3px] border-transparent pt-2 pb-4 text-[15px] font-semibold text-gray-500 hover:text-bmw-blue aria-[current]:border-bmw-blue aria-[current]:text-bmw-blue sm:pb-6">
                <Icon size={18} /> {label}
              </Link>
            ))}
          </div>
          <div className="sm:mb-5 sm:w-96">
            <SearchField zh={zh} value={query} change={value => update(value, params.get('view') === 'models')} />
          </div>
        </div>
        <div id="catalog-matches" className="flex scroll-mt-24 flex-wrap items-center justify-between gap-2 py-5 text-sm text-slate-600 sm:py-6">
          <span role="status">
            {!byModel && (zh ? `${series.length} 个系列 · ` : `${series.length} series · `)}
            {zh ? `${matches.length} 项规格` : `${matches.length} specification${matches.length === 1 ? '' : 's'}`}
          </span>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {manuals.map(({ fileUrl: pdf }) => <a key={pdf} href={pdf} target="_blank" rel="noopener"
              className="flex items-center gap-1.5 text-[13px] font-medium text-bmw-blue hover:underline">
              <FileText size={15} />
              {singleManual ? sourceLanguage('en', zh) : manualName(pdf, zh)}
              <span className="text-xs">{singleManual ? 'PDF' : 'EN'}</span>
              <ArrowUpRight size={14} />
            </a>)}
          </div>
        </div>
        {byModel ? <>
          <ModelList locale={locale} matches={matches.slice(start, start + pageSize)} />
          {pages > 1 && <nav className="mt-6 flex flex-wrap justify-center gap-2" aria-label={zh ? '型号分页' : 'Model pages'}>
            {Array.from({ length: pages }, (_, i) => i + 1).map(n => (
              <Link key={n} href={modelPage(n)} prefetch={false} aria-current={page === n ? 'page' : undefined}
                className="grid size-11 place-items-center border border-slate-200 text-sm font-medium text-bmw-blue hover:border-bmw-blue aria-[current]:bg-bmw-blue aria-[current]:text-white">
                {n}
              </Link>
            ))}
          </nav>}
        </> : (
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {series.map((item, index) => <SeriesLink eager={index < 3} key={item.key} profile={item} locale={locale} />)}
          </div>
        )}
      </div>
    </div>
  );
}
