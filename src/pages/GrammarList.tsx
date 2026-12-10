import { CheckCircle2, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Chip, Page, PageHeader } from '../components/ui';
import { grammarLessons, passages } from '../data';
import { useProgress } from '../stores/progress';
import { useStats } from '../stores/stats';
import { accuracy, pct } from '../utils/stats';

export default function GrammarList() {
  const viewed = useProgress((s) => s.lessons);
  const gstats = useStats((s) => s.grammar);
  const [q, setQ] = useState('');
  const [pid, setPid] = useState<string>('all');
  const list = grammarLessons.filter(
    (l) => (!q || l.name.includes(q) || l.concept.includes(q)) && (pid === 'all' || l.refs.some((r) => r.passageId === pid)),
  );
  const lessonAcc = (keys: string[]) => {
    const t = keys.reduce((a, k) => ({ attempts: a.attempts + (gstats[k]?.attempts ?? 0), correct: a.correct + (gstats[k]?.correct ?? 0) }), { attempts: 0, correct: 0 });
    return t.attempts ? t : null;
  };
  return (
    <>
      <PageHeader title="PART 4 · 문법" sub={`본문에서 뽑은 핵심 문법 ${grammarLessons.length}개 · 확인 ${viewed.length}`} back="/learn" />
      <Page>
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className="input pl-10" placeholder="문법 검색 (예: 수동태, 관계대명사)" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Chip on={pid === 'all'} onClick={() => setPid('all')}>전체</Chip>
          {passages.map((p) => (
            <Chip key={p.id} on={pid === p.id} onClick={() => setPid(p.id)}>
              {p.titleKo}
            </Chip>
          ))}
        </div>
        <div className="mt-3 space-y-2">
          {list.map((l, i) => {
            const acc = lessonAcc(l.keys);
            return (
              <Link key={l.id} to={`/grammar/${l.id}`} className="card flex items-center gap-3 py-3 active:scale-[0.99]">
                <span className="w-6 text-center text-sm font-bold text-brand-400">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{l.name}</p>
                  <p className="truncate text-xs text-gray-500">{l.concept}</p>
                </div>
                {acc && <span className={acc.correct / acc.attempts < 0.7 ? 'text-xs font-bold text-bad' : 'text-xs text-gray-400'}>{pct(accuracy(acc))}%</span>}
                {viewed.includes(l.id) && <CheckCircle2 size={17} className="text-ok" />}
              </Link>
            );
          })}
        </div>
      </Page>
    </>
  );
}
