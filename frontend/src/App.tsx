import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from './api/client';
import { useAppStore } from './store/useAppStore';
import { ToastProvider } from './components/Toast';
import Layout from './components/Layout';

import LoginPage from './pages/LoginPage';
import SalesPage from './pages/SalesPage';
import CustomerBillsPage from './pages/CustomerBillsPage';
import SummaryPage from './pages/SummaryPage';
import SalesPivotPage from './pages/SalesPivotPage';
import BillDetailPage from './pages/BillDetailPage';
import LimitsPage from './pages/LimitsPage';
import BannedPage from './pages/BannedPage';
import CustomersPage from './pages/CustomersPage';
import UplineSettingsPage from './pages/UplineSettingsPage';
import CutoffPage from './pages/CutoffPage';
import ResultsPage from './pages/ResultsPage';
import WinnersPage from './pages/WinnersPage';
import RoundsPage from './pages/RoundsPage';

function AppInner() {
  const { user, setUser, setCurrentRound } = useAppStore();

  // Check session on mount
  const { isLoading: authLoading } = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const res = await api.get('/auth/me');
      setUser(res.data);
      return res.data;
    },
    retry: false,
    staleTime: Infinity,
  });

  // Load current round
  const { data: round } = useQuery({
    queryKey: ['current-round'],
    queryFn: async () => {
      const res = await api.get('/rounds/current');
      return res.data;
    },
    enabled: !!user,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    if (round !== undefined) setCurrentRound(round);
  }, [round, setCurrentRound]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0d1117]">
        <div className="flex flex-col items-center gap-4">
          <div className="text-4xl animate-bounce">🎰</div>
          <p className="text-[#8b949e] text-sm">กำลังโหลด...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<SalesPage />} />
        <Route path="/bills" element={<CustomerBillsPage />} />
        <Route path="/summary" element={<SummaryPage />} />
        <Route path="/pivot" element={<SalesPivotPage />} />
        <Route path="/bill-detail" element={<BillDetailPage />} />
        <Route path="/limits" element={<LimitsPage />} />
        <Route path="/banned" element={<BannedPage />} />
        <Route path="/customers" element={<CustomersPage />} />
        <Route path="/upline" element={<UplineSettingsPage />} />
        <Route path="/cutoff" element={<CutoffPage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="/winners" element={<WinnersPage />} />
        <Route path="/rounds" element={<RoundsPage />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppInner />
      </ToastProvider>
    </BrowserRouter>
  );
}
