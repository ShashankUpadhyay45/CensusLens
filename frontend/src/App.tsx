import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LoadingSkeleton } from './components/LoadingSkeleton';
import { AppProvider } from './context/AppContext';

const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ExplorerPage = lazy(() => import('./pages/ExplorerPage').then((m) => ({ default: m.ExplorerPage })));
const DatasetsPage = lazy(() => import('./pages/DatasetsPage').then((m) => ({ default: m.DatasetsPage })));
const JobsPage = lazy(() => import('./pages/JobsPage').then((m) => ({ default: m.JobsPage })));
const JobDetailsPage = lazy(() => import('./pages/JobDetailsPage').then((m) => ({ default: m.JobDetailsPage })));
const PopulationAnalysisPage = lazy(() =>
  import('./pages/PopulationAnalysisPage').then((m) => ({ default: m.PopulationAnalysisPage }))
);
const LiteracyAnalysisPage = lazy(() =>
  import('./pages/LiteracyAnalysisPage').then((m) => ({ default: m.LiteracyAnalysisPage }))
);
const GeographicalAnalysisPage = lazy(() =>
  import('./pages/GeographicalAnalysisPage').then((m) => ({ default: m.GeographicalAnalysisPage }))
);
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Layout>
          <Suspense fallback={<LoadingSkeleton rows={4} variant="cards" />}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/explorer" element={<ExplorerPage />} />
              <Route path="/datasets" element={<DatasetsPage />} />
              <Route path="/jobs" element={<JobsPage />} />
              <Route path="/jobs/:jobId" element={<JobDetailsPage />} />
              <Route path="/analysis/population" element={<PopulationAnalysisPage />} />
              <Route path="/analysis/literacy" element={<LiteracyAnalysisPage />} />
              <Route path="/analysis/geography" element={<GeographicalAnalysisPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </Layout>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
