import { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider as OidcProvider } from 'react-oidc-context';
import { WebStorageStateStore } from 'oidc-client-ts';
import LandingPage from '@pages/LandingPage';

// The signed-out landing page must stay in the entry chunk (it is what
// crawlers and first visitors see); the app views are loaded on demand so
// the landing does not preload the charts, PDF and report machinery.
const UploadView = lazy(() => import('@pages/UploadView'));
const ProblemView = lazy(() => import('@pages/ProblemView'));
const ResultsView = lazy(() => import('@pages/results/ResultsView'));
const HistoryView = lazy(() => import('@pages/HistoryView'));
const ProfileView = lazy(() => import('@pages/ProfileView'));
const HelpView = lazy(() => import('@pages/HelpView'));
const AdminLayout = lazy(() => import('@pages/admin/AdminLayout'));
const PublicResultsView = lazy(() => import('@pages/results/PublicResultsView'));
import { AuthProvider, useAuth } from '@contexts/AuthContext';
import { ThemeProvider } from '@contexts/ThemeContext';
import { NavigationContext, type AppView } from '@contexts/NavigationContext';
import { runsService } from '@services/api';
import { Toast } from 'primereact/toast';
import { Card } from 'primereact/card';
import { SwitchTransition, CSSTransition } from 'react-transition-group';
import AppHeader from '@components/AppHeader';
import AppFooter from '@components/AppFooter';
import WorkflowSteps from '@components/WorkflowSteps';
import FeedbackDialog from '@components/FeedbackDialog';
import type { FeedbackContext, UserApiKeys } from '@/types';

const WORKFLOW_STEPS = [
  { label: 'Upload Data' },
  { label: 'Define Problem' },
  { label: 'Analysis Results' },
];

// OIDC configuration for Keycloak
const keycloakUrl = import.meta.env.VITE_KEYCLOAK_URL || 'http://localhost:8080/keycloak';
const keycloakRealm = import.meta.env.VITE_KEYCLOAK_REALM || 'syxplain';
const keycloakClientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'syxplain-frontend';

const oidcConfig = {
  authority: `${keycloakUrl}/realms/${keycloakRealm}`,
  client_id: keycloakClientId,
  redirect_uri: window.location.origin + '/',
  post_logout_redirect_uri: window.location.origin + '/',
  response_type: 'code',
  scope: 'openid email profile',
  automaticSilentRenew: true,
  userStore: new WebStorageStateStore({ store: window.sessionStorage }),
};

/** Query parameter holding the run on the results step, so a page reload reopens it */
const RUN_PARAM = 'run';

function MainApp() {
  const [openedRunId] = useState(() => new URLSearchParams(window.location.search).get(RUN_PARAM));
  const [view, setView] = useState<AppView>('workflow');
  const [helpAnchor, setHelpAnchor] = useState<string | undefined>(undefined);
  const [activeIndex, setActiveIndex] = useState(openedRunId ? 2 : 0);
  const [filename, setFilename] = useState<string | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [excludedColumns, setExcludedColumns] = useState<string[]>([]);
  const [nanCounts, setNanCounts] = useState<Record<string, number>>({});
  const [runId, setRunId] = useState<string | null>(openedRunId);
  // A reopened run may be running or finished: it loads like one picked from the history
  const [fromHistory, setFromHistory] = useState<boolean>(!!openedRunId);
  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const toast = useRef<Toast>(null);
  const nodeRef = useRef(null);
  const { signOut, user, isAdmin } = useAuth();

  // Keep the run on the results step in the URL (and drop it everywhere else)
  useEffect(() => {
    const url = new URL(window.location.href);
    if (view === 'workflow' && activeIndex === 2 && runId) {
      url.searchParams.set(RUN_PARAM, runId);
    } else {
      url.searchParams.delete(RUN_PARAM);
    }
    if (url.href !== window.location.href) {
      window.history.replaceState(window.history.state, '', url);
    }
  }, [view, activeIndex, runId]);

  const handleUploadComplete = (
    fname: string,
    cols: string[],
    excludedCols: string[] = [],
    nanCountsData: Record<string, number> = {}
  ) => {
    setFilename(fname);
    setColumns(cols);
    setExcludedColumns(excludedCols);
    setNanCounts(nanCountsData);
    setActiveIndex(1);
  };

  const handleStartAnalysis = async (problemData: Record<string, unknown>) => {
    setFromHistory(false);
    setActiveIndex(2);

    try {
      const { user_api_keys, ...problemDescription } = problemData;
      const response = await runsService.create({
        problem_description: problemDescription,
        csv_filename: filename!,
        user_api_keys: user_api_keys as UserApiKeys | undefined,
      });
      setRunId(response.data.run_id);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { detail?: string } } };
      const errorMessage = err.response?.data?.detail || 'Failed to start analysis';
      toast.current?.show({ severity: 'error', summary: 'Error', detail: errorMessage });
      console.error(e);
      setActiveIndex(1);
    }
  };

  const navigateTo = (newView: AppView, anchor?: string) => {
    setHelpAnchor(anchor);
    setView(newView);
  };

  const handleReset = () => {
    setView('workflow');
    setActiveIndex(0);
    setFilename(null);
    setColumns([]);
    setExcludedColumns([]);
    setNanCounts({});
    setRunId(null);
    setFromHistory(false);
  };

  const handleSelectRun = (selectedRunId: string) => {
    setRunId(selectedRunId);
    setFromHistory(true);
    setView('workflow');
    setActiveIndex(2);
  };

  const handleLogout = async () => {
    try {
      await signOut();
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const buildFeedbackContext = (): FeedbackContext => ({
    current_view: view,
    workflow_step: view === 'workflow' ? activeIndex : undefined,
    current_run_id: runId || undefined,
    csv_filename: filename || undefined,
    browser_user_agent: navigator.userAgent,
    screen_resolution: `${window.innerWidth}x${window.innerHeight}`,
    app_url: window.location.href,
    timestamp: new Date().toISOString(),
  });

  return (
    <NavigationContext.Provider value={{ navigateTo }}>
      <div className="min-h-screen bg-page font-body flex flex-col">
        <a href="#main-content" className="skip-to-content">
          Skip to main content
        </a>

        <Toast ref={toast} />

        <AppHeader
          userEmail={user?.email}
          onLogoClick={handleReset}
          onHistoryClick={() => setView('history')}
          onProfileClick={() => setView('profile')}
          onAdminClick={isAdmin ? () => setView('admin') : undefined}
          onHelpClick={() => {
            setHelpAnchor(undefined);
            setView('help');
          }}
          onFeedbackClick={() => setFeedbackVisible(true)}
          onLogout={handleLogout}
        />

        <FeedbackDialog
          visible={feedbackVisible}
          onHide={() => setFeedbackVisible(false)}
          context={buildFeedbackContext()}
        />

        <main id="main-content" className="flex-grow py-10 px-4 sm:px-6 lg:px-8">
          <Suspense fallback={<div className="min-h-[400px]" />}>
            <div className="max-w-5xl mx-auto">
              {view === 'help' ? (
                <Card className="shadow-card border-round-2xl overflow-hidden border-none">
                  <HelpView onBack={() => setView('workflow')} anchor={helpAnchor} />
                </Card>
              ) : view === 'admin' ? (
                <Card className="shadow-card border-round-2xl overflow-hidden border-none">
                  <AdminLayout onBack={() => setView('workflow')} />
                </Card>
              ) : view === 'history' ? (
                <Card className="shadow-card border-round-2xl overflow-hidden border-none">
                  <HistoryView onSelectRun={handleSelectRun} />
                </Card>
              ) : view === 'profile' ? (
                <Card className="shadow-card border-round-2xl overflow-hidden border-none">
                  <ProfileView onBack={() => setView('workflow')} onSelectRun={handleSelectRun} />
                </Card>
              ) : (
                <Card className="shadow-card border-round-2xl overflow-hidden border-none">
                  <div className="flex flex-col">
                    <WorkflowSteps activeIndex={activeIndex} items={WORKFLOW_STEPS} />

                    <div className="mt-6 min-h-[400px] relative overflow-hidden">
                      <SwitchTransition mode="out-in">
                        <CSSTransition
                          key={activeIndex}
                          nodeRef={nodeRef}
                          timeout={300}
                          classNames="fade"
                          unmountOnExit
                        >
                          <div ref={nodeRef} className="w-full">
                            {activeIndex === 0 && (
                              <UploadView onUploadComplete={handleUploadComplete} />
                            )}
                            {activeIndex === 1 && (
                              <ProblemView
                                columns={columns}
                                excludedColumns={excludedColumns}
                                nanCounts={nanCounts}
                                onSubmit={handleStartAnalysis}
                              />
                            )}
                            {activeIndex === 2 && (
                              <ResultsView runId={runId} fromHistory={fromHistory} />
                            )}
                          </div>
                        </CSSTransition>
                      </SwitchTransition>
                    </div>
                  </div>
                </Card>
              )}
            </div>
          </Suspense>
        </main>

        <AppFooter />
      </div>
    </NavigationContext.Provider>
  );
}

function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <Routes>
          <Route
            path="/share/:token"
            element={
              <Suspense fallback={null}>
                <PublicResultsView />
              </Suspense>
            }
          />
          <Route
            path="*"
            element={
              <OidcProvider {...oidcConfig}>
                <AuthProvider>
                  <AuthGate />
                </AuthProvider>
              </OidcProvider>
            }
          />
        </Routes>
      </ThemeProvider>
    </BrowserRouter>
  );
}

function AuthGate() {
  const { user, loading } = useAuth();

  // Signed-out visitors get the public landing page; the log in and
  // create-account buttons start the Keycloak flow from there.
  if (loading) {
    return (
      <div className="min-h-screen bg-page flex items-center justify-center">
        <i className="pi pi-spin pi-spinner text-brand-500 text-4xl" />
      </div>
    );
  }

  if (!user) {
    return <LandingPage />;
  }

  return <MainApp />;
}

export default App;
