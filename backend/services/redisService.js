/**
 * Redis Service para Cache de Performance
 * SURF Telecom Dashboard v3.0 - Otimização de Performance Backend
 * 
 * Funcionalidades:
 * - Conexão Redis robusta com retry
 * - Cache hierárquico com TTL inteligente
 * - Invalidação automática e manual
 * - Monitoramento de performance
 * - Fallback gracioso quando Redis offline
 * 
 * @author Engenheiro de Software Sênior
 * @version 3.0
 */

const Redis = require('redis');

class RedisService {
  constructor() {
    this.client = null;
    this.isConnected = false;
    this.retryCount = 0;
    this.maxRetries = 5;
    this.retryDelay = 1000; // 1 second
    
    // Configurações de cache OTIMIZADAS para performance máxima
    this.cacheConfig = {
      dashboard: {
        ttl: 60, // 60 segundos - aumentado para menos requests
        prefix: 'dashboard:realtime:'
      },
      kpi: {
        ttl: 120, // 2 minutos - dados críticos mas estáveis
        prefix: 'kpi:metrics:'
      },
      aggregated: {
        ttl: 900, // 15 minutos - dados agregados mudam pouco
        prefix: 'aggregated:5min:'
      },
      health: {
        ttl: 30, // 30 segundos - health mais frequente
        prefix: 'health:status:'
      },
      // Novos tipos para performance enterprise
      unified_live: {
        ttl: 30, // 30 segundos - dados S3 live
        prefix: 'unified:live:'
      },
      unified_database: {
        ttl: 300, // 5 minutos - dados database
        prefix: 'unified:db:'
      },
      systems_meta: {
        ttl: 3600, // 1 hora - metadados de sistemas
        prefix: 'systems:meta:'
      },
      // Tipos adicionais para corrigir validação de cache
      endpoint: {
        ttl: 300, // 5 minutos - cache de endpoints específicos
        prefix: 'endpoint:'
      },
      'kpi:realtime': {
        ttl: 120, // 2 minutos - KPI realtime data
        prefix: 'kpi:realtime:'
      },
      // Corrigir problemas de cache específicos identificados nos logs
      'dashboard:JSCP': {
        ttl: 300,
        prefix: 'dashboard:'
      },
      'dashboard:USSD': {
        ttl: 300,
        prefix: 'dashboard:'
      },
      'dashboard:MPU': {
        ttl: 300,
        prefix: 'dashboard:'
      },
      'dashboard:JMG': {
        ttl: 300,
        prefix: 'dashboard:'
      },
      'kpi-realtime': {
        ttl: 30,
        prefix: 'kpi:realtime:'
      },
      'health:JSCP': {
        ttl: 30,
        prefix: 'health:'
      },
      'health:USSD': {
        ttl: 30,
        prefix: 'health:'
      },
      'health:MPU': {
        ttl: 30,
        prefix: 'health:'
      },
      'health:JMG': {
        ttl: 30,
        prefix: 'health:'
      },
      'endpoint:/api/v3/dashboard/JSCP': {
        ttl: 300,
        prefix: 'endpoint:'
      },
      'endpoint:/api/v3/dashboard/USSD': {
        ttl: 300,
        prefix: 'endpoint:'
      },
      'endpoint:/api/v3/dashboard/MPU': {
        ttl: 300,
        prefix: 'endpoint:'
      },
      'endpoint:/api/v3/dashboard/JMG': {
        ttl: 300,
        prefix: 'endpoint:'
      },
      'endpoint:/api/metrics/kpi/health': {
        ttl: 30,
        prefix: 'endpoint:'
      }
    };
    
    this.initialize();
  }

  async initialize() {
    try {
      // Configurações do cliente Redis
      this.client = Redis.createClient({
        host: process.env.REDIS_HOST || 'localhost',
        port: process.env.REDIS_PORT || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
        db: process.env.REDIS_DB || 0,
        retryDelayOnFailover: 100,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 3,
        retryDelayOnClusterDown: 300,
        lazyConnect: true,
        showFriendlyErrorStack: process.env.NODE_ENV !== 'production'
      });

      // Event listeners para monitoramento
      this.client.on('connect', () => {
        console.log('🔗 Redis: Conectando...');
      });

      this.client.on('ready', () => {
        console.log('✅ Redis: Conexão estabelecida e pronta para uso');
        this.isConnected = true;
        this.retryCount = 0;
      });

      this.client.on('error', (error) => {
        console.error('❌ Redis: Erro de conexão:', error.message);
        this.isConnected = false;
        this.handleConnectionError(error);
      });

      this.client.on('end', () => {
        console.log('🔚 Redis: Conexão encerrada');
        this.isConnected = false;
      });

      this.client.on('reconnecting', () => {
        console.log('🔄 Redis: Tentando reconectar...');
      });

      // Conectar ao Redis
      await this.client.connect();
      
    } catch (error) {
      console.error('❌ Redis: Falha na inicialização:', error.message);
      this.handleConnectionError(error);
    }
  }

  async handleConnectionError(error) {
    if (this.retryCount < this.maxRetries) {
      this.retryCount++;
      console.log(`🔄 Redis: Tentativa de reconexão ${this.retryCount}/${this.maxRetries} em ${this.retryDelay}ms`);
      
      setTimeout(() => {
        this.initialize();
      }, this.retryDelay * this.retryCount); // Backoff exponencial
    } else {
      console.warn('⚠️  Redis: Máximo de tentativas excedido. Operando sem cache.');
      this.isConnected = false;
    }
  }

  /**
   * Gera chave de cache hierárquica
   */
  generateKey(type, identifier, params = {}) {
    const config = this.cacheConfig[type];
    if (!config) {
      // Fallback para tipos dinâmicos - usar configuração genérica
      console.warn(`⚠️  Redis: Tipo de cache não configurado: ${type}, usando fallback`);
      return `${type}:${identifier}`;
    }
    
    const baseKey = `${config.prefix}${identifier}`;
    
    // Adicionar parâmetros à chave para evitar conflitos
    if (Object.keys(params).length > 0) {
      const paramsString = Object.entries(params)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => `${key}:${value}`)
        .join(':');
      return `${baseKey}:${paramsString}`;
    }
    
    return baseKey;
  }

  /**
   * Armazenar dados no cache
   */
  async set(type, identifier, data, customTtl = null, params = {}) {
    if (!this.isConnected || !this.client) {
      console.warn('⚠️  Redis: Cache indisponível, dados não armazenados');
      return false;
    }

    try {
      const key = this.generateKey(type, identifier, params);
      const configTtl = this.cacheConfig[type]?.ttl || 300; // Default 5 minutes
      const rawTtl = customTtl || configTtl;

      // Ensure TTL is a positive integer
      const safeTtl = Math.max(1, Math.floor(Number(rawTtl) || 60));

      const serializedData = JSON.stringify({
        data,
        timestamp: Date.now(),
        ttl: safeTtl,
        type,
        identifier
      });

      await this.client.setEx(key, safeTtl, serializedData);
      console.log(`📦 Redis: Cache definido para ${key} (TTL: ${safeTtl}s)`);
      return true;

    } catch (error) {
      console.error('❌ Redis: Erro ao definir cache:', error.message);
      return false;
    }
  }

  /**
   * Recuperar dados do cache
   */
  async get(type, identifier, params = {}) {
    if (!this.isConnected || !this.client) {
      console.warn('⚠️  Redis: Cache indisponível, retornando null');
      return null;
    }

    try {
      const key = this.generateKey(type, identifier, params);
      const cachedData = await this.client.get(key);
      
      if (!cachedData) {
        console.log(`🚫 Redis: Cache miss para ${key}`);
        return null;
      }

      const parsed = JSON.parse(cachedData);
      console.log(`✅ Redis: Cache hit para ${key} (age: ${Date.now() - parsed.timestamp}ms)`);
      return parsed.data;
      
    } catch (error) {
      console.error('❌ Redis: Erro ao recuperar cache:', error.message);
      return null;
    }
  }

  /**
   * Invalidar cache específico
   */
  async invalidate(type, identifier, params = {}) {
    if (!this.isConnected || !this.client) {
      return false;
    }

    try {
      const key = this.generateKey(type, identifier, params);
      const result = await this.client.del(key);
      console.log(`🗑️  Redis: Cache invalidado para ${key}`);
      return result > 0;
      
    } catch (error) {
      console.error('❌ Redis: Erro ao invalidar cache:', error.message);
      return false;
    }
  }

  /**
   * Invalidar cache por padrão (usando wildcards)
   */
  async invalidatePattern(pattern) {
    if (!this.isConnected || !this.client) {
      return false;
    }

    try {
      const keys = await this.client.keys(pattern);
      if (keys.length === 0) {
        console.log(`🔍 Redis: Nenhuma chave encontrada para padrão ${pattern}`);
        return true;
      }

      const result = await this.client.del(keys);
      console.log(`🗑️  Redis: ${result} chaves invalidadas para padrão ${pattern}`);
      return true;
      
    } catch (error) {
      console.error('❌ Redis: Erro ao invalidar por padrão:', error.message);
      return false;
    }
  }

  /**
   * Limpar todo o cache
   */
  async flush() {
    if (!this.isConnected || !this.client) {
      return false;
    }

    try {
      await this.client.flushDb();
      console.log('🧹 Redis: Todo o cache foi limpo');
      return true;
      
    } catch (error) {
      console.error('❌ Redis: Erro ao limpar cache:', error.message);
      return false;
    }
  }

  /**
   * Estatísticas do cache
   */
  async getStats() {
    if (!this.isConnected || !this.client) {
      return {
        connected: false,
        error: 'Redis não conectado'
      };
    }

    try {
      const info = await this.client.info('memory');
      const dbSize = await this.client.dbSize();
      
      return {
        connected: this.isConnected,
        dbSize,
        memoryInfo: this.parseRedisInfo(info),
        uptime: Date.now() - (this.connectionTime || Date.now()),
        retryCount: this.retryCount
      };
      
    } catch (error) {
      return {
        connected: false,
        error: error.message
      };
    }
  }

  /**
   * Parsear informações do Redis
   */
  parseRedisInfo(info) {
    const lines = info.split('\r\n');
    const result = {};
    
    lines.forEach(line => {
      if (line && line.includes(':')) {
        const [key, value] = line.split(':');
        result[key] = isNaN(value) ? value : parseInt(value);
      }
    });
    
    return result;
  }

  /**
   * Health check do Redis
   */
  async healthCheck() {
    try {
      if (!this.isConnected || !this.client) {
        return {
          status: 'down',
          latency: null,
          error: 'Redis não conectado'
        };
      }

      const start = Date.now();
      await this.client.ping();
      const latency = Date.now() - start;

      return {
        status: 'up',
        latency: `${latency}ms`,
        connected: this.isConnected
      };
      
    } catch (error) {
      return {
        status: 'down',
        latency: null,
        error: error.message
      };
    }
  }

  /**
   * Set com TTL - Método compatível com unified API
   */
  async setWithTTL(key, data, ttlSeconds) {
    if (!this.isConnected || !this.client) {
      console.warn('⚠️  Redis: Cache indisponível, dados não armazenados');
      return false;
    }

    try {
      // Ensure TTL is a positive integer
      const safeTtl = Math.max(1, Math.floor(Number(ttlSeconds) || 60));

      const serializedData = JSON.stringify({
        data,
        timestamp: Date.now(),
        ttl: safeTtl
      });

      await this.client.setEx(key, safeTtl, serializedData);
      console.log(`📦 Redis: Cache definido para ${key} (TTL: ${safeTtl}s)`);
      return true;

    } catch (error) {
      console.error('❌ Redis: Erro ao definir cache:', error.message);
      return false;
    }
  }

  /**
   * Get com fallback - Método compatível com unified API
   */
  async getWithFallback(key) {
    if (!this.isConnected || !this.client) {
      console.warn('⚠️  Redis: Cache indisponível, retornando null');
      return null;
    }

    try {
      const cachedData = await this.client.get(key);
      
      if (!cachedData) {
        console.log(`🚫 Redis: Cache miss para ${key}`);
        return null;
      }

      const parsed = JSON.parse(cachedData);
      console.log(`✅ Redis: Cache hit para ${key} (age: ${Date.now() - parsed.timestamp}ms)`);
      return parsed.data;
      
    } catch (error) {
      console.error('❌ Redis: Erro ao recuperar cache:', error.message);
      return null;
    }
  }

  /**
   * Get raw data without parsing - compatibility method
   */
  async getRaw(key) {
    if (!this.isConnected || !this.client) {
      console.warn('⚠️  Redis: Cache indisponível, retornando null');
      return null;
    }

    try {
      const cachedData = await this.client.get(key);

      if (!cachedData) {
        console.log(`🚫 Redis: Cache miss para ${key}`);
        return null;
      }

      return cachedData; // Return raw data without JSON parsing

    } catch (error) {
      console.error('❌ Redis: Erro ao recuperar cache raw:', error.message);
      return null;
    }
  }

  /**
   * Fechar conexão graciosamente
   */
  async disconnect() {
    if (this.client) {
      try {
        await this.client.quit();
        console.log('👋 Redis: Desconectado graciosamente');
      } catch (error) {
        console.error('❌ Redis: Erro ao desconectar:', error.message);
        if (this.client) {
          this.client.disconnect();
        }
      }
    }

    this.isConnected = false;
    this.client = null;
  }
}

// Instância singleton do serviço Redis
const redisService = new RedisService();

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('🛑 Redis: Recebido SIGINT, desconectando...');
  await redisService.disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('🛑 Redis: Recebido SIGTERM, desconectando...');
  await redisService.disconnect();
  process.exit(0);
});

module.exports = redisService;