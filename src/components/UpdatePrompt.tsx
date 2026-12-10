import { RefreshCw, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/** 새 버전 안내 + 오프라인 준비 완료 알림 */
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // 앱을 오래 켜 두어도 1시간마다 새 버전 확인
      if (reg) setInterval(() => void reg.update().catch(() => undefined), 60 * 60 * 1000);
    },
  });
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  useEffect(() => {
    if (!offlineReady) return;
    const t = setTimeout(() => setOfflineReady(false), 4000);
    return () => clearTimeout(t);
  }, [offlineReady, setOfflineReady]);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-[60] flex flex-col items-center gap-2 px-3">
      {needRefresh && (
        <div role="alert" className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-ink p-3 text-sm text-white shadow-xl dark:bg-white dark:text-ink">
          <RefreshCw size={18} className="shrink-0" />
          <span className="flex-1">새 버전이 있어요. 학습 기록은 그대로 유지됩니다.</span>
          <button className="rounded-lg px-2 py-1 text-gray-300 dark:text-gray-500" onClick={() => setNeedRefresh(false)}>
            나중에
          </button>
          <button className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white" onClick={() => void updateServiceWorker(true)}>
            업데이트
          </button>
        </div>
      )}
      {offlineReady && (
        <div className="pointer-events-auto rounded-full bg-ok px-4 py-2 text-sm font-medium text-white shadow-lg">이제 인터넷 없이도 사용할 수 있어요</div>
      )}
      {!online && (
        <div className="flex items-center gap-1.5 rounded-full bg-gray-800/90 px-3 py-1 text-xs text-white">
          <WifiOff size={13} /> 오프라인 – 저장된 데이터로 학습 중
        </div>
      )}
    </div>
  );
}
