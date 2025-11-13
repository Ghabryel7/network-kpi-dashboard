// Interceptor global de fetch para logout automático em 401
export const setupFetchInterceptor = () => {
  const originalFetch = window.fetch;

  window.fetch = async (...args) => {
    const response = await originalFetch(...args);

    // Se recebeu 401 (Unauthorized)
    if (response.status === 401) {
      const url = typeof args[0] === 'string' ? args[0] : args[0].url;

      // Não fazer logout em endpoints específicos
      const skipLogoutEndpoints = ['/api/auth/login', '/api/auth/refresh', '/api/public/'];
      const shouldSkip = skipLogoutEndpoints.some(endpoint => url.includes(endpoint));

      if (!shouldSkip) {
        console.warn('[FETCH INTERCEPTOR] 401 detectado em:', url);

        // Disparar evento de logout
        window.dispatchEvent(new CustomEvent('auth:logout', {
          detail: { reason: '401_unauthorized', url }
        }));
      }
    }

    return response;
  };

  console.log('[FETCH INTERCEPTOR] Interceptor global de fetch configurado');
};
