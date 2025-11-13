/**
 * Historical Data Service
 * Mantém dados históricos das últimas 48h em cache
 * Garante continuidade de dados na virada do dia
 */

const { executeQuery } = require('../config/database');
const redisService = require('./redisService');

class HistoricalDataService {
  constructor() {
    this.CACHE_KEY_PREFIX = 'historical:data:';
    this.RETENTION_HOURS = 48;
    this.CACHE_TTL = 3600; // 1 hora de cache
    this.isInitialized = false;
  }

  /**
   * Inicializa o serviço e carrega dados históricos
   */
  async initialize() {
    if (this.isInitialized) return;
    
    try {
      console.log('[HistoricalData] Inicializando serviço de dados históricos...');
      await this.refreshHistoricalCache();
      this.schedulePeriodicRefresh();
      this.isInitialized = true;
      console.log('[HistoricalData] Serviço inicializado com sucesso');
    } catch (error) {
      console.error('[HistoricalData] Erro na inicialização:', error);
    }
  }

  /**
   * Atualiza cache com dados históricos completos
   */
  async refreshHistoricalCache() {
    const startTime = Date.now();
    
    try {
      // Buscar todos os sistemas ativos
      const systems = ['jscp', 'ussd', 'mpu', 'jmg'];
      const nodes = ['node-a', 'node-c'];
      
      for (const system of systems) {
        for (const node of nodes) {
          await this.cacheSystemNodeData(system, node);
        }
      }
      
      const duration = Date.now() - startTime;
      console.log(`[HistoricalData] Cache atualizado em ${duration}ms`);
      
      return true;
    } catch (error) {
      console.error('[HistoricalData] Erro ao atualizar cache:', error);
      return false;
    }
  }

  /**
   * Cache dados de um sistema/node específico
   */
  async cacheSystemNodeData(system, node) {
    const cacheKey = `${this.CACHE_KEY_PREFIX}${system}:${node}`;
    
    try {
      // Buscar dados agregados das últimas 48h
      const aggregatedData = await executeQuery(`
        SELECT 
          system_name,
          node_source,
          metric_name,
          AVG(metric_value) as metric_value,
          metric_unit,
          timestamp_bucket,
          COUNT(*) as sample_count
        FROM kpi_metrics_aggregated_1min
        WHERE system_name = ?
          AND node_source = ?
          AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL ? HOUR)
        GROUP BY system_name, node_source, metric_name, metric_unit, timestamp_bucket
        ORDER BY timestamp_bucket ASC
      `, [system, node, this.RETENTION_HOURS]);

      // Buscar dados raw recentes (última hora) para complementar
      const recentRawData = await executeQuery(`
        SELECT 
          system_name,
          node_source,
          metric_name,
          metric_value,
          metric_unit,
          metric_timestamp as timestamp_bucket,
          1 as sample_count
        FROM kpi_metrics
        WHERE system_name = ?
          AND node_source = ?
          AND metric_timestamp >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
          AND metric_timestamp > IFNULL(
            (SELECT MAX(timestamp_bucket) FROM kpi_metrics_aggregated_1min 
             WHERE system_name = ? AND node_source = ?),
            DATE_SUB(NOW(), INTERVAL 1 HOUR)
          )
        ORDER BY metric_timestamp ASC
      `, [system, node, system, node]);

      // Combinar dados
      const combinedData = {
        system,
        node,
        lastUpdate: new Date().toISOString(),
        dataPoints: aggregatedData.length + recentRawData.length,
        aggregated: aggregatedData,
        recent: recentRawData,
        merged: this.mergeDataSets(aggregatedData, recentRawData)
      };

      // Salvar no cache
      if (redisService && redisService.isConnected) {
        await redisService.setex(cacheKey, this.CACHE_TTL, JSON.stringify(combinedData));
      }

      return combinedData;
    } catch (error) {
      console.error(`[HistoricalData] Erro ao cachear ${system}/${node}:`, error);
      return null;
    }
  }

  /**
   * Mescla dados agregados com dados raw recentes
   */
  mergeDataSets(aggregated, raw) {
    const merged = [...aggregated];
    
    // Adicionar dados raw que não estão cobertos pelos agregados
    if (raw.length > 0 && aggregated.length > 0) {
      const lastAggregatedTime = new Date(aggregated[aggregated.length - 1].timestamp_bucket);
      
      const newRawData = raw.filter(r => 
        new Date(r.timestamp_bucket) > lastAggregatedTime
      );
      
      merged.push(...newRawData);
    } else if (raw.length > 0) {
      // Se não há dados agregados, usar todos os raw
      merged.push(...raw);
    }
    
    // Ordenar por timestamp
    merged.sort((a, b) => 
      new Date(a.timestamp_bucket) - new Date(b.timestamp_bucket)
    );
    
    return merged;
  }

  /**
   * Obtém dados históricos do cache ou banco
   */
  async getHistoricalData(systems, nodes, hours = 24) {
    const results = [];
    
    for (const system of systems) {
      for (const node of nodes) {
        const cacheKey = `${this.CACHE_KEY_PREFIX}${system}:${node}`;
        
        // Tentar obter do cache primeiro
        let data = null;
        if (redisService && redisService.isConnected) {
          const cached = await redisService.get(cacheKey);
          if (cached) {
            data = JSON.parse(cached);
            console.log(`[HistoricalData] Cache hit para ${system}/${node}`);
          }
        }
        
        // Se não há cache, buscar do banco
        if (!data) {
          console.log(`[HistoricalData] Cache miss para ${system}/${node}, buscando do banco`);
          data = await this.cacheSystemNodeData(system, node);
        }
        
        if (data && data.merged) {
          // Filtrar por período solicitado
          const cutoffTime = new Date(Date.now() - hours * 3600 * 1000);
          const filtered = data.merged.filter(d => 
            new Date(d.timestamp_bucket) >= cutoffTime
          );
          
          results.push(...filtered);
        }
      }
    }
    
    return results;
  }

  /**
   * Agenda atualização periódica do cache
   */
  schedulePeriodicRefresh() {
    // Atualizar cache a cada 5 minutos
    setInterval(() => {
      console.log('[HistoricalData] Atualizando cache periódico...');
      this.refreshHistoricalCache();
    }, 5 * 60 * 1000);
  }

  /**
   * Limpa cache antigo
   */
  async clearOldCache() {
    if (!redisService || !redisService.isConnected) return;
    
    try {
      const pattern = `${this.CACHE_KEY_PREFIX}*`;
      const keys = await redisService.keys(pattern);
      
      if (keys && keys.length > 0) {
        await redisService.del(...keys);
        console.log(`[HistoricalData] ${keys.length} chaves de cache removidas`);
      }
    } catch (error) {
      console.error('[HistoricalData] Erro ao limpar cache:', error);
    }
  }
}

// Singleton
const historicalDataService = new HistoricalDataService();

module.exports = historicalDataService;