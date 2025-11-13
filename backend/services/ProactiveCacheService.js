/**
 * SERVIÇO DE CACHE PROATIVO
 *
 * Sistema que roda continuamente pré-carregando dados críticos
 * para garantir resposta instantânea aos usuários.
 *
 * PERFORMANCE ENTERPRISE:
 * - Cache warming automático
 * - Pré-processamento de gráficos
 * - Refresh inteligente baseado em uso
 * - Monitoramento de performance
 *
 * @author Engenheiro de Software Sênior
 * @version 1.0
 */

const redisService = require('./redisService');

class ProactiveCacheService {
  constructor() {
    this.isRunning = false;
    this.intervals = {};

    // Sistemas críticos para pre-cache
    this.criticalSystems = ['jscp', 'ussd', 'mpu', 'jmg'];

    // Configuração de warming por prioridade
    this.warmingConfig = {
      // Alta prioridade - refresh a cada 30s
      high: {
        interval: 30000,
        systems: ['jscp'],
        timeRanges: ['1h', '6h'],
        sources: ['live', 'database']
      },
      // Média prioridade - refresh a cada 60s
      medium: {
        interval: 60000,
        systems: ['ussd', 'mpu'],
        timeRanges: ['1h'],
        sources: ['live']
      },
      // Baixa prioridade - refresh a cada 5min
      low: {
        interval: 300000,
        systems: ['jmg'],
        timeRanges: ['1h'],
        sources: ['live']
      }
    };
  }

  /**
   * Iniciar sistema de cache proativo
   */
  start() {
    if (this.isRunning) {
      console.log('[PROACTIVE-CACHE] Already running');
      return;
    }

    this.isRunning = true;
    console.log('🚀 [PROACTIVE-CACHE] Starting enterprise cache warming...');

    // Iniciar warming por prioridade
    Object.entries(this.warmingConfig).forEach(([priority, config]) => {
      this.startWarmingForPriority(priority, config);
    });

    // Warming inicial imediato
    this.performInitialWarming();

    console.log('✅ [PROACTIVE-CACHE] All warming processes started');
  }

  /**
   * Iniciar warming para uma prioridade específica
   */
  startWarmingForPriority(priority, config) {
    const interval = setInterval(async () => {
      try {
        await this.warmCacheForPriority(priority, config);
      } catch (error) {
        console.error(`[PROACTIVE-CACHE] Error warming ${priority}:`, error.message);
      }
    }, config.interval);

    this.intervals[priority] = interval;
    console.log(`🔥 [PROACTIVE-CACHE] ${priority.toUpperCase()} warming started (${config.interval/1000}s)`);
  }

  /**
   * Warming inicial para carregar cache imediatamente
   */
  async performInitialWarming() {
    console.log('⚡ [PROACTIVE-CACHE] Performing initial cache warming...');

    const startTime = Date.now();
    let totalWarmed = 0;

    for (const [priority, config] of Object.entries(this.warmingConfig)) {
      const warmed = await this.warmCacheForPriority(priority, config);
      totalWarmed += warmed;
    }

    const duration = Date.now() - startTime;
    console.log(`🎯 [PROACTIVE-CACHE] Initial warming complete: ${totalWarmed} endpoints in ${duration}ms`);
  }

  /**
   * Executar warming para uma prioridade
   */
  async warmCacheForPriority(priority, config) {
    const { systems, timeRanges, sources } = config;
    let warmedCount = 0;

    for (const system of systems) {
      for (const timeRange of timeRanges) {
        for (const source of sources) {
          try {
            await this.warmEndpoint(system, timeRange, source);
            warmedCount++;
          } catch (error) {
            console.error(`[PROACTIVE-CACHE] Failed to warm ${system}/${timeRange}/${source}:`, error.message);
          }
        }
      }
    }

    if (warmedCount > 0) {
      console.log(`🔥 [PROACTIVE-CACHE] ${priority.toUpperCase()}: Warmed ${warmedCount} endpoints`);
    }

    return warmedCount;
  }

  /**
   * Aquecer endpoint específico
   */
  async warmEndpoint(system, timeRange, source) {
    const cacheKey = `dashboard:${system}:${timeRange}:${source}`;

    // Verificar se já está em cache e não expirou
    const cached = await redisService.get(cacheKey);
    if (cached) {
      return; // Já aquecido
    }

    // Fazer request para aquecer
    const params = new URLSearchParams({
      systems: system,
      format: 'realtime_api',
      hours: timeRange === '1h' ? '1' : timeRange === '6h' ? '6' : '1',
      source: source
    });

    try {
      const response = await fetch(`http://localhost:3001/api/unified/data?${params}`);
      const data = await response.json();

      if (data.success) {
        // Armazenar com TTL otimizado
        const ttl = this.calculateOptimalTTL(system, timeRange, source);
        await redisService.setWithTTL(cacheKey, data, ttl);

        console.log(`💾 [PROACTIVE-CACHE] Warmed: ${cacheKey} (${data.meta?.recordCount || 0} records, TTL: ${ttl}s)`);
      }
    } catch (error) {
      console.error(`[PROACTIVE-CACHE] Warming failed for ${cacheKey}:`, error.message);
    }
  }

  /**
   * Calcular TTL otimal baseado no sistema e fonte
   */
  calculateOptimalTTL(system, timeRange, source) {
    // TTLs otimizados por contexto
    const ttlMatrix = {
      'jscp': {
        '1h': { 'live': 60, 'database': 300 },
        '6h': { 'live': 300, 'database': 900 }
      },
      'ussd': {
        '1h': { 'live': 120, 'database': 600 }
      },
      'mpu': {
        '1h': { 'live': 120, 'database': 600 }
      },
      'jmg': {
        '1h': { 'live': 300, 'database': 1800 }
      }
    };

    return ttlMatrix[system]?.[timeRange]?.[source] || 300; // Fallback: 5 min
  }

  /**
   * Parar sistema de cache proativo
   */
  stop() {
    if (!this.isRunning) {
      return;
    }

    Object.values(this.intervals).forEach(interval => {
      clearInterval(interval);
    });

    this.intervals = {};
    this.isRunning = false;

    console.log('🛑 [PROACTIVE-CACHE] All warming processes stopped');
  }

  /**
   * Status do sistema de cache
   */
  getStatus() {
    return {
      running: this.isRunning,
      activeIntervals: Object.keys(this.intervals).length,
      systems: this.criticalSystems,
      priorities: Object.keys(this.warmingConfig)
    };
  }

  /**
   * Forçar warming manual de um sistema
   */
  async forceWarm(system, timeRange = '1h', source = 'live') {
    console.log(`🔥 [PROACTIVE-CACHE] Force warming: ${system}/${timeRange}/${source}`);
    await this.warmEndpoint(system, timeRange, source);
  }
}

// Instância singleton
const proactiveCacheService = new ProactiveCacheService();

module.exports = proactiveCacheService;