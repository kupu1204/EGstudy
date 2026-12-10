import { NotebookPen, Play, RotateCcw, Shapes, Trash2, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, Chip, Confirm, Empty, Page, PageHeader, Tag } from '../components/ui';
import { grammarName, passages } from '../data';
import { generate, startSession } from '../services/learning';
import { useReview } from '../stores/review';
import { useSettings } from '../stores/settings';
import type { Question, WrongRecord } from '../types';
import { shuffle } from '../utils/random';
import { filterRecords, masteryRate, sortByPriority, type ReviewFilter } from '../utils/review';
import { variantConfig, type VariantKind } from '../utils/questionGenerator';
import { categoryLabel, pct } from '../utils/stats';

/** 원래 문제를 다시 낼 때 객관식 선택지 순서를 섞는다 (정답 위치 암기 방지) */
function reshuffle(q: Question): Question {
  if (q.format !== 'choice') return q;
  const order = shuffle(q.options.map((_, i) => i));
  return {
    ...q,
    options: order.map((i) => q.options[i]),
    answer: order.indexOf(q.answer),
    optionNotes: q.optionNotes ? order.map((i) => q.optionNotes![i]) : undefined,
  };
}

export default function Review() {
  const records = useReview((s) => s.records);
  const remove = useReview((s) => s.remove);
  const settings = useSettings();
  const nav = useNavigate();
  const [filter, setFilter] = useState<ReviewFilter>({ kind: 'all' });
  const [del, setDel] = useState<WrongRecord | null>(null);
  const [msg, setMsg] = useState('');
  const all = Object.values(records);
  const list = useMemo(() => sortByPriority(filterRecords(all, filter)), [records, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const pendingCount = all.filter((r) => !r.mastered).length;
  const grammarKeys = useMemo(() => Array.from(new Set(all.filter((r) => !r.mastered).flatMap((r) => r.grammarKeys))), [records]); // eslint-disable-line react-hooks/exhaustive-deps
  const pagesOf = (pid: string) => Array.from(new Set(all.filter((r) => !r.mastered && r.passageId === pid && r.page).map((r) => r.page!))).sort((a, b) => a - b);

  const retry = (recs: WrongRecord[], title: string) => {
    if (!recs.length) return;
    startSession('practice', { mode: 'review', title, config: null, questions: shuffle(recs).slice(0, 30).map((r) => reshuffle(r.question)) });
    nav('/quiz/play');
  };
  const variant = (r: WrongRecord, kind: VariantKind) => {
    const cfg = variantConfig(r.question, kind, { difficulty: settings.difficulty, hints: settings.hints, answerMode: settings.answerMode }, 5);
    if (!cfg) return setMsg('이 문제는 변형 문제를 만들 수 없어요. 원래 문제로 복습하세요.');
    const g = generate(cfg);
    if (!g.questions.length) return setMsg(kind === 'other-blank' ? '이 문장에서 더 만들 수 있는 다른 빈칸이 없어요.' : '같은 문법으로 만들 수 있는 새 문제가 없어요.');
    startSession('practice', { mode: 'practice', title: kind === 'other-blank' ? '같은 문장 · 다른 빈칸' : `같은 문법 · ${r.grammarKeys.map(grammarName).join(', ')}`, config: cfg, questions: g.questions, message: g.message });
    nav('/quiz/play');
  };

  return (
    <>
      <PageHeader title="오답 노트" sub={`복습 중 ${pendingCount}개 · 완료 ${all.length - pendingCount}개`} />
      <Page>
        {all.length > 0 && (
          <div className="card">
            <div className="mb-1 flex justify-between text-sm">
              <span className="font-semibold">복습 완료율</span>
              <span className="tabular-nums text-gray-500">{pct(masteryRate(all))}%</span>
            </div>
            <Bar value={masteryRate(all)} color="bg-ok" />
            <p className="mt-1 text-xs text-gray-400">같은 문제를 연속 {settings.reviewThreshold}번 맞히면 복습 완료로 바뀌어요</p>
            {pendingCount > 0 && (
              <button className="btn-primary mt-3 w-full" onClick={() => retry(list.filter((r) => !r.mastered).length ? list.filter((r) => !r.mastered) : all.filter((r) => !r.mastered), '오답 복습')}>
                <Play size={18} /> {filter.kind === 'all' ? '오답 전체' : '현재 목록'} 다시 풀기
              </button>
            )}
          </div>
        )}

        <div className="chip-row mt-4">
          <Chip on={filter.kind === 'all'} onClick={() => setFilter({ kind: 'all' })}>전체</Chip>
          <Chip on={filter.kind === 'vocab'} onClick={() => setFilter({ kind: 'vocab' })}>영영풀이</Chip>
          {passages.map((p) => (
            <Chip key={p.id} on={(filter.kind === 'passage' || filter.kind === 'page') && filter.passageId === p.id} onClick={() => setFilter({ kind: 'passage', passageId: p.id })}>
              {p.titleKo}
            </Chip>
          ))}
          <Chip on={filter.kind === 'mastered'} onClick={() => setFilter({ kind: 'mastered' })}>복습 완료</Chip>
        </div>
        {(filter.kind === 'passage' || filter.kind === 'page') && pagesOf(filter.passageId).length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {pagesOf(filter.passageId).map((pg) => (
              <Chip
                key={pg}
                className="min-h-[30px] px-2.5 text-xs"
                on={filter.kind === 'page' && filter.page === pg}
                onClick={() => setFilter(filter.kind === 'page' && filter.page === pg ? { kind: 'passage', passageId: filter.passageId } : { kind: 'page', passageId: filter.passageId, page: pg })}
              >
                p.{pg}
              </Chip>
            ))}
          </div>
        )}
        {grammarKeys.length > 0 && (
          <div className="chip-row mt-2 gap-1.5">
            {grammarKeys.map((k) => (
              <Chip key={k} className="min-h-[30px] shrink-0 px-2.5 text-xs" on={filter.kind === 'grammar' && filter.key === k} onClick={() => setFilter(filter.kind === 'grammar' && filter.key === k ? { kind: 'all' } : { kind: 'grammar', key: k })}>
                {grammarName(k)}
              </Chip>
            ))}
          </div>
        )}

        {msg && (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300" onClick={() => setMsg('')}>
            {msg}
          </p>
        )}

        <div className="mt-3 space-y-2">
          {!list.length && (
            <Empty
              icon={<NotebookPen size={26} />}
              title={all.length ? '이 조건의 오답이 없어요' : '아직 틀린 문제가 없어요'}
              desc={all.length ? undefined : '문제를 풀다 틀리면 여기에 자동으로 모여요.'}
            />
          )}
          {list.map((r) => (
            <div key={r.key} className="card">
              <div className="flex flex-wrap items-center gap-1.5">
                <Tag>{categoryLabel(r.category)}</Tag>
                {r.page && <Tag tone="gray">p.{r.page}</Tag>}
                <Tag tone="bad">오답 {r.wrongCount}회</Tag>
                {r.mastered ? <Tag tone="ok">복습 완료</Tag> : <Tag tone="gray">연속 정답 {r.streak}/{settings.reviewThreshold}</Tag>}
                <span className="ml-auto text-[11px] text-gray-400">{new Date(r.lastAt).toLocaleDateString('ko-KR')}</span>
              </div>
              <p className="mt-2 text-sm font-semibold">{r.question.prompt}</p>
              <p className="en mt-1 line-clamp-2 text-sm text-gray-500">{previewOf(r.question)}</p>
              <p className="mt-1.5 text-sm">
                <span className="text-gray-400">정답 </span>
                <span className="whitespace-pre-line font-semibold text-green-700 dark:text-green-400">{r.correctAnswer}</span>
              </p>
              {r.grammarKeys.length > 0 && <p className="mt-1 text-xs text-brand">{r.grammarKeys.map(grammarName).join(' · ')}</p>}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button className="btn-soft min-h-[36px] px-3 text-sm" onClick={() => retry([r], '오답 다시 풀기')}>
                  <RotateCcw size={15} /> 다시 풀기
                </button>
                {r.question.source.sentenceId && r.question.source.candidateId && (
                  <button className="btn-ghost min-h-[36px] px-3 text-sm" onClick={() => variant(r, 'other-blank')}>
                    <Shapes size={15} /> 다른 빈칸
                  </button>
                )}
                {(r.grammarKeys.length > 0 || r.category === 'vocab') && (
                  <button className="btn-ghost min-h-[36px] px-3 text-sm" onClick={() => variant(r, 'same-grammar')}>
                    <Wand2 size={15} /> {r.category === 'vocab' ? '다른 단어 문제' : '같은 문법 새 문제'}
                  </button>
                )}
                <button aria-label="삭제" className="btn-ghost ml-auto min-h-[36px] px-2 text-gray-400" onClick={() => setDel(r)}>
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Page>
      <Confirm
        open={!!del}
        onClose={() => setDel(null)}
        title="오답 기록 삭제"
        message="이 문제를 오답 노트에서 삭제할까요? 통계 기록은 유지됩니다."
        confirmLabel="삭제"
        danger
        onConfirm={() => del && remove(del.key)}
      />
    </>
  );
}

function previewOf(q: Question): string {
  switch (q.format) {
    case 'choice':
      if (q.category === 'translation') return q.stem?.match(/<u>(.*?)<\/u>/)?.[1] ?? q.stem ?? '';
      return (q.stem ?? '').replace(/<\/?u>/g, '');
    case 'blanks':
      return q.segments.map((s) => (typeof s === 'string' ? s : '____')).join('');
    case 'error':
      return q.segments.map((s) => (typeof s === 'string' ? s : q.marks[s.mark])).join('');
    case 'insert':
      return q.given;
    case 'self':
      return q.stem.match(/<u>(.*?)<\/u>/)?.[1] ?? q.stem;
    case 'order':
      return q.context ?? q.items.map((i) => i.text).join(' / ');
    case 'match':
      return q.left.map((l) => l.text).join(', ');
  }
}
