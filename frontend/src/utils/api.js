// Utilitário para fazer requisições com renovação automática de token
import { API_ENDPOINTS } from '../config/api.js';

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  
  failedQueue = [];
};

export const apiRequest = async (url, options = {}) => {
  const token = localStorage.getItem('access_token');
  
  // Adicionar token às headers se disponível
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  
  const config = {
    ...options,
    headers,
  };
  
  try {
    const response = await fetch(url, config);
    
    // Se recebeu 401, tentar renovar token
    if (response.status === 401 && token) {
      if (isRefreshing) {
        // Se já está renovando, aguardar na fila
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(newToken => {
          config.headers.Authorization = `Bearer ${newToken}`;
          return fetch(url, config);
        });
      }
      
      isRefreshing = true;
      
      try {
        const refreshResponse = await fetch(API_ENDPOINTS.REFRESH, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          }
        });
        
        if (refreshResponse.ok) {
          const data = await refreshResponse.json();
          const newToken = data.access_token;
          
          // Salvar novo token
          localStorage.setItem('access_token', newToken);
          
          // Processar fila de requisições pendentes
          processQueue(null, newToken);
          
          // Repetir requisição original com novo token
          config.headers.Authorization = `Bearer ${newToken}`;
          return fetch(url, config);
        } else {
          // Falha ao renovar token - fazer logout
          localStorage.removeItem('access_token');
          console.warn('Sessão expirada - token não pode ser renovado');

          // Disparar evento customizado para AuthContext fazer logout
          window.dispatchEvent(new CustomEvent('auth:logout', {
            detail: { reason: 'token_expired' }
          }));

          throw new Error('Sessão expirada');
        }
      } catch (error) {
        processQueue(error, null);
        localStorage.removeItem('access_token');
        console.warn('Erro no refresh token');

        // Disparar evento customizado para AuthContext fazer logout
        window.dispatchEvent(new CustomEvent('auth:logout', {
          detail: { reason: 'refresh_failed' }
        }));

        throw error;
      } finally {
        isRefreshing = false;
      }
    }
    
    return response;
  } catch (error) {
    throw error;
  }
};

// Wrapper para GET
export const apiGet = (url, options = {}) => {
  return apiRequest(url, { method: 'GET', ...options });
};

// Wrapper para POST
export const apiPost = (url, data, options = {}) => {
  return apiRequest(url, {
    method: 'POST',
    body: JSON.stringify(data),
    ...options
  });
};

// Wrapper para PUT
export const apiPut = (url, data, options = {}) => {
  return apiRequest(url, {
    method: 'PUT',
    body: JSON.stringify(data),
    ...options
  });
};

// Wrapper para PATCH
export const apiPatch = (url, data, options = {}) => {
  return apiRequest(url, {
    method: 'PATCH',
    body: JSON.stringify(data),
    ...options
  });
};

// Wrapper para DELETE
export const apiDelete = (url, options = {}) => {
  return apiRequest(url, { method: 'DELETE', ...options });
};