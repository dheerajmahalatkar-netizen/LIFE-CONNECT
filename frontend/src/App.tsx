import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, UserRole, useAuth } from './contexts/AuthContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { AuthPage } from './pages/AuthPage';
import { DonorDashboardPage } from './pages/DonorDashboardPage';
import { HospitalDashboardPage } from './pages/HospitalDashboardPage';
import { BloodBankDashboardPage } from './pages/BloodBankDashboardPage';
import { NgoDashboardPage } from './pages/NgoDashboardPage';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 10000 } },
});

const ProtectedRoute: React.FC<{ roles: UserRole[]; children: React.ReactNode }> = ({
  roles,
  children,
}) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-warm-background text-sm text-secondary-text">
        Loading LIFEConnect...
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (!roles.includes(user.role)) {
    const home =
      user.role === 'DONOR'
        ? '/donor'
        : user.role === 'HOSPITAL'
        ? '/hospital'
        : user.role === 'BLOOD_BANK'
        ? '/blood-bank'
        : '/ngo';
    return <Navigate to={home} replace />;
  }
  return <>{children}</>;
};

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  if (user.role === 'DONOR') return <Navigate to="/donor" replace />;
  if (user.role === 'HOSPITAL') return <Navigate to="/hospital" replace />;
  if (user.role === 'BLOOD_BANK') return <Navigate to="/blood-bank" replace />;
  if (user.role === 'NGO') return <Navigate to="/ngo" replace />;
  return <Navigate to="/auth" replace />;
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/auth" element={<AuthPage />} />

              {/* Donor Routes */}
              <Route path="/donor" element={<ProtectedRoute roles={['DONOR']}><DonorDashboardPage tab="home" /></ProtectedRoute>} />
              <Route path="/donor/explore" element={<ProtectedRoute roles={['DONOR']}><DonorDashboardPage tab="explore" /></ProtectedRoute>} />
              <Route path="/donor/requests" element={<ProtectedRoute roles={['DONOR']}><DonorDashboardPage tab="requests" /></ProtectedRoute>} />
              <Route path="/donor/history" element={<ProtectedRoute roles={['DONOR']}><DonorDashboardPage tab="history" /></ProtectedRoute>} />
              <Route path="/donor/profile" element={<ProtectedRoute roles={['DONOR']}><DonorDashboardPage tab="profile" /></ProtectedRoute>} />

              {/* Hospital Routes */}
              <Route path="/hospital" element={<ProtectedRoute roles={['HOSPITAL', 'ADMIN']}><HospitalDashboardPage tab="overview" /></ProtectedRoute>} />
              <Route path="/hospital/create" element={<ProtectedRoute roles={['HOSPITAL', 'ADMIN']}><HospitalDashboardPage tab="create" /></ProtectedRoute>} />
              <Route path="/hospital/monitoring" element={<ProtectedRoute roles={['HOSPITAL', 'ADMIN']}><HospitalDashboardPage tab="monitoring" /></ProtectedRoute>} />
              <Route path="/hospital/ai-matching" element={<ProtectedRoute roles={['HOSPITAL', 'ADMIN']}><HospitalDashboardPage tab="ai-matching" /></ProtectedRoute>} />
              <Route path="/hospital/patients" element={<ProtectedRoute roles={['HOSPITAL', 'ADMIN']}><HospitalDashboardPage tab="patients" /></ProtectedRoute>} />
              <Route path="/hospital/explore" element={<ProtectedRoute roles={['HOSPITAL', 'ADMIN']}><HospitalDashboardPage tab="explore" /></ProtectedRoute>} />

              {/* Blood Bank Routes */}
              <Route path="/blood-bank" element={<ProtectedRoute roles={['BLOOD_BANK', 'ADMIN']}><BloodBankDashboardPage tab="inventory" /></ProtectedRoute>} />
              <Route path="/blood-bank/requests" element={<ProtectedRoute roles={['BLOOD_BANK', 'ADMIN']}><BloodBankDashboardPage tab="requests" /></ProtectedRoute>} />
              <Route path="/blood-bank/forecast" element={<ProtectedRoute roles={['BLOOD_BANK', 'ADMIN']}><BloodBankDashboardPage tab="forecast" /></ProtectedRoute>} />
              <Route path="/blood-bank/history" element={<ProtectedRoute roles={['BLOOD_BANK', 'ADMIN']}><BloodBankDashboardPage tab="history" /></ProtectedRoute>} />

              {/* NGO Routes */}
              <Route path="/ngo" element={<ProtectedRoute roles={['NGO', 'ADMIN']}><NgoDashboardPage tab="overview" /></ProtectedRoute>} />
              <Route path="/ngo/camps" element={<ProtectedRoute roles={['NGO', 'ADMIN']}><NgoDashboardPage tab="camps" /></ProtectedRoute>} />
              <Route path="/ngo/volunteers" element={<ProtectedRoute roles={['NGO', 'ADMIN']}><NgoDashboardPage tab="volunteers" /></ProtectedRoute>} />
              <Route path="/ngo/campaigns" element={<ProtectedRoute roles={['NGO', 'ADMIN']}><NgoDashboardPage tab="campaigns" /></ProtectedRoute>} />
              <Route path="/ngo/partnerships" element={<ProtectedRoute roles={['NGO', 'ADMIN']}><NgoDashboardPage tab="partnerships" /></ProtectedRoute>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}
