/**
 * ULTRA-PERFORMANCE QUERY CACHE v1.0
 *
 * Sistema de cache inteligente para queries SQL pesadas
 * - Cache baseado em hash da query + parâmetros
 * - TTL dinâmico baseado na frequência de acesso
 * - Invalidação inteligente por tabela/tempo
 * - Preload automático de queries críticas
 */

const redisService = require('./redisService');
const crypto = require('crypto');

class QueryCache {
    constructor() {
        // TTL baseado na complexidade da query
        this.ttlStrategies = {
            'aggregated': 600,    // 10min para queries agregadas
            'realtime': 120,      // 2min para dados realtime
            'dashboard': 300,     // 5min para dashboards
            'comparison': 900,    // 15min para comparações
            'default': 180        // 3min padrão
        };

        // Métricas para otimização dinâmica
        this.hitMetrics = new Map();
    }

    /**
     * Gera hash único para a query + parâmetros
     */
    generateQueryHash(sql, params = []) {
        const queryString = sql + JSON.stringify(params);
        return crypto.createHash('md5').update(queryString).digest('hex');
    }

    /**
     * Determina o tipo de query para TTL otimizado
     */
    detectQueryType(sql) {
        const sqlLower = sql.toLowerCase();

        if (sqlLower.includes('kpi_metrics_aggregated')) return 'aggregated';
        if (sqlLower.includes('realtime') || sqlLower.includes('now()')) return 'realtime';
        if (sqlLower.includes('dashboard')) return 'dashboard';
        if (sqlLower.includes('comparison') || sqlLower.includes('node-a') && sqlLower.includes('node-c')) return 'comparison';

        return 'default';
    }

    /**
     * Cache query result com TTL inteligente
     */
    async cacheQuery(sql, params, result, customTTL = null) {
        try {
            const queryHash = this.generateQueryHash(sql, params);
            const queryType = this.detectQueryType(sql);
            const ttl = customTTL || this.ttlStrategies[queryType];

            // Metadata para debugging e otimização
            const cacheData = {
                result,
                cachedAt: new Date().toISOString(),
                queryType,
                ttl,
                sql: sql.substring(0, 100) + '...', // Só os primeiros 100 chars
                paramCount: params.length
            };

            const cacheKey = `query:${queryHash}`;
            await redisService.setRaw(cacheKey, JSON.stringify(cacheData), ttl);

            console.log(`[QUERY-CACHE] ✅ Cached ${queryType} query for ${ttl}s (hash: ${queryHash.substring(0, 8)})`);
            return true;

        } catch (error) {
            console.error('[QUERY-CACHE] ❌ Cache write failed:', error.message);
            return false;
        }
    }

    /**
     * Recupera resultado do cache
     */
    async getCachedQuery(sql, params) {
        try {
            const queryHash = this.generateQueryHash(sql, params);
            const cacheKey = `query:${queryHash}`;

            const cached = await redisService.getRaw(cacheKey);
            if (!cached) return null;

            const cacheData = JSON.parse(cached);

            // Atualizar métricas de hit
            this.updateHitMetrics(queryHash, cacheData.queryType);

            console.log(`[QUERY-CACHE] ✅ HIT for ${cacheData.queryType} query (cached ${this.getTimeAgo(cacheData.cachedAt)})`);
            return cacheData.result;

        } catch (error) {
            console.error('[QUERY-CACHE] ❌ Cache read failed:', error.message);
            return null;
        }
    }

    /**
     * Wrapper para executar query com cache
     */
    async executeWithCache(db, sql, params = [], customTTL = null) {
        // Tentar buscar no cache primeiro
        const cached = await this.getCachedQuery(sql, params);
        if (cached !== null) {
            return cached;
        }

        // Cache miss: executar query
        console.log(`[QUERY-CACHE] ❌ MISS - Executing query...`);

        const startTime = Date.now();
        const result = await db.execute(sql, params);
        const executionTime = Date.now() - startTime;

        // Cache do resultado se a query demorou > 50ms
        if (executionTime > 50) {
            await this.cacheQuery(sql, params, result, customTTL);
            console.log(`[QUERY-CACHE] 🐌 Slow query cached (${executionTime}ms)`);
        }

        return result;
    }

    /**
     * Invalidar cache por padrão (ex: tabela específica)
     */
    async invalidateByPattern(pattern) {
        try {
            console.log(`[QUERY-CACHE] 🧹 Invalidating cache pattern: ${pattern}`);

            // Redis pattern matching para limpar caches relacionados
            const keys = await redisService.client.keys(`query:*`);
            let invalidated = 0;

            for (const key of keys) {
                const cached = await redisService.getRaw(key);
                if (cached && cached.includes(pattern)) {
                    await redisService.client.del(key);
                    invalidated++;
                }
            }

            console.log(`[QUERY-CACHE] ✅ Invalidated ${invalidated} cached queries`);
            return invalidated;

        } catch (error) {
            console.error('[QUERY-CACHE] ❌ Invalidation failed:', error.message);
            return 0;
        }
    }

    /**
     * Preload de queries críticas em background
     */
    async preloadCriticalQueries() {
        const criticalQueries = [
            {
                sql: `SELECT system_name, node_source, metric_name, timestamp_bucket, value
                      FROM kpi_metrics_aggregated_1min
                      WHERE system_name = ? AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
                      ORDER BY timestamp_bucket DESC`,
                params: ['JSCP'],
                description: 'JSCP 1h data'
            },
            {
                sql: `SELECT system_name, node_source, metric_name, timestamp_bucket, value
                      FROM kpi_metrics_aggregated_1min
                      WHERE system_name = ? AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
                      ORDER BY timestamp_bucket DESC`,
                params: ['USSD'],
                description: 'USSD 1h data'
            },
            {
                sql: `SELECT system_name, node_source, metric_name, timestamp_bucket, value
                      FROM kpi_metrics_aggregated_1min
                      WHERE system_name = ? AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
                      ORDER BY timestamp_bucket DESC`,
                params: ['MPU'],
                description: 'MPU 1h data'
            },
            {
                sql: `SELECT system_name, node_source, metric_name, timestamp_bucket, value
                      FROM kpi_metrics_aggregated_1min
                      WHERE system_name = ? AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
                      ORDER BY timestamp_bucket DESC`,
                params: ['JMG'],
                description: 'JMG 1h data'
            }
        ];

        console.log(`[QUERY-CACHE] 🚀 Starting preload of ${criticalQueries.length} critical queries...`);

        for (const query of criticalQueries) {
            try {
                const db = require('../config/database');
                await this.executeWithCache(db, query.sql, query.params, 900); // 15min TTL
                console.log(`[QUERY-CACHE] ✅ Preloaded: ${query.description}`);
            } catch (error) {
                console.error(`[QUERY-CACHE] ❌ Preload failed for ${query.description}:`, error.message);
            }
        }
    }

    /**
     * Atualizar métricas de hit para otimização
     */
    updateHitMetrics(queryHash, queryType) {
        const key = `${queryType}:${queryHash.substring(0, 8)}`;
        const current = this.hitMetrics.get(key) || { hits: 0, lastHit: Date.now() };
        current.hits++;
        current.lastHit = Date.now();
        this.hitMetrics.set(key, current);

        // Cleanup de métricas antigas (> 1 hora)
        const oneHourAgo = Date.now() - (60 * 60 * 1000);
        for (const [key, metrics] of this.hitMetrics.entries()) {
            if (metrics.lastHit < oneHourAgo) {
                this.hitMetrics.delete(key);
            }
        }
    }

    /**
     * Utilitário para calcular tempo decorrido
     */
    getTimeAgo(timestamp) {
        const seconds = Math.floor((Date.now() - new Date(timestamp)) / 1000);
        if (seconds < 60) return `${seconds}s ago`;
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return `${minutes}m ago`;
        const hours = Math.floor(minutes / 60);
        return `${hours}h ago`;
    }

    /**
     * Estatísticas do cache para debugging
     */
    getStats() {
        const stats = {
            hitMetrics: Object.fromEntries(this.hitMetrics),
            ttlStrategies: this.ttlStrategies,
            metricsCount: this.hitMetrics.size
        };
        return stats;
    }
}

// Singleton instance
const queryCache = new QueryCache();

module.exports = queryCache;