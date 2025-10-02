import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { TraceProvider } from './contexts/TraceContext';
import { RefreshProvider } from './contexts/RefreshContext';
import { isSupabaseConfigured } from './services/supabase';
import ConfigurationNotice from './components/ConfigurationNotice';

import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import InventoryPage from './pages/InventoryPage';
import InvoicesPage from './pages/InvoicesPage';
import ExpensesPage from './pages/ExpensesPage';
import CustomersPage from './pages/CustomersPage';
import ProfilePage from './pages/ProfilePage';
import MainLayout from './components/layout/MainLayout';
import MobileLayout from './components/layout/MobileLayout';
import InvoiceEditor from './pages/InvoiceEditor';
import ReportsPage from './pages/ReportsPage';
import TasksPage from './pages/TasksPage'; 
import QuotesPage from './pages/QuotesPage';
import QuoteEditor from './pages/QuoteEditor';
import AppointmentsPage from './pages/AppointmentsPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import TeamPage from './pages/TeamPage';
import VisitsPage from './pages/VisitsPage';
import VisitEditor from './pages/VisitEditor';
import CustomerDetailPage from './pages/CustomerDetailPage';
import DispatcherPage from './pages/DispatcherPage';


// A wrapper for routes that require authentication
const PrivateRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { session, loading, profile } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-16 h-16 border-4 border-dashed rounded-full animate-spin border-primary-600"></div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/auth" replace />;
  }

  // Choose the layout based on the user's role
  const Layout = profile?.role === 'field_service_employee' ? MobileLayout : MainLayout;

  return <Layout>{children}</Layout>;
};

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route 
        path="/" 
        element={<PrivateRoute><DashboardPage /></PrivateRoute>} 
      />
       <Route 
        path="/inventory" 
        element={<PrivateRoute><InventoryPage /></PrivateRoute>} 
      />
      <Route 
        path="/invoices" 
        element={<PrivateRoute><InvoicesPage /></PrivateRoute>} 
      />
       <Route 
        path="/invoices/new" 
        element={<PrivateRoute><InvoiceEditor /></PrivateRoute>} 
      />
      <Route 
        path="/invoices/edit/:id" 
        element={<PrivateRoute><InvoiceEditor /></PrivateRoute>} 
      />
        <Route 
        path="/quotes" 
        element={<PrivateRoute><QuotesPage /></PrivateRoute>} 
      />
      <Route 
        path="/quotes/new" 
        element={<PrivateRoute><QuoteEditor /></PrivateRoute>} 
      />
      <Route 
        path="/quotes/edit/:id" 
        element={<PrivateRoute><QuoteEditor /></PrivateRoute>} 
      />
      <Route 
        path="/customers" 
        element={<PrivateRoute><CustomersPage /></PrivateRoute>} 
      />
      <Route 
        path="/customers/:id" 
        element={<PrivateRoute><CustomerDetailPage /></PrivateRoute>} 
      />
       <Route 
        path="/expenses" 
        element={<PrivateRoute><ExpensesPage /></PrivateRoute>} 
      />
       <Route 
        path="/reports" 
        element={<PrivateRoute><ReportsPage /></PrivateRoute>} 
      />
      <Route 
        path="/tasks" 
        element={<PrivateRoute><TasksPage /></PrivateRoute>} 
      />
      <Route 
        path="/dispatcher" 
        element={<PrivateRoute><DispatcherPage /></PrivateRoute>} 
      />
      <Route 
        path="/appointments" 
        element={<PrivateRoute><AppointmentsPage /></PrivateRoute>} 
      />
       <Route 
        path="/visits" 
        element={<PrivateRoute><VisitsPage /></PrivateRoute>} 
      />
      <Route 
        path="/visits/new" 
        element={<PrivateRoute><VisitEditor /></PrivateRoute>} 
      />
      <Route 
        path="/visits/edit/:id" 
        element={<PrivateRoute><VisitEditor /></PrivateRoute>} 
      />
      <Route 
        path="/profile" 
        element={<PrivateRoute><ProfilePage /></PrivateRoute>} 
      />
      <Route 
        path="/team" 
        element={<PrivateRoute><TeamPage /></PrivateRoute>} 
      />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}


function App() {
  // Check if Supabase is configured before rendering the app
  if (!isSupabaseConfigured) {
    return <ConfigurationNotice />;
  }

  return (
    <LanguageProvider>
      <HashRouter>
        <TraceProvider>
          <RefreshProvider>
            <AuthProvider>
              <AppRoutes />
            </AuthProvider>
          </RefreshProvider>
        </TraceProvider>
      </HashRouter>
    </LanguageProvider>
  );
}

export default App;
