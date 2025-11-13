/**
 * DATABASE METRICS API v1.0
 *
 * Endpoints para monitoramento em tempo real das conexões de banco
 * - Métricas de performance de queries
 * - Status do pool de conexões
 * - Health check do banco de dados
 * - Alertas e diagnósticos
 */

const express = require('express');
const router = express.Router();
const dbMonitor = require('../services/DatabaseMonitor');
const { authMiddleware } = require('../middleware/auth');

/**
 * GET /api/database/metrics
 * Retorna métricas completas do banco de dados
 */
router.get('/metrics', authMiddleware, (req, res) => {
  try {
    const metrics = dbMonitor.getMetrics();

    res.json({
      success: true,
      data: {
        timestamp: new Date().toISOString(),
        metrics,
        alerts: generateAlerts(metrics),
        recommendations: generateRecommendations(metrics)
      }
    });

  } catch (error) {
    console.error('[DATABASE-METRICS] Error getting metrics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve database metrics',
      message: error.message
    });
  }
});

/**
 * GET /api/database/health
 * Quick health check endpoint
 */
router.get('/health', (req, res) => {
  try {
    const metrics = dbMonitor.getMetrics();
    const isHealthy = metrics.healthScore >= 70;

    res.status(isHealthy ? 200 : 503).json({
      success: true,
      healthy: isHealthy,
      score: metrics.healthScore,
      timestamp: new Date().toISOString(),
      summary: {
        activeConnections: metrics.activeConnections,
        avgQueryTime: Math.round(metrics.avgQueryTime),
        queriesPerSecond: metrics.queriesPerSecond,
        uptime: metrics.uptime
      }
    });

  } catch (error) {
    console.error('[DATABASE-METRICS] Health check error:', error);
    res.status(503).json({
      success: false,
      healthy: false,
      error: 'Health check failed',
      message: error.message
    });
  }
});

/**
 * GET /api/database/slow-queries
 * Lista as queries mais lentas
 */
router.get('/slow-queries', authMiddleware, (req, res) => {
  try {
    const metrics = dbMonitor.getMetrics();

    // Filter and sort recent queries by duration
    const slowQueries = metrics.recentQueries
      .filter(query => query.duration > 1000) // > 1 second
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 10); // Top 10

    res.json({
      success: true,
      data: {
        slowQueries,
        totalSlowQueries: metrics.slowQueries,
        slowQueryThreshold: 1000,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('[DATABASE-METRICS] Error getting slow queries:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve slow queries'
    });
  }
});

/**
 * POST /api/database/cleanup
 * Force connection cleanup (admin only)
 */
router.post('/cleanup', authMiddleware, async (req, res) => {
  try {
    // Check if user has admin permissions
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Admin access required for cleanup operations'
      });
    }

    console.log(`[DATABASE-METRICS] Manual cleanup requested by ${req.user.email}`);

    // Trigger cleanup mechanisms
    await dbMonitor.attemptConnectionCleanup();

    res.json({
      success: true,
      message: 'Connection cleanup initiated',
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('[DATABASE-METRICS] Cleanup error:', error);
    res.status(500).json({
      success: false,
      error: 'Cleanup operation failed',
      message: error.message
    });
  }
});

/**
 * Generate alerts based on metrics
 */
function generateAlerts(metrics) {
  const alerts = [];

  // High connection usage
  if (metrics.activeConnections > 60) {
    alerts.push({
      level: 'warning',
      type: 'high_connections',
      message: `High connection usage: ${metrics.activeConnections} active connections`,
      recommendation: 'Monitor for connection leaks or increase pool size'
    });
  }

  // Slow average query time
  if (metrics.avgQueryTime > 500) {
    alerts.push({
      level: 'warning',
      type: 'slow_queries',
      message: `Average query time is high: ${Math.round(metrics.avgQueryTime)}ms`,
      recommendation: 'Check for unoptimized queries or add database indexes'
    });
  }

  // Low health score
  if (metrics.healthScore < 70) {
    alerts.push({
      level: 'critical',
      type: 'low_health_score',
      message: `Database health score is low: ${metrics.healthScore}/100`,
      recommendation: 'Investigate connection issues and query performance'
    });
  }

  // Connection leaks
  if (metrics.connectionLeaks > 0) {
    alerts.push({
      level: 'critical',
      type: 'connection_leaks',
      message: `Potential connection leaks detected: ${metrics.connectionLeaks}`,
      recommendation: 'Review code for unreleased database connections'
    });
  }

  // High failure rate
  const failureRate = (metrics.failedQueries / Math.max(1, metrics.totalQueries)) * 100;
  if (failureRate > 5) {
    alerts.push({
      level: 'warning',
      type: 'high_failure_rate',
      message: `High query failure rate: ${failureRate.toFixed(1)}%`,
      recommendation: 'Check database connectivity and query syntax'
    });
  }

  return alerts;
}

/**
 * Generate performance recommendations
 */
function generateRecommendations(metrics) {
  const recommendations = [];

  // Connection pool optimization
  if (metrics.activeConnections > 50) {
    recommendations.push({
      category: 'connection_pool',
      priority: 'high',
      suggestion: 'Consider increasing connection pool size or implementing connection pooling',
      impact: 'Reduces connection wait times and prevents pool exhaustion'
    });
  }

  // Query optimization
  if (metrics.avgQueryTime > 300) {
    recommendations.push({
      category: 'query_performance',
      priority: 'medium',
      suggestion: 'Optimize slow queries with proper indexing and query restructuring',
      impact: 'Improves overall response time and reduces server load'
    });
  }

  // Monitoring setup
  if (metrics.totalQueries > 1000) {
    recommendations.push({
      category: 'monitoring',
      priority: 'low',
      suggestion: 'Set up automated alerts for database metrics',
      impact: 'Early detection of performance issues and proactive maintenance'
    });
  }

  return recommendations;
}

module.exports = router;