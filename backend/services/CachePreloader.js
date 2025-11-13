/**
 * CACHE PRELOADER SERVICE v1.0
 *
 * Sistema inteligente de preloading de cache para Dashboard Realtime
 * - Precarrega dados de 24h para todos os sistemas (JSCP, USSD, MPU, JMG)
 * - Executa em background sem impacto na performance
 * - Otimizado para timeRanges críticos: 1h, 3h, 6h, 12h, 24h
 */

const redisService = require('./redisService');
const { mysqlQuery } = require('../config/database');

class CachePreloader {
  constructor() {
    this.systems = ['jscp', 'ussd', 'mpu', 'jmg'];
    this.criticalTimeRanges = ['1h', '3h', '6h', '12h', '24h'];
    this.nodeMap = {
      jscp: ['node-a', 'node-c'],
      jmg: ['node-a', 'node-c'],
      ussd: ['node-a'],
      mpu: ['node-c']
    };
    this.isPreloading = false;
    this.stats = {
      totalPreloaded: 0,
      cacheHits: 0,
      errors: 0,
      lastRun: null
    };
  }

  /**
   * SMART PRELOADING - Precarrega dados críticos em background
   */
  async preloadCriticalData() {
    if (this.isPreloading) {
      console.log('🔄 [CACHE-PRELOAD] Already running, skipping...');
      return;
    }

    this.isPreloading = true;
    const startTime = Date.now();

    console.log('🚀 [CACHE-PRELOAD] Starting intelligent cache preloading...');

    try {
      let preloadCount = 0;

      // Preload para cada sistema e timeRange crítico
      for (const system of this.systems) {
        for (const timeRange of this.criticalTimeRanges) {
          try {
            const nodes = this.nodeMap[system].join(',');
            const cacheKey = `preload:${system}:${timeRange}:${nodes}`;

            // Verificar se já existe no cache
            const existing = await redisService.get('dashboard', system, {
              timeRange,
              nodes,
              cache: 'true'
            });

            if (!existing) {
              // Precarregar dados do banco
              const data = await this.fetchSystemData(system, timeRange, this.nodeMap[system]);

              if (data && data.length > 0) {
                // Cache com TTL longo para preload
                const TTL = this.getPreloadTTL(timeRange);
                await redisService.set('dashboard', system, {
                  system,
                  data,
                  meta: {
                    recordCount: data.length,
                    preloaded: true,
                    timeRange,
                    nodes: this.nodeMap[system]
                  }
                }, TTL, { timeRange, nodes, cache: 'true' });

                preloadCount++;
                console.log(`✅ [CACHE-PRELOAD] ${system}/${timeRange}: ${data.length} records (TTL: ${TTL}s)`);
              }
            } else {
              console.log(`📦 [CACHE-PRELOAD] ${system}/${timeRange}: Already cached`);
            }

            // Micro-delay para não sobrecarregar
            await new Promise(resolve => setTimeout(resolve, 10));

          } catch (err) {
            console.error(`❌ [CACHE-PRELOAD] Error preloading ${system}/${timeRange}:`, err.message);
            this.stats.errors++;
          }
        }
      }

      this.stats.totalPreloaded += preloadCount;
      this.stats.lastRun = new Date();
      const duration = Date.now() - startTime;

      console.log(`🎯 [CACHE-PRELOAD] Completed: ${preloadCount} systems preloaded in ${duration}ms`);

    } catch (error) {
      console.error('💥 [CACHE-PRELOAD] Critical error:', error);
    } finally {
      this.isPreloading = false;
    }
  }

  /**
   * Buscar dados do sistema otimizado para preload
   */
  async fetchSystemData(systemName, timeRange, nodes) {
    const timeMap = {
      '1h': 1, '3h': 3, '6h': 6, '12h': 12, '24h': 24
    };

    const hours = timeMap[timeRange] || 1;
    const endTime = new Date();
    const startTime = new Date(endTime.getTime() - (hours * 60 * 60 * 1000));

    const nodeFilter = nodes.map(node => `'${node}'`).join(',');

    // Query otimizada para preload (menos detalhes, mais velocidade)
    const query = `
      SELECT
        timestamp_bucket as time_bucket,
        node_source,
        metric_name,
        metric_unit,
        AVG(avg_value) as avg_value,
        MIN(min_value) as min_value,
        MAX(max_value) as max_value,
        COUNT(*) as sample_count
      FROM kpi_metrics_aggregated_1min
      WHERE system_name = ?
        AND timestamp_bucket BETWEEN ? AND ?
        AND node_source IN (${nodeFilter})
        AND metric_name IN ('performance', 'idp', 'ccr', 'cca', 'reu-connect', 'reu-reject')
      GROUP BY timestamp_bucket, node_source, metric_name, metric_unit
      ORDER BY timestamp_bucket DESC, node_source, metric_name
      LIMIT 5000
    `;

    try {
      const results = await mysqlQuery(query, [systemName, startTime, endTime]);
      return results || [];
    } catch (error) {
      console.error(`[CACHE-PRELOAD] Database error for ${systemName}:`, error.message);
      return [];
    }
  }

  /**
   * TTL otimizado para preload baseado no timeRange
   */
  getPreloadTTL(timeRange) {
    const TTL_MAP = {
      '1h': 600,    // 10min (dados frescos)
      '3h': 1800,   // 30min
      '6h': 3600,   // 1h
      '12h': 7200,  // 2h
      '24h': 14400  // 4h (dados estáveis)
    };
    return TTL_MAP[timeRange] || 600;
  }

  /**
   * Iniciar preloading automático
   */
  startAutoPreload(intervalMinutes = 10) {
    console.log(`🔄 [CACHE-PRELOAD] Auto-preload started (every ${intervalMinutes} minutes)`);

    // Primeira execução imediata
    setTimeout(() => this.preloadCriticalData(), 5000);

    // Execuções periódicas
    setInterval(() => {
      this.preloadCriticalData();
    }, intervalMinutes * 60 * 1000);
  }

  /**
   * Obter estatísticas do preloader
   */
  getStats() {
    return {
      ...this.stats,
      isRunning: this.isPreloading,
      systemsCount: this.systems.length,
      timeRangesCount: this.criticalTimeRanges.length,
      totalCombinations: this.systems.length * this.criticalTimeRanges.length
    };
  }

  /**
   * Limpar cache de preload (manutenção)
   */
  async clearPreloadCache() {
    try {
      await redisService.deletePattern('dashboard:*');
      console.log('🗑️ [CACHE-PRELOAD] Cache cleared successfully');
      this.stats.totalPreloaded = 0;
    } catch (error) {
      console.error('❌ [CACHE-PRELOAD] Error clearing cache:', error);
    }
  }
}

// Singleton instance
const cachePreloader = new CachePreloader();

module.exports = cachePreloader;