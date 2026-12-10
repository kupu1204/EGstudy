/** 기기·브라우저의 음성 엔진(Web Speech API)으로 영어 발음 듣기 */

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

let cachedVoices: SpeechSynthesisVoice[] = [];
function loadVoices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return [];
  const v = window.speechSynthesis.getVoices();
  if (v.length) cachedVoices = v;
  return cachedVoices;
}
if (speechSupported()) {
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}

export function englishVoices(): SpeechSynthesisVoice[] {
  return loadVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
}

/** 기기 내장(오프라인) 영어 음성이 있는지. 목록을 아직 못 불러왔으면 null */
export function hasOfflineVoice(): boolean | null {
  const v = englishVoices();
  if (!v.length) return loadVoices().length ? false : null;
  return v.some((x) => x.localService);
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  const v = englishVoices();
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const usable = online ? v : v.filter((x) => x.localService);
  return (
    usable.find((x) => x.lang === 'en-US' && x.localService) ??
    usable.find((x) => x.lang === 'en-US') ??
    usable.find((x) => x.lang.startsWith('en-GB')) ??
    usable[0]
  );
}

export type SpeakResult = 'ok' | 'unsupported' | 'no-voice';

export function speak(text: string, rate = 0.9, onEnd?: () => void): SpeakResult {
  if (!speechSupported()) return 'unsupported';
  const synth = window.speechSynthesis;
  synth.cancel();
  const voice = pickVoice();
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  if (!voice && offline && englishVoices().length) return 'no-voice';
  const u = new SpeechSynthesisUtterance(text.replace(/<\/?u>/g, ''));
  u.lang = voice?.lang ?? 'en-US';
  if (voice) u.voice = voice;
  u.rate = rate;
  if (onEnd) {
    u.onend = onEnd;
    u.onerror = onEnd;
  }
  synth.speak(u);
  return 'ok';
}

export function stopSpeaking(): void {
  if (speechSupported()) window.speechSynthesis.cancel();
}
