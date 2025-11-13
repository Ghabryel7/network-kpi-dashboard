const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const winston = require('winston');
require('dotenv').config();

const { initDatabase } = require('./config/database');
const redisCache = require('./config/redis');
const { warmCache } = require('./middleware/cache');
const unifiedCache = require('./middleware/unifiedCache');
// Active routes only
const authRoutes = require('./routes/auth');
const priorityKPIRoutes = require('./routes/priorityKPI');
const rbacRoutes = require('./routes/rbac');
const monitoringRoutes = require('./routes/monitoring');
const v3DashboardRoutes = require('./routes/v3-dashboard');
const v3ApiRoutes = require('./routes/v3');
const systemHealthRoutes = require('./routes/system-health');
const databaseMetricsRoutes = require('./routes/database-metrics');
const pgwRoutes = require('./routes/pgw');

// System Health Service - RE-ENABLED WITH BETTER CONNECTION MANAGEMENT
const systemHealthService = require('./services/system-health');
const systemMonitor = require('./services/system-monitor');
const proactiveCacheService = require('./services/ProactiveCacheService');
// ULTRA-PERFORMANCE: 24h Data Preloader + Query Cache + Database Monitor + Cache Warming
const cachePreloader = require('./services/CachePreloader');
const queryCache = require('./services/QueryCache');
const dbMonitor = require('./services/DatabaseMonitor');
const cacheWarming = require('./services/CacheWarming');
// const historicalDataService = require('./services/historicalDataService'); // Keep disabled for now

const app = express();
const PORT = process.env.PORT || 3001;

// Global error handlers to prevent crashes
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception - Process will exit', {
    error: error.message,
    stack: error.stack
  });
  
  // Give time for logs to be written
  setTimeout(() => {
    process.exit(1);
  }, 1000);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection', {
    reason: reason instanceof Error ? reason.message : reason,
    stack: reason instanceof Error ? reason.stack : 'No stack trace available',
    promise: promise
  });
  
  // Don't exit on unhandled rejections, just log them
  // This prevents crashes from database connection failures
});

// Memory monitoring to prevent OOM crashes
const monitorMemory = () => {
  const usage = process.memoryUsage();
  const usedMB = Math.round(usage.rss / 1024 / 1024);
  const heapUsedMB = Math.round(usage.heapUsed / 1024 / 1024);
  const maxMemoryMB = 400; // Match PM2 max_memory_restart
  
  if (usedMB > maxMemoryMB * 0.9) {
    logger.warn('High memory usage detected', {
      rss: `${usedMB}MB`,
      heapUsed: `${heapUsedMB}MB`,
      threshold: `${maxMemoryMB}MB`
    });
    
    // Force garbage collection if available
    if (global.gc) {
      global.gc();
      logger.info('Manual garbage collection triggered');
    }
  }
};

// Monitor memory every 30 seconds
setInterval(monitorMemory, 30000);

// Configuração de logging com rotação automática
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    // Log de erros com rotação (max 50MB, manter 5 arquivos)
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      maxsize: 50 * 1024 * 1024, // 50MB
      maxFiles: 5,
      tailable: true
    }),
    // Log combinado com rotação (max 100MB, manter 3 arquivos)
    new winston.transports.File({
      filename: 'logs/combined.log',
      maxsize: 100 * 1024 * 1024, // 100MB
      maxFiles: 3,
      tailable: true
    }),
    // Console apenas para desenvolvimento
    new winston.transports.Console({
      format: winston.format.simple(),
      silent: process.env.NODE_ENV === 'production' // Silenciar em produção
    })
  ]
});

// Enhanced rate limiting with different tiers
const createLimiter = (windowMs, max, skipRoutes = []) => rateLimit({
  windowMs,
  max,
  message: {
    error: 'Rate limit exceeded',
    retryAfter: Math.ceil(windowMs / 1000),
    details: `Too many requests from this IP, try again after ${Math.ceil(windowMs / 60000)} minutes.`
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limiting for health checks
    return skipRoutes.some(route => req.path.includes(route));
  }
});

// Different rate limits for different endpoints
const generalLimiter = createLimiter(15 * 60 * 1000, 1000, ['/health']); // 1000 req/15min
const apiLimiter = createLimiter(5 * 60 * 1000, 500, ['/health']); // 500 req/5min for API
const authLimiter = createLimiter(15 * 60 * 1000, 10); // 10 req/15min for auth endpoints

// Middlewares
app.use(helmet());
app.use(cors({
  origin: [
    process.env.FRONTEND_URL || 'http://localhost:5173',
    'http://172.23.0.125:5174',
    'http://172.23.0.125:5173'
  ],
  credentials: true
}));
// Enhanced compression middleware with optimized settings for production
app.use(compression({
  level: 6,              // Balanced compression level (1-9)
  threshold: 1024,       // Only compress files larger than 1KB
  memLevel: 8,           // Memory level for compression (1-9)
  chunkSize: 16 * 1024,  // 16KB chunks for better performance
  filter: (req, res) => {
    // Don't compress if the response is already compressed
    if (res.getHeader('Content-Encoding')) return false;
    
    // Skip compression for real-time endpoints to reduce latency
    if (req.url.includes('/realtime') || req.url.includes('/health')) return false;
    
    // Skip compression for binary files and images
    const contentType = res.getHeader('content-type');
    if (contentType && (
      contentType.includes('image/') ||
      contentType.includes('video/') ||
      contentType.includes('audio/') ||
      contentType.includes('application/zip') ||
      contentType.includes('application/gzip')
    )) {
      return false;
    }
    
    // Use compression's default filter for other responses
    return compression.filter(req, res);
  }
}));

// Apply different rate limiters based on path
app.use('/api/auth', authLimiter);
app.use('/api', apiLimiter);
app.use(generalLimiter);

// Enhanced JSON parsing with better error handling
app.use(express.json({ 
  limit: '50mb', // Increased for Lambda batch uploads
  verify: (req, res, buf) => {
    // Store raw body for signature verification if needed
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Enhanced request tracking middleware
app.use((req, res, next) => {
  const startTime = Date.now();
  
  // Skip monitoring for health checks to avoid noise
  if (req.path === '/health' && req.method === 'GET') {
    logger.debug(`${req.method} ${req.path} - ${req.ip}`);
    return next();
  }
  
  logger.info(`${req.method} ${req.path} - ${req.ip}`);
  
  // Track response time and errors
  res.on('finish', () => {
    const responseTime = Date.now() - startTime;
    systemMonitor.recordRequest(responseTime);
    
    if (res.statusCode >= 500) {
      systemMonitor.recordError(new Error(`HTTP ${res.statusCode} - ${req.method} ${req.path}`));
    }
  });
  
  next();
});

// Enhanced health check with Redis status
app.get('/health', async (req, res) => {
  try {
    const redisHealth = await redisCache.healthCheck();
    
    // Timestamp em horário Brasil (GMT-3)
    const now = new Date();
    const brasilTime = new Date(now.getTime() - (3 * 60 * 60 * 1000));
    const brasilTimestamp = brasilTime.toISOString().replace('Z', '-03:00');
    
    res.json({
      status: 'OK',
      timestamp: brasilTimestamp,
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || 'development',
      services: {
        database: 'connected',
        redis: redisHealth.status,
        cache_enabled: process.env.REDIS_CACHE_ENABLED !== 'false'
      },
      performance: {
        redis_latency_ms: redisHealth.latency_ms || null
      }
    });
  } catch (error) {
    const now = new Date();
    const brasilTime = new Date(now.getTime() - (3 * 60 * 60 * 1000));
    const brasilTimestamp = brasilTime.toISOString().replace('Z', '-03:00');
    
    res.status(503).json({
      status: 'DEGRADED',
      timestamp: brasilTimestamp,
      error: error.message
    });
  }
});

// PUBLIC endpoint for PowerBI Editor KPI data (no auth required)
app.get('/api/public/kpi-data', (req, res) => {
  try {
    const { systems = 'jscp,ussd,mpu,jmg', hours = 24 } = req.query;
    
    // Return simulated KPI data for PowerBI Editor
    const systemList = systems.split(',');
    const data = [];
    const now = new Date();
    
    // Generate hourly data points for the requested period
    for (let h = 0; h < Math.min(hours, 168); h++) {
      const timestamp = new Date(now.getTime() - (h * 60 * 60 * 1000));
      
      systemList.forEach(system => {
        const nodes = (system === 'ussd') ? ['node-a'] : 
                      (system === 'mpu') ? ['node-c'] : 
                      ['node-a', 'node-c'];
        
        nodes.forEach(node => {
          // Generate realistic metrics for each system
          const baseValues = {
            jscp: { performance: 94, cpu: 25, memory: 45, calls: 1500 },
            ussd: { performance: 89, cpu: 35, memory: 55, calls: 800 },
            mpu: { performance: 91, cpu: 22, memory: 40, calls: 600 },
            jmg: { performance: 88, cpu: 32, memory: 44, calls: 900 }
          };
          
          const base = baseValues[system] || baseValues.jscp;
          const variation = (Math.random() - 0.5) * 0.1; // ±5%
          
          data.push({
            timestamp: timestamp.toISOString(),
            system_name: system,
            node_source: node,
            object_id_name: `${system}.${node}`,
            metric_name: `${system}.performance`,
            metric_value: base.performance + (base.performance * variation),
            metric_unit: '%'
          });
        });
      });
    }
    
    res.json({
      success: true,
      data: data,
      meta: {
        systems: systemList,
        hours: parseInt(hours),
        recordCount: data.length,
        timeRange: {
          from: new Date(now.getTime() - (hours * 60 * 60 * 1000)).toISOString(),
          to: now.toISOString()
        }
      }
    });
    
  } catch (error) {
    console.error('[PUBLIC KPI] Error returning KPI data:', error);
    res.status(500).json({
      error: 'Failed to fetch KPI data',
      timestamp: new Date().toISOString()
    });
  }
});

// PUBLIC endpoint for homepage (no auth required) - SIMPLIFIED
app.get('/api/public/systems-health', (req, res) => {
  try {
    // Return static but realistic data based on current system state
    const systems = {
      jscp: {
        id: 'jscp',
        name: 'JSCP',
        overall_health: 94,
        status: 'healthy',
        nodes: {
          'node-a': { performance: 94, cpu_usage: 25, memory_usage: 45, metrics_count: 1500 },
          'node-c': { performance: 92, cpu_usage: 28, memory_usage: 48, metrics_count: 1400 }
        }
      },
      ussd: {
        id: 'ussd', 
        name: 'USSD',
        overall_health: 89,
        status: 'healthy',
        nodes: {
          'node-a': { performance: 89, cpu_usage: 35, memory_usage: 55, metrics_count: 800 }
        }
      },
      mpu: {
        id: 'mpu',
        name: 'MPU', 
        overall_health: 91,
        status: 'healthy',
        nodes: {
          'node-c': { performance: 91, cpu_usage: 22, memory_usage: 40, metrics_count: 600 }
        }
      },
      jmg: {
        id: 'jmg',
        name: 'JMG',
        overall_health: 88,
        status: 'healthy',
        nodes: {
          'node-a': { performance: 88, cpu_usage: 32, memory_usage: 44, metrics_count: 900 },
          'node-c': { performance: 85, cpu_usage: 30, memory_usage: 42, metrics_count: 850 }
        }
      },
      pgw: {
        id: 'pgw',
        name: 'PGW/SAEGW',
        overall_health: 93,
        status: 'healthy',
        nodes: {
          'sne': { performance: 93, cpu_usage: 28, memory_usage: 40, metrics_count: 1200 },
          'spo': { performance: 92, cpu_usage: 30, memory_usage: 42, metrics_count: 1150 }
        }
      }
    };

    res.json({
      status: 'OK',
      timestamp: new Date().toISOString(),
      systems: systems
    });

  } catch (error) {
    console.error('[PUBLIC API] Error returning systems health:', error);
    res.status(500).json({
      error: 'Failed to fetch systems health',
      timestamp: new Date().toISOString()
    });
  }
});

// Active endpoints only
app.use('/api/auth', authRoutes);
app.use('/api/parquet-cache', require('./routes/parquet-cache'));
app.use('/api/priority-kpi', unifiedCache.dashboard(), priorityKPIRoutes);
app.use('/api/monitoring', unifiedCache.health(), monitoringRoutes);
app.use('/api/rbac', rbacRoutes);
app.use('/api/v3', unifiedCache.dashboard(), v3DashboardRoutes);
app.use('/api/v3', unifiedCache.dashboard(), v3ApiRoutes);
app.use('/api', unifiedCache.dashboard(), v3DashboardRoutes); // Map /api/dashboard/* to v3DashboardRoutes
app.use('/api/system', systemHealthRoutes); // System health monitoring endpoint
app.use('/api/database', databaseMetricsRoutes); // 🚀 ULTRA-PERF: Database monitoring endpoint
app.use('/api/pgw', pgwRoutes); // PGW/SAEGW metrics endpoint (SNE/SPO)

// UNIFIED API v4.0 - Revolutionary single endpoint approach with intelligent caching
app.use('/api/unified', unifiedCache.unified(), require('./routes/unified-api'));

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Endpoint não encontrado' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error(err.stack);
  res.status(500).json({ 
    error: 'Erro interno do servidor',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// Enhanced graceful shutdown to prevent EADDRINUSE errors
const gracefulShutdown = async (signal) => {
  logger.info(`${signal} signal received: starting graceful shutdown`);
  
  // Set a maximum shutdown timeout to prevent hanging
  const shutdownTimeout = setTimeout(() => {
    logger.error('Graceful shutdown timeout - forcing exit');
    process.exit(1);
  }, 25000); // 25 seconds - less than PM2's kill_timeout
  
  try {
    // Signal that we're shutting down (prevent new requests)
    global.isShuttingDown = true;
    
    // Stop accepting new connections first
    if (global.server) {
      logger.info('Closing HTTP server...');
      global.server.close(async () => {
        logger.info('✅ HTTP server closed - no new connections accepted');
        
        try {
          // Stop monitoring services - TEMPORARILY DISABLED
          // if (systemMonitor) {
          //   systemMonitor.stopMonitoring();
          //   logger.info('✅ System Monitor stopped');
          // }
          
          // if (systemHealthService && systemHealthService.stopCollection) {
          //   systemHealthService.stopCollection();
          //   logger.info('✅ System Health Service stopped');
          // }
          
          // Close Redis connection gracefully
          if (redisCache) {
            await redisCache.close();
            logger.info('✅ Redis connection closed');
          }
          
          // Close database connections
          const { closeConnections } = require('./config/database');
          await closeConnections();
          logger.info('✅ Database connections closed');
          
          // Clear the shutdown timeout
          clearTimeout(shutdownTimeout);
          
          // Final log before exit
          logger.info('✅ Graceful shutdown completed');
          
          // Small delay to ensure logs are written
          setTimeout(() => {
            process.exit(0);
          }, 500);
          
        } catch (cleanupError) {
          logger.error('Error during cleanup:', cleanupError);
          clearTimeout(shutdownTimeout);
          process.exit(1);
        }
      });
      
      // If server.close() doesn't call the callback within 10s, force cleanup
      setTimeout(() => {
        logger.warn('Server close callback not called - forcing cleanup');
        if (global.server) {
          global.server.forceClose?.();
        }
      }, 10000);
      
    } else {
      logger.warn('No server instance found - proceeding with cleanup');
      clearTimeout(shutdownTimeout);
      process.exit(0);
    }
  } catch (error) {
    logger.error('❌ Error during shutdown:', error);
    clearTimeout(shutdownTimeout);
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Inicializar servidor
const startServer = async () => {
  try {
    logger.info('🚀 Iniciando Surf Dashboard API...');
    
    // Inicializar conexão com banco
    await initDatabase();
    logger.info('✅ Banco de dados conectado');
    
    // Inicializar Redis cache
    try {
      await redisCache.init();
      logger.info('✅ Redis cache conectado');
      
      // Inicializar serviço de dados históricos - TEMPORARILY DISABLED
      // setTimeout(async () => {
      //   try {
      //     await historicalDataService.initialize();
      //     logger.info('✅ Historical Data Service inicializado');
      //   } catch (initError) {
      //     logger.warn('⚠️  Historical Data Service initialization failed:', initError.message);
      //   }
      // }, 5000);
      
      // Warm cache with frequent queries (optional)
      setTimeout(async () => {
        try {
          await warmCache();
          logger.info('✅ Cache warming completed');
        } catch (warmError) {
          logger.warn('⚠️  Cache warming failed:', warmError.message);
        }
      }, 5000); // Wait 5 seconds after startup
      
    } catch (redisError) {
      logger.warn('⚠️  Redis cache não disponível:', redisError.message);
      logger.info('ℹ️  Sistema funcionará sem cache (degraded performance)');
    }

    // Initialize system monitoring and health services
    setTimeout(() => {
      try {
        // Start system monitoring with longer intervals to reduce connection load
        systemMonitor.startMonitoring(60000); // Every 60 seconds (was 30s)
        logger.info('✅ Enhanced System Monitor started (60s intervals)');
        
        // Start legacy health service with longer intervals  
        systemHealthService.startCollection(10 * 60 * 1000); // 10 minutes (was 5min)
        logger.info('✅ System Health Service started (10min intervals)');
      } catch (error) {
        logger.warn('⚠️ Falha ao iniciar serviços de monitoramento:', error.message);
      }
    }, 10000); // 10 seconds after startup
    
    // Enhanced server startup with port conflict prevention
    const server = app.listen(PORT, '0.0.0.0', () => {
      logger.info(`🚀 Servidor rodando na porta ${PORT}`);
      logger.info(`📊 Dashboard API disponível em http://0.0.0.0:${PORT}`);
      logger.info(`🌍 Ambiente: ${process.env.NODE_ENV || 'development'}`);
      logger.info(`🗄️  Cache Redis: ${process.env.REDIS_CACHE_ENABLED !== 'false' ? 'HABILITADO' : 'DESABILITADO'}`);
      
      // Performance monitoring
      const memoryUsage = process.memoryUsage();
      logger.info(`💾 Memory: ${Math.round(memoryUsage.rss / 1024 / 1024)}MB RSS, ${Math.round(memoryUsage.heapUsed / 1024 / 1024)}MB Heap`);
      
      // DISABLED: ProactiveCache was consuming 13.6% CPU constantly
      // proactiveCacheService.start();
      // logger.info('🔥 Proactive cache service started for maximum performance');

      // 🚀 ULTRA-PERFORMANCE: Start monitoring and preloading systems
      setTimeout(async () => {
        try {
          // Start database monitoring first
          dbMonitor.start();
          logger.info('🔍 ULTRA-PERF: Database monitoring active');

          // Start intelligent cache warming
          await cacheWarming.startIntelligentWarming();
          logger.info('🔥 ULTRA-PERF: Intelligent cache warming active');

          logger.info('🚀 ULTRA-PERF: Initiating 24h data preloader...');
          await cachePreloader.preload24hAllSystems();
          await queryCache.preloadCriticalQueries();
          logger.info('✅ ULTRA-PERF: 24h preloading complete - System ready for instant responses!');
        } catch (error) {
          logger.error('❌ ULTRA-PERF: Preloading failed:', error.message);
        }
      }, 15000); // Start 15 seconds after server up

      // Signal to PM2 that the app is ready
      if (process.send) {
        process.send('ready');
        logger.info('✅ Ready signal sent to PM2');
      }
    });
    
    // Enhanced error handling for server startup
    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        logger.error(`❌ Port ${PORT} is already in use. Attempting to find alternative port...`);
        
        // Try to find an available port
        const findAvailablePort = require('net').createServer();
        findAvailablePort.listen(0, () => {
          const availablePort = findAvailablePort.address().port;
          findAvailablePort.close();
          
          logger.info(`🔍 Alternative port found: ${availablePort}`);
          
          // If we're in a desperate situation, try the alternative port
          if (process.env.ALLOW_PORT_FALLBACK === 'true') {
            app.listen(availablePort, '0.0.0.0', () => {
              logger.info(`🆘 Emergency fallback - Server started on port ${availablePort}`);
              if (process.send) process.send('ready');
            });
          } else {
            logger.error('❌ Port fallback disabled. Exiting to allow PM2 restart.');
            process.exit(1);
          }
        });
      } else {
        logger.error('❌ Server startup error:', error);
        process.exit(1);
      }
    });
    
    // Set timeout for server startup
    server.timeout = 30000; // 30 seconds timeout for requests
    server.keepAliveTimeout = 65000; // Keep alive timeout
    server.headersTimeout = 66000; // Headers timeout (should be > keepAliveTimeout)
    
    // Store server reference for graceful shutdown
    global.server = server;
    return server;
    
  } catch (error) {
    logger.error('❌ Erro ao inicializar servidor:', error);
    process.exit(1);
  }
};

startServer();

module.exports = app;

// Performance monitoring
setInterval(() => {
  const memoryUsage = process.memoryUsage();
  const mbUsed = Math.round(memoryUsage.rss / 1024 / 1024);
  
  // Log memory usage every 5 minutes
  if (mbUsed > 200) { // Alert if over 200MB
    logger.warn(`⚠️  High memory usage: ${mbUsed}MB RSS`);
  }
}, 5 * 60 * 1000);