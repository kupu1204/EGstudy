import type { PersistStorage, StorageValue } from 'zustand/middleware';

/** 모든 LocalStorage 키는 이 접두사로 시작한다 (다른 앱과 충돌 방지) */
export const STORAGE_PREFIX = 'egs2:';
/** 저장 데이터 구조 버전. 구조가 바뀌면 올리고 각 스토어의 migrate에서 변환한다. */
export const STORAGE_VERSION = 1;

export const STORE_KEYS = ['settings', 'progress', 'stats', 'review', 'session'] as const;
export type StoreKey = (typeof STORE_KEYS)[number];
export const storageKey = (k: StoreKey) => STORAGE_PREFIX + k;

/** localStorage 접근 (사파리 비공개 모드 등 사용 불가 환경 대비) */
function ls(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const t = STORAGE_PREFIX + '__test';
    localStorage.setItem(t, '1');
    localStorage.removeItem(t);
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * zustand persist용 안전한 저장소.
 * - JSON이 손상되면 null을 돌려 기본값으로 시작하고, 손상된 원본은 ':corrupt' 키로 보관한다.
 * - 저장 용량 초과 등 쓰기 오류가 나도 앱이 멈추지 않는다.
 */
export function safeStorage<S>(): PersistStorage<S> {
  return {
    getItem: (name) => {
      const s = ls();
      if (!s) return null;
      const raw = s.getItem(name);
      if (raw == null) return null;
      try {
        const v = JSON.parse(raw) as StorageValue<S>;
        if (!v || typeof v !== 'object' || !('state' in v) || typeof v.state !== 'object' || v.state === null) throw new Error('shape');
        return v;
      } catch {
        try {
          s.setItem(name + ':corrupt', raw);
          s.removeItem(name);
        } catch {
          /* 무시 */
        }
        return null;
      }
    },
    setItem: (name, value) => {
      const s = ls();
      if (!s) return;
      try {
        s.setItem(name, JSON.stringify(value));
      } catch (e) {
        console.warn('[storage] 저장 실패', e);
      }
    },
    removeItem: (name) => {
      ls()?.removeItem(name);
    },
  };
}

/** persist migrate 공통: 버전이 다르면 기본값과 병합 (알 수 없는 필드는 버림) */
export function mergeWithDefaults<T extends object>(persisted: unknown, defaults: T): T {
  if (!persisted || typeof persisted !== 'object') return defaults;
  const out = { ...defaults } as Record<string, unknown>;
  for (const k of Object.keys(defaults)) {
    const v = (persisted as Record<string, unknown>)[k];
    const d = (defaults as Record<string, unknown>)[k];
    if (v === undefined || v === null) continue;
    if (Array.isArray(d) ? Array.isArray(v) : typeof v === typeof d || d === null) out[k] = v;
  }
  return out as T;
}

// ───────────────────────── 백업 / 복원 ─────────────────────────
export interface BackupFile {
  app: 'english-study';
  format: 1;
  version: number;
  exportedAt: string;
  data: Partial<Record<StoreKey, StorageValue<unknown>>>;
}

export function exportAll(): BackupFile {
  const s = ls();
  const data: BackupFile['data'] = {};
  if (s)
    for (const k of STORE_KEYS) {
      const raw = s.getItem(storageKey(k));
      if (!raw) continue;
      try {
        data[k] = JSON.parse(raw);
      } catch {
        /* 손상된 항목은 제외 */
      }
    }
  return { app: 'english-study', format: 1, version: STORAGE_VERSION, exportedAt: new Date().toISOString(), data };
}

export type ValidateResult = { ok: true; backup: BackupFile; keys: StoreKey[] } | { ok: false; error: string };

/** 가져온 JSON의 형식과 유효성 검사 */
export function validateBackup(input: unknown): ValidateResult {
  if (!input || typeof input !== 'object') return { ok: false, error: 'JSON 객체가 아닙니다.' };
  const b = input as Partial<BackupFile>;
  if (b.app !== 'english-study') return { ok: false, error: '이 앱에서 내보낸 백업 파일이 아닙니다.' };
  if (b.format !== 1) return { ok: false, error: '지원하지 않는 백업 형식입니다.' };
  if (typeof b.version !== 'number' || b.version > STORAGE_VERSION)
    return { ok: false, error: '더 새로운 버전의 앱에서 만든 백업입니다. 앱을 업데이트한 뒤 다시 시도하세요.' };
  if (!b.data || typeof b.data !== 'object') return { ok: false, error: '학습 기록(data)이 없습니다.' };
  const keys: StoreKey[] = [];
  for (const [k, v] of Object.entries(b.data)) {
    if (!(STORE_KEYS as readonly string[]).includes(k)) return { ok: false, error: `알 수 없는 항목: ${k}` };
    if (!v || typeof v !== 'object' || typeof (v as StorageValue<unknown>).state !== 'object' || (v as StorageValue<unknown>).state === null)
      return { ok: false, error: `${k} 항목의 형식이 올바르지 않습니다.` };
    keys.push(k as StoreKey);
  }
  const st = (b.data.stats?.state ?? {}) as Record<string, unknown>;
  if (b.data.stats && !Array.isArray(st.attempts)) return { ok: false, error: '통계 기록(attempts)의 형식이 올바르지 않습니다.' };
  const rv = (b.data.review?.state ?? {}) as Record<string, unknown>;
  if (b.data.review && (typeof rv.records !== 'object' || rv.records === null || Array.isArray(rv.records)))
    return { ok: false, error: '오답 기록(records)의 형식이 올바르지 않습니다.' };
  if (!keys.length) return { ok: false, error: '복원할 학습 기록이 없습니다.' };
  return { ok: true, backup: b as BackupFile, keys };
}

/** 검증된 백업을 저장소에 기록 (호출 후 새로고침해 스토어를 다시 불러온다) */
export function writeBackup(b: BackupFile): void {
  const s = ls();
  if (!s) throw new Error('이 브라우저에서는 저장소를 사용할 수 없습니다.');
  for (const [k, v] of Object.entries(b.data)) s.setItem(storageKey(k as StoreKey), JSON.stringify(v));
}

/** 이 앱의 모든 기록 삭제 */
export function clearAll(): void {
  const s = ls();
  if (!s) return;
  const keys: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k && k.startsWith(STORAGE_PREFIX)) keys.push(k);
  }
  keys.forEach((k) => s.removeItem(k));
}

export function downloadJSON(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
