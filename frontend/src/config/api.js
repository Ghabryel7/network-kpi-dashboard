// Configuração da API baseada no ambiente
const getApiBaseUrl = () => {
  // Em desenvolvimento, usa proxy do Vite (vazio significa usar a mesma origem)
  if (import.meta.env.DEV) {
    return '';
  }
  
  // Em produção, usa variável de ambiente ou fallback para rede interna
  return import.meta.env.VITE_API_BASE_URL || '';
};

export const API_BASE_URL = getApiBaseUrl();

export const API_ENDPOINTS = {
  // Auth endpoints
  AUTH: `/api/auth`,
  LOGIN: `/api/auth/login`,
  REFRESH: `/api/auth/refresh`,
  LOGOUT: `/api/auth/logout`,
  ME: `/api/auth/me`,
  
  // KPI Endpoints
  KPI_HEALTH: `/api/v3/dashboard/all/health`,
  KPI_REALTIME: `/api/metrics/kpi/realtime`,

  // Legacy Metrics endpoints (backward compatibility)
  SYSTEMS: `/api/dashboard/systems`,
  METRICS_JSCP: `/api/v3/dashboard/jscp`,
  METRICS_USSD: `/api/v3/dashboard/ussd`,
  METRICS_MPU: `/api/v3/dashboard/mpu`,
  METRICS_JMG: `/api/v3/dashboard/jmg`,
  METRICS_PTS: `/api/v3/dashboard/pts`,
  METRICS_REALTIME: `/api/metrics/realtime`,
  CLEAR_CACHE: `/api/metrics/clear-cache`,
  
  // Dashboard endpoints
  DASHBOARD_SUMMARY: `/api/dashboard/summary`,
  DASHBOARD_CHARTS: `/api/dashboard/charts`,
  DASHBOARD_KPIS: `/api/dashboard/kpis`,
  
  // System Health endpoints
  SYSTEM_HEALTH: `/api/monitoring/health`,
  SYSTEM_ALERTS: `/api/monitoring/alerts`,
  SYSTEM_OVERVIEW: `/api/dashboard/systems`,
  
  // Health check
  HEALTH: `/health`
};

// Configuração para desenvolvimento vs produção
export const isDevelopment = import.meta.env.DEV;
export const isProduction = import.meta.env.PROD;

console.log(`[API CONFIG] Ambiente: ${isDevelopment ? 'desenvolvimento' : 'produção'}`);
console.log(`[API CONFIG] Base URL: ${API_BASE_URL || 'proxy vite'}`);