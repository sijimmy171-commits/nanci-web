import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CircleCheck, Info } from 'lucide-react';
import type { CatalogDetail } from '@/lib/catalog';
import { coupling, secondaryCode } from './selection';
import { catalogNote } from './TechnicalData';
import Modal from './Modal';
import { validQuantity } from '@/lib/catalog-fields';
import { createCatalogInquiry } from './actions';

const fieldClass = 'mt-1.5 block min-h-11 w-full border border-slate-300 bg-white px-3 py-2 text-base font-normal outline-bmw-blue aria-invalid:border-red-600';

function readRequest(form: HTMLFormElement, product: CatalogDetail) {
  const data = new FormData(form);
  const read = (name: string) => String(data.get(name) ?? '').trim();
  // Capture the selected record in memory, including source-only fields and blank cells.
  return {
    product,
    requestedModel: read('requestedModel'),
    name: read('name'), email: read('email'), company: read('company'),
    quantity: read('quantity'), destination: read('destination'), notes: read('notes').replace(/\r\n?/g, '\n'),
  };
}

type RequestPreview = ReturnType<typeof readRequest>;

export default function QuoteDialog({ product, zh, close, simulate, active, done, initialModel }: {
  product: CatalogDetail; zh: boolean; simulate: boolean; close: () => void;
  active: boolean; done: () => void; initialModel?: string;
}) {
  // The native dialog can close without unmounting this draft or losing
  // its in-flight request. Only Done starts a new inquiry.
  const attempt = useRef<{ id: string; payload: string } | null>(null);
  const [chosen, setChosen] = useState(initialModel ?? '');
  const [preview, setPreview] = useState<RequestPreview | null>(null);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { series, selection } = product;
  const note = catalogNote(product, zh);
  const fields = [
    { key: 'quantity', label: zh ? (selection.glass ? '数量（片）' : '数量（件）') : 'Quantity (pcs)', required: true, max: 15 },
    { key: 'destination', label: zh ? '目的国或港口' : 'Destination', max: 150 },
    { key: 'name', label: zh ? '姓名' : 'Full name', required: true, max: 200 },
    { key: 'email', label: zh ? '邮箱' : 'Email address', required: true, max: 254 },
    { key: 'company', label: zh ? '公司' : 'Company', max: 200 },
    { key: 'notes', label: zh ? '补充需求' : 'Additional requirements', max: 2000 },
  ] as const;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || preview) return;
    setFailure('');
    const form = event.currentTarget;
    const request = readRequest(form, product);
    const issues: Record<string, string> = {};
    if (selection.modelOptions && !selection.modelOptions.includes(request.requestedModel)) {
      issues.requestedModel = zh ? '请选择本次需要的型号。' : 'Choose the model you need.';
    }
    if (!validQuantity(request.quantity)) {
      issues.quantity = zh ? '请填写大于零的整数。' : 'Enter a whole number greater than zero.';
    }
    if (!request.name) issues.name = zh ? '请填写姓名。' : 'Enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.email) || form.querySelector<HTMLInputElement>('[name=email]')?.validity.typeMismatch) {
      issues.email = zh ? '请填写有效邮箱。' : 'Enter a valid email address.';
    }
    setErrors(issues);
    if (Object.keys(issues).length) {
      form.querySelector<HTMLInputElement>(`[name="${Object.keys(issues)[0]}"]`)?.focus();
      return;
    }
    if (!simulate) {
      const input = new FormData(form);
      input.set('specId', selection.id);
      const payload = JSON.stringify([...input.entries()]);
      if (attempt.current?.payload !== payload) {
        attempt.current = { id: crypto.randomUUID(), payload };
      }
      input.set('requestId', attempt.current.id);
      setSending(true);
      try {
        const result = await createCatalogInquiry(input);
        if (!result.success) {
          setFailure(zh ? '提交失败，请核对后重试。' : result.error || 'Please try again.');
          return;
        }
      } catch {
        setFailure(zh ? '暂时无法提交，请稍后重试。' : 'Unable to submit. Please try again later.');
        return;
      } finally {
        setSending(false);
      }
    }
    setPreview(request);
    form.closest('dialog')?.scrollTo(0, 0);
  }

  return (
    <Modal active={active} title={zh ? '按型号询价' : 'Request a quote'} zh={zh} close={close}>
      <div className="px-5 pt-4 pb-6 sm:px-8">
        <div role="status" className="mb-4 flex items-start gap-2 text-sm leading-5 text-bmw-blue">
          {preview ? <CircleCheck size={18} className="shrink-0" /> : <Info size={17} className="mt-0.5 shrink-0" />}
          {!simulate ? (preview ? (zh ? '询价已收到。' : 'Your request has been received.') :
            (zh ? '所选型号和技术参数将随询价一并提交。' : 'Your request will include the selected model and specifications.')) :
            preview ? (zh ? '模拟提交成功。询价已在本地校验，未发送或保存。' : 'Preview complete. Your request was validated locally. Nothing was sent or saved.') :
            (zh ? '仅供本地预览。提交不会发送询价或邮件。' : 'Local preview. Nothing will be sent.')}
        </div>
        <section className="wrap-anywhere border-l-[3px] border-bmw-blue bg-[#f1f5f8] px-4 py-3 text-sm">
          <div className="mb-1 text-xs text-slate-600">{series.name} · {series.standard} · {zh ? '第 ' + selection.page + ' 页' : 'p. ' + selection.page}</div>
          <div className="flex flex-wrap items-center gap-x-3"><strong className="text-lg">{chosen || selection.model}</strong>{selection.modelDescriptions?.[chosen] || secondaryCode(selection)}</div>
          <div className="mt-1 text-xs leading-5 text-slate-700">
            {selection.glass ? <>
              <span className="inline-block">D {selection.glass.diameter} · H {selection.glass.spacing} · L {selection.glass.creepage} mm</span>
              {selection.glass.coupling && <> · <span className="inline-block">{zh ? '连接标记' : 'Coupling'} {coupling(selection)}</span></>}
            </> : series.fields.map((label, i) => (
              <span key={label} className="mr-3 inline-block">{label} <b>{selection.facts[i] || '—'}</b></span>
            ))}
          </div>
          {note && !chosen && <p className="mt-1 text-xs leading-5 text-amber-900">{note}</p>}
        </section>
        <form method="dialog" noValidate onSubmit={submit} hidden={!!preview}>
          <fieldset disabled={sending} className="my-4 grid min-w-0 grid-cols-2 gap-x-3 gap-y-3 sm:my-5 sm:gap-x-4 sm:gap-y-3.5">
            {selection.modelOptions && (
              <fieldset className="col-span-2 text-sm font-medium">
                <legend>{zh ? '询价型号' : 'Requested model'} *</legend>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {selection.modelOptions.map(model => (
                    <label key={model} className="flex min-h-11 min-w-0 cursor-pointer wrap-anywhere items-center gap-2 border border-slate-300 p-2 has-checked:border-bmw-blue has-checked:bg-sky-50">
                      <input type="radio" required name="requestedModel" value={model} className="accent-bmw-blue"
                        checked={chosen === model}
                        onChange={() => { setChosen(model); setErrors({ ...errors, requestedModel: '' }); }}
                        aria-describedby={errors.requestedModel ? 'requestedModel-error' : undefined} />
                      <span>{model}{selection.modelDescriptions?.[model] &&
                        <span className="block text-pretty text-xs font-normal text-slate-600">
                          {selection.modelDescriptions[model].replace('绝缘子／', ' · ')}
                        </span>}</span>
                    </label>
                  ))}
                </div>
                {errors.requestedModel && <span role="alert" id="requestedModel-error" className="mt-1 block text-xs text-red-700">{errors.requestedModel}</span>}
              </fieldset>
            )}
            {fields.map(field => {
              const { key, label, max } = field;
              const required = 'required' in field;
              return (
                <label key={key} className={`text-sm font-medium ${['notes', 'company'].includes(key) ? 'col-span-2' : ['name', 'email'].includes(key) ? 'col-span-2 sm:col-span-1' : ''}`}>
                  {label}{required && ' *'}
                  {key === 'notes' ?
                    <textarea name={key} maxLength={max} rows={2} className={fieldClass} placeholder={zh ? '交期、图纸、测试报告等' : 'Delivery date, drawings, test reports…'} /> :
                    <input name={key} required={required} maxLength={max} type={key === 'email' ? 'email' : 'text'}
                      placeholder={key === 'destination' ? (zh ? '国家或港口' : 'Port or city') : undefined}
                      inputMode={key === 'quantity' ? 'numeric' : undefined}
                      autoComplete={key === 'company' ? 'organization' : key === 'destination' || key === 'quantity' ? 'off' : key}
                      aria-invalid={!!errors[key]} aria-describedby={errors[key] ? key + '-error' : undefined}
                      onChange={() => { if (errors[key]) setErrors({ ...errors, [key]: '' }); }}
                      className={fieldClass} />}
                  {errors[key] && <span role="alert" id={key + '-error'} className="mt-1 block text-xs text-red-700">{errors[key]}</span>}
                </label>
              );
            })}
          </fieldset>
          {failure && <p role="alert" className="mb-3 text-sm text-red-700">{failure}</p>}
          <button type="submit" disabled={sending} className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-3 bg-bmw-blue px-5 text-sm font-semibold text-white hover:bg-[#004e89]">
            {simulate ? (zh ? '模拟提交询价' : 'Simulate submission') : sending ? (zh ? '提交中…' : 'Submitting…') : (zh ? '提交询价' : 'Submit request')} <ArrowRight size={18} />
          </button>
        </form>
        {preview && (
          <div className="mt-4 text-sm">
            <dl>{fields.map(({ key, label }) => preview[key] && (
              <div key={key} className="flex justify-between gap-3 border-b border-gray-200 py-3">
                <dt className="shrink-0 text-gray-600">{label}</dt>
                <dd className="text-right wrap-anywhere whitespace-pre-wrap">{preview[key]}</dd>
              </div>
            ))}</dl>
            <details className="mt-4">
              <summary className="cursor-pointer font-medium text-bmw-blue">{zh ? '查看所选完整规格' : 'View full specification'}</summary>
              <p className="mt-2 text-xs text-slate-600">{preview.product.selection.id}</p>
              {preview.product.parameters.map(p => (
                <div key={p.id} className="flex items-center justify-between gap-3 border-b border-slate-200 py-2 text-xs">
                  <span>{p.id.startsWith('source_c') ? p.en + ' / ' + p.zh : zh ? p.zh : p.en}</span><span className="max-w-[48%] shrink-0 wrap-anywhere whitespace-pre-line">{p.value || '—'}</span>
                </div>
              ))}
            </details>
            <div className="mt-6 flex gap-4">
              {simulate && <button type="button" onClick={() => setPreview(null)} className="min-h-12 flex-1 cursor-pointer border border-gray-300 hover:border-bmw-blue">{zh ? '修改询价' : 'Edit request'}</button>}
              <button type="button" onClick={done} className="min-h-12 flex-1 cursor-pointer bg-bmw-blue text-white hover:bg-[#004e89]">{zh ? '完成' : 'Done'}</button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
