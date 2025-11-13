import { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from './AuthContext';
import { API_BASE_URL } from '../config/api';

const PermissionsContext = createContext();

export const usePermissions = () => {
  const context = useContext(PermissionsContext);
  if (!context) {
    throw new Error('usePermissions deve ser usado dentro de um PermissionsProvider');
  }
  return context;
};

export const PermissionsProvider = ({ children }) => {
  const { token, user } = useAuth();
  const [permissions, setPermissions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (token && user) {
      loadUserPermissions();
    } else {
      setPermissions(null);
      setLoading(false);
    }
  }, [token, user]);

  const loadUserPermissions = async () => {
    try {
      setLoading(true);
      setError(null);

      if (!user || !token) {
        console.log('[PERMISSIONS] No user or token, skipping permissions load');
        setPermissions(null);
        setLoading(false);
        return;
      }

      console.log('[PERMISSIONS] Loading permissions for user:', user.id || user.userId);

      // Buscar permissões do usuário via API RBAC
      const response = await axios.get(`${API_BASE_URL}/api/rbac/users/${user.id || user.userId}/permissions`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.data.success) {
        const userPermissions = response.data.data;
        
        // Mapear permissões RBAC para estrutura esperada pelo frontend
        const mappedPermissions = {
          success: true,
          permissions: userPermissions.all_permissions,
          accessible_routes: mapPermissionsToRoutes(userPermissions.all_permissions, user.role),
          ui_permissions: mapPermissionsToUI(userPermissions.all_permissions, user.role),
          role: user.role,
          role_info: getRoleDisplayInfo(user.role, user.roleDisplayName),
          detailed_permissions: userPermissions.detailed_permissions,
          grouped_permissions: userPermissions.grouped_permissions
        };

        setPermissions(mappedPermissions);
      } else {
        throw new Error(response.data.error || 'Erro ao carregar permissões');
      }
    } catch (error) {
      console.error('Erro ao carregar permissões:', error);

      // Se erro 401, pode ser problema de token expirado
      if (error.response?.status === 401) {
        console.warn('Token expirado ou inválido, utilizando fallback sem permissões');
        // Definir permissões padrão para não bloquear a interface
        setPermissions({
          success: false,
          permissions: [],
          accessible_routes: ['dashboard'],
          ui_permissions: {},
          role: user?.role || 'guest',
          role_info: { name: 'Visitante', displayName: 'Visitante' },
          grouped_permissions: {}
        });
      } else {
        // localStorage.removeItem('user');
        // window.location.href = '/login';
        // return;
      }
      
      // Fallback: usar permissões do contexto de auth
      if (user) {
        const fallbackPermissions = {
          success: true,
          permissions: user.permissions || [],
          accessible_routes: mapPermissionsToRoutes(user.permissions || [], user.role),
          ui_permissions: mapPermissionsToUI(user.permissions || [], user.role),
          role: user.role,
          role_info: getRoleDisplayInfo(user.role, user.roleDisplayName)
        };
        
        setPermissions(fallbackPermissions);
        setError('Usando permissões em cache');
      } else {
        setError('Erro ao carregar permissões');
        setPermissions(null);
      }
    } finally {
      setLoading(false);
    }
  };

  // Mapear permissões RBAC para rotas acessíveis
  const mapPermissionsToRoutes = (userPermissions, role) => {
    const routes = {};
    
    // Admin tem acesso a tudo
    if (role === 'admin') {
      return {
        settings: true,
        scp_metrics: true,
        historical_data: true,
        historical_reports: true,
        user_management: true,
        dashboard: true,
        powerbi: true,
        profile: true,
        help: true
      };
    }

    // Mapear permissões específicas para rotas
    routes.dashboard = userPermissions.includes('dashboard.view');
    routes.settings = userPermissions.includes('config.view') || userPermissions.includes('config.edit');
    routes.scp_metrics = userPermissions.includes('metrics.view');
    routes.historical_data = userPermissions.includes('metrics.view');
    routes.historical_reports = userPermissions.includes('metrics.export');
    routes.user_management = userPermissions.includes('users.view');
    routes.powerbi = userPermissions.includes('powerbi.view');
    routes.profile = userPermissions.includes('profile.view');
    routes.help = userPermissions.includes('help.view');

    return routes;
  };

  // Mapear permissões RBAC para permissões de UI
  const mapPermissionsToUI = (userPermissions, role) => {
    const ui = {};
    
    // Admin tem todas as permissões de UI
    if (role === 'admin') {
      return {
        view_dashboard: true,
        edit_settings: true,
        manage_users: true,
        export_data: true,
        view_powerbi: true,
        edit_powerbi: true
      };
    }

    ui.view_dashboard = userPermissions.includes('dashboard.view');
    ui.edit_settings = userPermissions.includes('config.edit');
    ui.manage_users = userPermissions.includes('users.manage_roles');
    ui.export_data = userPermissions.includes('metrics.export');
    ui.view_powerbi = userPermissions.includes('powerbi.view');
    ui.edit_powerbi = userPermissions.includes('powerbi.edit');

    return ui;
  };

  // Obter informações de exibição do role
  const getRoleDisplayInfo = (role, displayName) => {
    const roleMap = {
      'admin': { value: 'admin', label: 'Administrador', description: 'Acesso total ao sistema' },
      'gestao': { value: 'gestao', label: 'Gestão', description: 'Acesso gerencial limitado' },
      'analista': { value: 'analista', label: 'Analista', description: 'Acesso de análise' },
      'user': { value: 'user', label: 'Usuário', description: 'Acesso básico' }
    };

    return roleMap[role] || { 
      value: role, 
      label: displayName || role, 
      description: 'Acesso personalizado' 
    };
  };

  // Função para verificar se o usuário tem uma permissão específica
  const hasPermission = (permission) => {
    if (!permissions || !permissions.permissions) return false;
    return permissions.permissions.includes(permission);
  };

  // Função para verificar se o usuário pode acessar uma rota
  const canAccessRoute = (route) => {
    if (!permissions || !permissions.accessible_routes) return false;
    return permissions.accessible_routes[route] === true;
  };

  // Função para verificar permissões da UI
  const hasUIPermission = (uiPermission) => {
    if (!permissions || !permissions.ui_permissions) return false;
    return permissions.ui_permissions[uiPermission] === true;
  };

  // Função para verificar se é admin
  const isAdmin = () => {
    return permissions?.role === 'admin';
  };

  // Função para verificar se pode gerenciar usuários
  const canManageUsers = () => {
    return hasPermission('manage_users');
  };

  // Função para verificar se pode gerar relatórios
  const canGenerateReports = () => {
    return hasPermission('generate_reports');
  };

  // Função para verificar se pode exportar dados
  const canExportData = () => {
    return hasPermission('export_data');
  };

  // Função para verificar se pode acessar configurações
  const canAccessSettings = () => {
    return canAccessRoute('settings');
  };

  // Função para verificar se pode acessar métricas SCP
  const canAccessSCPMetrics = () => {
    return canAccessRoute('scp_metrics');
  };

  // Função para verificar se pode acessar dados históricos
  const canAccessHistoricalData = () => {
    return canAccessRoute('historical_data');
  };

  // Função para verificar se pode acessar dados históricos (simplificado)
  const canAccessHistoricalReports = () => {
    return canAccessRoute('historical_reports');
  };

  // Função para obter informações do cargo
  const getRoleInfo = () => {
    return permissions?.role_info || { value: 'readonly', label: 'Somente Leitura', description: 'Acesso limitado' };
  };

  // Função para obter todas as permissões do usuário
  const getAllPermissions = () => {
    return permissions?.permissions || [];
  };

  // Função para obter todas as rotas acessíveis
  const getAccessibleRoutes = () => {
    return permissions?.accessible_routes || {};
  };

  // Função para obter todas as permissões da UI
  const getUIPermissions = () => {
    return permissions?.ui_permissions || {};
  };

  const value = {
    permissions,
    loading,
    error,
    hasPermission,
    canAccessRoute,
    hasUIPermission,
    isAdmin,
    canManageUsers,
    canGenerateReports,
    canExportData,
    canAccessSettings,
    canAccessSCPMetrics,
    canAccessHistoricalData,
    canAccessHistoricalReports,
    getRoleInfo,
    getAllPermissions,
    getAccessibleRoutes,
    getUIPermissions,
    reloadPermissions: loadUserPermissions
  };

  return (
    <PermissionsContext.Provider value={value}>
      {children}
    </PermissionsContext.Provider>
  );
};