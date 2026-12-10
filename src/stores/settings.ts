import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AnswerMode, Difficulty } from '../types';
import { STORAGE_VERSION, mergeWithDefaults, safeStorage, storageKey } from '../utils/storage';

export type Theme = 'system' | 'light' | 'dark';

export interface Settings {
  theme: Theme;
  difficulty: Difficulty;
  answerMode: AnswerMode;
  hints: boolean;
  weakFocus: boolean;
  count: number;
  speechRate: number;
  reviewThreshold: number;
  showKo: boolean;
  showSyntax: boolean;
}

export const defaultSettings: Settings = {
  theme: 'system',
  difficulty: 'medium',
  answerMode: 'mixed',
  hints: true,
  weakFocus: true,
  count: 10,
  speechRate: 0.9,
  reviewThreshold: 3,
  showKo: true,
  showSyntax: false,
};

interface SettingsStore extends Settings {
  set: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...defaultSettings,
      set: (patch) => set(patch),
      reset: () => set(defaultSettings),
    }),
    {
      name: storageKey('settings'),
      version: STORAGE_VERSION,
      storage: safeStorage<Settings>(),
      partialize: ({ set: _s, reset: _r, ...rest }) => rest,
      migrate: (p) => mergeWithDefaults(p, defaultSettings) as SettingsStore,
      merge: (p, cur) => ({ ...cur, ...mergeWithDefaults(p, defaultSettings) }),
    },
  ),
);
