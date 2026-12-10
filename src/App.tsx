import { Component, Suspense, lazy, useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import UpdatePrompt from './components/UpdatePrompt';
import { useSettings } from './stores/settings';
import Home from './pages/Home';
import Learn from './pages/Learn';

const VocabList = lazy(() => import('./pages/VocabList'));
const VocabDetail = lazy(() => import('./pages/VocabDetail'));
const Flashcards = lazy(() => import('./pages/Flashcards'));
const PassageOverview = lazy(() => import('./pages/PassageOverview'));
const PassageRead = lazy(() => import('./pages/PassageRead'));
const GrammarList = lazy(() => import('./pages/GrammarList'));
const GrammarDetail = lazy(() => import('./pages/GrammarDetail'));
const QuizSetup = lazy(() => import('./pages/QuizSetup'));
const QuizPlay = lazy(() => import('./pages/QuizPlay'));
const ExamSetup = lazy(() => import('./pages/ExamSetup'));
const ExamPlay = lazy(() => import('./pages/ExamPlay'));
const Review = lazy(() => import('./pages/Review'));
const Stats = lazy(() => import('./pages/Stats'));
const SettingsPage = lazy(() => import('./pages/Settings'));

function useTheme() {
  const theme = useSettings((s) => s.theme);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#14121C' : '#7C3AED');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

function ScrollTop() {
  const { pathname } = useLocation();
  // 최신 Chrome/Edge의 scrollTo는 Promise를 돌려주므로 반드시 블록으로 감싼다 (반환값이 정리 함수로 오인됨)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-md p-6 pt-20 text-center">
        <p className="text-lg font-bold">화면을 표시하는 중 문제가 생겼어요</p>
        <p className="mt-2 text-sm text-gray-500">학습 기록은 기기에 그대로 저장되어 있어요.</p>
        <pre className="mt-4 overflow-auto rounded-xl bg-gray-100 p-3 text-left text-xs dark:bg-white/5">{this.state.error.message}</pre>
        <button
          className="btn-primary mt-5"
          onClick={() => {
            window.location.hash = '#/';
            window.location.reload();
          }}
        >
          홈으로 돌아가기
        </button>
      </div>
    );
  }
}

function Loading() {
  return (
    <div className="flex h-[60vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-100 border-t-brand" />
    </div>
  );
}

export default function App() {
  useTheme();
  return (
    <HashRouter>
      <ScrollTop />
      <UpdatePrompt />
      <ErrorBoundary>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<Home />} />
              <Route path="/learn" element={<Learn />} />
              <Route path="/vocab" element={<VocabList />} />
              <Route path="/vocab/cards" element={<Flashcards />} />
              <Route path="/vocab/:id" element={<VocabDetail />} />
              <Route path="/passage/:id" element={<PassageOverview />} />
              <Route path="/passage/:id/read" element={<PassageRead />} />
              <Route path="/grammar" element={<GrammarList />} />
              <Route path="/grammar/:id" element={<GrammarDetail />} />
              <Route path="/quiz/setup" element={<QuizSetup />} />
              <Route path="/quiz/play" element={<QuizPlay />} />
              <Route path="/exam" element={<ExamSetup />} />
              <Route path="/exam/play" element={<ExamPlay />} />
              <Route path="/review" element={<Review />} />
              <Route path="/stats" element={<Stats />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </HashRouter>
  );
}
