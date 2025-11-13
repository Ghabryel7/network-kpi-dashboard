/**
 * SURF TELECOM - UNIFIED CACHE MIDDLEWARE v4.0
 * 
 * CONSOLIDAÇÃO: Unifica 4 estratégias de cache fragmentadas
 * 
 * ANTES: redisService + cache middleware + parquet cache + historical cache
 * DEPOIS: unifiedCache middleware - estratégia única e otimizada
 * 
 * FEATURES:
 * - Cache hierárquico por tipo de dados
 * - TTL inteligente baseado na natureza dos dados
 * - Invalidação automática e manual
 * - Fallback gracioso quando cache indisponível
 * - Métricas de performance integradas
 * - Compatibilidade com todos os endpoints existentes
 */

const redisService = require('../services/redisService');

class UnifiedCacheMiddleware {
  constructor() {
    this.hitCount = 0;
    this.missCount = 0;
    this.errorCount = 0;
    
    // Configurações de cache centralizadas por tipo de endpoint
    this.cacheConfig = {
      // Dados em tempo real - TTL baixo
      'realtime': {
        ttl: 30,    // 30 segundos
        keyPrefix: 'realtime',
        headers: { 'Cache-Control': 'public, max-age=30' }
      },
      
      // Dashboard data - TTL médio
      'dashboard': {
        ttl: 60,    // 1 minuto
        keyPrefix: 'dashboard',
        headers: { 'Cache-Control': 'public, max-age=60' }
      },
      
      // Dados históricos - TTL alto
      'historical': {
        ttl: 300,   // 5 minutos
        keyPrefix: 'historical',
        headers: { 'Cache-Control': 'public, max-age=300' }
      },
      
      // APIs unificadas - TTL dinâmico
      'unified': {
        ttl: 60,    // 1 minuto (padrão)
        keyPrefix: 'unified',
        headers: { 'Cache-Control': 'public, max-age=60' }
      },
      
      // Dados agregados - TTL longo
      'aggregated': {
        ttl: 600,   // 10 minutos
        keyPrefix: 'aggregated',
        headers: { 'Cache-Control': 'public, max-age=600' }
      },
      
      // Health checks - TTL baixo
      'health': {
        ttl: 15,    // 15 segundos
        keyPrefix: 'health',
        headers: { 'Cache-Control': 'public, max-age=15' }
      },
      
      // Configurações estáticas - TTL muito longo
      'static': {
        ttl: 3600,  // 1 hora
        keyPrefix: 'static',
        headers: { 'Cache-Control': 'public, max-age=3600' }
      }
    };
  }

  /**
   * MIDDLEWARE PRINCIPAL - Factory function que cria middleware específico
   */
  create(cacheType = 'dashboard', options = {}) {
    return async (req, res, next) => {
      try {
        const config = this.cacheConfig[cacheType];
        if (!config) {
          console.warn(`⚠️  UnifiedCache: Tipo de cache desconhecido: ${cacheType}`);
          return next();
        }

        // Gerar chave de cache única baseada na request
        const cacheKey = this.generateCacheKey(req, config.keyPrefix, options);
        
        // Tentar recuperar do cache
        const cachedData = await this.getCachedResponse(cacheKey);
        
        if (cachedData) {
          // Cache HIT
          this.hitCount++;
          console.log(`✅ UnifiedCache: HIT ${cacheKey}`);
          
          // Adicionar headers de cache
          res.set(config.headers);
          res.set('X-Cache', 'HIT');
          res.set('X-Cache-Key', cacheKey);
          
          return res.json(cachedData);
        }
        
        // Cache MISS - interceptar response para cachear
        const originalJson = res.json;
        
        res.json = async (data) => {
          try {
            // Cachear apenas responses de sucesso
            if (res.statusCode === 200 && data) {
              const ttl = this.calculateTTL(cacheType, req, options);
              await this.setCachedResponse(cacheKey, data, ttl);
              
              console.log(`📦 UnifiedCache: CACHED ${cacheKey} (TTL: ${ttl}s)`);
              
              // Headers indicando cache miss
              res.set('X-Cache', 'MISS');
              res.set('X-Cache-Key', cacheKey);
            }
            
            // Adicionar headers de cache mesmo em miss
            res.set(config.headers);
            
          } catch (error) {
            this.errorCount++;
            console.error('❌ UnifiedCache: Erro ao cachear response:', error.message);
          }
          
          // Chamar método original
          originalJson.call(res, data);
        };
        
        this.missCount++;
        next();
        
      } catch (error) {
        this.errorCount++;
        console.error('❌ UnifiedCache: Erro no middleware:', error.message);
        next();
      }
    };
  }

  /**
   * GERAÇÃO DE CHAVES - Cria chaves únicas e consistentes
   */
  generateCacheKey(req, prefix, options = {}) {
    const { url, query, headers, params } = req;
    
    // Componentes da chave
    const keyComponents = [
      prefix,
      this.sanitizePath(url),
      this.serializeQuery(query),
      this.extractRelevantHeaders(headers, options.headerKeys || []),
      this.serializeParams(params)
    ].filter(Boolean);
    
    // Aplicar custom key generator se fornecido
    if (options.keyGenerator && typeof options.keyGenerator === 'function') {
      return options.keyGenerator(req, keyComponents.join(':'));
    }
    
    return keyComponents.join(':');
  }

  sanitizePath(url) {
    // Remove query string e sanitiza
    return url.split('?')[0].replace(/[^a-zA-Z0-9\/\-_]/g, '');
  }

  serializeQuery(query) {
    if (!query || Object.keys(query).length === 0) return '';
    
    // Ordenar chaves para consistência
    const sortedQuery = Object.keys(query)
      .sort()
      .map(key => `${key}=${encodeURIComponent(query[key])}`)
      .join('&');
    
    return sortedQuery;
  }

  serializeParams(params) {
    if (!params || Object.keys(params).length === 0) return '';
    
    return Object.keys(params)
      .sort()
      .map(key => `${key}=${params[key]}`)
      .join('&');
  }

  extractRelevantHeaders(headers, headerKeys) {
    if (headerKeys.length === 0) return '';
    
    return headerKeys
      .map(key => headers[key.toLowerCase()])
      .filter(Boolean)
      .join('|');
  }

  /**
   * CACHE OPERATIONS - Abstração sobre redisService
   */
  async getCachedResponse(key) {
    try {
      return await redisService.getWithFallback(key);
    } catch (error) {
      console.error('❌ UnifiedCache: Erro ao recuperar cache:', error.message);
      return null;
    }
  }

  async setCachedResponse(key, data, ttl) {
    try {
      return await redisService.setWithTTL(key, data, ttl);
    } catch (error) {
      console.error('❌ UnifiedCache: Erro ao definir cache:', error.message);
      return false;
    }
  }

  /**
   * TTL CALCULATION - Calcula TTL dinâmico baseado no contexto
   */
  calculateTTL(cacheType, req, options = {}) {
    const config = this.cacheConfig[cacheType];
    let baseTTL = config.ttl;
    
    // TTL customizado via options
    if (options.ttl) {
      return options.ttl;
    }
    
    // TTL dinâmico baseado na query
    if (req.query.source === 'live') {
      baseTTL = Math.min(baseTTL, 30); // Máximo 30s para dados live
    }
    
    if (req.query.hours) {
      const hours = parseInt(req.query.hours);
      if (hours >= 24) {
        baseTTL = Math.max(baseTTL, 300); // Mínimo 5min para dados históricos
      }
    }
    
    // TTL baseado no horário (menos cache durante horário comercial)
    const hour = new Date().getHours();
    if (hour >= 8 && hour <= 18) {
      baseTTL = Math.floor(baseTTL * 0.8); // Reduzir TTL em 20%
    }
    
    return baseTTL;
  }

  /**
   * INVALIDATION METHODS - Métodos para limpar cache
   */
  async invalidate(pattern) {
    try {
      return await redisService.invalidatePattern(pattern);
    } catch (error) {
      console.error('❌ UnifiedCache: Erro na invalidação:', error.message);
      return false;
    }
  }

  async invalidateByType(cacheType) {
    const config = this.cacheConfig[cacheType];
    if (!config) return false;
    
    return this.invalidate(`${config.keyPrefix}:*`);
  }

  async invalidateBySystem(system) {
    const patterns = [
      `*:systems=${system}:*`,
      `*:system=${system}:*`,
      `*:${system}:*`
    ];
    
    let totalInvalidated = 0;
    for (const pattern of patterns) {
      const result = await this.invalidate(pattern);
      if (result) totalInvalidated++;
    }
    
    return totalInvalidated;
  }

  async flushAll() {
    try {
      return await redisService.flush();
    } catch (error) {
      console.error('❌ UnifiedCache: Erro ao limpar todo cache:', error.message);
      return false;
    }
  }

  /**
   * PERFORMANCE METRICS
   */
  getMetrics() {
    const total = this.hitCount + this.missCount;
    const hitRate = total > 0 ? ((this.hitCount / total) * 100).toFixed(2) : 0;
    
    return {
      hits: this.hitCount,
      misses: this.missCount,
      errors: this.errorCount,
      total,
      hitRate: `${hitRate}%`,
      timestamp: new Date().toISOString()
    };
  }

  resetMetrics() {
    this.hitCount = 0;
    this.missCount = 0;
    this.errorCount = 0;
    console.log('📊 UnifiedCache: Métricas resetadas');
  }

  /**
   * HEALTH CHECK
   */
  async healthCheck() {
    try {
      const testKey = 'health:test:' + Date.now();
      const testData = { test: true, timestamp: Date.now() };
      
      // Testar set
      await this.setCachedResponse(testKey, testData, 10);
      
      // Testar get
      const retrieved = await this.getCachedResponse(testKey);
      
      // Limpar teste
      await redisService.invalidatePattern(testKey);
      
      const isHealthy = retrieved && retrieved.test === true;
      
      return {
        status: isHealthy ? 'healthy' : 'degraded',
        metrics: this.getMetrics(),
        redisHealth: await redisService.healthCheck(),
        lastCheck: new Date().toISOString()
      };
      
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        metrics: this.getMetrics(),
        lastCheck: new Date().toISOString()
      };
    }
  }
}

// Instância singleton
const unifiedCache = new UnifiedCacheMiddleware();

// Export middleware factories
module.exports = {
  // Middleware factories por tipo
  realtime: (options = {}) => unifiedCache.create('realtime', options),
  dashboard: (options = {}) => unifiedCache.create('dashboard', options),
  historical: (options = {}) => unifiedCache.create('historical', options),
  unified: (options = {}) => unifiedCache.create('unified', options),
  aggregated: (options = {}) => unifiedCache.create('aggregated', options),
  health: (options = {}) => unifiedCache.create('health', options),
  static: (options = {}) => unifiedCache.create('static', options),
  
  // Métodos de controle
  invalidate: (pattern) => unifiedCache.invalidate(pattern),
  invalidateByType: (type) => unifiedCache.invalidateByType(type),
  invalidateBySystem: (system) => unifiedCache.invalidateBySystem(system),
  flushAll: () => unifiedCache.flushAll(),
  
  // Métricas e health
  getMetrics: () => unifiedCache.getMetrics(),
  resetMetrics: () => unifiedCache.resetMetrics(),
  healthCheck: () => unifiedCache.healthCheck(),
  
  // Instância para uso avançado
  instance: unifiedCache
};