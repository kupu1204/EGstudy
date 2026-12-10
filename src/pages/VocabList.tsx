import { CheckCircle2, Layers, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Chip, Page, PageHeader } from '../components/ui';
import { vocabulary } from '../data';
import { useProgress } from '../stores/progress';
import { useStats } from '../stores/stats';
import { accuracy, pct } from '../utils/stats';

export default function VocabList() {
  const viewed = useProgress((s) => s.vocab);
  const vstats = useStats((s) => s.vocab);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'new' | 'weak'>('all');
  const list = vocabulary.filter((v) => {
    if (q && !(v.word.includes(q.toLowerCase()) || v.meaningKo.includes(q))) return false;
    if (filter === 'new') return !viewed.includes(v.id);
    if (filter === 'weak') return vstats[v.id] && accuracy(vstats[v.id]) < 0.8;
    return true;
  });
  return (
    <>
      <PageHeader
        title="영영풀이 18단어"
        sub={`학습 확인 ${viewed.filter((id) => vocabulary.some((v) => v.id === id)).length}/18`}
        back="/learn"
        right={
          <Link to="/vocab/cards" className="btn-soft min-h-[38px] px-3 text-sm">
            <Layers size={16} /> 카드
          </Link>
        }
      />
      <Page>
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className="input pl-10" placeholder="단어 또는 뜻 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="mt-3 flex gap-2">
          <Chip on={filter === 'all'} onClick={() => setFilter('all')}>전체</Chip>
          <Chip on={filter === 'new'} onClick={() => setFilter('new')}>아직 안 본 단어</Chip>
          <Chip on={filter === 'weak'} onClick={() => setFilter('weak')}>취약 단어</Chip>
        </div>
        <div className="mt-3 space-y-2">
          {list.map((v) => {
            const st = vstats[v.id];
            return (
              <Link key={v.id} to={`/vocab/${v.id}`} className="card block py-3 active:scale-[0.99]">
                <div className="flex items-center gap-2">
                  <span className="en text-lg font-bold">{v.word}</span>
                  <span className="text-xs text-gray-400">{v.pos}</span>
                  {viewed.includes(v.id) && <CheckCircle2 size={15} className="text-ok" />}
                  <span className="ml-auto text-sm text-gray-600 dark:text-gray-300">{v.meaningKo}</span>
                </div>
                <p className="en mt-1 line-clamp-2 text-sm text-gray-500 dark:text-gray-400">{v.definition}</p>
                {st && (
                  <p className="mt-1 text-xs text-gray-400">
                    풀이 {st.attempts}회 · 정답률 {pct(accuracy(st))}%
                  </p>
                )}
              </Link>
            );
          })}
          {!list.length && <p className="py-10 text-center text-sm text-gray-400">조건에 맞는 단어가 없어요</p>}
        </div>
      </Page>
    </>
  );
}
