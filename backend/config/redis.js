const Redis = require('redis');
require('dotenv').config();

class RedisCache {
  constructor() {
    this.client = null;
    this.isConnected = false;
    this.hitCount = 0;
    this.missCount = 0;
    this.errorCount = 0;
    this.lastConnectAttempt = null;
    
    // Configuration
    this.config = {
      host: process.env.REDIS_HOST || 'localhost',
      port: process.env.REDIS_PORT || 6379,
      password: process.env.REDIS_PASSWORD || null,
      db: process.env.REDIS_DB || 0,
      
      // Connection settings
      connectTimeout: 5000,
      commandTimeout: 3000,
      retryDelayOnFailover: 500,
      maxRetriesPerRequest: 2,
      lazyConnect: true,
      
      // Memory optimization
      maxmemory: process.env.REDIS_MAXMEMORY || '512mb',
      maxmemoryPolicy: 'allkeys-lru'
    };
    
    // TTL configurations for different data types
    this.ttlConfig = {
      // Real-time KPI data - short TTL for freshness
      'kpi:realtime': 30,           // 30 seconds
      'kpi:health': 60,             // 1 minute 
      'kpi:comparison': 300,        // 5 minutes
      
      // System metrics - medium TTL
      'metrics:systems': 600,       // 10 minutes
      'metrics:diagnostics': 300,   // 5 minutes
      
      // Legacy endpoints - longer TTL since data changes less
      'legacy:jscp': 120,          // 2 minutes
      'legacy:ussd': 120,          // 2 minutes
      'legacy:mpu': 120,           // 2 minutes
      'legacy:jmg': 120,           // 2 minutes
      'legacy:pts': 3600,          // 1 hour (daily data)
      
      // Aggregated/calculated data - longer TTL
      'aggregated': 900,           // 15 minutes
      'calculated': 600,           // 10 minutes
      
      // User auth and sessions
      'auth:session': 3600,        // 1 hour
      'auth:user': 1800,          // 30 minutes
      
      // Default fallback
      'default': 300              // 5 minutes
    };
  }

  // Initialize Redis connection
  async init() {
    try {
      console.log(`[REDIS] Connecting to Redis at ${this.config.host}:${this.config.port}...`);
      this.lastConnectAttempt = new Date();

      this.client = Redis.createClient({
        socket: {
          host: this.config.host,
          port: this.config.port,
          connectTimeout: this.config.connectTimeout,
          commandTimeout: this.config.commandTimeout
        },
        password: this.config.password,
        database: this.config.db,
        lazyConnect: this.config.lazyConnect,
        
        // Retry strategy
        retry_strategy: (options) => {
          if (options.error && options.error.code === 'ECONNREFUSED') {
            console.error('[REDIS] Server connection refused');
            return new Error('Redis server connection refused');
          }
          if (options.total_retry_time > 1000 * 30) { // 30 seconds
            console.error('[REDIS] Retry time exhausted');
            return new Error('Redis retry time exhausted');
          }
          if (options.attempt > 3) {
            console.error('[REDIS] Max retry attempts reached');
            return undefined;
          }
          // Exponential backoff: 2^attempt * 100ms
          return Math.min(options.attempt * 100, 3000);
        }
      });

      // Event handlers
      this.client.on('connect', () => {
        console.log('[REDIS] ✅ Connected successfully');
        this.isConnected = true;
      });

      this.client.on('ready', async () => {
        console.log('[REDIS] ✅ Ready for commands');
        await this.configureMemoryPolicy();
        await this.setupMonitoring();
      });

      this.client.on('error', (error) => {
        console.error('[REDIS] ❌ Error:', error.message);
        this.isConnected = false;
        this.errorCount++;
      });

      this.client.on('end', () => {
        console.log('[REDIS] ⚠️  Connection ended');
        this.isConnected = false;
      });

      this.client.on('reconnecting', () => {
        console.log('[REDIS] 🔄 Reconnecting...');
      });

      // Connect to Redis
      await this.client.connect();
      
      return this.client;
    } catch (error) {
      console.error('[REDIS] ❌ Failed to initialize:', error.message);
      this.isConnected = false;
      throw error;
    }
  }

  // Configure Redis memory policy for optimal cache performance
  async configureMemoryPolicy() {
    try {
      await this.client.configSet('maxmemory', this.config.maxmemory);
      await this.client.configSet('maxmemory-policy', this.config.maxmemoryPolicy);
      
      console.log(`[REDIS] Memory policy configured: ${this.config.maxmemory} with ${this.config.maxmemoryPolicy}`);
    } catch (error) {
      console.error('[REDIS] Warning: Could not configure memory policy:', error.message);
    }
  }

  // Setup monitoring and statistics
  async setupMonitoring() {
    try {
      // Clear old stats
      await this.client.del('cache:stats');
      
      // Initialize stats
      const initialStats = {
        start_time: new Date().toISOString(),
        hits: 0,
        misses: 0,
        errors: 0,
        total_requests: 0,
        hit_ratio: 0,
        avg_response_time: 0
      };
      
      await this.client.hSet('cache:stats', initialStats);
      console.log('[REDIS] ✅ Monitoring initialized');
    } catch (error) {
      console.error('[REDIS] Warning: Could not setup monitoring:', error.message);
    }
  }

  // Generate cache key with consistent pattern
  generateKey(prefix, params = {}) {
    const keyParts = [prefix];
    
    // Sort parameters for consistent key generation
    const sortedParams = Object.keys(params).sort().map(key => {
      const value = Array.isArray(params[key]) ? params[key].sort().join(',') : params[key];
      return `${key}:${value}`;
    });
    
    if (sortedParams.length > 0) {
      keyParts.push(sortedParams.join('|'));
    }
    
    // Add minute-based timestamp for time-sensitive data
    if (prefix.includes('realtime') || prefix.includes('health')) {
      const minute = Math.floor(Date.now() / (60 * 1000)); // Current minute
      keyParts.push(`t:${minute}`);
    }
    
    return keyParts.join(':');
  }

  // Get TTL for specific cache type
  getTTL(key) {
    // Find matching TTL configuration
    for (const [pattern, ttl] of Object.entries(this.ttlConfig)) {
      if (key.includes(pattern.replace(':', ':'))) {
        return ttl;
      }
    }
    return this.ttlConfig.default;
  }

  // Get data from cache
  async get(key) {
    if (!this.isConnected) {
      console.warn('[REDIS] Cache not available, key:', key);
      this.missCount++;
      return null;
    }

    try {
      const startTime = Date.now();
      const data = await this.client.get(key);
      const responseTime = Date.now() - startTime;
      
      if (data) {
        this.hitCount++;
        await this.updateStats('hit', responseTime);
        console.log(`[REDIS] 🎯 HIT: ${key} (${responseTime}ms)`);
        return JSON.parse(data);
      } else {
        this.missCount++;
        await this.updateStats('miss', responseTime);
        console.log(`[REDIS] ❌ MISS: ${key}`);
        return null;
      }
    } catch (error) {
      console.error(`[REDIS] Error getting key ${key}:`, error.message);
      this.errorCount++;
      await this.updateStats('error');
      return null;
    }
  }

  // Set data in cache
  async set(key, data, customTTL = null) {
    if (!this.isConnected) {
      console.warn('[REDIS] Cache not available for set, key:', key);
      return false;
    }

    try {
      const ttl = customTTL || this.getTTL(key);
      const serializedData = JSON.stringify(data);
      
      // Check data size before caching
      const dataSize = Buffer.byteLength(serializedData, 'utf8');
      if (dataSize > 1024 * 1024) { // 1MB limit per key
        console.warn(`[REDIS] Data too large for key ${key}: ${dataSize} bytes`);
        return false;
      }
      
      await this.client.setEx(key, ttl, serializedData);
      console.log(`[REDIS] ✅ SET: ${key} (TTL: ${ttl}s, Size: ${dataSize} bytes)`);
      return true;
    } catch (error) {
      console.error(`[REDIS] Error setting key ${key}:`, error.message);
      this.errorCount++;
      await this.updateStats('error');
      return false;
    }
  }

  // Delete from cache (for invalidation)
  async del(keyPattern) {
    if (!this.isConnected) return false;

    try {
      let deletedCount = 0;
      
      if (keyPattern.includes('*')) {
        // Pattern-based deletion
        const keys = await this.client.keys(keyPattern);
        if (keys.length > 0) {
          deletedCount = await this.client.del(keys);
        }
      } else {
        // Single key deletion
        deletedCount = await this.client.del(keyPattern);
      }
      
      console.log(`[REDIS] 🗑️  DELETED: ${keyPattern} (${deletedCount} keys)`);
      return deletedCount > 0;
    } catch (error) {
      console.error(`[REDIS] Error deleting pattern ${keyPattern}:`, error.message);
      return false;
    }
  }

  // Invalidate cache for specific system/node updates
  async invalidateBySystem(system, nodeSource = null) {
    if (!this.isConnected) return false;

    try {
      const patterns = [
        `kpi:realtime:*${system}*`,
        `kpi:health:*`,
        `metrics:*${system}*`,
        `legacy:${system}:*`
      ];
      
      if (nodeSource) {
        patterns.push(`*:${system}:*${nodeSource}*`);
      }
      
      let totalDeleted = 0;
      for (const pattern of patterns) {
        const keys = await this.client.keys(pattern);
        if (keys.length > 0) {
          totalDeleted += await this.client.del(keys);
        }
      }
      
      console.log(`[REDIS] 🔄 INVALIDATED: ${system}${nodeSource ? `/${nodeSource}` : ''} (${totalDeleted} keys)`);
      return totalDeleted;
    } catch (error) {
      console.error(`[REDIS] Error invalidating ${system}:`, error.message);
      return 0;
    }
  }

  // Update cache statistics
  async updateStats(type, responseTime = 0) {
    if (!this.isConnected) return;

    try {
      const multi = this.client.multi();
      
      if (type === 'hit') {
        multi.hIncrBy('cache:stats', 'hits', 1);
        multi.hIncrBy('cache:stats', 'total_requests', 1);
      } else if (type === 'miss') {
        multi.hIncrBy('cache:stats', 'misses', 1); 
        multi.hIncrBy('cache:stats', 'total_requests', 1);
      } else if (type === 'error') {
        multi.hIncrBy('cache:stats', 'errors', 1);
      }
      
      if (responseTime > 0) {
        // Update average response time (simple moving average)
        multi.hIncrBy('cache:stats', 'total_response_time', responseTime);
      }
      
      await multi.exec();
    } catch (error) {
      // Don't log stats errors to avoid spam
    }
  }

  // Get cache statistics
  async getStats() {
    if (!this.isConnected) {
      return {
        status: 'disconnected',
        hits: this.hitCount,
        misses: this.missCount,
        errors: this.errorCount,
        hit_ratio: this.hitCount > 0 ? (this.hitCount / (this.hitCount + this.missCount) * 100).toFixed(2) : '0.00'
      };
    }

    try {
      const stats = await this.client.hGetAll('cache:stats');
      const totalRequests = parseInt(stats.total_requests) || 0;
      const hits = parseInt(stats.hits) || 0;
      const misses = parseInt(stats.misses) || 0;
      const errors = parseInt(stats.errors) || 0;
      const totalResponseTime = parseInt(stats.total_response_time) || 0;
      
      const info = await this.client.info('memory');
      const memoryMatch = info.match(/used_memory:(\d+)/);
      const usedMemory = memoryMatch ? parseInt(memoryMatch[1]) : 0;
      
      return {
        status: 'connected',
        connection_uptime: this.lastConnectAttempt ? Math.floor((Date.now() - this.lastConnectAttempt.getTime()) / 1000) : 0,
        
        // Request statistics
        total_requests: totalRequests,
        hits: hits,
        misses: misses,
        errors: errors,
        hit_ratio: totalRequests > 0 ? ((hits / totalRequests) * 100).toFixed(2) : '0.00',
        
        // Performance statistics
        avg_response_time: hits > 0 ? (totalResponseTime / hits).toFixed(2) : '0.00',
        
        // Memory statistics
        used_memory_bytes: usedMemory,
        used_memory_mb: (usedMemory / (1024 * 1024)).toFixed(2),
        
        // Configuration
        max_memory: this.config.maxmemory,
        memory_policy: this.config.maxmemoryPolicy
      };
    } catch (error) {
      console.error('[REDIS] Error getting stats:', error.message);
      return { status: 'error', error: error.message };
    }
  }

  // Health check
  async healthCheck() {
    if (!this.client) return { status: 'not_initialized' };

    try {
      const start = Date.now();
      await this.client.ping();
      const latency = Date.now() - start;
      
      return {
        status: 'healthy',
        latency_ms: latency,
        connected: this.isConnected,
        uptime: this.lastConnectAttempt ? Math.floor((Date.now() - this.lastConnectAttempt.getTime()) / 1000) : 0
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        connected: false
      };
    }
  }

  // Graceful shutdown
  async close() {
    try {
      if (this.client) {
        await this.client.quit();
        console.log('[REDIS] ✅ Connection closed gracefully');
      }
    } catch (error) {
      console.error('[REDIS] Error during shutdown:', error.message);
    }
  }
}

// Create singleton instance
const redisCache = new RedisCache();

module.exports = redisCache;