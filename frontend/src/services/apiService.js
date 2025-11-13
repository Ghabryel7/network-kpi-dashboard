/**
 * SERVIÇO DE API SIMPLIFICADO
 *
 * Interface única e otimizada para acessar dados do dashboard.
 * Remove complexidade desnecessária do sistema Legacy/Unified.
 */

import { apiRequest } from '../utils/api';

class ApiService {
  constructor() {
    console.log('[API-SERVICE] Simplified API service initialized');
  }

  /**
   * Obter dados do dashboard do sistema
   */
  async getDashboardData(systemName, options = {}) {
    const {
      timeRange = '24h', // Realtime dashboard com dados atuais
      nodes = null,
      format = 'json',
      cache = true
    } = options;

    const params = new URLSearchParams({
      timeRange,
      cache: cache.toString()
    });

    if (nodes) {
      params.append('nodes', nodes);
    }

    const response = await apiRequest(`/api/v3/dashboard/${systemName}?${params}`);
    return response.json();
  }

  /**
   * Obter dados KPI em tempo real
   */
  async getKPIRealtimeData(options = {}) {
    const {
      systems = 'jscp,ussd,mpu,jmg',
      nodes = 'node-a,node-c',
      hours = 48 // Realtime KPI com dados atuais
    } = options;

    // Use optimized v3 API with cache
    const params = new URLSearchParams({
      timeRange: `${hours}h`,
      nodes,
      cache: 'true'
    });

    const response = await apiRequest(`/api/v3/metrics/kpi/realtime?systems=${systems}&nodes=${nodes}&hours=${hours}`);
    return response.json();
  }

  /**
   * Obter lista de sistemas
   */
  async getSystemsList() {
    const response = await apiRequest('/api/v3/dashboard/systems');
    return response.json();
  }

  /**
   * Status da API (sempre otimizada)
   */
  getApiStatus() {
    return {
      mode: 'OPTIMIZED',
      version: 'v3',
      cache: true,
      performance: 'HIGH'
    };
  }
}

// Instância singleton
const apiService = new ApiService();

export default apiService;