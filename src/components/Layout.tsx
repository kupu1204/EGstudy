import { BarChart3, BookOpen, Home, NotebookPen, Settings } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useReview } from '../stores/review';
import { cx } from './ui';

const TABS = [
  { to: '/', label: '홈', icon: Home, match: (p: string) => p === '/' },
  { to: '/learn', label: '학습', icon: BookOpen, match: (p: string) => /^\/(learn|vocab|passage|grammar|quiz|exam)/.test(p) },
  { to: '/review', label: '오답 노트', icon: NotebookPen, match: (p: string) => p.startsWith('/review') },
  { to: '/stats', label: '통계', icon: BarChart3, match: (p: string) => p.startsWith('/stats') },
  { to: '/settings', label: '설정', icon: Settings, match: (p: string) => p.startsWith('/settings') },
];

/** 문제 풀이 중에는 하단 탭을 숨겨 화면을 넓게 쓴다 */
const HIDE_NAV = /^\/(quiz\/play|exam\/play)/;

export default function Layout() {
  const { pathname } = useLocation();
  const pending = useReview((s) => Object.values(s.records).filter((r) => !r.mastered).length);
  const hide = HIDE_NAV.test(pathname);
  return (
    <div className={cx('min-h-[100dvh]', !hide && 'bottom-nav-space')}>
      <Outlet />
      {!hide && (
        <nav
          aria-label="주요 메뉴"
          className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-gray-100 bg-white/95 backdrop-blur dark:border-night-line dark:bg-night-card/95"
        >
          <div className="mx-auto flex max-w-2xl">
            {TABS.map(({ to, label, icon: Icon, match }) => {
              const on = match(pathname);
              return (
                <NavLink
                  key={to}
                  to={to}
                  aria-current={on ? 'page' : undefined}
                  className={cx('relative flex min-h-[60px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', on ? 'text-brand dark:text-brand-400' : 'text-gray-400')}
                >
                  <Icon size={22} strokeWidth={on ? 2.4 : 1.9} />
                  {label}
                  {to === '/review' && pending > 0 && (
                    <span className="absolute right-[calc(50%-20px)] top-1.5 min-w-[18px] rounded-full bg-bad px-1 text-center text-[10px] leading-[18px] text-white">
                      {pending > 99 ? '99+' : pending}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
