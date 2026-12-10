import { Check, ChevronLeft, ChevronRight, RotateCcw, Shuffle, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SpeakButton } from '../components/Speak';
import { Highlight } from '../components/TextView';
import { Page, PageHeader, Seg, cx } from '../components/ui';
import { vocabulary } from '../data';
import { useProgress } from '../stores/progress';
import { shuffle } from '../utils/random';

type Front = 'word' | 'definition';

export default function Flashcards() {
  const mark = useProgress((s) => s.mark);
  const [front, setFront] = useState<Front>('word');
  const [seed, setSeed] = useState(0);
  const [onlyUnknown, setOnlyUnknown] = useState(false);
  const [unknown, setUnknown] = useState<string[]>([]);
  const deck = useMemo(() => {
    const base = onlyUnknown && unknown.length ? vocabulary.filter((v) => unknown.includes(v.id)) : vocabulary;
    return seed ? shuffle(base) : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, onlyUnknown]);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const v = deck[Math.min(i, deck.length - 1)];
  useEffect(() => {
    setFlipped(false);
  }, [i, front]);
  useEffect(() => {
    if (flipped && v) mark('vocab', v.id);
  }, [flipped, v, mark]);
  useEffect(() => {
    setI(0);
  }, [deck]);

  const go = (d: number) => setI((x) => Math.max(0, Math.min(deck.length - 1, x + d)));
  const judge = (known: boolean) => {
    setUnknown((u) => (known ? u.filter((x) => x !== v.id) : u.includes(v.id) ? u : [...u, v.id]));
    go(1);
  };

  return (
    <>
      <PageHeader title="플래시카드" sub={`${i + 1} / ${deck.length}${unknown.length ? ` · 모르는 단어 ${unknown.length}` : ''}`} back="/vocab" />
      <Page>
        <Seg
          value={front}
          onChange={setFront}
          options={[
            { value: 'word', label: '앞면: 단어' },
            { value: 'definition', label: '앞면: 영영풀이' },
          ]}
        />
        <div className="flip-card mt-4 h-[380px]" onClick={() => setFlipped(!flipped)}>
          <div className={cx('flip-inner relative h-full w-full cursor-pointer', flipped && 'flipped')}>
            <div className="flip-face card absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              {front === 'word' ? (
                <>
                  <p className="en text-4xl font-extrabold text-brand dark:text-brand-400">{v.word}</p>
                  <p className="mt-2 text-sm text-gray-400">{v.pos}</p>
                </>
              ) : (
                <p className="en text-lg leading-relaxed">{v.definition}</p>
              )}
              <p className="absolute bottom-4 text-xs text-gray-400">탭해서 뒤집기</p>
            </div>
            <div className="flip-face flip-back card absolute inset-0 flex flex-col justify-center overflow-y-auto p-6">
              <div className="flex items-center gap-2">
                <p className="en text-2xl font-extrabold text-brand dark:text-brand-400">{v.word}</p>
                <span className="text-sm text-gray-500">{v.meaningKo}</span>
                <SpeakButton text={v.word} className="ml-auto" />
              </div>
              <p className="mt-3 text-[16px] leading-relaxed">
                <Highlight text={v.definition} marks={v.keyExpressions.map((k) => k.en)} />
              </p>
              <p className="mt-2 text-sm text-gray-500">{v.definitionKo}</p>
              <p className="mt-3 rounded-xl bg-brand-50 p-2 text-sm dark:bg-white/5">💡 {v.memoryTip}</p>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button className="btn bg-bad/10 text-bad" onClick={() => judge(false)}>
            <X size={18} /> 몰라요
          </button>
          <button className="btn bg-ok/15 text-green-700 dark:text-green-400" onClick={() => judge(true)}>
            <Check size={18} /> 알아요
          </button>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button aria-label="이전" className="btn-ghost" disabled={i === 0} onClick={() => go(-1)}>
            <ChevronLeft />
          </button>
          <button className="btn-ghost flex-1 text-sm" onClick={() => setSeed((s) => s + 1)}>
            <Shuffle size={16} /> 섞기
          </button>
          <button
            className={cx('btn-ghost flex-1 text-sm', onlyUnknown && 'text-brand')}
            disabled={!unknown.length && !onlyUnknown}
            onClick={() => setOnlyUnknown(!onlyUnknown)}
          >
            <RotateCcw size={16} /> {onlyUnknown ? '전체 보기' : '모르는 것만'}
          </button>
          <button aria-label="다음" className="btn-ghost" disabled={i >= deck.length - 1} onClick={() => go(1)}>
            <ChevronRight />
          </button>
        </div>
      </Page>
    </>
  );
}
