import { BookOpen, CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getSentence, grammarName, grammarTypes, lessonForKey, passageLabel } from '../../data';
import type { GradeResult, Question, SelfGrade, UserAnswer } from '../../types';
import { circled, correctAnswerText, userAnswerText } from '../../utils/grading';
import { cx } from '../ui';

/** 자기 채점 버튼 (해석·영작) */
export function SelfGradeBar({ q, onGrade }: { q: Question; onGrade: (g: SelfGrade) => void }) {
  return (
    <div className="card mt-4 border-2 border-amber-300/60 dark:border-amber-500/30">
      <p className="text-sm font-bold">모범 답안과 비교해 스스로 채점하세요</p>
      <p className="mt-2 rounded-xl bg-ok/10 p-3 text-[15px] leading-relaxed">{correctAnswerText(q)}</p>
      {q.format === 'self' && q.keyPoints.length > 0 && (
        <div className="mt-2">
          <p className="label mb-1">반드시 들어가야 할 핵심 의미</p>
          <ul className="list-inside list-disc space-y-0.5 text-sm text-gray-600 dark:text-gray-300">
            {q.keyPoints.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button className="btn bg-ok/15 text-green-700 dark:text-green-400" onClick={() => onGrade('correct')}>
          맞음
        </button>
        <button className="btn bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" onClick={() => onGrade('partial')}>
          부분 정답
        </button>
        <button className="btn bg-bad/10 text-bad" onClick={() => onGrade('wrong')}>
          틀림
        </button>
      </div>
      <p className="mt-2 text-xs text-gray-400">핵심 의미가 모두 맞으면 ‘맞음’, 일부만 맞으면 ‘부분 정답’을 고르세요. (부분 정답은 오답 노트에 저장)</p>
    </div>
  );
}

/** 채점 후 해설 */
export default function Feedback({ q, answer, result }: { q: Question; answer: UserAnswer | undefined; result: GradeResult }) {
  const ok = result.correct;
  const partial = !ok && result.score > 0;
  const sentence = getSentence(q.source.sentenceId);
  const lessons = Array.from(new Map(q.grammarKeys.map((k) => [lessonForKey(k)?.id, lessonForKey(k)])).values()).filter(Boolean);
  const pages = q.source.pages?.length ? Array.from(new Set(q.source.pages)).sort((a, b) => a - b) : q.source.page ? [q.source.page] : [];
  return (
    <div className="mt-4 animate-fadeup space-y-3">
      <div className={cx('flex items-center gap-2 rounded-2xl p-3 font-bold', ok ? 'bg-ok/15 text-green-700 dark:text-green-400' : partial ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-bad/10 text-bad')}>
        {ok ? <CheckCircle2 size={22} /> : partial ? <CircleDashed size={22} /> : <XCircle size={22} />}
        {ok ? '정답이에요!' : partial ? `부분 정답 (${Math.round(result.score * 100)}%)` : result.note === 'unanswered' ? '풀지 않은 문제예요' : '틀렸어요'}
        {result.note === 'self' && <span className="ml-auto text-xs font-medium opacity-70">자기 채점</span>}
      </div>

      <div className="card space-y-3 text-[15px]">
        {!ok && (
          <Row label="내 답">
            <span className="whitespace-pre-line text-bad">{userAnswerText(q, answer)}</span>
          </Row>
        )}
        <Row label="정답">
          <span className="whitespace-pre-line font-semibold text-green-700 dark:text-green-400">{correctAnswerText(q)}</span>
        </Row>
        <Row label="해설">
          <span className="whitespace-pre-line leading-relaxed">{q.explanation}</span>
        </Row>
        {q.format === 'choice' && q.optionNotes?.some(Boolean) && (
          <Row label="선택지 분석">
            <ul className="space-y-1">
              {q.optionNotes.map((n, i) => n && (
                <li key={i} className={cx('text-sm', i === q.answer ? 'text-green-700 dark:text-green-400' : 'text-gray-600 dark:text-gray-300')}>
                  {circled(i)} {n}
                </li>
              ))}
            </ul>
          </Row>
        )}
        {q.grammarKeys.length > 0 && (
          <Row label="문법 규칙">
            <ul className="space-y-1.5">
              {q.grammarKeys.map((k) => (
                <li key={k} className="text-sm">
                  <b className="text-brand dark:text-brand-400">{grammarName(k)}</b>
                  {grammarTypes[k]?.rule && <span className="text-gray-600 dark:text-gray-300"> – {grammarTypes[k].rule}</span>}
                </li>
              ))}
            </ul>
          </Row>
        )}
        {q.meaning && q.meaning !== correctAnswerText(q) && (
          <Row label="문장 의미">
            <span className="text-gray-700 dark:text-gray-200">{q.meaning}</span>
          </Row>
        )}
        {(pages.length > 0 || q.source.passageId) && (
          <Row label="출처">
            <span className="text-sm text-gray-600 dark:text-gray-300">
              {passageLabel(q.source.passageId)}
              {pages.length > 0 && ` · p.${pages.join(', ')}`}
              {sentence && <span className="en mt-1 block text-gray-500">“{sentence.en}”</span>}
            </span>
          </Row>
        )}
        {q.reviewConcepts && q.reviewConcepts.length > 0 && (
          <Row label="다시 볼 개념">
            <div className="flex flex-wrap gap-1.5">
              {q.reviewConcepts.map((c) => (
                <span key={c} className="rounded-lg bg-gray-100 px-2 py-0.5 text-xs dark:bg-white/10">
                  {c}
                </span>
              ))}
            </div>
          </Row>
        )}
        {(lessons.length > 0 || q.source.passageId || q.source.vocabId || q.source.vocabIds) && (
          <div className="flex flex-wrap gap-2 pt-1">
            {lessons.map((l) => (
              <Link key={l!.id} to={`/grammar/${l!.id}`} className="btn-soft min-h-[36px] px-3 text-sm">
                <BookOpen size={15} /> {l!.name}
              </Link>
            ))}
            {q.source.passageId && q.source.page && (
              <Link to={`/passage/${q.source.passageId}/read?page=${q.source.page}${q.source.sentenceId ? `&s=${q.source.sentenceId}` : ''}`} className="btn-soft min-h-[36px] px-3 text-sm">
                본문 p.{q.source.page} 보기
              </Link>
            )}
            {q.source.vocabId && (
              <Link to={`/vocab/${q.source.vocabId}`} className="btn-soft min-h-[36px] px-3 text-sm">
                단어 학습
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="label mb-0.5">{label}</div>
      <div>{children}</div>
    </div>
  );
}
