/** 난수 함수 타입: [0, 1) */
export type Rng = () => number;

/** 시드 고정 난수 (테스트 재현용) */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const defaultRng: Rng = Math.random;

export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function shuffle<T>(arr: readonly T[], rng: Rng = defaultRng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 원래 순서와 다른 순서가 될 때까지 섞기 (원소가 2개 이상이고 모두 같지 않을 때) */
export function shuffleDifferent<T>(arr: readonly T[], rng: Rng, same: (a: T[], b: readonly T[]) => boolean): T[] {
  if (arr.length < 2) return arr.slice();
  for (let i = 0; i < 20; i++) {
    const s = shuffle(arr, rng);
    if (!same(s, arr)) return s;
  }
  const s = arr.slice();
  s.push(s.shift() as T);
  return s;
}

export function pick<T>(arr: readonly T[], rng: Rng = defaultRng): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function sample<T>(arr: readonly T[], n: number, rng: Rng = defaultRng): T[] {
  return shuffle(arr, rng).slice(0, Math.max(0, n));
}

/** 가중치 기반 선택 */
export function weightedPick<T>(items: readonly T[], weight: (t: T) => number, rng: Rng = defaultRng): T | undefined {
  if (!items.length) return undefined;
  const ws = items.map((t) => Math.max(0, weight(t)));
  const total = ws.reduce((s, w) => s + w, 0);
  if (total <= 0) return pick(items, rng);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= ws[i];
    if (r < 0) return items[i];
  }
  return items[items.length - 1];
}
