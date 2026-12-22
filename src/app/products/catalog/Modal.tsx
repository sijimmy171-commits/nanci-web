import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export default function Modal({ title, zh, close, children, wide = false, active = true }: {
  title: string; zh: boolean; close: () => void; children: ReactNode; wide?: boolean; active?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!active) return;
    const dialog = ref.current!;
    dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
    };
  }, [active]);
  return (
    <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}
      className={`m-auto max-h-[94dvh] w-full max-w-full overscroll-contain text-[#101820] backdrop:bg-[#04131e99] max-sm:mt-auto max-sm:mb-0 sm:w-[94vw] ${wide ? 'sm:max-w-[980px]' : 'sm:max-w-[620px]'}`}>
      <div>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3 sm:px-8 sm:py-4">
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h2>
          <button type="button" onClick={close} aria-label={zh ? '关闭' : 'Close'}
            className="grid size-10 shrink-0 cursor-pointer place-items-center hover:bg-gray-100"><X size={22} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
