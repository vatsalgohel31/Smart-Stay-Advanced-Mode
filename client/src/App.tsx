import { type ReactNode, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ConfirmDialog, SkeletonList, ToastContainer } from './components/ui/Feedback';
import { FirebaseProvider, useFirebase } from './context/FirebaseContext';
import { authApi, syncQueuedApiMutations } from './lib/api';
import { initServiceWorker } from './lib/pwa';
import { useRealtimeSocket } from './lib/socket';
import { AdminPortal } from './pages/AdminPortal';
import { GuardPortal } from './pages/GuardPortal';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResidentPortal } from './pages/ResidentPortal';
import { WorkspacePage } from './pages/WorkspacePage';
import { useAppStore } from './store/useAppStore';
import type { UserRole } from './types/api';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'offlineFirst',
      staleTime: 15_000,
      gcTime: 1000 * 60 * 60 * 24,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      networkMode: 'offlineFirst',
    },
  },
});

function getHomeRoute(role: UserRole): string {
  if (role === 'guard') return '/guard';
  if (role === 'resident') return '/resident';
  return '/admin';
}

function RoleRoute({
  allowedRole,
  children,
}: {
  allowedRole: UserRole;
  children: ReactNode;
}) {
  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);

  if (!authReady) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <SkeletonList rows={4} />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== allowedRole) return <Navigate to={getHomeRoute(user.role)} replace />;
  return <>{children}</>;
}

function WorkspaceRoute({ children }: { children: ReactNode }) {
  const { firebaseUser, firebaseReady } = useFirebase();
  if (!firebaseReady) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <SkeletonList rows={4} />
      </div>
    );
  }
  if (!firebaseUser) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);
  const { firebaseUser, firebaseReady } = useFirebase();

  if (!authReady || !firebaseReady) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <SkeletonList rows={3} />
      </div>
    );
  }
  if (user) return <Navigate to={getHomeRoute(user.role)} replace />;
  if (firebaseUser) return <Navigate to="/workspace" replace />;
  return <>{children}</>;
}

function RootRedirect() {
  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);
  const { firebaseUser, firebaseReady } = useFirebase();

  if (!authReady || !firebaseReady) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <SkeletonList rows={3} />
      </div>
    );
  }
  if (user) return <Navigate to={getHomeRoute(user.role)} replace />;
  if (firebaseUser) return <Navigate to="/workspace" replace />;
  return <Navigate to="/login" replace />;
}

function AppBootstrap() {
  const setUser = useAppStore((s) => s.setUser);
  const setAuthReady = useAppStore((s) => s.setAuthReady);
  const syncSystemTheme = useAppStore((s) => s.syncSystemTheme);
  const pushToast = useAppStore((s) => s.pushToast);

  useRealtimeSocket();

  useEffect(() => {
    initServiceWorker(() => {
      pushToast({
        kind: 'info',
        title: 'Offline Ready',
        message: 'Critical Smart Stay assets are cached for offline gate access.',
      });
    });
  }, [pushToast]);

  useEffect(() => {
    const handleReconnect = async () => {
      const result = await syncQueuedApiMutations();
      if (result.synced > 0) {
        void queryClient.invalidateQueries();
        pushToast({
          kind: 'success',
          title: 'Back Online',
          message: `Synced ${result.synced} offline action${result.synced === 1 ? '' : 's'}.`,
        });
      }
      if (result.droppedErrors.length > 0) {
        pushToast({
          kind: 'error',
          title: 'Some Queued Actions Skipped',
          message: result.droppedErrors[0],
        });
      }
    };

    window.addEventListener('online', handleReconnect);
    if (navigator.onLine) {
      void handleReconnect();
    }
    return () => window.removeEventListener('online', handleReconnect);
  }, [pushToast]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onThemeChange = () => syncSystemTheme();
    mq.addEventListener('change', onThemeChange);
    return () => mq.removeEventListener('change', onThemeChange);
  }, [syncSystemTheme]);

  useEffect(() => {
    let active = true;
    authApi
      .session()
      .then(({ user }) => {
        if (active) setUser(user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });
    return () => {
      active = false;
    };
  }, [setUser, setAuthReady]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <LoginPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicOnlyRoute>
              <RegisterPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/guard"
          element={
            <RoleRoute allowedRole="guard">
              <GuardPortal />
            </RoleRoute>
          }
        />
        <Route
          path="/resident"
          element={
            <RoleRoute allowedRole="resident">
              <ResidentPortal />
            </RoleRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <RoleRoute allowedRole="admin">
              <AdminPortal />
            </RoleRoute>
          }
        />
        <Route
          path="/workspace"
          element={
            <WorkspaceRoute>
              <WorkspacePage />
            </WorkspaceRoute>
          }
        />
        <Route path="*" element={<RootRedirect />} />
      </Routes>
      <ToastContainer />
      <ConfirmDialog />
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <MotionConfig reducedMotion="user">
          <QueryClientProvider client={queryClient}>
            <AppBootstrap />
          </QueryClientProvider>
        </MotionConfig>
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
