import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ViewedState } from '../utils/stats';
import { STORAGE_VERSION, mergeWithDefaults, safeStorage, storageKey } from '../utils/storage';

export interface ProgressData extends ViewedState {
  lastLocation: { path: string; label: string; at: number } | null;
}
const defaults: ProgressData = { vocab: [], sentences: [], lessons: [], pages: [], flows: [], lastLocation: null };

interface ProgressStore extends ProgressData {
  mark: (kind: keyof ViewedState, ids: string | string[]) => void;
  setLast: (path: string, label: string) => void;
  reset: () => void;
}

export const useProgress = create<ProgressStore>()(
  persist(
    (set) => ({
      ...defaults,
      mark: (kind, ids) =>
        set((s) => {
          const list = Array.isArray(ids) ? ids : [ids];
          const cur = new Set(s[kind]);
          const add = list.filter((x) => !cur.has(x));
          return add.length ? { [kind]: [...s[kind], ...add] } : s;
        }),
      setLast: (path, label) => set({ lastLocation: { path, label, at: Date.now() } }),
      reset: () => set(defaults),
    }),
    {
      name: storageKey('progress'),
      version: STORAGE_VERSION,
      storage: safeStorage<ProgressData>(),
      partialize: ({ vocab, sentences, lessons, pages, flows, lastLocation }) => ({ vocab, sentences, lessons, pages, flows, lastLocation }),
      merge: (p, cur) => ({ ...cur, ...mergeWithDefaults(p, defaults) }),
    },
  ),
);
