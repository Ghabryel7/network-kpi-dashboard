import { createContext, useContext, useState, useEffect } from 'react';
import { API_BASE_URL } from '../config/api';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [token, setTokenState] = useState(localStorage.getItem('access_token'));
  const [user, setUser] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (token) {
      try {
        // Decodificar token JWT (pegar o payload)
        const parts = token.split('.');
        if (parts.length === 3) {
          // É um JWT válido - decodificar o payload (segunda parte)
          const payload = parts[1];
          // Adicionar padding se necessário
          const paddedPayload = payload + '='.repeat((4 - payload.length % 4) % 4);
          const decodedToken = JSON.parse(atob(paddedPayload));
          console.log('[AUTH] Token JWT decodificado:', decodedToken);

          // Verificar se o token está expirado
          if (decodedToken.exp) {
            const now = Math.floor(Date.now() / 1000); // timestamp em segundos
            if (decodedToken.exp < now) {
              console.warn('[AUTH] Token expirado - fazendo logout');
              localStorage.removeItem('access_token');
              setTokenState(null);
              setUser(null);
              setPermissions([]);
              setLoading(false);
              return;
            }
          }

          // Extrair informações RBAC do token
          setUser({
            id: decodedToken.userId,
            userId: decodedToken.userId,
            username: decodedToken.username,
            role: decodedToken.role,
            roleId: decodedToken.roleId,
            hierarchyLevel: decodedToken.hierarchyLevel,
            permissions: decodedToken.permissions || []
          });

          setPermissions(decodedToken.permissions || []);
        } else {
          // Token não é JWT - compatibilidade com sistema antigo
          const decodedToken = JSON.parse(atob(token));
          console.log('[AUTH] Token base64 decodificado:', decodedToken);
          setUser(decodedToken);
          setPermissions(decodedToken.permissions || []);
        }
      } catch (error) {
        console.error('Erro ao decodificar token:', error);
        console.log('Token problemático:', token);
        // Token inválido - limpar e fazer logout
        localStorage.removeItem('access_token');
        setTokenState(null);
        setUser(null);
        setPermissions([]);
      }
    }
    setLoading(false);
  }, [token]);

  const login = (newToken, userData = null) => {
    console.log('[AUTH] Fazendo login com token:', newToken);
    localStorage.setItem('access_token', newToken);
    setTokenState(newToken);
    
    // Se temos dados do usuário, usar diretamente
    if (userData) {
      console.log('[AUTH] Dados do usuário:', userData);
      setUser(userData);
      setPermissions(userData.permissions || []);
    }
    
    console.log('[AUTH] Login realizado com sucesso');
  };

  const logout = async () => {
    try {
      console.log('[AUTH] Fazendo logout');
      
      // Chamar endpoint de logout no backend (opcional)
      if (token) {
        await fetch(`${API_BASE_URL}/api/auth/logout`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }).catch(() => {
          // Ignorar erros de logout no servidor
        });
      }
    } finally {
      // Sempre limpar o estado local
      localStorage.removeItem('access_token');
      setTokenState(null);
      setUser(null);
      setPermissions([]);
    }
  };

  const isAuthenticated = () => {
    return !!token && !!user;
  };

  const hasPermission = (permission) => {
    if (!user) return false;
    
    // Admin tem todas as permissões
    if (user.role === 'admin') return true;
    
    return permissions.includes(permission);
  };

  const hasAnyPermission = (permissionsList) => {
    if (!user) return false;
    
    // Admin tem todas as permissões
    if (user.role === 'admin') return true;
    
    return permissionsList.some(permission => permissions.includes(permission));
  };

  const hasRole = (role) => {
    if (!user) return false;
    return user.role === role;
  };

  const isAdmin = () => hasRole('admin');
  const isGestao = () => hasRole('gestao');
  const isAnalista = () => hasRole('analista');

  const refreshUserData = async () => {
    if (!token) return;

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const data = await response.json();
        setUser(data.user);
        setPermissions(data.user.permissions || []);
      }
    } catch (error) {
      console.error('Erro ao atualizar dados do usuário:', error);
    }
  };

  // Escutar evento de logout disparado por erros 401
  useEffect(() => {
    const handleAuthLogout = (event) => {
      console.log('[AUTH] Logout disparado por evento:', event.detail);
      logout();
    };

    window.addEventListener('auth:logout', handleAuthLogout);

    return () => {
      window.removeEventListener('auth:logout', handleAuthLogout);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const value = {
    token,
    user,
    permissions,
    loading,
    login,
    logout, 
    isAuthenticated,
    hasPermission,
    hasAnyPermission,
    hasRole,
    isAdmin,
    isGestao,
    isAnalista,
    refreshUserData
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};