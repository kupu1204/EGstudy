import { Download, Info, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Confirm, Page, PageHeader, Section, Seg, Toast, Toggle } from '../components/ui';
import { useProgress } from '../stores/progress';
import { useReview } from '../stores/review';
import { useSession } from '../stores/session';
import { useSettings, type Theme } from '../stores/settings';
import { useStats } from '../stores/stats';
import { clearAll, downloadJSON, exportAll, validateBackup, writeBackup, type BackupFile } from '../utils/storage';
import { todayKey } from '../utils/text';

type Danger = null | 'stats' | 'review' | 'progress' | 'all';

export default function SettingsPage() {
  const s = useSettings();
  const fileRef = useRef<HTMLInputElement>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [danger, setDanger] = useState<Danger>(null);
  const [pendingImport, setPendingImport] = useState<BackupFile | null>(null);
  const [importErr, setImportErr] = useState('');

  const onFile = async (f: File | undefined) => {
    setImportErr('');
    if (!f) return;
    try {
      if (f.size > 20 * 1024 * 1024) throw new Error('파일이 너무 큽니다.');
      const json = JSON.parse(await f.text());
      const v = validateBackup(json);
      if (!v.ok) return setImportErr(v.error);
      setPendingImport(v.backup);
    } catch (e) {
      setImportErr(e instanceof SyntaxError ? 'JSON 파일 형식이 올바르지 않습니다.' : (e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const doReset = (d: Danger) => {
    if (d === 'stats') useStats.getState().reset();
    if (d === 'review') useReview.getState().reset();
    if (d === 'progress') useProgress.getState().reset();
    if (d === 'all') {
      clearAll();
      window.location.reload();
      return;
    }
    setToast('초기화했어요');
  };

  return (
    <>
      <PageHeader title="설정" />
      <Page>
        <Section title="화면" className="mt-2">
          <div className="card space-y-3">
            <Seg<Theme>
              value={s.theme}
              onChange={(v) => s.set({ theme: v })}
              options={[
                { value: 'system', label: '시스템' },
                { value: 'light', label: '라이트' },
                { value: 'dark', label: '다크' },
              ]}
            />
            <Toggle label="본문 해석 기본 표시" checked={s.showKo} onChange={(v) => s.set({ showKo: v })} />
            <Toggle label="문장 성분 색 기본 표시" checked={s.showSyntax} onChange={(v) => s.set({ showSyntax: v })} />
          </div>
        </Section>

        <Section title="학습">
          <div className="card space-y-2">
            <Toggle label="힌트 표시" checked={s.hints} onChange={(v) => s.set({ hints: v })} />
            <Toggle label="취약 부분 집중 출제" checked={s.weakFocus} onChange={(v) => s.set({ weakFocus: v })} />
            <div className="pt-1">
              <p className="mb-1.5 text-[15px] font-medium">복습 완료 기준 (연속 정답 수)</p>
              <Seg<number> value={s.reviewThreshold} onChange={(v) => s.set({ reviewThreshold: v })} options={[2, 3, 4, 5].map((n) => ({ value: n, label: `${n}회` }))} />
            </div>
            <div className="pt-2">
              <p className="mb-1 text-[15px] font-medium">음성 속도 {s.speechRate.toFixed(1)}x</p>
              <input type="range" min={0.5} max={1.3} step={0.1} value={s.speechRate} onChange={(e) => s.set({ speechRate: Number(e.target.value) })} className="w-full accent-brand" aria-label="음성 속도" />
              <p className="text-xs text-gray-400">음성은 기기에 설치된 영어 음성을 사용해요. 음성이 없는 기기에서는 재생되지 않을 수 있어요.</p>
            </div>
          </div>
        </Section>

        <Section title="백업 · 복원">
          <div className="card space-y-2">
            <p className="text-sm text-gray-600 dark:text-gray-300">학습 기록은 이 기기의 브라우저에만 저장돼요. 브라우저 데이터를 지우거나 기기를 바꾸기 전에 백업 파일을 저장하세요.</p>
            <button
              className="btn-soft w-full"
              onClick={() => {
                downloadJSON(`english-study-backup-${todayKey()}.json`, exportAll());
                setToast('백업 파일을 저장했어요');
              }}
            >
              <Download size={18} /> 백업 파일 저장
            </button>
            <button className="btn-ghost w-full" onClick={() => fileRef.current?.click()}>
              <Upload size={18} /> 백업 파일 불러오기
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            {importErr && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{importErr}</p>}
          </div>
        </Section>

        <Section title="기록 초기화">
          <div className="card space-y-2">
            <button className="btn-ghost w-full justify-start" onClick={() => setDanger('stats')}>
              <Trash2 size={17} /> 통계 기록 초기화
            </button>
            <button className="btn-ghost w-full justify-start" onClick={() => setDanger('review')}>
              <Trash2 size={17} /> 오답 노트 비우기
            </button>
            <button className="btn-ghost w-full justify-start" onClick={() => setDanger('progress')}>
              <Trash2 size={17} /> 학습 확인 기록 초기화
            </button>
            <button className="btn-danger w-full" onClick={() => setDanger('all')}>
              <Trash2 size={17} /> 모든 데이터 삭제
            </button>
          </div>
        </Section>

        <Section title="정보">
          <div className="card space-y-1 text-sm text-gray-600 dark:text-gray-300">
            <p className="flex items-center gap-1.5 font-semibold">
              <Info size={16} /> 영어Ⅱ 2차 시험 대비 v{__APP_VERSION__}
            </p>
            <p>영영풀이 18단어 · 본문 2편 (p.93~99, p.119~125)</p>
            <p>인터넷 연결 없이 동작하며, 기록은 서버로 전송되지 않아요.</p>
            <p className="text-xs text-gray-400">본문 문장은 학습용으로 정리한 것이며, 해설·문제는 직접 작성한 학습 자료입니다. 교재 원본과 다른 점이 있으면 교재를 기준으로 하세요.</p>
          </div>
        </Section>
      </Page>

      <Confirm
        open={danger !== null}
        onClose={() => setDanger(null)}
        title={{ stats: '통계 기록 초기화', review: '오답 노트 비우기', progress: '학습 확인 기록 초기화', all: '모든 데이터 삭제', null: '' }[String(danger) as 'stats']}
        message={danger === 'all' ? '설정, 통계, 오답 노트, 진행 중인 풀이까지 모두 삭제돼요. 되돌릴 수 없어요. 먼저 백업을 권장해요.' : '삭제한 기록은 되돌릴 수 없어요. 계속할까요?'}
        confirmLabel="삭제"
        danger
        onConfirm={() => doReset(danger)}
      />
      <Confirm
        open={!!pendingImport}
        onClose={() => setPendingImport(null)}
        title="백업 파일로 복원"
        message={
          <>
            <p>{pendingImport && new Date(pendingImport.exportedAt).toLocaleString('ko-KR')}에 만든 백업이에요.</p>
            <p className="mt-1">현재 기기의 같은 항목 기록을 덮어씁니다. 복원 후 앱을 다시 불러와요.</p>
          </>
        }
        confirmLabel="복원"
        onConfirm={() => {
          if (!pendingImport) return;
          useSession.persist.clearStorage();
          writeBackup(pendingImport);
          window.location.reload();
        }}
      />
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}
