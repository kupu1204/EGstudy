import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AttemptLog } from '../types';
import { applyAttempt, emptyStats, type ExamRecord, type StatsData } from '../utils/stats';
import { STORAGE_VERSION, mergeWithDefaults, safeStorage, storageKey } from '../utils/storage';

interface StatsStore extends StatsData {
  record: (log: AttemptLog, attemptId: string, ms: number) => void;
  addExam: (e: ExamRecord) => void;
  reset: () => void;
}

const pick = (s: StatsStore): StatsData => {
  const { record: _a, addExam: _b, reset: _c, ...data } = s;
  return data;
};

export const useStats = create<StatsStore>()(
  persist(
    (set) => ({
      ...emptyStats(),
      record: (log, id, ms) => set((s) => applyAttempt(pick(s), log, id, ms)),
      addExam: (e) => set((s) => (s.exams.some((x) => x.id === e.id) ? s : { exams: [e, ...s.exams].slice(0, 100) })),
      reset: () => set(emptyStats()),
    }),
    {
      name: storageKey('stats'),
      version: STORAGE_VERSION,
      storage: safeStorage<StatsData>(),
      partialize: pick,
      merge: (p, cur) => ({ ...cur, ...mergeWithDefaults(p, emptyStats()) }),
    },
  ),
);
