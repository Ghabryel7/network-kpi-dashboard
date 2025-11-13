import { Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../contexts/PermissionsContext';

// Components
import Layout from './Layout';
import Login from './Login';
import ProtectedRoute from './ProtectedRoute';
import RBACProtectedRoute, { AdminOnly, GestaoOnly, AnalistaOnly, RequirePermission } from './RBACProtectedRoute';
import RBACUserManagement from './RBACUserManagement';

// Lazy load pages for better performance
const HomePage = lazy(() => import('../pages/HomePage_Final'));
const SystemDetailsPageGrafana = lazy(() => import('../pages/SystemDetailsPageGrafana'));
const ElementsPage = lazy(() => import('../pages/ElementsPage'));
const UserManagementPage = lazy(() => import('../pages/UserManagementPage'));
const UsuariosPage = lazy(() => import('../pages/UsuariosPage'));
const UserDetailsPage = lazy(() => import('../pages/UserDetailsPage'));
const PerfilPage = lazy(() => import('../pages/PerfilPage'));
const ConfiguracoesPage = lazy(() => import('../pages/ConfiguracoesPage'));
const AjudaPage = lazy(() => import('../pages/AjudaPage'));
const PGWDashboard = lazy(() => import('../pages/PGWDashboard'));

import DashboardLayout from './DashboardLayout';


function AppRoutes() {
  const { token, user, loading, login, logout } = useAuth();
  const { permissions, loading: permissionsLoading } = usePermissions();

  if (loading || (token && permissionsLoading)) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <p>Carregando...</p>
      </div>
    );
  }

  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="text-gray-600 font-medium">Carregando...</p>
        </div>
      </div>
    }>
      <Routes>
      {!token ? (
        <>
          <Route path="/login" element={<Login onLoginSuccess={login} />} />
          <Route path="*" element={<Navigate to="/login" />} />
        </>
      ) : (
        <Route path="/" element={<Layout user={user} onLogout={logout} />}>
          {/* Home - sempre acessível */}
          <Route index element={<HomePage />} />
          
          {/* Dashboard with dual sidebar navigation */}
          <Route 
            path="dashboard" 
            element={
              <RequirePermission permission="dashboard.view">
                <DashboardLayout />
              </RequirePermission>
            }
          >
            {/* Default dashboard redirects to home */}
            <Route index element={<Navigate to="/" />} />
          </Route>
          
          {/* System details dashboard - HomePage pattern */}
          <Route
            path="dashboard/:systemName"
            element={
              <RequirePermission permission="dashboard.view">
                <SystemDetailsPageGrafana />
              </RequirePermission>
            }
          />

          {/* PGW Dashboard - novo elemento de rede */}
          <Route
            path="dashboard/pgw"
            element={
              <RequirePermission permission="dashboard.view">
                <PGWDashboard />
              </RequirePermission>
            }
          />
          
          {/* Elementos/PowerBI - requer permissão powerbi.view */}
          <Route 
            path="elementos" 
            element={
              <RequirePermission permission="powerbi.view">
                <ElementsPage />
              </RequirePermission>
            } 
          />
          
          {/* Gerenciamento de usuários v3 - apenas admins */}
          <Route
            path="usuarios"
            element={
              <AdminOnly>
                <UsuariosPage />
              </AdminOnly>
            }
          />

          {/* Detalhes do usuário - apenas admins */}
          <Route
            path="usuarios/:userId"
            element={
              <AdminOnly>
                <UserDetailsPage />
              </AdminOnly>
            }
          />

          {/* Legacy user management - apenas admins */}
          <Route 
            path="usuarios-legacy" 
            element={
              <AdminOnly>
                <UserManagementPage />
              </AdminOnly>
            } 
          />

          {/* RBAC Management - apenas admins */}
          <Route
            path="rbac"
            element={
              <AdminOnly>
                <RBACUserManagement />
              </AdminOnly>
            }
          />

          {/* Perfil do usuário - acessível a todos usuários logados */}
          <Route
            path="perfil"
            element={<PerfilPage />}
          />

          {/* Configurações - acessível a todos usuários logados */}
          <Route
            path="configuracoes"
            element={<ConfiguracoesPage />}
          />

          {/* Ajuda - acessível a todos usuários logados */}
          <Route
            path="ajuda"
            element={<AjudaPage />}
          />

          <Route path="*" element={<Navigate to="/" />} />
        </Route>
      )}
      </Routes>
    </Suspense>
  );
}

export default AppRoutes;