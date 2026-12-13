import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import { ToastProvider } from './components/ToastProvider';
import { useAlerts } from './hooks';
import { ThemeProvider } from './theme/ThemeProvider';
import AgentConsolePage from './pages/AgentConsolePage';
import AlertsPage from './pages/AlertsPage';
import DashboardPage from './pages/DashboardPage';
import HowItWorksPage from './pages/HowItWorksPage';
import LogisticsPage from './pages/LogisticsPage';
import NotFoundPage from './pages/NotFoundPage';
import PartsPage from './pages/PartsPage';
import ProcurementPage from './pages/ProcurementPage';
import RepairsPage from './pages/RepairsPage';
import ResourcesPage from './pages/ResourcesPage';
import SettingsPage from './pages/SettingsPage';
import SuppliersPage from './pages/SuppliersPage';
import AccountPage from './pages/auth/AccountPage';
import AuthCallbackPage from './pages/auth/AuthCallbackPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';
import SignInPage from './pages/auth/SignInPage';
import SignUpPage from './pages/auth/SignUpPage';
import UpdatePasswordPage from './pages/auth/UpdatePasswordPage';

/** Route table (architecture section 7). The router itself lives in main.tsx so tests can use MemoryRouter. */
export default function App() {
  const alerts = useAlerts();
  const alertHasHigh = alerts.some((a) => a.severity === 'CRITICAL');
  return (
    <ThemeProvider>
      <AuthProvider>
      <ToastProvider>
        <ErrorBoundary>
        <Routes>
          <Route element={<AppShell alertCount={alerts.length} alertHasHigh={alertHasHigh} />}>
            <Route index element={<DashboardPage />} />
            <Route path="procurement/*" element={<ProcurementPage />} />
            <Route path="parts/*" element={<PartsPage />} />
            <Route path="repairs/*" element={<RepairsPage />} />
            <Route path="logistics/*" element={<LogisticsPage />} />
            <Route path="suppliers/*" element={<SuppliersPage />} />
            <Route path="alerts" element={<AlertsPage />} />
            <Route path="ai-experts" element={<AgentConsolePage />} />
            <Route path="how-it-works" element={<HowItWorksPage />} />
            <Route path="resources" element={<ResourcesPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="auth/sign-in" element={<SignInPage />} />
            <Route path="auth/sign-up" element={<SignUpPage />} />
            <Route path="auth/callback" element={<AuthCallbackPage />} />
            <Route path="auth/reset-password" element={<ResetPasswordPage />} />
            <Route path="auth/update-password" element={<UpdatePasswordPage />} />
            <Route path="account" element={<AccountPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
        </ErrorBoundary>
      </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
