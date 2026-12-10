import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AnswerMode, Difficulty } from '../types';
import { STORAGE_VERSION, mergeWithDefaults, safeStorage, storageKey } from '../utils/storage';

const SETTINGS_VERSION = STORAGE_VERSION + 1;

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
  answerMode: 'choice', // 학교 시험이 객관식이라 기본값은 객관식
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
      // v2: 객관식 위주로 바뀌면서 기존 사용자도 답안 방식을 한 번 '객관식'으로 맞춘다
      version: SETTINGS_VERSION,
      storage: safeStorage<Settings>(),
      partialize: ({ set: _s, reset: _r, ...rest }) => rest,
      migrate: (p, v) => {
        const m = mergeWithDefaults(p, defaultSettings) as Settings;
        if (v < 2) m.answerMode = 'choice';
        return m as SettingsStore;
      },
      merge: (p, cur) => ({ ...cur, ...mergeWithDefaults(p, defaultSettings) }),
    },
  ),
);
