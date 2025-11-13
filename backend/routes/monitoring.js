const express = require('express');
const router = express.Router();
const systemMonitor = require('../services/system-monitor');
const { authenticateToken } = require('../middleware/auth');

// Get current system status
router.get('/status', authenticateToken, async (req, res) => {
  try {
    const status = systemMonitor.getSystemStatus();
    res.json(status);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get system status' });
  }
});

// Get metrics history for charts
router.get('/metrics/history', authenticateToken, async (req, res) => {
  try {
    const hours = parseInt(req.query.hours) || 1;
    const history = systemMonitor.getMetricsHistory(hours);
    res.json(history);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get metrics history' });
  }
});

// Get active alerts
router.get('/alerts', authenticateToken, async (req, res) => {
  try {
    const activeOnly = req.query.active === 'true';
    const alerts = activeOnly 
      ? systemMonitor.alerts.filter(a => !a.acknowledged)
      : systemMonitor.alerts;
    
    res.json({
      alerts: alerts.slice(-50), // Last 50 alerts
      total: alerts.length
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get alerts' });
  }
});

// Acknowledge an alert
router.post('/alerts/:alertId/acknowledge', authenticateToken, async (req, res) => {
  try {
    const { alertId } = req.params;
    const success = systemMonitor.acknowledgeAlert(alertId);
    
    if (success) {
      res.json({ message: 'Alert acknowledged successfully' });
    } else {
      res.status(404).json({ error: 'Alert not found' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to acknowledge alert' });
  }
});

// Get monitoring service health
router.get('/health', async (req, res) => {
  try {
    const health = systemMonitor.healthCheck();
    res.json(health);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get monitoring health' });
  }
});

// Force garbage collection (admin only)
router.post('/gc', authenticateToken, async (req, res) => {
  try {
    // Check if user has admin role
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    if (global.gc) {
      const beforeMemory = process.memoryUsage();
      global.gc();
      const afterMemory = process.memoryUsage();
      
      res.json({
        message: 'Garbage collection triggered',
        before: {
          rss: Math.round(beforeMemory.rss / 1024 / 1024),
          heapUsed: Math.round(beforeMemory.heapUsed / 1024 / 1024),
          heapTotal: Math.round(beforeMemory.heapTotal / 1024 / 1024)
        },
        after: {
          rss: Math.round(afterMemory.rss / 1024 / 1024),
          heapUsed: Math.round(afterMemory.heapUsed / 1024 / 1024),
          heapTotal: Math.round(afterMemory.heapTotal / 1024 / 1024)
        },
        freed: {
          rss: Math.round((beforeMemory.rss - afterMemory.rss) / 1024 / 1024),
          heapUsed: Math.round((beforeMemory.heapUsed - afterMemory.heapUsed) / 1024 / 1024)
        }
      });
    } else {
      res.status(400).json({ error: 'Garbage collection not available (--expose-gc not set)' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to trigger garbage collection' });
  }
});

// Get performance recommendations
router.get('/recommendations', authenticateToken, async (req, res) => {
  try {
    const status = systemMonitor.getSystemStatus();
    const recommendations = [];
    
    // Memory recommendations
    if (status.metrics.memory.rss > 300) {
      recommendations.push({
        type: 'memory',
        severity: status.metrics.memory.rss > 380 ? 'critical' : 'warning',
        message: `Memory usage is ${status.metrics.memory.rss}MB. Consider restarting the application or optimizing memory usage.`,
        actions: ['restart_app', 'check_memory_leaks', 'optimize_queries']
      });
    }
    
    // CPU recommendations
    if (status.metrics.cpu.percent > 80) {
      recommendations.push({
        type: 'cpu',
        severity: status.metrics.cpu.percent > 95 ? 'critical' : 'warning',
        message: `CPU usage is ${status.metrics.cpu.percent.toFixed(1)}%. Consider optimizing heavy operations.`,
        actions: ['optimize_queries', 'reduce_concurrent_requests', 'scale_horizontally']
      });
    }
    
    // Error rate recommendations
    if (status.metrics.requests.errorRate > 5) {
      recommendations.push({
        type: 'errors',
        severity: status.metrics.requests.errorRate > 10 ? 'critical' : 'warning',
        message: `Error rate is ${status.metrics.requests.errorRate.toFixed(1)}%. Check logs for common error patterns.`,
        actions: ['check_logs', 'review_error_handling', 'database_health_check']
      });
    }
    
    // Response time recommendations
    if (status.metrics.requests.averageResponseTime > 5000) {
      recommendations.push({
        type: 'performance',
        severity: status.metrics.requests.averageResponseTime > 10000 ? 'critical' : 'warning',
        message: `Average response time is ${status.metrics.requests.averageResponseTime}ms. Optimize slow endpoints.`,
        actions: ['optimize_database_queries', 'implement_caching', 'review_api_endpoints']
      });
    }
    
    // Disk space recommendations
    if (status.metrics.disk.percent > 85) {
      recommendations.push({
        type: 'disk',
        severity: status.metrics.disk.percent > 95 ? 'critical' : 'warning',
        message: `Disk usage is ${status.metrics.disk.percent}%. Clean up logs and temporary files.`,
        actions: ['clean_logs', 'remove_temp_files', 'archive_old_data']
      });
    }
    
    res.json({
      recommendations,
      timestamp: Date.now(),
      systemStatus: status.status
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get recommendations' });
  }
});

// Enhanced error reporting endpoint with structured logging
router.post('/error', async (req, res) => {
  try {
    const {
      error,
      errorInfo,
      timestamp,
      userAgent,
      url,
      userId
    } = req.body;

    // Structure error for better logging and monitoring
    const errorReport = {
      timestamp: timestamp || new Date().toISOString(),
      severity: 'error',
      source: 'frontend',
      error: {
        message: error?.message || 'Unknown error',
        name: error?.name || 'UnknownError',
        stack: error?.stack || 'No stack trace available'
      },
      context: {
        componentStack: errorInfo || 'No component stack',
        url: url || req.get('Referer'),
        userAgent: userAgent || req.get('User-Agent'),
        userId: userId || 'anonymous',
        ip: req.ip
      }
    };

    // Log to console for monitoring
    console.error('🚨 Frontend Error Report:', JSON.stringify(errorReport, null, 2));

    // Store error in system monitor
    if (systemMonitor && systemMonitor.recordError) {
      systemMonitor.recordError(new Error(error?.message || 'Frontend Error'));
    }

    res.json({ 
      success: true, 
      message: 'Error report received and logged',
      id: `error-${Date.now()}`
    });

  } catch (loggingError) {
    console.error('Failed to process error report:', loggingError);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to process error report' 
    });
  }
});

module.exports = router;