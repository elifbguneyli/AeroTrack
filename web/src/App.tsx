import { Route, Routes } from 'react-router-dom';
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

/** Route table (architecture section 7). The router itself lives in main.tsx so tests can use MemoryRouter. */
export default function App() {
  const alerts = useAlerts();
  const alertHasHigh = alerts.some((a) => a.severity === 'CRITICAL');
  return (
    <ThemeProvider>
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
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
        </ErrorBoundary>
      </ToastProvider>
    </ThemeProvider>
  );
}
