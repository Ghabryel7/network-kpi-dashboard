const winston = require('winston');
const os = require('os');
const { performance } = require('perf_hooks');

class SystemMonitor {
  constructor() {
    this.logger = winston.createLogger({
      level: 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
      ),
      transports: [
        new winston.transports.File({ filename: 'logs/system-monitor.log' }),
        new winston.transports.Console({ format: winston.format.simple() })
      ]
    });
    
    this.alerts = [];
    this.metrics = {
      startTime: Date.now(),
      requestCount: 0,
      errorCount: 0,
      lastError: null,
      averageResponseTime: 0,
      responseTimes: [],
      cpuUsage: [],
      memoryUsage: [],
      diskUsage: []
    };
    
    this.thresholds = {
      memory: {
        warning: 300, // 300MB
        critical: 380 // 380MB (95% of 400MB PM2 limit)
      },
      cpu: {
        warning: 80, // 80%
        critical: 95 // 95%
      },
      responseTime: {
        warning: 5000, // 5 seconds
        critical: 10000 // 10 seconds
      },
      errorRate: {
        warning: 5, // 5%
        critical: 10 // 10%
      },
      diskSpace: {
        warning: 85, // 85%
        critical: 95 // 95%
      }
    };
    
    this.isMonitoring = false;
    this.monitorInterval = null;
  }

  // Start system monitoring
  startMonitoring(intervalMs = 30000) {
    if (this.isMonitoring) {
      this.logger.warn('System monitoring already active');
      return;
    }

    this.logger.info('🚀 Starting enhanced system monitoring', {
      interval: `${intervalMs / 1000}s`,
      thresholds: this.thresholds
    });

    this.isMonitoring = true;
    this.monitorInterval = setInterval(() => {
      this.collectMetrics();
      this.checkThresholds();
      this.cleanupOldMetrics();
    }, intervalMs);

    // Initial collection
    this.collectMetrics();
  }

  // Stop monitoring
  stopMonitoring() {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
    }
    this.isMonitoring = false;
    this.logger.info('✅ System monitoring stopped');
  }

  // Collect comprehensive system metrics
  async collectMetrics() {
    try {
      const now = Date.now();
      const startTime = performance.now();

      // Memory metrics
      const memoryUsage = process.memoryUsage();
      const memoryMB = Math.round(memoryUsage.rss / 1024 / 1024);
      const heapUsedMB = Math.round(memoryUsage.heapUsed / 1024 / 1024);
      const heapTotalMB = Math.round(memoryUsage.heapTotal / 1024 / 1024);

      // CPU metrics
      const cpuUsage = process.cpuUsage();
      const cpuPercent = this.calculateCPUPercent(cpuUsage);

      // System load
      const loadAvg = os.loadavg();
      const cpuCount = os.cpus().length;
      const loadPercent = (loadAvg[0] / cpuCount) * 100;

      // Disk usage (basic check for current directory)
      const diskUsage = await this.getDiskUsage();

      // Event loop lag
      const eventLoopLag = this.measureEventLoopLag();

      // Network connections (approximate)
      const networkConnections = this.getNetworkConnectionCount();

      // Update metrics arrays (keep last 20 measurements = 10 minutes at 30s interval)
      this.metrics.memoryUsage.push({ timestamp: now, rss: memoryMB, heapUsed: heapUsedMB, heapTotal: heapTotalMB });
      this.metrics.cpuUsage.push({ timestamp: now, percent: cpuPercent, load: loadPercent });
      this.metrics.diskUsage.push({ timestamp: now, ...diskUsage });

      // Keep only recent metrics
      const maxMetrics = 20;
      if (this.metrics.memoryUsage.length > maxMetrics) this.metrics.memoryUsage.shift();
      if (this.metrics.cpuUsage.length > maxMetrics) this.metrics.cpuUsage.shift();
      if (this.metrics.diskUsage.length > maxMetrics) this.metrics.diskUsage.shift();

      const collectionTime = performance.now() - startTime;

      // Log comprehensive metrics periodically
      const currentMetrics = {
        timestamp: new Date(now).toISOString(),
        memory: {
          rss: memoryMB,
          heapUsed: heapUsedMB,
          heapTotal: heapTotalMB,
          external: Math.round(memoryUsage.external / 1024 / 1024)
        },
        cpu: {
          percent: cpuPercent,
          loadAverage: loadPercent.toFixed(2)
        },
        system: {
          uptime: Math.round(process.uptime()),
          eventLoopLag: `${eventLoopLag}ms`,
          networkConnections: networkConnections,
          diskUsage: diskUsage
        },
        application: {
          requests: this.metrics.requestCount,
          errors: this.metrics.errorCount,
          errorRate: this.getErrorRate(),
          avgResponseTime: this.getAverageResponseTime()
        },
        performance: {
          collectionTime: `${collectionTime.toFixed(2)}ms`
        }
      };

      this.logger.debug('System metrics collected', currentMetrics);

    } catch (error) {
      this.logger.error('Error collecting system metrics', { error: error.message });
    }
  }

  // Calculate CPU percentage
  calculateCPUPercent(cpuUsage) {
    const total = cpuUsage.user + cpuUsage.system;
    const totalSeconds = total / 1000000; // Convert microseconds to seconds
    
    if (!this.previousCPU) {
      this.previousCPU = { usage: cpuUsage, time: Date.now() };
      return 0;
    }

    const previousTotal = this.previousCPU.usage.user + this.previousCPU.usage.system;
    const previousTotalSeconds = previousTotal / 1000000;
    
    const timeDiff = (Date.now() - this.previousCPU.time) / 1000; // Time difference in seconds
    const cpuDiff = totalSeconds - previousTotalSeconds;
    
    const cpuPercent = (cpuDiff / timeDiff) * 100;
    
    this.previousCPU = { usage: cpuUsage, time: Date.now() };
    
    return Math.min(100, Math.max(0, cpuPercent)); // Clamp between 0-100
  }

  // Get disk usage information
  async getDiskUsage() {
    try {
      const { execSync } = require('child_process');
      const output = execSync('df -h /', { encoding: 'utf8' });
      const lines = output.split('\n').filter(line => line.includes('/'));
      
      if (lines.length > 0) {
        const parts = lines[0].split(/\s+/);
        const used = parts[4].replace('%', '');
        return {
          total: parts[1],
          used: parts[2],
          available: parts[3],
          percent: parseInt(used)
        };
      }
    } catch (error) {
      this.logger.debug('Could not get disk usage', { error: error.message });
    }
    
    return { total: 'unknown', used: 'unknown', available: 'unknown', percent: 0 };
  }

  // Measure event loop lag
  measureEventLoopLag() {
    const start = process.hrtime();
    setImmediate(() => {
      const delta = process.hrtime(start);
      const lag = (delta[0] * 1000) + (delta[1] * 1e-6);
      return Math.round(lag);
    });
    return 0; // Simplified for now
  }

  // Approximate network connection count
  getNetworkConnectionCount() {
    try {
      const { execSync } = require('child_process');
      const output = execSync('ss -tun | wc -l', { encoding: 'utf8' });
      return parseInt(output.trim()) || 0;
    } catch (error) {
      return 0;
    }
  }

  // Check all thresholds and generate alerts
  checkThresholds() {
    const latestMemory = this.metrics.memoryUsage[this.metrics.memoryUsage.length - 1];
    const latestCPU = this.metrics.cpuUsage[this.metrics.cpuUsage.length - 1];
    const latestDisk = this.metrics.diskUsage[this.metrics.diskUsage.length - 1];
    const errorRate = this.getErrorRate();
    const avgResponseTime = this.getAverageResponseTime();

    // Check memory
    if (latestMemory) {
      if (latestMemory.rss >= this.thresholds.memory.critical) {
        this.createAlert('CRITICAL', 'memory', `Memory usage critical: ${latestMemory.rss}MB (>= ${this.thresholds.memory.critical}MB)`);
      } else if (latestMemory.rss >= this.thresholds.memory.warning) {
        this.createAlert('WARNING', 'memory', `Memory usage high: ${latestMemory.rss}MB (>= ${this.thresholds.memory.warning}MB)`);
      }
    }

    // Check CPU
    if (latestCPU) {
      if (latestCPU.percent >= this.thresholds.cpu.critical) {
        this.createAlert('CRITICAL', 'cpu', `CPU usage critical: ${latestCPU.percent.toFixed(1)}% (>= ${this.thresholds.cpu.critical}%)`);
      } else if (latestCPU.percent >= this.thresholds.cpu.warning) {
        this.createAlert('WARNING', 'cpu', `CPU usage high: ${latestCPU.percent.toFixed(1)}% (>= ${this.thresholds.cpu.warning}%)`);
      }
    }

    // Check disk
    if (latestDisk && latestDisk.percent) {
      if (latestDisk.percent >= this.thresholds.diskSpace.critical) {
        this.createAlert('CRITICAL', 'disk', `Disk usage critical: ${latestDisk.percent}% (>= ${this.thresholds.diskSpace.critical}%)`);
      } else if (latestDisk.percent >= this.thresholds.diskSpace.warning) {
        this.createAlert('WARNING', 'disk', `Disk usage high: ${latestDisk.percent}% (>= ${this.thresholds.diskSpace.warning}%)`);
      }
    }

    // Check error rate
    if (errorRate >= this.thresholds.errorRate.critical) {
      this.createAlert('CRITICAL', 'errors', `Error rate critical: ${errorRate.toFixed(1)}% (>= ${this.thresholds.errorRate.critical}%)`);
    } else if (errorRate >= this.thresholds.errorRate.warning) {
      this.createAlert('WARNING', 'errors', `Error rate high: ${errorRate.toFixed(1)}% (>= ${this.thresholds.errorRate.warning}%)`);
    }

    // Check response time
    if (avgResponseTime >= this.thresholds.responseTime.critical) {
      this.createAlert('CRITICAL', 'performance', `Response time critical: ${avgResponseTime}ms (>= ${this.thresholds.responseTime.critical}ms)`);
    } else if (avgResponseTime >= this.thresholds.responseTime.warning) {
      this.createAlert('WARNING', 'performance', `Response time high: ${avgResponseTime}ms (>= ${this.thresholds.responseTime.warning}ms)`);
    }
  }

  // Create and manage alerts
  createAlert(level, category, message) {
    const alertId = `${level}-${category}-${Date.now()}`;
    const alert = {
      id: alertId,
      level,
      category,
      message,
      timestamp: Date.now(),
      acknowledged: false
    };

    // Check for duplicate alerts in the last 5 minutes
    const fiveMinutesAgo = Date.now() - (5 * 60 * 1000);
    const duplicateAlert = this.alerts.find(a => 
      a.category === category && 
      a.level === level && 
      a.timestamp > fiveMinutesAgo &&
      !a.acknowledged
    );

    if (!duplicateAlert) {
      this.alerts.push(alert);
      if (this.logger && typeof this.logger[level.toLowerCase()] === 'function') {
        this.logger[level.toLowerCase()](`🚨 ALERT [${level}] ${category.toUpperCase()}: ${message}`, alert);
      } else {
        console.log(`🚨 ALERT [${level}] ${category.toUpperCase()}: ${message}`, alert);
      }

      // Auto-acknowledge INFO alerts after 1 minute
      if (level === 'INFO') {
        setTimeout(() => {
          this.acknowledgeAlert(alertId);
        }, 60000);
      }

      // Keep only last 100 alerts
      if (this.alerts.length > 100) {
        this.alerts = this.alerts.slice(-100);
      }
    }

    return alert;
  }

  // Acknowledge an alert
  acknowledgeAlert(alertId) {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.acknowledged = true;
      alert.acknowledgedAt = Date.now();
      this.logger.info('Alert acknowledged', { alertId, alert });
      return true;
    }
    return false;
  }

  // Request tracking methods
  recordRequest(responseTime) {
    this.metrics.requestCount++;
    this.metrics.responseTimes.push({ time: responseTime, timestamp: Date.now() });
    
    // Keep only last 1000 response times
    if (this.metrics.responseTimes.length > 1000) {
      this.metrics.responseTimes.shift();
    }
  }

  recordError(error) {
    this.metrics.errorCount++;
    this.metrics.lastError = {
      message: error.message,
      stack: error.stack,
      timestamp: Date.now()
    };
  }

  // Calculate metrics
  getErrorRate() {
    if (this.metrics.requestCount === 0) return 0;
    return (this.metrics.errorCount / this.metrics.requestCount) * 100;
  }

  getAverageResponseTime() {
    if (this.metrics.responseTimes.length === 0) return 0;
    
    const recentTimes = this.metrics.responseTimes.slice(-100); // Last 100 requests
    const totalTime = recentTimes.reduce((sum, rt) => sum + rt.time, 0);
    return Math.round(totalTime / recentTimes.length);
  }

  // Cleanup old metrics
  cleanupOldMetrics() {
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    
    // Clean up old response times
    this.metrics.responseTimes = this.metrics.responseTimes.filter(rt => rt.timestamp > oneHourAgo);
    
    // Clean up old alerts (acknowledged ones older than 1 hour)
    this.alerts = this.alerts.filter(alert => 
      !alert.acknowledged || (alert.acknowledgedAt && alert.acknowledgedAt > oneHourAgo)
    );
  }

  // Get current system status
  getSystemStatus() {
    const latestMemory = this.metrics.memoryUsage[this.metrics.memoryUsage.length - 1];
    const latestCPU = this.metrics.cpuUsage[this.metrics.cpuUsage.length - 1];
    const latestDisk = this.metrics.diskUsage[this.metrics.diskUsage.length - 1];
    const activeAlerts = this.alerts.filter(a => !a.acknowledged);

    return {
      status: this.getOverallStatus(),
      uptime: Math.round(process.uptime()),
      timestamp: Date.now(),
      metrics: {
        memory: latestMemory || { rss: 0, heapUsed: 0, heapTotal: 0 },
        cpu: latestCPU || { percent: 0, load: 0 },
        disk: latestDisk || { percent: 0, total: 'unknown', used: 'unknown' },
        requests: {
          total: this.metrics.requestCount,
          errors: this.metrics.errorCount,
          errorRate: this.getErrorRate(),
          averageResponseTime: this.getAverageResponseTime()
        }
      },
      alerts: {
        active: activeAlerts.length,
        total: this.alerts.length,
        recent: activeAlerts.slice(-5) // Last 5 active alerts
      },
      thresholds: this.thresholds
    };
  }

  // Determine overall system status
  getOverallStatus() {
    const criticalAlerts = this.alerts.filter(a => a.level === 'CRITICAL' && !a.acknowledged);
    const warningAlerts = this.alerts.filter(a => a.level === 'WARNING' && !a.acknowledged);

    if (criticalAlerts.length > 0) return 'CRITICAL';
    if (warningAlerts.length > 0) return 'WARNING';
    return 'HEALTHY';
  }

  // Get historical data for charts
  getMetricsHistory(hours = 1) {
    const hoursAgo = Date.now() - (hours * 60 * 60 * 1000);
    
    return {
      memory: this.metrics.memoryUsage.filter(m => m.timestamp > hoursAgo),
      cpu: this.metrics.cpuUsage.filter(c => c.timestamp > hoursAgo),
      disk: this.metrics.diskUsage.filter(d => d.timestamp > hoursAgo),
      responseTimes: this.metrics.responseTimes.filter(rt => rt.timestamp > hoursAgo)
    };
  }

  // Health check for monitoring service itself
  healthCheck() {
    return {
      monitoring: this.isMonitoring,
      metricsCollected: {
        memory: this.metrics.memoryUsage.length,
        cpu: this.metrics.cpuUsage.length,
        disk: this.metrics.diskUsage.length,
        responseTimes: this.metrics.responseTimes.length
      },
      alerts: {
        total: this.alerts.length,
        active: this.alerts.filter(a => !a.acknowledged).length
      },
      uptime: Date.now() - this.metrics.startTime
    };
  }
}

// Create singleton instance
const systemMonitor = new SystemMonitor();

module.exports = systemMonitor;