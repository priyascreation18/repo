import { useEffect, useRef, useState, type ReactNode } from 'react';

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div role="alert" className="panel my-6">
      <p>Could not load this: {message}</p>
      {retry && <button className="btn-line mt-4" onClick={retry}>Try again</button>}
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-silver/30 p-10 text-center text-silver">{children}</div>;
}
export function Loading() {
  return <div className="wrap py-12" aria-busy="true" aria-label="Loading"><div className="skeleton h-72" /></div>;
}

/** Native <dialog>: traps focus and closes on Escape. */
export function Modal({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto max-h-[92vh] w-[min(94vw,52rem)] rounded-2xl border border-silver/20 bg-panel p-0 text-pearl backdrop:bg-black/80">
      <div className="p-5 md:p-7">
        <button type="button" className="btn-line float-right" onClick={onClose}>Close</button>
        {children}
      </div>
    </dialog>
  );
}

export function useTitle(title: string, noindex = false) {
  useEffect(() => {
    document.title = title;
    if (!noindex) return;
    const m = document.createElement('meta');
    m.name = 'robots';
    m.content = 'noindex, nofollow';
    document.head.appendChild(m);
    return () => m.remove();
  }, [title, noindex]);
}

/** Local previews of files chosen for upload. */
export function Previews({ files, onRemove }: { files: File[]; onRemove: (i: number) => void }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const next = files.map((f) => URL.createObjectURL(f));
    setUrls(next);
    return () => next.forEach(URL.revokeObjectURL);
  }, [files]);
  return (
    <ul className="mt-3 flex flex-wrap gap-3">
      {urls.map((u, i) => (
        <li key={u} className="text-center">
          <img src={u} alt={files[i]?.name} className="h-24 w-24 rounded-lg object-cover" />
          <button type="button" className="mt-1 cursor-pointer text-xs text-rose underline" onClick={() => onRemove(i)}>Remove</button>
        </li>
      ))}
    </ul>
  );
}

/** A compact row that opens to show its details. The details are only built once opened. */
export function Disclosure({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className="group rounded-xl border border-silver/15 bg-panel open:border-rose/40" onToggle={(e) => setOpened(e.currentTarget.open)}>
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 hover:bg-deep/50 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{summary}</span>
        <span aria-hidden="true" className="text-silver transition group-open:rotate-180">▾</span>
      </summary>
      {opened && <div className="border-t border-silver/15 p-4 md:p-5">{children}</div>}
    </details>
  );
}

/** Label and value pairs in two aligned columns. Empty values are skipped. */
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k} className="contents"><dt className="font-semibold">{k}</dt><dd className="break-words text-silver">{v}</dd></div>
      ))}
    </dl>
  );
}

/** One line per row: title, who, when, status. Stacks into two lines on phones. */
export function RowSummary({ title, who, date, badge }: { title: ReactNode; who: ReactNode; date: string; badge: ReactNode }) {
  return (
    <span className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 md:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_7rem_8.5rem]">
      <span className="truncate font-semibold">{title}</span>
      <span className="justify-self-end md:order-4">{badge}</span>
      <span className="col-span-2 truncate text-sm text-silver md:order-2 md:col-span-1">{who}<span className="md:hidden"> · {date}</span></span>
      <span className="hidden text-sm text-silver md:order-3 md:block">{date}</span>
    </span>
  );
}
