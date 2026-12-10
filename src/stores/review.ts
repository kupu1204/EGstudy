import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { GradeResult, Question, UserAnswer, WrongRecord } from '../types';
import { applyToReview } from '../utils/review';
import { STORAGE_VERSION, mergeWithDefaults, safeStorage, storageKey } from '../utils/storage';

interface ReviewData {
  records: Record<string, WrongRecord>;
}
interface ReviewStore extends ReviewData {
  apply: (q: Question, a: UserAnswer, r: GradeResult, threshold: number) => void;
  remove: (key: string) => void;
  reset: () => void;
}

export const useReview = create<ReviewStore>()(
  persist(
    (set) => ({
      records: {},
      apply: (q, a, r, threshold) => set((s) => ({ records: applyToReview(s.records, q, a, r, Date.now(), threshold) })),
      remove: (key) =>
        set((s) => {
          const { [key]: _gone, ...rest } = s.records;
          return { records: rest };
        }),
      reset: () => set({ records: {} }),
    }),
    {
      name: storageKey('review'),
      version: STORAGE_VERSION,
      storage: safeStorage<ReviewData>(),
      partialize: ({ records }) => ({ records }),
      merge: (p, cur) => {
        const m = mergeWithDefaults(p, { records: {} as Record<string, WrongRecord> });
        return { ...cur, records: m.records && !Array.isArray(m.records) ? m.records : {} };
      },
    },
  ),
);
