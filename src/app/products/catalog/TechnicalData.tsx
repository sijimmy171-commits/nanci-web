import { ArrowUpRight, FileText, Info } from 'lucide-react';
import { sourceLanguage } from './selection';
import type { CatalogDetail } from '@/lib/catalog';

export function catalogNote(product: CatalogDetail, zh: boolean) {
  if (product.parameters.some(p => p.id === 'source_c5')) {
    return zh ? '原表第 5、6 列的中英文表头对不上。连接标记和破坏负荷需确认，以下保留原始列序及数值。'
      : 'The English and Chinese headings for columns 5 and 6 disagree. Confirm coupling and failing load before ordering. Both values are in catalog order.';
  }
  if (product.series.key === 'complex') {
    return zh ? '手册将 20 mm 间隙放电电压的单位列为 kA，去掉上电极的测试名称中英文不一致，两项均待确认。16C 为连接代码。'
      : 'The catalog lists the 20 mm gap discharge voltage in kA. Confirm this unit and the test description for the removed upper electrode. 16C is a coupling code.';
  }
  return product.note;
}

export default function TechnicalData({ product, zh, manualUrl }: { product: CatalogDetail; zh: boolean; manualUrl?: string }) {
  const { parameters, selection } = product;
  const note = catalogNote(product, zh);
  const split = parameters.findIndex(p => ['dry', 'withstand_wet'].includes(p.id));
  const groups = split >= 0 ? [
    { title: zh ? '型号、尺寸与机械参数' : 'Model, dimensions & mechanical data', rows: parameters.slice(0, split) },
    { title: zh ? '电气参数' : 'Electrical data', rows: parameters.slice(split) },
  ] : [{ title: '', rows: parameters }];
  if (split < 0 && parameters.length > 8) {
    const mid = Math.ceil(parameters.length / 2);
    groups[0].rows = parameters.slice(0, mid);
    groups.push({ title: '', rows: parameters.slice(mid) });
  }
  const weight = groups[1]?.rows.find(p => p.id === 'weight');
  if (weight) {
    groups[0].rows.push(weight);
    groups[1].rows = groups[1].rows.filter(p => p.id !== 'weight');
  }

  return (
    <section id="specifications" className="mt-9 scroll-mt-24 border-t border-slate-200 pt-7 pb-14 lg:mt-14 lg:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[26px] font-semibold tracking-tight sm:text-[32px]">
          {zh ? '技术参数' : 'Technical specifications'}
        </h2>
        {manualUrl && <a href={`${manualUrl}#page=${selection.page}`} target="_blank" rel="noopener"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-bmw-blue hover:underline">
          <FileText size={16} />{sourceLanguage(product.series.language, zh)} · {zh ? `第 ${selection.page} 页` : `Page ${selection.page}`} (PDF) <ArrowUpRight size={15} />
        </a>}
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        {zh ? '参数供选型参考，最终以确认的产品图纸为准。' :
          'Use these values for selection. Confirm final specifications against the approved product drawing.'}
      </p>
      {note && <div className="mt-5 flex items-start gap-2 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
        <Info size={16} className="mt-1 shrink-0" />{note}
      </div>}
      <div className={`mt-6 grid items-start gap-7 wrap-anywhere lg:gap-14 ${groups.length > 1 ? 'lg:grid-cols-2' : ''}`}>
        {groups.map(({ title, rows }) => (
          <div key={rows[0].id}>
            {title && <h3 className="bg-[#f1f5f8] px-4 py-3 text-sm font-semibold">{title}</h3>}
            <dl>
              {rows.map(({ id, en, zh: cn, value }) => {
                const disputed = id.startsWith('source_c');
                return (
                  <div key={id} className={`flex items-center justify-between gap-4 border-b border-gray-200 px-2 py-3.5 text-sm sm:px-4 ${disputed ? 'bg-amber-50/50' : ''}`}>
                    <dt className="text-gray-600">
                      {disputed ? <><b>{id.slice(-2).toUpperCase()}</b> · {en}<br />{cn}</> : zh ? cn : en}
                    </dt>
                    <dd className="max-w-[46%] shrink-0 text-right font-medium whitespace-pre-line tabular-nums">
                      {value || <span className="text-xs text-gray-500">{zh ? '原表空白' : 'Not listed'}</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
