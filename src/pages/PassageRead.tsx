import { CheckCircle2, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SpeakButton } from '../components/Speak';
import { ChunkText, SyntaxLegend, SyntaxText } from '../components/TextView';
import { Chip, Empty, Modal, Page, PageHeader, Toggle, cx } from '../components/ui';
import { getPassage } from '../data';
import { useProgress } from '../stores/progress';
import { useSettings } from '../stores/settings';
import type { Sentence } from '../types';

type EnMode = 'plain' | 'chunks' | 'syntax' | 'hidden';

export default function PassageRead() {
  const { id } = useParams();
  const p = getPassage(id);
  const [sp, setSp] = useSearchParams();
  const pageParam = Number(sp.get('page')) || 0;
  const focus = sp.get('s');
  const settings = useSettings();
  const progress = useProgress();
  const [enMode, setEnMode] = useState<EnMode>(settings.showSyntax ? 'syntax' : 'plain');
  const [showKo, setShowKo] = useState(settings.showKo);
  const [open, setOpen] = useState<string | null>(focus);
  const [panel, setPanel] = useState(false);
  const { mark, setLast } = progress;

  useEffect(() => {
    if (!p) return;
    setLast(`/passage/${p.id}/read${pageParam ? `?page=${pageParam}` : ''}`, `${p.titleKo} 읽기${pageParam ? ` p.${pageParam}` : ''}`);
  }, [p, pageParam, setLast]);
  useEffect(() => {
    if (!focus) return;
    setOpen(focus);
    const t = setTimeout(() => document.getElementById(focus)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
    return () => clearTimeout(t);
  }, [focus]);
  useEffect(() => {
    if (open) mark('sentences', open);
  }, [open, mark]);

  if (!p) return <Empty title="본문을 찾을 수 없어요" />;
  const list = p.sentences.filter((s) => !pageParam || s.page === pageParam);
  const pages = p.pages.map((x) => x.page);
  const pageDone = pageParam ? progress.pages.includes(`${p.id}:${pageParam}`) : false;
  const readCount = list.filter((s) => progress.sentences.includes(s.id)).length;

  return (
    <>
      <PageHeader
        title={pageParam ? `p.${pageParam} 읽기` : '본문 전체 읽기'}
        sub={`${p.titleKo} · 확인 ${readCount}/${list.length}문장`}
        back={`/passage/${p.id}`}
        right={
          <button aria-label="보기 설정" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5" onClick={() => setPanel(true)}>
            <SlidersHorizontal size={20} />
          </button>
        }
      />
      <Page>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Chip on={!pageParam} onClick={() => setSp({}, { replace: true })}>
            전체
          </Chip>
          {pages.map((pg) => (
            <Chip key={pg} on={pageParam === pg} onClick={() => setSp({ page: String(pg) }, { replace: true })}>
              p.{pg}
              {progress.pages.includes(`${p.id}:${pg}`) && <CheckCircle2 size={13} className="text-ok" />}
            </Chip>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['plain', 'chunks', 'syntax', 'hidden'] as EnMode[]).map((m) => (
            <Chip key={m} on={enMode === m} onClick={() => setEnMode(m)} className="min-h-[32px] text-xs">
              {{ plain: '원문', chunks: '끊어 읽기', syntax: '문장 성분', hidden: '영어 가리기' }[m]}
            </Chip>
          ))}
          <Chip on={showKo} onClick={() => setShowKo(!showKo)} className="min-h-[32px] text-xs">
            해석 {showKo ? 'ON' : 'OFF'}
          </Chip>
        </div>
        {enMode === 'syntax' && (
          <div className="mt-2">
            <SyntaxLegend />
          </div>
        )}

        <div className="mt-4 space-y-2">
          {list.map((s, i) => {
            const newPage = !pageParam && (i === 0 || list[i - 1].page !== s.page);
            const newPara = i > 0 && list[i - 1].paragraphId !== s.paragraphId;
            return (
              <div key={s.id}>
                {newPage && <p className="mb-2 mt-5 text-xs font-bold text-brand">— p.{s.page} —</p>}
                {newPara && !newPage && <div className="h-2" />}
                <SentenceCard
                  s={s}
                  enMode={enMode}
                  showKo={showKo}
                  open={open === s.id}
                  read={progress.sentences.includes(s.id)}
                  focus={focus === s.id}
                  onToggle={() => setOpen(open === s.id ? null : s.id)}
                />
              </div>
            );
          })}
        </div>

        {pageParam > 0 && (
          <div className="mt-6 space-y-2">
            <button
              className={cx('w-full', pageDone ? 'btn-soft' : 'btn-primary')}
              onClick={() => {
                mark('sentences', list.map((s) => s.id));
                mark('pages', `${p.id}:${pageParam}`);
              }}
            >
              <CheckCircle2 size={18} /> {pageDone ? '학습 완료한 페이지' : '이 페이지 학습 완료'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <Link to={`/quiz/setup?preset=${p.id}-page&page=${pageParam}`} className="btn-ghost">
                이 페이지 문제
              </Link>
              {pages.includes(pageParam + 1) ? (
                <button className="btn-ghost" onClick={() => setSp({ page: String(pageParam + 1) })}>
                  다음 p.{pageParam + 1}
                </button>
              ) : (
                <Link to={`/passage/${p.id}?tab=flow`} className="btn-ghost">
                  전체 흐름 보기
                </Link>
              )}
            </div>
          </div>
        )}
      </Page>

      <Modal open={panel} onClose={() => setPanel(false)} title="읽기 설정">
        <Toggle label="해석 기본 표시" checked={settings.showKo} onChange={(v) => { settings.set({ showKo: v }); setShowKo(v); }} />
        <Toggle label="문장 성분 기본 표시" checked={settings.showSyntax} onChange={(v) => { settings.set({ showSyntax: v }); setEnMode(v ? 'syntax' : 'plain'); }} />
        <div className="mt-3">
          <p className="mb-1 text-sm font-medium">음성 속도 {settings.speechRate.toFixed(1)}x</p>
          <input type="range" min={0.5} max={1.3} step={0.1} value={settings.speechRate} onChange={(e) => settings.set({ speechRate: Number(e.target.value) })} className="w-full accent-brand" />
        </div>
        <button className="btn-primary mt-4 w-full" onClick={() => setPanel(false)}>
          닫기
        </button>
      </Modal>
    </>
  );
}

function SentenceCard({
  s,
  enMode,
  showKo,
  open,
  read,
  focus,
  onToggle,
}: {
  s: Sentence;
  enMode: EnMode;
  showKo: boolean;
  open: boolean;
  read: boolean;
  focus: boolean;
  onToggle: () => void;
}) {
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    setReveal(false);
  }, [enMode]);
  return (
    <div id={s.id} className={cx('card p-3.5 transition', focus && 'ring-2 ring-brand', open && 'ring-1 ring-brand-400/50')}>
      <div className="flex items-start gap-2">
        <span className={cx('mt-1 w-5 shrink-0 text-right text-[11px] font-bold tabular-nums', read ? 'text-ok' : 'text-gray-300')}>{s.order}</span>
        <div className="min-w-0 flex-1">
          {enMode === 'hidden' && !reveal ? (
            <button className="w-full rounded-lg border border-dashed border-gray-300 py-2 text-sm text-gray-400 dark:border-night-line" onClick={() => setReveal(true)}>
              영어 문장 떠올린 뒤 탭
            </button>
          ) : (
            <p className="text-[16px] leading-relaxed">
              {enMode === 'chunks' ? <ChunkText chunks={s.chunks} /> : enMode === 'syntax' ? <SyntaxText markup={s.syntax} /> : <span className="en">{s.en}</span>}
            </p>
          )}
          {(showKo || enMode === 'hidden') && <p className="mt-1.5 text-sm leading-relaxed text-gray-500 dark:text-gray-400">{s.ko}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-center">
          <SpeakButton text={s.en} size={17} />
          <button aria-label="자세히" aria-expanded={open} onClick={onToggle} className="flex h-9 w-9 items-center justify-center rounded-full text-gray-400 hover:bg-black/5">
            <ChevronDown size={18} className={cx('transition', open && 'rotate-180')} />
          </button>
        </div>
      </div>
      {open && (
        <div className="ml-7 mt-3 animate-fadeup space-y-3 border-t border-gray-100 pt-3 text-sm dark:border-night-line">
          <div>
            <p className="label mb-1">끊어 읽기</p>
            <ChunkText chunks={s.chunks} className="leading-relaxed" />
          </div>
          <div>
            <p className="label mb-1">문장 성분</p>
            <SyntaxText markup={s.syntax} className="leading-[2]" />
          </div>
          {s.notes && s.notes.length > 0 && (
            <div>
              <p className="label mb-1">구조·문법</p>
              <ul className="list-inside list-disc space-y-0.5 text-gray-700 dark:text-gray-300">
                {s.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          )}
          {s.words && s.words.length > 0 && (
            <div>
              <p className="label mb-1">어휘</p>
              <div className="flex flex-wrap gap-1.5">
                {s.words.map((w) => (
                  <span key={w.en} className="rounded-lg bg-gray-100 px-2 py-1 text-xs dark:bg-white/10">
                    <b className="en">{w.en}</b> {w.ko}
                  </span>
                ))}
              </div>
            </div>
          )}
          <Link to={`/quiz/setup?preset=sentence&s=${s.id}`} className="btn-soft min-h-[38px] w-full text-sm">
            이 문장으로 문제 풀기
          </Link>
        </div>
      )}
    </div>
  );
}
