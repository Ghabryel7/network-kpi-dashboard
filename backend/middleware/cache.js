const redisCache = require('../config/redis');

/**
 * Redis Cache Middleware for Express Routes
 * Optimized for telecom KPI dashboard with high-frequency polling
 */
class CacheMiddleware {
  constructor() {
    this.enabled = process.env.REDIS_CACHE_ENABLED !== 'false';
    this.defaultTTL = 300; // 5 minutes
    this.maxCacheSize = 1024 * 1024; // 1MB per cached item
  }

  /**
   * Generate cache key for KPI realtime endpoint
   * Most critical endpoint - 95% of traffic
   */
  kpiRealtimeKey(req) {
    const { systems = 'jscp,ussd,mpu,jmg', nodes = 'node-a,node-c', hours = '6', limit = '1000' } = req.query;
    
    return redisCache.generateKey('kpi:realtime', {
      systems: systems.split(',').sort(), // Sort for consistent keys
      nodes: nodes.split(',').sort(),
      hours: parseInt(hours) || 6,
      limit: Math.min(parseInt(limit) || 1000, 5000)
    });
  }

  /**
   * Generate cache key for KPI health endpoint  
   * Critical for dashboard status indicators
   */
  kpiHealthKey(req) {
    return redisCache.generateKey('kpi:health', {
      timestamp: Math.floor(Date.now() / (60 * 1000)) // Round to minute for 1min cache
    });
  }

  /**
   * Generate cache key for KPI comparison endpoint
   */
  kpiComparisonKey(req) {
    const { system, metric_name, hours = '24' } = req.query;
    
    return redisCache.generateKey('kpi:comparison', {
      system,
      metric_name,
      hours: parseInt(hours) || 24
    });
  }

  /**
   * Generate cache key for legacy metrics endpoints
   */
  legacyMetricsKey(req) {
    const system = req.path.split('/').pop(); // Extract system from path
    const { timeframe = '1 HOUR' } = req.query;
    
    return redisCache.generateKey(`legacy:${system}`, {
      timeframe,
      path: req.path
    });
  }

  /**
   * Generate cache key for realtime aggregated endpoint
   */
  realtimeAggregatedKey(req) {
    const { systems = 'jscp,ussd,mpu,jmg' } = req.query;
    
    return redisCache.generateKey('metrics:realtime', {
      systems: systems.split(',').sort()
    });
  }

  /**
   * Middleware factory for different cache strategies
   */
  middleware(keyGenerator, options = {}) {
    const {
      ttl = this.defaultTTL,
      skipCondition = null,
      transformResponse = null,
      enableCompression = false,
      logHits = true
    } = options;

    return async (req, res, next) => {
      // Skip cache if disabled or condition met
      if (!this.enabled || (skipCondition && skipCondition(req))) {
        return next();
      }

      try {
        // Generate cache key
        const cacheKey = keyGenerator(req);
        const startTime = Date.now();

        // Try to get from cache
        const cachedData = await redisCache.get(cacheKey);
        
        if (cachedData) {
          const responseTime = Date.now() - startTime;
          
          if (logHits) {
            console.log(`[CACHE HIT] ${req.path} - ${cacheKey} (${responseTime}ms)`);
          }

          // Transform response if needed
          const responseData = transformResponse ? transformResponse(cachedData) : cachedData;
          
          // Add cache headers
          res.set({
            'X-Cache': 'HIT',
            'X-Cache-Key': cacheKey,
            'X-Cache-Response-Time': `${responseTime}ms`,
            'Cache-Control': `public, max-age=${ttl}`
          });

          return res.json(responseData);
        }

        // Cache miss - continue to route handler
        console.log(`[CACHE MISS] ${req.path} - ${cacheKey}`);
        
        // Intercept response to cache it
        const originalJson = res.json;
        res.json = async function(data) {
          try {
            // Set cache headers
            res.set({
              'X-Cache': 'MISS',
              'X-Cache-Key': cacheKey,
              'Cache-Control': `public, max-age=${ttl}`
            });

            // Cache the response
            const cacheSuccess = await redisCache.set(cacheKey, data, ttl);
            
            if (cacheSuccess) {
              console.log(`[CACHE SET] ${req.path} - ${cacheKey} (TTL: ${ttl}s)`);
            }

            // Send original response
            originalJson.call(this, data);
          } catch (cacheError) {
            console.error(`[CACHE ERROR] ${req.path}:`, cacheError.message);
            // Always send response even if cache fails
            originalJson.call(this, data);
          }
        };

        next();
      } catch (error) {
        console.error(`[CACHE MIDDLEWARE ERROR] ${req.path}:`, error.message);
        // Continue without cache on error
        next();
      }
    };
  }

  /**
   * KPI Realtime middleware - highest priority cache
   * Target: 99% hit ratio, <1ms response time
   */
  kpiRealtime() {
    return this.middleware(this.kpiRealtimeKey.bind(this), {
      ttl: 30, // 30 seconds - balance between freshness and performance
      skipCondition: (req) => {
        // Skip cache for very specific queries or admin users
        return req.query.nocache === 'true' || req.user?.role === 'admin';
      },
      transformResponse: (data) => {
        // Add cache metadata to response
        if (data && data.metadata) {
          data.metadata.cache_hit = true;
          data.metadata.cached_at = new Date().toISOString();
        }
        return data;
      },
      logHits: true
    });
  }

  /**
   * KPI Health middleware - critical for dashboard status
   */
  kpiHealth() {
    return this.middleware(this.kpiHealthKey.bind(this), {
      ttl: 60, // 1 minute - health status can be slightly stale
      logHits: true
    });
  }

  /**
   * KPI Comparison middleware - medium priority
   */
  kpiComparison() {
    return this.middleware(this.kpiComparisonKey.bind(this), {
      ttl: 300, // 5 minutes - historical comparison data
      skipCondition: (req) => !req.query.system || !req.query.metric_name,
      logHits: false // Less verbose for admin queries
    });
  }

  /**
   * Legacy metrics middleware - backward compatibility
   */
  legacyMetrics() {
    return this.middleware(this.legacyMetricsKey.bind(this), {
      ttl: 120, // 2 minutes - legacy data changes less frequently
      logHits: false
    });
  }

  /**
   * Realtime aggregated middleware - public dashboard
   */
  realtimeAggregated() {
    return this.middleware(this.realtimeAggregatedKey.bind(this), {
      ttl: 30, // 30 seconds - critical for public dashboard
      skipCondition: (req) => req.query.nocache === 'true',
      logHits: true
    });
  }

  /**
   * Generic cache middleware for other endpoints
   */
  generic(customTTL = null) {
    return this.middleware((req) => {
      return redisCache.generateKey('generic', {
        path: req.path,
        query: req.query,
        method: req.method
      });
    }, {
      ttl: customTTL || this.defaultTTL,
      logHits: false
    });
  }

  /**
   * Cache invalidation middleware for POST/PUT/DELETE
   * Automatically invalidates related cache entries
   */
  invalidation() {
    return async (req, res, next) => {
      if (!this.enabled) return next();

      // Store original json function
      const originalJson = res.json;
      
      res.json = async function(data) {
        try {
          // Determine what to invalidate based on request
          const invalidationPatterns = [];
          
          if (req.path.includes('/lambda/kpi/batch')) {
            // Lambda KPI batch update - invalidate KPI caches
            const { system, node_source } = req.body || {};
            if (system) {
              await redisCache.invalidateBySystem(system, node_source);
            }
            
            // Also invalidate health and realtime caches
            invalidationPatterns.push('kpi:health:*', 'kpi:realtime:*', 'metrics:realtime:*');
          } else if (req.path.includes('/lambda/metrics/batch')) {
            // Legacy lambda update
            const { system } = req.body || {};
            if (system) {
              invalidationPatterns.push(`legacy:${system}:*`, 'metrics:realtime:*');
            }
          } else if (req.path.includes('/clear-cache')) {
            // Manual cache clear
            invalidationPatterns.push('*');
          }
          
          // Execute invalidation
          for (const pattern of invalidationPatterns) {
            await redisCache.del(pattern);
          }
          
          if (invalidationPatterns.length > 0) {
            console.log(`[CACHE INVALIDATION] ${req.path} - Cleared patterns: ${invalidationPatterns.join(', ')}`);
          }
          
        } catch (error) {
          console.error(`[CACHE INVALIDATION ERROR] ${req.path}:`, error.message);
        } finally {
          // Always send response
          originalJson.call(this, data);
        }
      };

      next();
    };
  }

  /**
   * Cache warming utility - preload frequent queries
   */
  async warmCache() {
    if (!this.enabled) {
      console.log('[CACHE WARMING] Cache disabled, skipping');
      return;
    }

    console.log('[CACHE WARMING] Starting cache warming process...');
    const startTime = Date.now();
    
    try {
      // Define warming queries - most frequent patterns
      const warmingQueries = [
        {
          path: '/api/metrics/kpi/realtime',
          params: { systems: 'jscp,ussd,mpu,jmg', nodes: 'node-a,node-c', hours: '6', limit: '1000' }
        },
        {
          path: '/api/metrics/kpi/health',
          params: {}
        },
        {
          path: '/api/metrics/realtime', 
          params: { systems: 'jscp,ussd,mpu,jmg' }
        }
      ];

      const warmingPromises = warmingQueries.map(async (query) => {
        try {
          const simulatedReq = { path: query.path, query: query.params };
          let cacheKey;
          
          if (query.path.includes('kpi/realtime')) {
            cacheKey = this.kpiRealtimeKey(simulatedReq);
          } else if (query.path.includes('kpi/health')) {
            cacheKey = this.kpiHealthKey(simulatedReq);
          } else if (query.path.includes('metrics/realtime')) {
            cacheKey = this.realtimeAggregatedKey(simulatedReq);
          }
          
          // Check if already cached
          const existing = await redisCache.get(cacheKey);
          if (existing) {
            console.log(`[CACHE WARMING] Already warm: ${cacheKey}`);
            return;
          }
          
          console.log(`[CACHE WARMING] Would warm: ${cacheKey}`);
          // Note: In production, you'd make actual HTTP requests here
          // For now, we just log what would be warmed
          
        } catch (error) {
          console.error(`[CACHE WARMING] Error warming ${query.path}:`, error.message);
        }
      });

      await Promise.allSettled(warmingPromises);
      
      const duration = Date.now() - startTime;
      console.log(`[CACHE WARMING] Completed in ${duration}ms`);
      
    } catch (error) {
      console.error('[CACHE WARMING] Failed:', error.message);
    }
  }

  /**
   * Cache statistics endpoint middleware
   */
  stats() {
    return async (req, res, next) => {
      try {
        const stats = await redisCache.getStats();
        const health = await redisCache.healthCheck();
        
        res.json({
          cache: {
            enabled: this.enabled,
            ...stats,
            health
          },
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        console.error('[CACHE STATS ERROR]:', error.message);
        res.status(500).json({ error: 'Unable to get cache stats' });
      }
    };
  }
}

// Create singleton instance
const cacheMiddleware = new CacheMiddleware();

// Export middleware functions
module.exports = {
  // Main middleware functions
  kpiRealtime: cacheMiddleware.kpiRealtime.bind(cacheMiddleware),
  kpiHealth: cacheMiddleware.kpiHealth.bind(cacheMiddleware),
  kpiComparison: cacheMiddleware.kpiComparison.bind(cacheMiddleware),
  legacyMetrics: cacheMiddleware.legacyMetrics.bind(cacheMiddleware),
  realtimeAggregated: cacheMiddleware.realtimeAggregated.bind(cacheMiddleware),
  generic: cacheMiddleware.generic.bind(cacheMiddleware),
  
  // Cache management
  invalidation: cacheMiddleware.invalidation.bind(cacheMiddleware),
  warmCache: cacheMiddleware.warmCache.bind(cacheMiddleware),
  stats: cacheMiddleware.stats.bind(cacheMiddleware),
  
  // Access to cache instance and middleware class
  cache: redisCache,
  middleware: cacheMiddleware
};