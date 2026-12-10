import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSettings } from '../stores/settings';
import { speak, speechSupported, stopSpeaking } from '../utils/speech';
import { cx } from './ui';

/** 영어 음성 듣기 (Web Speech API, 기기에 영어 음성이 없으면 안내) */
export function SpeakButton({ text, className, size = 18 }: { text: string; className?: string; size?: number }) {
  const rate = useSettings((s) => s.speechRate);
  const [state, setState] = useState<'idle' | 'playing' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  useEffect(() => () => stopSpeaking(), []);
  if (!speechSupported()) return null;
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-label="영어 음성 듣기"
        className={cx('flex h-9 w-9 items-center justify-center rounded-full text-brand hover:bg-brand-100 dark:text-brand-400 dark:hover:bg-brand/20', state === 'playing' && 'bg-brand-100 dark:bg-brand/20', className)}
        onClick={(e) => {
          e.stopPropagation();
          if (state === 'playing') {
            stopSpeaking();
            setState('idle');
            return;
          }
          const r = speak(text, rate, () => setState('idle'));
          if (r === 'ok') setState('playing');
          else {
            setState('error');
            setMsg(r === 'no-voice' ? '이 기기에 영어 음성이 없어요' : '음성 기능을 지원하지 않아요');
            setTimeout(() => setState('idle'), 2500);
          }
        }}
      >
        {state === 'error' ? <VolumeX size={size} /> : <Volume2 size={size} />}
      </button>
      {state === 'error' && (
        <span className="absolute right-0 top-10 z-10 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs text-white">{msg}</span>
      )}
    </span>
  );
}
