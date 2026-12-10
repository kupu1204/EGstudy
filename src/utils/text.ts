/** 채점용 정규화: 대소문자·공백·따옴표·일부 문장부호 차이를 무시한다. 단어 형태(-s, -ed 등)는 그대로 비교한다. */
export function normalize(s: string): string {
  return s
    .normalize('NFKC')
    .replace(/[‘’‛`´]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[‐‑‒–—]/g, '-')
    .toLowerCase()
    .replace(/["“”]/g, '')
    .replace(/[.,!?;:()\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sameAnswer(user: string, answers: readonly string[]): boolean {
  const u = normalize(user);
  if (!u) return false;
  return answers.some((a) => normalize(a) === u);
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 문장 안에서 target 문자열의 위치를 단어 경계 기준으로 찾는다.
 * occurrence는 1부터 센다. 찾지 못하면 null.
 */
export function findSpan(sentence: string, text: string, occurrence = 1): { start: number; end: number } | null {
  if (!text) return null;
  const startB = /^\w/.test(text) ? '(?<![\\w\'-])' : '';
  const endB = /\w$/.test(text) ? '(?![\\w-])' : '';
  const re = new RegExp(startB + escapeRe(text) + endB, 'g');
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(sentence))) {
    n++;
    if (n === occurrence) return { start: m.index, end: m.index + text.length };
  }
  return null;
}

/** 문장을 단어 토큰으로 (문장부호는 앞 단어에 붙인다) */
export function splitWords(sentence: string): string[] {
  return sentence.trim().split(/\s+/).filter(Boolean);
}

/** 문장 끝 문장부호 분리 */
export function splitTrailingPunct(sentence: string): { body: string; punct: string } {
  const m = sentence.match(/^(.*?)([.?!"]+)$/s);
  return m ? { body: m[1], punct: m[2] } : { body: sentence, punct: '' };
}

/** 성분 표시 마크업 "[S ...] [V ...]"를 해석 */
export interface SyntaxPart {
  role?: 'S' | 'V' | 'O' | 'C' | 'M' | 'X';
  text: string;
}
export function parseSyntax(markup: string): SyntaxPart[] {
  const out: SyntaxPart[] = [];
  let i = 0;
  let buf = '';
  while (i < markup.length) {
    const ch = markup[i];
    if (ch === '[' && /[SVOCMX]/.test(markup[i + 1] ?? '') && markup[i + 2] === ' ') {
      if (buf) out.push({ text: buf });
      buf = '';
      const role = markup[i + 1] as SyntaxPart['role'];
      let depth = 1;
      let j = i + 3;
      let inner = '';
      while (j < markup.length && depth > 0) {
        if (markup[j] === '[') depth++;
        else if (markup[j] === ']') depth--;
        if (depth > 0) inner += markup[j];
        j++;
      }
      out.push({ role, text: inner });
      i = j;
    } else {
      buf += ch;
      i++;
    }
  }
  if (buf) out.push({ text: buf });
  return out;
}

/** 마크업을 제거한 원문 */
export function stripSyntax(markup: string): string {
  return parseSyntax(markup)
    .map((p) => p.text)
    .join('');
}

export function stripChunks(chunks: string): string {
  return chunks.split(' / ').join(' ');
}

/** 영영풀이 등에서 단어 첫 글자 힌트 */
export function letterHint(word: string): string {
  return word
    .split(' ')
    .map((w) => (w.length <= 1 ? w : w[0] + '_'.repeat(w.length - 1)))
    .join(' ');
}

export function todayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
