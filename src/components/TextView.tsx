import { Fragment } from 'react';
import { parseSyntax } from '../utils/text';
import { cx } from './ui';

export const ROLE_STYLE: Record<string, { cls: string; label: string }> = {
  S: { cls: 'text-blue-600 decoration-blue-400 dark:text-blue-400', label: '주어' },
  V: { cls: 'text-rose-600 decoration-rose-400 dark:text-rose-400', label: '동사' },
  O: { cls: 'text-emerald-600 decoration-emerald-400 dark:text-emerald-400', label: '목적어' },
  C: { cls: 'text-amber-600 decoration-amber-400 dark:text-amber-400', label: '보어' },
  M: { cls: 'text-gray-500 decoration-gray-300 dark:text-gray-400', label: '수식어' },
  X: { cls: 'text-brand decoration-brand-400 dark:text-brand-400', label: '접속·연결' },
};

/** 문장 성분 색 구분 */
export function SyntaxText({ markup, className }: { markup: string; className?: string }) {
  return (
    <span className={cx('en', className)}>
      {parseSyntax(markup).map((p, i) =>
        p.role ? (
          <span key={i} className={cx('underline decoration-2 underline-offset-4', ROLE_STYLE[p.role]?.cls)} title={ROLE_STYLE[p.role]?.label}>
            {p.text}
          </span>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </span>
  );
}

export function SyntaxLegend() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {Object.entries(ROLE_STYLE).map(([k, v]) => (
        <span key={k} className={cx('font-semibold', v.cls)}>
          {k} {v.label}
        </span>
      ))}
    </div>
  );
}

/** 끊어 읽기 표시 */
export function ChunkText({ chunks, className }: { chunks: string; className?: string }) {
  const parts = chunks.split(' / ');
  return (
    <span className={cx('en', className)}>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {p}
          {i < parts.length - 1 && <span className="mx-1 font-bold text-brand-400">/</span>}
        </Fragment>
      ))}
    </span>
  );
}

/** 문장 속 특정 부분 강조 */
export function Highlight({ text, marks, className }: { text: string; marks: string[]; className?: string }) {
  const ranges: [number, number][] = [];
  for (const m of marks) {
    const i = text.indexOf(m);
    if (i >= 0 && m) ranges.push([i, i + m.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const out: React.ReactNode[] = [];
  let pos = 0;
  ranges.forEach(([s, e], i) => {
    if (s < pos) return;
    if (s > pos) out.push(text.slice(pos, s));
    out.push(
      <mark key={i} className="rounded bg-brand-100 px-0.5 font-semibold text-brand-700 dark:bg-brand/30 dark:text-brand-100">
        {text.slice(s, e)}
      </mark>,
    );
    pos = e;
  });
  out.push(text.slice(pos));
  return <span className={cx('en', className)}>{out}</span>;
}

/** <u>..</u> 밑줄 마커와 ____ 빈칸을 표시 */
export function StemText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(<u>.*?<\/u>)/g);
  return (
    <span className={cx('en whitespace-pre-line', className)}>
      {parts.map((p, i) =>
        p.startsWith('<u>') ? (
          <u key={i} className="decoration-brand decoration-2 underline-offset-4">
            {p.slice(3, -4)}
          </u>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </span>
  );
}
