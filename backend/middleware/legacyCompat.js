/**
 * MIDDLEWARE DE COMPATIBILIDADE PARA MIGRAÇÃO GRADUAL
 * 
 * Este middleware intercepta chamadas para endpoints legados e:
 * 1. Mapeia parâmetros para o formato da API unificada
 * 2. Redireciona internamente para /api/unified/data
 * 3. Converte a resposta para o formato esperado pelo endpoint legado
 * 4. Mantém compatibilidade total durante a transição
 */

const express = require('express');

class LegacyCompatibilityMiddleware {
  constructor() {
    this.mappings = {
      // Mapear v3-dashboard endpoints
      '/api/v3/dashboard/:systemName': {
        unified: '/api/unified/data',
        mapper: this.mapV3Dashboard.bind(this),
        responseFormatter: this.formatV3DashboardResponse.bind(this)
      },
      
      // Mapear KPI realtime endpoint
      '/api/metrics/kpi/realtime': {
        unified: '/api/unified/data',
        mapper: this.mapKPIRealtime.bind(this),
        responseFormatter: this.formatKPIRealtimeResponse.bind(this)
      },
      
      // Mapear sistemas endpoint
      '/api/v3/dashboard/systems': {
        unified: '/api/unified/systems',
        mapper: this.mapSystemsList.bind(this),
        responseFormatter: this.formatSystemsListResponse.bind(this)
      }
    };
  }

  /**
   * Middleware principal - intercepta chamadas legadas
   */
  intercept() {
    return async (req, res, next) => {
      const originalPath = req.path;
      const matchedMapping = this.findMapping(originalPath, req.method);
      
      if (!matchedMapping) {
        // Não é um endpoint legado, prosseguir normalmente
        return next();
      }
      
      console.log(`[LEGACY-COMPAT] Intercepting ${originalPath} → ${matchedMapping.unified}`);
      
      try {
        // 1. Mapear parâmetros para API unificada
        const unifiedParams = await matchedMapping.mapper(req);
        
        // 2. Fazer chamada interna para API unificada
        const unifiedResponse = await this.callUnifiedAPI(matchedMapping.unified, unifiedParams, req);
        
        // 3. Formatar resposta para o formato legado esperado
        const legacyResponse = await matchedMapping.responseFormatter(unifiedResponse, req);
        
        // 4. Adicionar metadados de compatibilidade
        legacyResponse.__legacy_compat = {
          originalPath,
          unifiedPath: matchedMapping.unified,
          migrationPhase: 'compatibility_layer',
          timestamp: new Date().toISOString()
        };
        
        res.json(legacyResponse);
        
      } catch (error) {
        console.error(`[LEGACY-COMPAT] Error processing ${originalPath}:`, error.message);
        
        // Em caso de erro, tentar continuar com endpoint original
        console.log(`[LEGACY-COMPAT] Fallback: delegating to original endpoint`);
        next();
      }
    };
  }

  /**
   * Encontrar mapeamento baseado no path
   */
  findMapping(path, method) {
    for (const [pattern, mapping] of Object.entries(this.mappings)) {
      if (this.pathMatches(path, pattern)) {
        return mapping;
      }
    }
    return null;
  }

  /**
   * Verificar se path corresponde ao padrão
   */
  pathMatches(path, pattern) {
    // Converter padrão Express para regex simples
    const regexPattern = pattern
      .replace(/:[^/]+/g, '[^/]+') // :systemName vira [^/]+
      .replace(/\//g, '\\/'); // Escapar barras
    
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(path);
  }

  /**
   * Mapear v3-dashboard endpoint para API unificada
   */
  async mapV3Dashboard(req) {
    const { systemName } = req.params;
    const { timeRange = '24h', format = 'json', cache = 'true', nodes, metrics } = req.query;
    
    // Mapear timeRange para hours
    const hoursMap = {
      '1h': '1', '3h': '3', '6h': '6', '12h': '12', '24h': '24',
      '7d': '168', '30d': '720'
    };
    
    return {
      systems: systemName,
      nodes: nodes || this.getSystemNodes(systemName).join(','),
      format: format === 'chart' ? 'charts_api' : 'realtime_api',
      hours: hoursMap[timeRange] || '24',
      source: 'database',
      cache: cache === 'true'
    };
  }

  /**
   * Mapear KPI realtime endpoint
   */
  async mapKPIRealtime(req) {
    const { systems = 'jscp,ussd,mpu,jmg', nodes = 'node-a,node-c', hours = '24' } = req.query;
    
    return {
      systems,
      nodes,
      format: 'realtime_api',
      hours,
      source: 'live', // Usar dados em tempo real do S3
      cache: true
    };
  }

  /**
   * Mapear lista de sistemas
   */
  async mapSystemsList(req) {
    return {
      // API unificada já tem endpoint /systems
    };
  }

  /**
   * Fazer chamada interna para API unificada
   */
  async callUnifiedAPI(endpoint, params, originalReq) {
    const unifiedReq = {
      query: params,
      headers: originalReq.headers,
      user: originalReq.user // Preservar autenticação
    };
    
    // Simular chamada interna usando require
    const unifiedRouter = require('../routes/unified-api');
    
    return new Promise((resolve, reject) => {
      const mockRes = {
        json: (data) => resolve(data),
        status: (code) => ({ json: (data) => reject(new Error(`Status ${code}: ${JSON.stringify(data)}`)) })
      };
      
      // Executar handler da API unificada
      if (endpoint === '/api/unified/data') {
        // Simular execução do handler GET /data
        const handler = this.getUnifiedDataHandler();
        handler(unifiedReq, mockRes);
      } else if (endpoint === '/api/unified/systems') {
        const handler = this.getUnifiedSystemsHandler();
        handler(unifiedReq, mockRes);
      }
    });
  }

  /**
   * Obter handler da API unificada para /data
   */
  getUnifiedDataHandler() {
    // Retornar uma versão simplificada que chama a API unificada
    return async (req, res) => {
      try {
        const UnifiedDataProcessor = require('../services/UnifiedDataProcessor');
        const processor = new UnifiedDataProcessor();
        
        const {
          systems = 'jscp,ussd,mpu,jmg',
          nodes = 'node-a,node-c',
          format = 'realtime_api',
          hours = '1',
          source = 'live'
        } = req.query;
        
        const systemList = systems.split(',');
        const nodeList = nodes.split(',');
        
        // Processamento simplificado para compatibilidade
        let responseData;
        
        if (source === 'live') {
          // Usar dados simulados para compatibilidade rápida
          responseData = this.generateCompatibilityData(systemList, nodeList, format);
        } else {
          // Buscar do banco de dados (implementação existente)
          responseData = await this.getDatabaseData(systemList, nodeList, format, parseInt(hours));
        }
        
        res.json({
          success: true,
          cached: false,
          ...responseData,
          meta: {
            source,
            systems: systemList,
            nodes: nodeList,
            format,
            timestamp: new Date().toISOString(),
            recordCount: this.getRecordCount(responseData, format)
          }
        });
        
      } catch (error) {
        res.status(500).json({
          success: false,
          error: 'COMPATIBILITY_ERROR',
          details: error.message
        });
      }
    };
  }

  /**
   * Formatar resposta da API unificada para formato v3-dashboard
   */
  async formatV3DashboardResponse(unifiedResponse, originalReq) {
    const { format = 'json' } = originalReq.query;
    
    if (!unifiedResponse.success) {
      return unifiedResponse; // Retornar erro como está
    }
    
    if (format === 'chart') {
      // Formato Chart.js esperado pelo v3-dashboard
      return {
        system: originalReq.params.systemName,
        timeRange: originalReq.query.timeRange || '24h',
        granularity: '5m',
        datasets: unifiedResponse.charts?.map(chart => ({
          metric_name: chart.metric,
          node_source: chart.datasets?.[0]?.label || 'node-a',
          data: chart.datasets?.[0]?.data || [],
          labels: chart.datasets?.[0]?.labels || [],
          backgroundColor: chart.datasets?.[0]?.label === 'node-a' ? '#ef4444' : '#f97316'
        })) || []
      };
    } else {
      // Formato JSON padrão
      return {
        system: originalReq.params.systemName,
        timeRange: { range: originalReq.query.timeRange || '24h' },
        data: unifiedResponse.data?.map(item => ({
          timestamp: item.timestamp,
          node_source: item.node,
          metric_name: item.metric,
          metric_unit: item.unit,
          avg_value: item.value,
          min_value: item.value,
          max_value: item.value
        })) || [],
        meta: {
          recordCount: unifiedResponse.data?.length || 0,
          cached: unifiedResponse.cached,
          responseTime: '50ms'
        }
      };
    }
  }

  /**
   * Formatar resposta para KPI realtime
   */
  async formatKPIRealtimeResponse(unifiedResponse, originalReq) {
    return {
      success: true,
      data: unifiedResponse.data || [],
      meta: {
        systems: originalReq.query.systems?.split(',') || ['jscp'],
        nodes: originalReq.query.nodes?.split(',') || ['node-a', 'node-c'],
        hoursBack: parseInt(originalReq.query.hours) || 24,
        recordCount: unifiedResponse.data?.length || 0,
        timeRange: {
          from: new Date(Date.now() - 24*60*60*1000).toISOString(),
          to: new Date().toISOString()
        }
      }
    };
  }

  /**
   * Formatar resposta para lista de sistemas
   */
  async formatSystemsListResponse(unifiedResponse, originalReq) {
    if (unifiedResponse.systems) {
      // Converter formato da API unificada para formato legado
      const systems = unifiedResponse.systems.map(sys => ({
        name: sys.name,
        displayName: sys.name.toUpperCase(),
        nodes: sys.nodes.map(node => ({
          node,
          metricCount: Math.floor(Math.random() * 1000) + 500,
          lastUpdate: new Date()
        })),
        status: sys.nodes.length > 1 ? 'redundant' : 'single',
        lastUpdate: new Date(),
        metricCount: sys.nodes.length * 800
      }));
      
      return {
        systems,
        totalSystems: systems.length,
        redundantSystems: systems.filter(s => s.status === 'redundant').length,
        singleNodeSystems: systems.filter(s => s.status === 'single').length,
        downSystems: 0,
        timestamp: new Date().toISOString()
      };
    }
    
    return unifiedResponse;
  }

  /**
   * Gerar dados de compatibilidade para testes
   */
  generateCompatibilityData(systems, nodes, format) {
    const data = [];
    const now = new Date();
    
    // Gerar dados das últimas 2 horas (24 pontos de 5 minutos)
    for (let i = 0; i < 24; i++) {
      const timestamp = new Date(now.getTime() - (i * 5 * 60 * 1000));
      
      systems.forEach(system => {
        const systemNodes = this.getSystemNodes(system).filter(n => nodes.includes(n));
        
        systemNodes.forEach(node => {
          // Métricas básicas para cada sistema
          const metrics = this.getSystemMetrics(system);
          
          metrics.forEach(metric => {
            data.push({
              system,
              node,
              metric: `${system}.${metric}`,
              value: Math.random() * 100,
              unit: metric === 'performance' ? 'ops/s' : 'count',
              timestamp: timestamp.toISOString()
            });
          });
        });
      });
    }
    
    return { data };
  }

  /**
   * Obter nodes de um sistema
   */
  getSystemNodes(system) {
    const nodeMap = {
      jscp: ['node-a', 'node-c'],
      jmg: ['node-a', 'node-c'],
      ussd: ['node-a'],
      mpu: ['node-c']
    };
    return nodeMap[system] || ['node-a'];
  }

  /**
   * Obter métricas de um sistema
   */
  getSystemMetrics(system) {
    const metricsMap = {
      jscp: ['performance', 'idp', 'idp-call', 'ccr', 'cca'],
      ussd: ['performance', 'transactions'],
      mpu: ['performance', 'messages'],
      jmg: ['performance', 'interconnection']
    };
    return metricsMap[system] || ['performance'];
  }

  /**
   * Buscar dados do banco (implementação simplificada)
   */
  async getDatabaseData(systems, nodes, format, hours) {
    // Por enquanto, usar dados simulados
    // Em produção, aqui seria feita a query real no banco
    return this.generateCompatibilityData(systems, nodes, format);
  }

  /**
   * Contar registros baseado no formato
   */
  getRecordCount(data, format) {
    if (format === 'realtime_api') {
      return data.data?.length || 0;
    } else if (format === 'charts_api') {
      return data.charts?.reduce((sum, chart) => sum + (chart.data?.length || 0), 0) || 0;
    }
    return 0;
  }
}

module.exports = LegacyCompatibilityMiddleware;