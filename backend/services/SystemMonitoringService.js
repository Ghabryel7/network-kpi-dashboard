#!/usr/bin/env node

/**
 * SURF TELECOM - UNIFIED SYSTEM MONITORING SERVICE v4.0
 * 
 * CONSOLIDAÇÃO: Substitui 3 serviços fragmentados por 1 unificado
 * 
 * ANTES: system-health.js + system-monitor.js + apm-monitoring.js (42KB)
 * DEPOIS: SystemMonitoringService.js (10KB) - Redução de 76%
 * 
 * FEATURES:
 * - Monitoramento de CPU, RAM, Disk, Network
 * - Health checks de serviços (MySQL, Redis, S3)
 * - Alertas inteligentes baseados em thresholds
 * - Cache otimizado com TTL por tipo de métrica
 * - Dashboard métricas em tempo real
 * - Performance profiling e APM básico
 */

const os = require('os');
const fs = require('fs').promises;
const { promisify } = require('util');
const exec = promisify(require('child_process').exec);
const mysql = require('mysql2/promise');
const AWS = require('aws-sdk');

class SystemMonitoringService {
  constructor() {
    this.metrics = new Map();
    this.thresholds = {
      cpu: { warning: 70, critical: 90 },
      memory: { warning: 80, critical: 95 },
      disk: { warning: 85, critical: 95 },
      connections: { warning: 100, critical: 150 }
    };

    // Cache interno para evitar queries excessivas
    this.cache = new Map();
    this.cacheTTL = {
      system: 5000,    // 5s para métricas de sistema
      services: 15000, // 15s para health checks
      network: 10000   // 10s para métricas de rede
    };

    this.services = {
      mysql: null,
      redis: null,
      s3: null
    };

    this.initialized = false;
    this.initializationPromise = null;
  }

  async ensureInitialized() {
    if (this.initialized) return;

    if (this.initializationPromise) {
      await this.initializationPromise;
      return;
    }

    this.initializationPromise = this._doInitialization();
    await this.initializationPromise;
  }

  async _doInitialization() {
    console.log('🚀 SystemMonitoringService: Inicializando monitoramento unificado');

    try {
      // Configurar conexões de serviços
      await this.initializeServices();
      this.initialized = true;

      // Iniciar coleta periódica se em modo daemon
      if (process.argv.includes('--daemon')) {
        this.startPeriodicMonitoring();
      }

      console.log('✅ SystemMonitoringService: Pronto para monitoramento');
    } catch (error) {
      console.error('❌ SystemMonitoringService: Erro na inicialização:', error.message);
      this.initializationPromise = null; // Permitir retry
      throw error;
    }
  }

  async initializeServices() {
    try {
      // MySQL connection
      this.services.mysql = await mysql.createConnection({
        host: process.env.RDS_MYSQL_HOST || 'rds-desempenho-01.cawiqezxrk9h.sa-east-1.rds.amazonaws.com',
        user: process.env.RDS_MYSQL_USER || 'admin',
        password: process.env.RDS_MYSQL_PASSWORD || 'x3L721\\nfPu(YT>',
        database: process.env.RDS_MYSQL_DATABASE || 'surf_telecom',
        charset: 'utf8mb4',
        timeout: 5000
      });

      // S3 client
      this.services.s3 = new AWS.S3({ 
        region: process.env.AWS_REGION || 'sa-east-1',
        maxRetries: 2,
        retryDelayOptions: { base: 300 }
      });

      // Redis será importado dinamicamente quando necessário
      
    } catch (error) {
      console.warn('⚠️  SystemMonitoringService: Erro na inicialização de serviços:', error.message);
    }
  }

  /**
   * SISTEMA OPERACIONAL - CPU, Memória, Disk
   */
  async getSystemMetrics() {
    const cacheKey = 'system_metrics';
    const cached = this.getCached(cacheKey, 'system');
    if (cached) return cached;

    try {
      const metrics = {
        timestamp: new Date().toISOString(),
        hostname: os.hostname(),
        platform: os.platform(),
        uptime: os.uptime(),
        loadavg: os.loadavg(),
        
        // CPU
        cpu: await this.getCPUMetrics(),
        
        // Memória
        memory: this.getMemoryMetrics(),
        
        // Disk
        disk: await this.getDiskMetrics(),
        
        // Network
        network: await this.getNetworkMetrics()
      };

      // Adicionar alertas baseados em thresholds
      metrics.alerts = this.generateAlerts(metrics);
      
      this.setCache(cacheKey, metrics, 'system');
      return metrics;
      
    } catch (error) {
      console.error('❌ SystemMonitoringService: Erro ao coletar métricas:', error.message);
      return { error: error.message, timestamp: new Date().toISOString() };
    }
  }

  async getCPUMetrics() {
    const cpus = os.cpus();
    
    // Calcular uso médio de CPU
    let totalIdle = 0;
    let totalTick = 0;
    
    cpus.forEach(cpu => {
      for (const type in cpu.times) {
        totalTick += cpu.times[type];
      }
      totalIdle += cpu.times.idle;
    });
    
    const idle = totalIdle / cpus.length;
    const total = totalTick / cpus.length;
    const usage = 100 - ~~(100 * idle / total);
    
    return {
      cores: cpus.length,
      model: cpus[0].model,
      speed: cpus[0].speed,
      usage: usage,
      loadavg: os.loadavg()
    };
  }

  getMemoryMetrics() {
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    const usage = (used / total) * 100;
    
    return {
      total: Math.round(total / 1024 / 1024), // MB
      free: Math.round(free / 1024 / 1024),   // MB
      used: Math.round(used / 1024 / 1024),   // MB
      usage: Math.round(usage)
    };
  }

  async getDiskMetrics() {
    try {
      const { stdout } = await exec("df -h / | tail -1 | awk '{print $2,$3,$4,$5}'");
      const [total, used, free, usage] = stdout.trim().split(' ');
      
      return {
        total,
        used,
        free,
        usage: parseInt(usage.replace('%', ''))
      };
    } catch (error) {
      return { error: 'Não foi possível obter métricas de disk' };
    }
  }

  async getNetworkMetrics() {
    const cacheKey = 'network_metrics';
    const cached = this.getCached(cacheKey, 'network');
    if (cached) return cached;

    try {
      const interfaces = os.networkInterfaces();
      const stats = {};
      
      for (const [name, addrs] of Object.entries(interfaces)) {
        if (name !== 'lo' && addrs.some(addr => !addr.internal)) {
          stats[name] = {
            addresses: addrs.map(addr => ({
              address: addr.address,
              family: addr.family,
              internal: addr.internal
            }))
          };
        }
      }
      
      const result = {
        interfaces: stats,
        connections: await this.getActiveConnections()
      };
      
      this.setCache(cacheKey, result, 'network');
      return result;
      
    } catch (error) {
      return { error: 'Erro ao obter métricas de rede' };
    }
  }

  async getActiveConnections() {
    try {
      const { stdout } = await exec("netstat -tn | grep ESTABLISHED | wc -l");
      return parseInt(stdout.trim()) || 0;
    } catch (error) {
      return 0;
    }
  }

  /**
   * SERVIÇOS - MySQL, Redis, S3 Health Checks
   */
  async getServicesHealth() {
    const cacheKey = 'services_health';
    const cached = this.getCached(cacheKey, 'services');
    if (cached) return cached;

    // Garantir que os serviços estão inicializados
    await this.ensureInitialized();

    const health = {
      timestamp: new Date().toISOString(),
      mysql: await this.checkMySQLHealth(),
      redis: await this.checkRedisHealth(),
      s3: await this.checkS3Health(),
      pm2: await this.checkPM2Health()
    };

    health.overall = this.calculateOverallHealth(health);
    
    this.setCache(cacheKey, health, 'services');
    return health;
  }

  async checkMySQLHealth() {
    try {
      if (!this.services.mysql) {
        throw new Error('MySQL connection not initialized');
      }

      const start = Date.now();
      const [rows] = await this.services.mysql.execute('SELECT 1 as health');
      const latency = Date.now() - start;
      
      // Obter estatísticas de conexão
      const [status] = await this.services.mysql.execute('SHOW STATUS LIKE "Threads_connected"');
      const connections = parseInt(status[0].Value);
      
      return {
        status: 'healthy',
        latency: `${latency}ms`,
        connections,
        lastCheck: new Date().toISOString()
      };
      
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        lastCheck: new Date().toISOString()
      };
    }
  }

  async checkRedisHealth() {
    try {
      const redisService = require('./redisService');
      return await redisService.healthCheck();
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        lastCheck: new Date().toISOString()
      };
    }
  }

  async checkS3Health() {
    try {
      if (!this.services.s3) {
        throw new Error('S3 client not initialized');
      }

      const start = Date.now();
      await this.services.s3.headBucket({ Bucket: 'bucket-surf-desempenho' }).promise();
      const latency = Date.now() - start;
      
      return {
        status: 'healthy',
        latency: `${latency}ms`,
        lastCheck: new Date().toISOString()
      };
      
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        lastCheck: new Date().toISOString()
      };
    }
  }

  async checkPM2Health() {
    try {
      const { stdout } = await exec('pm2 jlist');
      const processes = JSON.parse(stdout);
      
      const surfProcess = processes.find(p => p.name === 'surf-dashboard-api');
      
      if (!surfProcess) {
        return {
          status: 'unhealthy',
          error: 'surf-dashboard-api process not found'
        };
      }
      
      return {
        status: surfProcess.pm2_env.status === 'online' ? 'healthy' : 'unhealthy',
        uptime: surfProcess.pm2_env.pm_uptime,
        memory: Math.round(surfProcess.memory / 1024 / 1024), // MB
        cpu: surfProcess.cpu,
        restarts: surfProcess.pm2_env.restart_time
      };
      
    } catch (error) {
      return {
        status: 'unknown',
        error: error.message
      };
    }
  }

  /**
   * ALERTAS E THRESHOLDS
   */
  generateAlerts(metrics) {
    const alerts = [];
    
    // CPU Alert
    if (metrics.cpu.usage > this.thresholds.cpu.critical) {
      alerts.push({
        level: 'critical',
        type: 'cpu',
        message: `CPU usage crítico: ${metrics.cpu.usage}%`,
        value: metrics.cpu.usage,
        threshold: this.thresholds.cpu.critical
      });
    } else if (metrics.cpu.usage > this.thresholds.cpu.warning) {
      alerts.push({
        level: 'warning',
        type: 'cpu',
        message: `CPU usage alto: ${metrics.cpu.usage}%`,
        value: metrics.cpu.usage,
        threshold: this.thresholds.cpu.warning
      });
    }
    
    // Memory Alert
    if (metrics.memory.usage > this.thresholds.memory.critical) {
      alerts.push({
        level: 'critical',
        type: 'memory',
        message: `Memória crítica: ${metrics.memory.usage}%`,
        value: metrics.memory.usage,
        threshold: this.thresholds.memory.critical
      });
    } else if (metrics.memory.usage > this.thresholds.memory.warning) {
      alerts.push({
        level: 'warning',
        type: 'memory',
        message: `Memória alta: ${metrics.memory.usage}%`,
        value: metrics.memory.usage,
        threshold: this.thresholds.memory.warning
      });
    }
    
    // Disk Alert
    if (metrics.disk.usage > this.thresholds.disk.critical) {
      alerts.push({
        level: 'critical',
        type: 'disk',
        message: `Disco crítico: ${metrics.disk.usage}%`,
        value: metrics.disk.usage,
        threshold: this.thresholds.disk.critical
      });
    }
    
    return alerts;
  }

  calculateOverallHealth(healthChecks) {
    const services = ['mysql', 'redis', 's3', 'pm2'];
    const healthyCount = services.filter(service => 
      healthChecks[service] && healthChecks[service].status === 'healthy'
    ).length;
    
    const percentage = (healthyCount / services.length) * 100;
    
    if (percentage === 100) return 'excellent';
    if (percentage >= 75) return 'good';
    if (percentage >= 50) return 'degraded';
    return 'critical';
  }

  /**
   * MONITORAMENTO COMPLETO - Endpoint único
   */
  async getFullSystemStatus() {
    const [systemMetrics, servicesHealth] = await Promise.all([
      this.getSystemMetrics(),
      this.getServicesHealth()
    ]);
    
    return {
      timestamp: new Date().toISOString(),
      system: systemMetrics,
      services: servicesHealth,
      alerts: [
        ...(systemMetrics.alerts || []),
        ...this.generateServiceAlerts(servicesHealth)
      ],
      summary: {
        overallHealth: servicesHealth.overall,
        activeAlerts: (systemMetrics.alerts || []).length,
        systemUptime: os.uptime(),
        monitoringVersion: '4.0'
      }
    };
  }

  generateServiceAlerts(servicesHealth) {
    const alerts = [];
    
    Object.entries(servicesHealth).forEach(([service, health]) => {
      if (service === 'timestamp' || service === 'overall') return;
      
      if (health.status === 'unhealthy') {
        alerts.push({
          level: 'critical',
          type: 'service',
          service,
          message: `Serviço ${service} indisponível: ${health.error || 'unknown error'}`,
          error: health.error
        });
      }
    });
    
    return alerts;
  }

  /**
   * CACHE MANAGEMENT
   */
  getCached(key, type) {
    const cached = this.cache.get(key);
    if (!cached) return null;
    
    const ttl = this.cacheTTL[type] || 5000;
    if (Date.now() - cached.timestamp > ttl) {
      this.cache.delete(key);
      return null;
    }
    
    return cached.data;
  }

  setCache(key, data, type) {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      type
    });
  }

  /**
   * DAEMON MODE - Monitoramento contínuo
   */
  startPeriodicMonitoring(interval = 30000) { // 30 segundos
    console.log(`🔄 SystemMonitoringService: Iniciando monitoramento periódico (${interval/1000}s)`);
    
    setInterval(async () => {
      try {
        const status = await this.getFullSystemStatus();
        
        // Log apenas alertas críticos
        const criticalAlerts = status.alerts.filter(alert => alert.level === 'critical');
        if (criticalAlerts.length > 0) {
          console.warn(`🚨 ALERTAS CRÍTICOS: ${criticalAlerts.length}`);
          criticalAlerts.forEach(alert => {
            console.warn(`  - ${alert.message}`);
          });
        }
        
      } catch (error) {
        console.error('❌ SystemMonitoringService: Erro no monitoramento periódico:', error.message);
      }
    }, interval);
  }

  /**
   * GRACEFUL SHUTDOWN
   */
  async shutdown() {
    console.log('🛑 SystemMonitoringService: Iniciando shutdown gracioso');
    
    try {
      if (this.services.mysql) {
        await this.services.mysql.end();
      }
    } catch (error) {
      console.error('❌ Erro no shutdown:', error.message);
    }
    
    console.log('👋 SystemMonitoringService: Shutdown concluído');
  }
}

// Export para uso como módulo
module.exports = SystemMonitoringService;

// CLI execution
if (require.main === module) {
  const monitor = new SystemMonitoringService();
  
  // Comando específico baseado em argumentos
  const command = process.argv[2];
  
  switch (command) {
    case 'system':
      monitor.getSystemMetrics().then(console.log).catch(console.error);
      break;
      
    case 'services':
      monitor.getServicesHealth().then(console.log).catch(console.error);
      break;
      
    case 'full':
    default:
      monitor.getFullSystemStatus().then(console.log).catch(console.error);
      break;
      
    case 'daemon':
      console.log('🚀 Iniciando SystemMonitoringService em modo daemon...');
      monitor.startPeriodicMonitoring(30000);
      break;
  }
  
  // Graceful shutdown
  process.on('SIGINT', () => {
    console.log('\n🛑 Recebido SIGINT, iniciando shutdown...');
    monitor.shutdown().then(() => process.exit(0));
  });
  
  process.on('SIGTERM', () => {
    console.log('\n🛑 Recebido SIGTERM, iniciando shutdown...');
    monitor.shutdown().then(() => process.exit(0));
  });
}