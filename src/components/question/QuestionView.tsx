import { Check, Lightbulb, Strikethrough, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { BlankQuestion, ErrorQuestion, GradeResult, InsertQuestion, MatchQuestion, Question, UserAnswer } from '../../types';
import { circled } from '../../utils/grading';
import { categoryLabel } from '../../utils/stats';
import { SpeakButton } from '../Speak';
import { StemText } from '../TextView';
import { Tag, cx } from '../ui';
import OrderInput from './OrderInput';

const DIFF = { easy: '쉬움', medium: '보통', hard: '어려움' } as const;
const COMBO_SEP = '  …  '; // questionGenerator의 comboChoice 구분자와 같아야 함

/**
 * 문제 1개 렌더링. 채점 전에는 답안을 입력받고, 채점 후(result 존재)에는 정오를 표시한다.
 */
export default function QuestionView({
  q,
  answer,
  onChange,
  result,
  number,
}: {
  q: Question;
  answer: UserAnswer | undefined;
  onChange: (a: UserAnswer) => void;
  result?: GradeResult;
  number?: number;
}) {
  const locked = !!result && !result.pending;
  const [showHint, setShowHint] = useState(false);
  const [struck, setStruck] = useState<Set<number>>(() => new Set());
  // (A) … (B) 조합형 선택지는 표처럼 열을 맞춰 보여준다
  const comboCols = q.format === 'choice' && q.options.every((o) => o.includes(COMBO_SEP)) ? q.options[0].split(COMBO_SEP).length : 0;
  const underlined = (t?: string) => t?.match(/<u>(.*?)<\/u>/)?.[1];
  const speakText =
    q.format === 'insert'
      ? q.given
      : q.format === 'choice' && q.category !== 'vocab' && q.category !== 'order' && !/\([A-H]\)/.test(q.stem ?? '') && q.stem && /^[A-Z"'<]/.test(q.stem)
        ? (q.category === 'translation' && underlined(q.stem)) || q.stem.replace(/<\/?u>/g, '')
        : undefined;
  const selfSpeak = q.format === 'self' && /^[A-Z"'<]/.test(q.stem) ? underlined(q.stem) ?? q.stem : undefined;

  // PC 키보드: 숫자 1~5로 선택지 고르기
  const optionCount = q.format === 'choice' ? q.options.length : q.format === 'insert' ? q.sentences.length + 1 : q.format === 'error' && !q.requireCorrection ? q.marks.length : 0;
  useEffect(() => {
    if (locked || !optionCount) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') || e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > optionCount) return;
      e.preventDefault();
      const i = n - 1;
      if (q.format === 'choice') onChange({ format: 'choice', index: i });
      else if (q.format === 'insert') onChange({ format: 'insert', index: i });
      else if (q.format === 'error') onChange({ format: 'error', index: i, correction: '' });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [locked, optionCount, q, onChange]);

  const toggleStrike = (i: number) =>
    setStruck((prev) => {
      const n = new Set(prev);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  return (
    <div className="animate-pop">
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {number !== undefined && <span className="text-sm font-bold text-brand">Q{number}</span>}
        <Tag>{categoryLabel(q.category)}</Tag>
        <Tag tone="gray">{DIFF[q.difficulty]}</Tag>
        {q.source.page && <Tag tone="gray">p.{q.source.pages && q.source.pages.length > 1 ? `${Math.min(...q.source.pages)}~${Math.max(...q.source.pages)}` : q.source.page}</Tag>}
      </div>
      <p className="text-[17px] font-bold leading-snug">{q.prompt}</p>

      {q.hint && !locked && (
        <div className="mt-2">
          {showHint ? (
            <p className="flex gap-1.5 rounded-xl bg-amber-50 p-2.5 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              <Lightbulb size={16} className="mt-0.5 shrink-0" />
              <span className="whitespace-pre-line">{q.hint}</span>
            </p>
          ) : (
            <button className="flex items-center gap-1 text-sm font-medium text-amber-600 dark:text-amber-400" onClick={() => setShowHint(true)}>
              <Lightbulb size={15} /> 힌트 보기
            </button>
          )}
        </div>
      )}

      <div className="mt-4">
        {q.format === 'choice' && (
          <>
            {q.stem && (
              <div className="mb-4 rounded-2xl bg-brand-50 p-4 dark:bg-white/5">
                {q.stemLabel && <div className="label mb-1 normal-case">{q.stemLabel}</div>}
                <div className="flex items-start gap-1">
                  <StemText text={q.stem} className="flex-1 text-[16px] leading-relaxed" />
                  {speakText && <SpeakButton text={speakText} />}
                </div>
              </div>
            )}
            <div className="space-y-2">
              {comboCols > 1 && (
                <div className="flex gap-1.5" aria-hidden>
                  <div className="flex flex-1 gap-3 border-2 border-transparent px-3.5 text-xs font-bold text-gray-400">
                    <span className="invisible shrink-0">①</span>
                    <div className="grid flex-1 gap-x-3" style={{ gridTemplateColumns: `repeat(${comboCols}, minmax(0, 1fr))` }}>
                      {Array.from({ length: comboCols }, (_, k) => (
                        <span key={k}>({String.fromCharCode(65 + k)})</span>
                      ))}
                    </div>
                  </div>
                  {!locked && <span className="w-9 shrink-0" />}
                </div>
              )}
              {q.options.map((o, i) => {
                const sel = answer?.format === 'choice' && answer.index === i;
                const isAns = locked && i === q.answer;
                const isWrongSel = locked && sel && i !== q.answer;
                const off = !locked && !sel && struck.has(i);
                return (
                  <div key={i} className="flex items-stretch gap-1.5">
                    <button
                      disabled={locked}
                      onClick={() => {
                        if (struck.has(i)) toggleStrike(i);
                        onChange({ format: 'choice', index: i });
                      }}
                      className={cx(
                        'flex min-w-0 flex-1 items-start gap-3 rounded-2xl border-2 p-3.5 text-left text-[15px] leading-relaxed transition active:scale-[0.99]',
                        isAns ? 'border-ok bg-ok/10' : isWrongSel ? 'animate-shake border-bad bg-bad/10' : sel ? 'border-brand bg-brand-50 dark:bg-brand/15' : 'border-transparent bg-white shadow-sm dark:bg-night-card',
                        off && 'opacity-40',
                      )}
                    >
                      <span className={cx('shrink-0 font-bold', sel || isAns ? 'text-brand' : 'text-gray-400', isAns && 'text-ok', isWrongSel && 'text-bad')}>{circled(i)}</span>
                      {comboCols > 1 ? (
                        <span className={cx('en grid min-w-0 flex-1 gap-x-3', off && 'line-through')} style={{ gridTemplateColumns: `repeat(${comboCols}, minmax(0, 1fr))` }}>
                          {o.split(COMBO_SEP).map((part, k) => (
                            <span key={k}>{part}</span>
                          ))}
                        </span>
                      ) : (
                        <span className={cx('min-w-0 flex-1', /[a-z]/i.test(o) && 'en', off && 'line-through')}>{o}</span>
                      )}
                      {isAns && <Check size={20} className="shrink-0 text-ok" />}
                      {isWrongSel && <X size={20} className="shrink-0 text-bad" />}
                    </button>
                    {!locked && (
                      <button
                        aria-label={`${i + 1}번 선택지 ${struck.has(i) ? '되살리기' : '지우기'}`}
                        title="소거법: 아닌 선택지 지우기"
                        onClick={() => toggleStrike(i)}
                        className={cx('flex w-9 shrink-0 items-center justify-center rounded-xl text-gray-300 hover:bg-black/5 dark:text-gray-600 dark:hover:bg-white/5', struck.has(i) && 'text-brand dark:text-brand-400')}
                      >
                        <Strikethrough size={16} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {q.format === 'blanks' && <BlanksInput q={q} answer={answer} onChange={onChange} locked={locked} result={result} />}

        {q.format === 'order' && (
          <>
            {q.context && (
              <div className="mb-3 rounded-2xl bg-brand-50 p-4 dark:bg-white/5">
                <div className="label mb-1">주어진 문장</div>
                <p className="en text-[15px] leading-relaxed">{q.context}</p>
              </div>
            )}
            {q.ko && <p className="mb-3 rounded-xl bg-gray-50 p-3 text-sm text-gray-600 dark:bg-white/5 dark:text-gray-300">해석: {q.ko}</p>}
            <OrderInput
              q={q}
              sequence={answer?.format === 'order' ? answer.sequence : []}
              onChange={(sequence) => onChange({ format: 'order', sequence })}
              disabled={locked}
              parts={locked ? result?.parts : undefined}
            />
          </>
        )}

        {q.format === 'match' && <MatchInput q={q} answer={answer} onChange={onChange} locked={locked} />}

        {q.format === 'self' && (
          <>
            <div className="mb-3 rounded-2xl bg-brand-50 p-4 dark:bg-white/5">
              {q.stemLabel && <div className="label mb-1 normal-case">{q.stemLabel}</div>}
              <div className="flex items-start gap-1">
                <StemText text={q.stem} className={cx('flex-1 text-[16px] leading-relaxed', !/[a-z]{3}/i.test(q.stem) && 'font-sans')} />
                {selfSpeak && <SpeakButton text={selfSpeak} />}
              </div>
            </div>
            <textarea
              className="input min-h-[110px] py-3 leading-relaxed"
              placeholder="답안을 직접 써 보세요"
              disabled={locked}
              value={answer?.format === 'self' ? answer.text : ''}
              onChange={(e) => onChange({ format: 'self', text: e.target.value, selfGrade: answer?.format === 'self' ? answer.selfGrade : undefined })}
            />
          </>
        )}

        {q.format === 'error' && <ErrorInput q={q} answer={answer} onChange={onChange} locked={locked} />}

        {q.format === 'insert' && <InsertInput q={q} answer={answer} onChange={onChange} locked={locked} />}
      </div>
    </div>
  );
}

function BlanksInput({ q, answer, onChange, locked, result }: { q: BlankQuestion; answer: UserAnswer | undefined; onChange: (a: UserAnswer) => void; locked: boolean; result?: GradeResult }) {
  const values = answer?.format === 'blanks' ? answer.values : q.blanks.map(() => '');
  const set = (i: number, v: string) => {
    const next = q.blanks.map((_, j) => (j === i ? v : values[j] ?? ''));
    onChange({ format: 'blanks', values: next });
  };
  const state = (i: number) => (locked && result?.parts ? (result.parts[i] ? 'ok' : result.note === 'self' ? 'self' : 'bad') : undefined);
  const hasOptions = q.blanks.some((b) => b.options);
  return (
    <div>
      <div className="rounded-2xl bg-white p-4 text-[17px] leading-[2.4] shadow-sm dark:bg-night-card">
        <span className="en">
          {q.segments.map((s, k) => {
            if (typeof s === 'string') return <span key={k}>{s}</span>;
            const b = q.blanks[s.blank];
            const st = state(s.blank);
            const label = q.blanks.length > 1 ? `(${s.blank + 1})` : '';
            if (b.options)
              return (
                <span key={k} className={cx('mx-0.5 inline-block rounded-lg border-b-2 px-1.5 font-semibold', st === 'ok' ? 'border-ok text-ok' : st === 'bad' ? 'border-bad text-bad' : values[s.blank] ? 'border-brand text-brand' : 'border-gray-300 text-gray-400')}>
                  {label}
                  {values[s.blank] || '____'}
                </span>
              );
            return (
              <span key={k} className="mx-0.5 inline-flex items-baseline">
                {label && <span className="mr-0.5 text-xs font-bold text-brand">{label}</span>}
                <input
                  aria-label={`빈칸 ${s.blank + 1}`}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={locked}
                  value={values[s.blank] ?? ''}
                  onChange={(e) => set(s.blank, e.target.value)}
                  className={cx(
                    'en min-w-[5ch] rounded-none border-b-2 bg-transparent px-1 text-center font-semibold outline-none',
                    st === 'ok' ? 'border-ok text-ok' : st === 'bad' ? 'border-bad text-bad' : 'border-brand focus:border-brand-700',
                  )}
                  style={{ width: `${Math.max(6, Math.min(30, Math.max(b.answers[0].length, (values[s.blank] ?? '').length) + 2))}ch` }}
                />
                {b.base && <span className="ml-0.5 text-sm text-gray-400">({b.base})</span>}
              </span>
            );
          })}
        </span>
      </div>
      {!locked && q.blanks.some((b) => b.hint) && (
        <div className="mt-2 space-y-0.5">
          {q.blanks.map((b, i) => b.hint && <p key={i} className="text-xs text-gray-500 dark:text-gray-400">{q.blanks.length > 1 ? `(${i + 1}) ` : ''}{b.hint}</p>)}
        </div>
      )}
      {hasOptions && !locked && (
        <div className="mt-3 space-y-3">
          {q.blanks.map(
            (b, i) =>
              b.options && (
                <div key={i}>
                  {q.blanks.length > 1 && <div className="label mb-1">빈칸 ({i + 1})</div>}
                  <div className="flex flex-wrap gap-2">
                    {b.options.map((o) => (
                      <button key={o} onClick={() => set(i, o)} className={cx('chip en min-h-[44px] max-w-full whitespace-normal py-1.5 text-left text-[15px]', values[i] === o && 'chip-on')}>
                        {o}
                      </button>
                    ))}
                  </div>
                </div>
              ),
          )}
        </div>
      )}
      {locked && result?.parts?.some((p) => !p) && (
        <div className="mt-3 space-y-1 text-sm">
          {q.blanks.map((b, i) =>
            result.parts![i] ? null : (
              <p key={i}>
                {q.blanks.length > 1 && `(${i + 1}) `}정답: <b className="en text-ok">{b.answers.join(' / ')}</b>
              </p>
            ),
          )}
        </div>
      )}
    </div>
  );
}

function MatchInput({ q, answer, onChange, locked }: { q: MatchQuestion; answer: UserAnswer | undefined; onChange: (a: UserAnswer) => void; locked: boolean }) {
  const pairs = answer?.format === 'match' ? answer.pairs : {};
  const [sel, setSel] = useState<string | null>(null);
  const usedRight = new Set(Object.values(pairs));
  const rightNo = (rid: string) => q.right.findIndex((r) => r.id === rid);
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {q.left.map((l) => {
          const r = pairs[l.id];
          const ok = locked ? r === q.pairs[l.id] : undefined;
          return (
            <button
              key={l.id}
              disabled={locked}
              onClick={() => {
                if (r) {
                  const { [l.id]: _x, ...rest } = pairs;
                  onChange({ format: 'match', pairs: rest });
                }
                setSel(l.id);
              }}
              className={cx(
                'flex w-full items-center gap-2 rounded-xl border-2 p-3 text-left',
                sel === l.id ? 'border-brand bg-brand-50 dark:bg-brand/15' : 'border-transparent bg-white shadow-sm dark:bg-night-card',
                ok === true && 'border-ok',
                ok === false && 'border-bad',
              )}
            >
              <span className="en flex-1 font-bold">{l.text}</span>
              <span className={cx('rounded-lg px-2 py-0.5 text-sm font-bold', r ? 'bg-brand text-white' : 'bg-gray-100 text-gray-400 dark:bg-white/10')}>
                {r ? circled(rightNo(r)) : '선택'}
              </span>
              {locked && ok === false && <span className="text-sm font-bold text-ok">→ {circled(rightNo(q.pairs[l.id]))}</span>}
            </button>
          );
        })}
      </div>
      {!locked && <p className="text-xs text-gray-500">{sel ? `'${q.left.find((x) => x.id === sel)?.text}'에 연결할 풀이를 고르세요` : '먼저 위에서 단어를 선택하세요'}</p>}
      <div className="space-y-2">
        {q.right.map((r, i) => (
          <button
            key={r.id}
            disabled={locked || !sel}
            onClick={() => {
              if (!sel) return;
              const rest = Object.fromEntries(Object.entries(pairs).filter(([, v]) => v !== r.id));
              onChange({ format: 'match', pairs: { ...rest, [sel]: r.id } });
              const next = q.left.find((l) => l.id !== sel && !rest[l.id]);
              setSel(next?.id ?? null);
            }}
            className={cx('flex w-full gap-2 rounded-xl p-3 text-left text-sm leading-relaxed', usedRight.has(r.id) ? 'bg-brand-50 text-gray-500 dark:bg-brand/10' : 'bg-gray-50 dark:bg-white/5')}
          >
            <span className="font-bold text-brand">{circled(i)}</span>
            <span className="en flex-1">{r.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ErrorInput({ q, answer, onChange, locked }: { q: ErrorQuestion; answer: UserAnswer | undefined; onChange: (a: UserAnswer) => void; locked: boolean }) {
  const a = answer?.format === 'error' ? answer : { format: 'error' as const, index: -1, correction: '' };
  return (
    <div>
      <div className="rounded-2xl bg-white p-4 text-[16px] leading-[1.9] shadow-sm dark:bg-night-card">
        <span className="en">
          {q.segments.map((s, k) =>
            typeof s === 'string' ? (
              <span key={k}>{s}</span>
            ) : (
              <span
                key={k}
                role="button"
                tabIndex={locked ? -1 : 0}
                aria-disabled={locked}
                onClick={() => !locked && onChange({ ...a, index: s.mark })}
                className={cx(
                  'cursor-pointer rounded-[4px] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]',
                  locked && s.mark === q.wrongIndex ? 'bg-bad/10 text-bad' : a.index === s.mark ? 'bg-brand-100 text-brand-700 dark:bg-brand/25 dark:text-brand-100' : '',
                )}
              >
                <span className="mr-px font-bold text-brand dark:text-brand-400">{circled(s.mark)}</span>
                <u className={cx('decoration-[1.5px] underline-offset-[3px]', locked && s.mark === q.wrongIndex ? 'decoration-bad' : a.index === s.mark ? 'decoration-brand' : 'decoration-gray-500')}>{q.marks[s.mark]}</u>
              </span>
            ),
          )}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {q.marks.map((m, i) => (
          <button key={i} disabled={locked} onClick={() => onChange({ ...a, index: i })} className={cx('chip', a.index === i && 'chip-on', locked && i === q.wrongIndex && 'border-bad text-bad')}>
            {circled(i)} <span className="en">{m}</span>
          </button>
        ))}
      </div>
      {q.requireCorrection && (
        <div className="mt-3">
          <label className="label mb-1 block">바르게 고친 표현</label>
          <input
            className="input en"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            disabled={locked}
            placeholder={a.index >= 0 ? `${circled(a.index)} ${q.marks[a.index]} →` : '먼저 틀린 부분을 고르세요'}
            value={a.correction ?? ''}
            onChange={(e) => onChange({ ...a, correction: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}

function InsertInput({ q, answer, onChange, locked }: { q: InsertQuestion; answer: UserAnswer | undefined; onChange: (a: UserAnswer) => void; locked: boolean }) {
  const idx = answer?.format === 'insert' ? answer.index : -1;
  const Slot = ({ i }: { i: number }) => (
    <button
      disabled={locked}
      onClick={() => onChange({ format: 'insert', index: i })}
      className={cx(
        'my-1 flex w-full items-center justify-center rounded-lg border-2 border-dashed py-1 text-sm font-bold',
        locked && i === q.answer ? 'border-ok bg-ok/10 text-ok' : idx === i ? (locked ? 'border-bad bg-bad/10 text-bad' : 'border-brand bg-brand-100 text-brand dark:bg-brand/20') : 'border-gray-200 text-gray-400 dark:border-night-line',
      )}
    >
      {circled(i)}
    </button>
  );
  return (
    <div>
      <div className="mb-3 rounded-2xl bg-brand-50 p-4 dark:bg-white/5">
        <div className="label mb-1">주어진 문장</div>
        <div className="flex items-start gap-1">
          <p className="en flex-1 text-[15px] leading-relaxed">{q.given}</p>
          <SpeakButton text={q.given} />
        </div>
      </div>
      <div className="rounded-2xl bg-white p-3 shadow-sm dark:bg-night-card">
        {q.sentences.map((s, i) => (
          <div key={i}>
            <Slot i={i} />
            <p className="en px-1 text-[15px] leading-relaxed">{s}</p>
          </div>
        ))}
        <Slot i={q.sentences.length} />
      </div>
    </div>
  );
}
