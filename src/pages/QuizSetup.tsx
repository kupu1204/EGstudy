import { AlertCircle, Play, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Chip, Page, PageHeader, Section, Seg, Toggle } from '../components/ui';
import { getLesson, getSentence, getVocab, passages } from '../data';
import { generate, startSession } from '../services/learning';
import { useReview } from '../stores/review';
import { useSettings } from '../stores/settings';
import { useStats } from '../stores/stats';
import type { AnswerMode, Category, Difficulty, GenerateConfig, QuestionType } from '../types';
import { availableCount } from '../utils/questionGenerator';
import { categoryLabel, toProfile, weakVocab } from '../utils/stats';

const ALL_CATS: Category[] = ['vocab', 'blank', 'grammar', 'order', 'reading', 'translation'];
const PASSAGE_CATS: Category[] = ['blank', 'grammar', 'order', 'reading', 'translation'];

interface Draft {
  title: string;
  includeVocab: boolean;
  passageIds: string[];
  pages: number[];
  categories: Category[];
  types?: QuestionType[];
  vocabIds?: string[];
  sentenceFilter?: string[];
  grammarFilter?: string[];
  lockNote?: string;
}

function presetDraft(preset: string | null, sp: URLSearchParams, weakIds: string[]): Draft {
  const allP = passages.map((p) => p.id);
  const base: Draft = { title: '맞춤 문제', includeVocab: true, passageIds: allP, pages: [], categories: ALL_CATS };
  if (!preset) return base;
  const vocabOnly = (title: string, extra: Partial<Draft> = {}): Draft => ({ ...base, title, passageIds: [], categories: ['vocab'], ...extra });
  switch (preset) {
    case 'vocab-def':
      return vocabOnly('영영풀이 퀴즈', { types: ['vocab-def-choice', 'vocab-word-to-def', 'vocab-def-input', 'vocab-def-blank'] });
    case 'vocab-spelling':
      return vocabOnly('철자·뜻 퀴즈', { types: ['vocab-spelling', 'vocab-ko-to-word', 'vocab-word-to-ko'] });
    case 'vocab-test':
      return vocabOnly('영영풀이 테스트');
    case 'vocab-weak':
      return vocabOnly('취약 단어 복습', weakIds.length ? { vocabIds: weakIds, lockNote: `취약 단어 ${weakIds.length}개` } : {});
    case 'vocab-one': {
      const v = getVocab(sp.get('v') ?? '');
      return v ? vocabOnly(`${v.word} 문제`, { vocabIds: [v.id], lockNote: `단어: ${v.word}` }) : vocabOnly('영영풀이 테스트');
    }
    case 'sentence': {
      const s = getSentence(sp.get('s') ?? '');
      if (!s) return base;
      return { ...base, title: `문장 ${s.order} 문제`, includeVocab: false, passageIds: [s.passageId], categories: ['blank', 'grammar', 'order', 'translation'], sentenceFilter: [s.id], lockNote: `문장: ${s.en.slice(0, 40)}…` };
    }
    case 'grammar': {
      const l = getLesson(sp.get('g') ?? '');
      if (!l) return base;
      return { ...base, title: `문법: ${l.name}`, includeVocab: false, categories: ['blank', 'grammar'], grammarFilter: l.keys, lockNote: `문법: ${l.name}` };
    }
  }
  const m = preset.match(/^(p\d+)-(\w+)$/);
  if (m) {
    const p = passages.find((x) => x.id === m[1]);
    if (!p) return base;
    const d: Draft = { ...base, title: `${p.titleKo} 문제`, includeVocab: false, passageIds: [p.id], categories: PASSAGE_CATS };
    if (m[2] === 'page') {
      const pg = Number(sp.get('page'));
      return { ...d, title: `${p.titleKo} p.${pg}`, pages: pg ? [pg] : [] };
    }
    if ((PASSAGE_CATS as string[]).includes(m[2])) return { ...d, title: `${p.titleKo} · ${categoryLabel(m[2])}`, categories: [m[2] as Category] };
    return d;
  }
  return base;
}

export default function QuizSetup() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const settings = useSettings();
  const stats = useStats();
  const records = useReview((s) => s.records);
  const weakIds = useMemo(() => weakVocab(stats, 1, 10).map((w) => w.id), [stats]);
  const [d, setD] = useState<Draft>(() => presetDraft(sp.get('preset'), sp, weakIds));
  const [error, setError] = useState('');
  const set = (patch: Partial<Draft>) => {
    setD((x) => ({ ...x, ...patch }));
    setError('');
  };

  const cfg: GenerateConfig = {
    scope: { passageIds: d.passageIds, pages: d.pages.length ? d.pages : undefined, includeVocab: d.includeVocab, vocabIds: d.vocabIds },
    categories: d.categories.filter((c) => (c === 'vocab' ? d.includeVocab : d.passageIds.length > 0)),
    types: d.types,
    count: settings.count,
    difficulty: settings.difficulty,
    answerMode: settings.answerMode,
    hints: settings.hints,
    weakFocus: settings.weakFocus,
    sentenceFilter: d.sentenceFilter,
    grammarFilter: d.grammarFilter,
  };
  const available = useMemo(() => availableCount(cfg, toProfile(stats, records)), [JSON.stringify(cfg)]); // eslint-disable-line react-hooks/exhaustive-deps

  const togglePassage = (id: string) => {
    const on = d.passageIds.includes(id);
    const passageIds = on ? d.passageIds.filter((x) => x !== id) : [...d.passageIds, id];
    const pr = passages.find((p) => p.id === id)!;
    const pages = on ? d.pages.filter((pg) => pg < pr.pageRange[0] || pg > pr.pageRange[1]) : d.pages;
    set({ passageIds, pages });
  };
  const togglePage = (pg: number) => set({ pages: d.pages.includes(pg) ? d.pages.filter((x) => x !== pg) : [...d.pages, pg] });
  const toggleCat = (c: Category) => set({ categories: d.categories.includes(c) ? d.categories.filter((x) => x !== c) : [...d.categories, c], types: undefined });

  const start = () => {
    if (!cfg.scope.includeVocab && !cfg.scope.passageIds.length) return setError('출제 범위를 하나 이상 선택하세요.');
    if (!cfg.categories.length && !cfg.types?.length) return setError('문제 유형을 하나 이상 선택하세요.');
    const r = generate(cfg);
    if (!r.questions.length) return setError(r.message ?? '현재 설정으로 만들 수 있는 문제가 없어요.');
    startSession('practice', { mode: 'practice', title: d.title, config: cfg, questions: r.questions, message: r.message });
    nav('/quiz/play');
  };

  return (
    <>
      <PageHeader title="문제 풀기 설정" sub={d.title} back />
      <Page>
        {d.lockNote && (
          <div className="card flex items-center gap-2 bg-brand-50 py-3 dark:bg-brand/10">
            <span className="flex-1 text-sm font-semibold text-brand-700 dark:text-brand-100">{d.lockNote}</span>
            <button
              className="flex items-center gap-1 text-xs text-gray-500"
              onClick={() => set({ lockNote: undefined, vocabIds: undefined, sentenceFilter: undefined, grammarFilter: undefined, types: undefined })}
            >
              <X size={14} /> 해제
            </button>
          </div>
        )}
        {d.types && !d.lockNote && (
          <div className="card flex items-center gap-2 bg-brand-50 py-3 dark:bg-brand/10">
            <span className="flex-1 text-sm font-semibold text-brand-700 dark:text-brand-100">{d.title} 전용 유형으로 출제</span>
            <button className="flex items-center gap-1 text-xs text-gray-500" onClick={() => set({ types: undefined })}>
              <X size={14} /> 해제
            </button>
          </div>
        )}

        <Section title="출제 범위">
          <div className="card space-y-3">
            <div className="flex flex-wrap gap-2">
              <Chip on={d.includeVocab} onClick={() => set({ includeVocab: !d.includeVocab })}>
                영영풀이 18단어
              </Chip>
              {passages.map((p) => (
                <Chip key={p.id} on={d.passageIds.includes(p.id)} onClick={() => togglePassage(p.id)}>
                  {p.titleKo} (p.{p.pageRange[0]}~{p.pageRange[1]})
                </Chip>
              ))}
            </div>
            {d.passageIds.length > 0 && !d.sentenceFilter && (
              <div>
                <p className="label mb-1.5">페이지 선택 (선택하지 않으면 전체)</p>
                {passages
                  .filter((p) => d.passageIds.includes(p.id))
                  .map((p) => (
                    <div key={p.id} className="mb-2 flex flex-wrap gap-1.5">
                      {p.pages.map((pg) => (
                        <Chip key={pg.page} on={d.pages.includes(pg.page)} onClick={() => togglePage(pg.page)} className="min-h-[32px] px-2.5 text-xs">
                          p.{pg.page}
                        </Chip>
                      ))}
                    </div>
                  ))}
                <p className="text-xs text-gray-400">두 본문은 서로 독립된 글이에요. 순서·삽입 문제는 같은 본문 안에서만 출제됩니다.</p>
              </div>
            )}
          </div>
        </Section>

        <Section title="문제 유형">
          <div className="flex flex-wrap gap-2">
            {ALL_CATS.map((c) => {
              const disabled = c === 'vocab' ? !d.includeVocab : !d.passageIds.length;
              return (
                <Chip key={c} on={d.categories.includes(c) && !disabled} onClick={() => !disabled && toggleCat(c)} className={disabled ? 'opacity-40' : ''}>
                  {categoryLabel(c)}
                </Chip>
              );
            })}
          </div>
        </Section>

        <Section title="난이도 · 답안 방식">
          <div className="card space-y-3">
            <Seg<Difficulty>
              value={settings.difficulty}
              onChange={(v) => settings.set({ difficulty: v })}
              options={[
                { value: 'easy', label: '쉬움' },
                { value: 'medium', label: '보통' },
                { value: 'hard', label: '어려움' },
              ]}
            />
            <Seg<AnswerMode>
              value={settings.answerMode}
              onChange={(v) => settings.set({ answerMode: v })}
              options={[
                { value: 'mixed', label: '혼합' },
                { value: 'choice', label: '객관식만' },
                { value: 'written', label: '서술·입력' },
              ]}
            />
            <div>
              <p className="label mb-1.5">문제 수</p>
              <Seg<number>
                value={settings.count}
                onChange={(v) => settings.set({ count: v })}
                options={[5, 10, 15, 20, 30].map((n) => ({ value: n, label: `${n}` }))}
              />
            </div>
            <Toggle label="힌트 표시" checked={settings.hints} onChange={(v) => settings.set({ hints: v })} />
            <Toggle label="취약 부분 집중" desc="자주 틀린 문법·단어와 오답을 더 자주 출제" checked={settings.weakFocus} onChange={(v) => settings.set({ weakFocus: v })} />
          </div>
        </Section>

        <div className="mt-5 space-y-2">
          {available < settings.count && (
            <p className="flex items-start gap-1.5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              {available === 0 ? '현재 범위·유형으로는 만들 수 있는 문제가 없어요. 범위나 유형을 넓혀 보세요.' : `현재 범위에서 서로 다른 문제를 ${available}개까지 출제할 수 있어요.`}
            </p>
          )}
          {error && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{error}</p>}
          <button className="btn-primary w-full text-base" disabled={available === 0} onClick={start}>
            <Play size={18} /> {Math.min(available, settings.count)}문제 시작
          </button>
          <p className="text-center text-xs text-gray-400">매번 문제·빈칸 위치·선택지 순서가 새로 만들어져요</p>
        </div>
      </Page>
    </>
  );
}
