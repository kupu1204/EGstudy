import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { GenerateConfig, GradeResult, Question, UserAnswer } from '../types';
import { STORAGE_VERSION, safeStorage, storageKey } from '../utils/storage';

export type SessionMode = 'practice' | 'exam' | 'review';
export type Slot = 'practice' | 'exam';

/** 진행 중인 문제 풀이 (새로고침해도 이어서 풀 수 있도록 저장) */
export interface QuizSession {
  id: string;
  mode: SessionMode;
  title: string;
  config: GenerateConfig | null;
  questions: Question[];
  answers: Record<number, UserAnswer>;
  results: Record<number, GradeResult>;
  recorded: Record<number, boolean>;
  index: number;
  flags: number[];
  startedAt: number;
  shownAt: number;
  endsAt?: number;
  finished: boolean;
  finishedAt?: number;
  message?: string;
}

interface SessionData {
  practice: QuizSession | null;
  exam: QuizSession | null;
}
interface SessionStore extends SessionData {
  start: (slot: Slot, s: QuizSession) => void;
  update: (slot: Slot, f: (s: QuizSession) => Partial<QuizSession>) => void;
  clear: (slot: Slot) => void;
}

export const newSessionId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const useSession = create<SessionStore>()(
  persist(
    (set) => ({
      practice: null,
      exam: null,
      start: (slot, s) => set({ [slot]: s }),
      update: (slot, f) =>
        set((st) => {
          const cur = st[slot];
          return cur ? { [slot]: { ...cur, ...f(cur) } } : st;
        }),
      clear: (slot) => set({ [slot]: null }),
    }),
    {
      name: storageKey('session'),
      version: STORAGE_VERSION,
      storage: safeStorage<SessionData>(),
      partialize: ({ practice, exam }) => ({ practice, exam }),
      merge: (p, cur) => {
        const d = (p ?? {}) as Partial<SessionData>;
        const ok = (s: unknown): s is QuizSession =>
          !!s && typeof s === 'object' && Array.isArray((s as QuizSession).questions) && typeof (s as QuizSession).answers === 'object';
        return { ...cur, practice: ok(d.practice) ? d.practice : null, exam: ok(d.exam) ? d.exam : null };
      },
    },
  ),
);
