import Link from 'next/link';
import { ArrowRight, Check, Search, X } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { coupling, catalogPath, matchSpecifications, secondaryCode } from './selection';

export function SearchField({ zh, value, change }: {
  zh: boolean; value: string; change: (query: string) => void;
}) {
  const label = zh ? '搜索型号、代号或品名' : 'Search model, code or product';
  return (
    <div className="relative">
      <Search aria-hidden className="absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-gray-500" />
      <input type="search" aria-label={label} placeholder={label} value={value}
        onChange={event => change(event.target.value)}
        className="h-12 w-full border border-gray-300 bg-white pr-10 pl-11 placeholder:text-sm focus:border-bmw-blue focus:outline-bmw-blue [&::-webkit-search-cancel-button]:hidden" />
      {value && <button type="button" aria-label={zh ? '清空搜索' : 'Clear search'} onClick={() => change('')}
        className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center"><X size={17} /></button>}
    </div>
  );
}

export function ModelList({ matches, locale, current, currentModel, close }: {
  matches: ReturnType<typeof matchSpecifications>; locale: Locale; current?: string; currentModel?: string; close?: () => void;
}) {
  const zh = locale === 'zh';
  const columns = 'md:grid md:grid-cols-[2fr_1.6fr_1fr_1fr_1fr_1fr_1.8rem] md:items-center md:gap-3';
  const labels = zh ? ['型号', '系列', '直径 D', '高度 H', '爬距 L', '连接标记'] :
    ['Model', 'Series', 'Diameter', 'Spacing', 'Creepage', 'Coupling'];
  if (!matches.length) return (
    <p className="bg-slate-50 p-10 text-center text-sm text-gray-600">
      {zh ? '未找到规格，请尝试输入部分型号。' : 'No specifications found. Try a shorter model code.'}
    </p>
  );
  const glass = !!matches[0].spec.glass;
  return (
    <div className="text-sm">
      {glass && <div className={`hidden bg-[#f2f5f7] px-4 py-3 text-xs font-semibold text-slate-600 ${columns}`}>
        {labels.map(label => <span key={label}>{label}</span>)}
      </div>}
      {matches.map(({ profile, spec, requestedModel }) => {
        const active = spec.id === current && requestedModel === currentModel;
        return (
          <Link key={spec.id} href={catalogPath(locale, profile.category, spec, requestedModel)} aria-current={active ? 'page' : undefined}
            prefetch={false} onClick={spec.id === current ? close : undefined}
            className={`group relative block border-b border-gray-200 py-4 wrap-anywhere transition-colors hover:bg-sky-50 aria-[current]:bg-sky-50 md:px-4 ${glass ? columns : 'md:grid md:grid-cols-[1fr_1fr_1.8fr_1.8rem] md:items-center md:gap-6'}`}>
            <div className="pr-9 md:pr-0">
              <strong className="text-[15px] text-bmw-blue">{requestedModel || spec.model}</strong>
              {requestedModel && spec.modelDescriptions?.[requestedModel] && (
                <div className="mt-0.5 text-xs text-slate-600">{spec.modelDescriptions[requestedModel]}</div>
              )}
              {secondaryCode(spec) && <div className="mt-0.5 text-xs text-slate-600">{secondaryCode(spec)}</div>}
              {!glass && <div className="mt-1 text-xs text-slate-500">
                {profile.standard} · {zh ? `第 ${spec.page} 页` : `p. ${spec.page}`}
              </div>}
            </div>
            <div className="my-1 font-medium md:my-0">{profile.name}</div>
            {spec.glass ? [spec.glass.diameter + ' mm', spec.glass.spacing + ' mm', spec.glass.creepage + ' mm', coupling(spec)].map((value, i) => (
              <span key={i} className={`mr-3 text-xs tabular-nums md:mr-0 md:block md:text-sm ${!value ? 'hidden' : ''}`}>
                <span className="text-slate-500 md:hidden">{['D', 'H', 'L', labels[5]][i]} </span>{value || '—'}
              </span>
            )) : (
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs md:mt-0">
                {profile.fields.map((label, i) => <div key={label}>
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="mt-0.5 text-sm font-medium whitespace-pre-line tabular-nums">{spec.facts[i] || '—'}</dd>
                </div>)}
              </dl>
            )}
            <span className="absolute top-5 right-2 text-bmw-blue md:static">
              {active ? <Check size={18} /> : <ArrowRight className="transition-transform group-hover:translate-x-1" size={18} />}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
