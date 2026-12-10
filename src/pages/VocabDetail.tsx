import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SpeakButton } from '../components/Speak';
import { Highlight } from '../components/TextView';
import { Empty, Page, PageHeader, Section } from '../components/ui';
import { getPassage, getVocab, vocabulary } from '../data';
import { useProgress } from '../stores/progress';

export default function VocabDetail() {
  const { id } = useParams();
  const v = getVocab(id);
  const nav = useNavigate();
  const mark = useProgress((s) => s.mark);
  const setLast = useProgress((s) => s.setLast);
  const [hideDef, setHideDef] = useState(false);
  useEffect(() => {
    if (!v) return;
    mark('vocab', v.id);
    setLast(`/vocab/${v.id}`, `영영풀이 · ${v.word}`);
    setHideDef(false);
  }, [v, mark, setLast]);
  if (!v) return <Empty title="단어를 찾을 수 없어요" action={<Link to="/vocab" className="btn-primary">목록으로</Link>} />;
  const i = vocabulary.indexOf(v);
  const prev = vocabulary[i - 1];
  const next = vocabulary[i + 1];
  const rel = v.related ? getPassage(v.related.passageId) : undefined;
  return (
    <>
      <PageHeader title={v.word} sub={`${i + 1} / ${vocabulary.length}`} back="/vocab" />
      <Page>
        <div className="card">
          <div className="flex items-center gap-2">
            <h2 className="en text-3xl font-extrabold text-brand dark:text-brand-400">{v.word}</h2>
            <SpeakButton text={v.word} />
          </div>
          <p className="mt-1 text-sm text-gray-500">
            {v.pos} · <b className="text-ink dark:text-gray-100">{v.meaningKo}</b>
          </p>

          <div className="mt-4 rounded-2xl bg-brand-50 p-4 dark:bg-white/5">
            <div className="mb-1 flex items-center justify-between">
              <span className="label">영영풀이 (시험 자료 원문)</span>
              <div className="flex">
                <SpeakButton text={v.definition} size={16} />
                <button aria-label="영영풀이 가리기" className="flex h-9 w-9 items-center justify-center rounded-full text-gray-400" onClick={() => setHideDef(!hideDef)}>
                  {hideDef ? <Eye size={17} /> : <EyeOff size={17} />}
                </button>
              </div>
            </div>
            {hideDef ? (
              <button className="w-full rounded-xl border-2 border-dashed border-brand-400/50 py-6 text-sm text-brand" onClick={() => setHideDef(false)}>
                떠올려 본 뒤 탭해서 확인
              </button>
            ) : (
              <p className="text-[17px] leading-relaxed">
                <Highlight text={v.definition} marks={v.keyExpressions.map((k) => k.en)} />
              </p>
            )}
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{v.definitionKo}</p>
          </div>
        </div>

        <Section title="핵심 표현">
          <div className="card space-y-2">
            {v.keyExpressions.map((k) => (
              <div key={k.en} className="flex gap-3 text-[15px]">
                <span className="en font-semibold text-brand-700 dark:text-brand-400">{k.en}</span>
                <span className="text-gray-600 dark:text-gray-300">{k.ko}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="암기 팁">
          <div className="card text-[15px] leading-relaxed">💡 {v.memoryTip}</div>
        </Section>

        <Section title="예문">
          <div className="card">
            <div className="flex items-start gap-1">
              <p className="en flex-1 text-[15px] leading-relaxed">
                <Highlight text={v.example.en} marks={[v.word]} />
              </p>
              <SpeakButton text={v.example.en} size={16} />
            </div>
            <p className="mt-1 text-sm text-gray-500">{v.example.ko}</p>
          </div>
        </Section>

        {(v.related || v.confusables?.length) && (
          <Section title="연결 학습">
            <div className="card space-y-2 text-sm">
              {v.related && rel && (
                <Link to={`/passage/${rel.id}/read?page=${v.related.page}`} className="block text-brand">
                  📖 {rel.titleKo} p.{v.related.page}: {v.related.note}
                </Link>
              )}
              {v.confusables?.length ? <p className="text-gray-600 dark:text-gray-300">헷갈리는 단어: <span className="en">{v.confusables.join(', ')}</span></p> : null}
            </div>
          </Section>
        )}

        <div className="mt-6 flex gap-2">
          <button className="btn-ghost flex-1" disabled={!prev} onClick={() => prev && nav(`/vocab/${prev.id}`, { replace: true })}>
            <ChevronLeft size={18} /> {prev?.word ?? '처음'}
          </button>
          <button className="btn-soft flex-1" disabled={!next} onClick={() => next && nav(`/vocab/${next.id}`, { replace: true })}>
            {next?.word ?? '마지막'} <ChevronRight size={18} />
          </button>
        </div>
        <Link to={`/quiz/setup?preset=vocab-one&v=${v.id}`} className="btn-primary mt-3 w-full">
          이 단어 문제 풀기
        </Link>
      </Page>
    </>
  );
}
