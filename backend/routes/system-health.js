const express = require('express');
const { exec } = require('child_process');
const { promisify } = require('util');
const mysql = require('mysql2/promise');
const redis = require('redis');

const router = express.Router();
const execAsync = promisify(exec);

// Redis client for cache monitoring
let redisClient;
try {
    redisClient = redis.createClient({
        host: 'localhost',
        port: 6379
    });
    redisClient.connect();
} catch (error) {
    console.error('Redis connection error:', error);
}

/**
 * Comprehensive system health check endpoint
 * Returns detailed metrics for monitoring dashboard performance
 */
router.get('/health', async (req, res) => {
    const timestamp = new Date().toISOString();
    const healthData = {
        timestamp,
        status: 'healthy',
        metrics: {},
        issues: [],
        recommendations: []
    };

    try {
        // System Resource Metrics
        const systemMetrics = await collectSystemMetrics();
        healthData.metrics.system = systemMetrics;

        // PM2 Process Metrics
        const pm2Metrics = await collectPM2Metrics();
        healthData.metrics.pm2 = pm2Metrics;

        // Database Connection Pool Status
        const dbMetrics = await collectDatabaseMetrics();
        healthData.metrics.database = dbMetrics;

        // Redis Cache Performance
        const cacheMetrics = await collectRedisMetrics();
        healthData.metrics.cache = cacheMetrics;

        // Network and I/O Performance
        const ioMetrics = await collectIOMetrics();
        healthData.metrics.io = ioMetrics;

        // Performance Analysis
        const analysis = analyzePerformance(healthData.metrics);
        healthData.issues = analysis.issues;
        healthData.recommendations = analysis.recommendations;
        healthData.status = analysis.overallStatus;

        res.json(healthData);

    } catch (error) {
        console.error('System health check error:', error);
        res.status(500).json({
            timestamp,
            status: 'error',
            error: error.message,
            metrics: {},
            issues: ['Failed to collect system metrics'],
            recommendations: ['Check system monitoring configuration']
        });
    }
});

/**
 * Collect system resource metrics (CPU, Memory, Disk)
 */
async function collectSystemMetrics() {
    const metrics = {};

    try {
        // Memory usage
        const { stdout: memInfo } = await execAsync('free -m');
        const memLines = memInfo.split('\n')[1].split(/\s+/);
        const totalMem = parseInt(memLines[1]);
        const usedMem = parseInt(memLines[2]);
        const freeMem = parseInt(memLines[3]);

        metrics.memory = {
            total: totalMem,
            used: usedMem,
            free: freeMem,
            usagePercent: Math.round((usedMem / totalMem) * 100)
        };

        // CPU load averages
        const { stdout: loadavg } = await execAsync('cat /proc/loadavg');
        const loads = loadavg.trim().split(' ');
        metrics.cpu = {
            load1min: parseFloat(loads[0]),
            load5min: parseFloat(loads[1]),
            load15min: parseFloat(loads[2]),
            processes: loads[3]
        };

        // Disk usage
        const { stdout: diskInfo } = await execAsync('df -h /');
        const diskLine = diskInfo.split('\n')[1].split(/\s+/);
        metrics.disk = {
            total: diskLine[1],
            used: diskLine[2],
            available: diskLine[3],
            usagePercent: parseInt(diskLine[4].replace('%', ''))
        };

        // System uptime
        const { stdout: uptime } = await execAsync('cat /proc/uptime');
        const uptimeSeconds = parseFloat(uptime.split(' ')[0]);
        metrics.uptime = {
            seconds: uptimeSeconds,
            days: Math.floor(uptimeSeconds / 86400),
            hours: Math.floor((uptimeSeconds % 86400) / 3600)
        };

    } catch (error) {
        console.error('Error collecting system metrics:', error);
    }

    return metrics;
}

/**
 * Collect PM2 process metrics
 */
async function collectPM2Metrics() {
    const metrics = {};

    try {
        // PM2 process status
        const { stdout: pm2List } = await execAsync('pm2 jlist');
        const processes = JSON.parse(pm2List);

        const surfDashboard = processes.find(p => p.name === 'surf-dashboard-api');

        if (surfDashboard) {
            const monit = surfDashboard.monit;
            const pm2_env = surfDashboard.pm2_env;

            metrics.process = {
                name: surfDashboard.name,
                status: pm2_env.status,
                restarts: pm2_env.restart_time,
                uptime: Date.now() - pm2_env.pm_uptime,
                cpu: monit.cpu,
                memory: {
                    usage: Math.round(monit.memory / 1024 / 1024), // MB
                    rss: Math.round(monit.memory / 1024 / 1024)
                },
                pid: surfDashboard.pid,
                instanceCount: processes.filter(p => p.name === 'surf-dashboard-api').length
            };
        }

        // PM2 God daemon status
        const godProcess = processes.find(p => p.name === 'PM2');
        if (godProcess) {
            metrics.daemon = {
                memory: Math.round(godProcess.monit.memory / 1024 / 1024),
                cpu: godProcess.monit.cpu,
                uptime: Date.now() - godProcess.pm2_env.pm_uptime
            };
        }

    } catch (error) {
        console.error('Error collecting PM2 metrics:', error);
    }

    return metrics;
}

/**
 * Collect database connection pool metrics
 */
async function collectDatabaseMetrics() {
    const metrics = {};

    try {
        // Database connection test
        const connection = await mysql.createConnection({
            host: process.env.RDS_MYSQL_HOST,
            user: process.env.RDS_MYSQL_USER,
            password: process.env.RDS_MYSQL_PASSWORD,
            database: process.env.RDS_MYSQL_DATABASE,
            connectTimeout: 5000
        });

        const startTime = Date.now();
        const [rows] = await connection.execute('SELECT 1 as test');
        const responseTime = Date.now() - startTime;

        metrics.connection = {
            status: 'connected',
            responseTime,
            host: process.env.RDS_MYSQL_HOST,
            database: process.env.RDS_MYSQL_DATABASE
        };

        // Get connection statistics
        const [threadStats] = await connection.execute("SHOW GLOBAL STATUS LIKE 'Threads_%'");
        const [connStats] = await connection.execute("SHOW GLOBAL STATUS LIKE '%Connection%'");
        const [slowQueries] = await connection.execute("SHOW GLOBAL STATUS LIKE 'Slow_queries'");

        metrics.threads = {};
        threadStats.forEach(stat => {
            metrics.threads[stat.Variable_name.toLowerCase()] = parseInt(stat.Value);
        });

        metrics.connections = {};
        connStats.forEach(stat => {
            if (stat.Variable_name === 'Connections' ||
                stat.Variable_name === 'Max_used_connections' ||
                stat.Variable_name.includes('Connection_errors')) {
                metrics.connections[stat.Variable_name.toLowerCase()] = parseInt(stat.Value);
            }
        });

        metrics.performance = {
            slow_queries: parseInt(slowQueries[0].Value),
            threads_connected: metrics.threads.threads_connected,
            threads_running: metrics.threads.threads_running
        };

        await connection.end();

    } catch (error) {
        console.error('Error collecting database metrics:', error);
        metrics.connection = {
            status: 'error',
            error: error.message
        };
    }

    return metrics;
}

/**
 * Collect Redis cache metrics
 */
async function collectRedisMetrics() {
    const metrics = {};

    try {
        if (redisClient && redisClient.isOpen) {
            // Redis memory info
            const memoryInfo = await redisClient.info('memory');
            const statsInfo = await redisClient.info('stats');
            const clientsInfo = await redisClient.info('clients');

            // Parse memory info
            const memoryLines = memoryInfo.split('\n');
            memoryLines.forEach(line => {
                if (line.includes('used_memory_human:')) {
                    metrics.memory_used = line.split(':')[1].trim();
                }
                if (line.includes('used_memory_peak_human:')) {
                    metrics.memory_peak = line.split(':')[1].trim();
                }
                if (line.includes('maxmemory_human:')) {
                    metrics.memory_limit = line.split(':')[1].trim();
                }
                if (line.includes('mem_fragmentation_ratio:')) {
                    metrics.fragmentation_ratio = parseFloat(line.split(':')[1].trim());
                }
            });

            // Parse stats info
            const statsLines = statsInfo.split('\n');
            statsLines.forEach(line => {
                if (line.includes('keyspace_hits:')) {
                    metrics.keyspace_hits = parseInt(line.split(':')[1].trim());
                }
                if (line.includes('keyspace_misses:')) {
                    metrics.keyspace_misses = parseInt(line.split(':')[1].trim());
                }
                if (line.includes('instantaneous_ops_per_sec:')) {
                    metrics.ops_per_second = parseInt(line.split(':')[1].trim());
                }
                if (line.includes('total_commands_processed:')) {
                    metrics.total_commands = parseInt(line.split(':')[1].trim());
                }
                if (line.includes('expired_keys:')) {
                    metrics.expired_keys = parseInt(line.split(':')[1].trim());
                }
            });

            // Calculate hit ratio
            const totalRequests = metrics.keyspace_hits + metrics.keyspace_misses;
            metrics.hit_ratio = totalRequests > 0 ?
                Math.round((metrics.keyspace_hits / totalRequests) * 100) : 0;

            // Parse clients info
            const clientsLines = clientsInfo.split('\n');
            clientsLines.forEach(line => {
                if (line.includes('connected_clients:')) {
                    metrics.connected_clients = parseInt(line.split(':')[1].trim());
                }
            });

            metrics.status = 'connected';

        } else {
            metrics.status = 'disconnected';
            metrics.error = 'Redis client not available';
        }

    } catch (error) {
        console.error('Error collecting Redis metrics:', error);
        metrics.status = 'error';
        metrics.error = error.message;
    }

    return metrics;
}

/**
 * Collect I/O and network metrics
 */
async function collectIOMetrics() {
    const metrics = {};

    try {
        // Network interface statistics
        const { stdout: netdev } = await execAsync('cat /proc/net/dev');
        const netLines = netdev.split('\n').slice(2);

        metrics.network = {};
        netLines.forEach(line => {
            if (line.trim() && (line.includes('ens5') || line.includes('eth0'))) {
                const parts = line.trim().split(/\s+/);
                const iface = parts[0].replace(':', '');
                metrics.network[iface] = {
                    rx_bytes: parseInt(parts[1]),
                    rx_packets: parseInt(parts[2]),
                    rx_errors: parseInt(parts[3]),
                    tx_bytes: parseInt(parts[9]),
                    tx_packets: parseInt(parts[10]),
                    tx_errors: parseInt(parts[11])
                };
            }
        });

        // Disk I/O statistics
        const { stdout: diskstats } = await execAsync('cat /proc/diskstats');
        const diskLines = diskstats.split('\n');

        metrics.disk_io = {};
        diskLines.forEach(line => {
            if (line.includes('nvme0n1 ')) {
                const parts = line.trim().split(/\s+/);
                metrics.disk_io.nvme0n1 = {
                    reads_completed: parseInt(parts[3]),
                    reads_sectors: parseInt(parts[5]),
                    writes_completed: parseInt(parts[7]),
                    writes_sectors: parseInt(parts[9]),
                    io_time: parseInt(parts[12])
                };
            }
        });

        // Connection statistics
        const { stdout: netstat } = await execAsync('ss -tuln | wc -l');
        metrics.tcp_connections = parseInt(netstat.trim()) - 1; // Subtract header line

    } catch (error) {
        console.error('Error collecting I/O metrics:', error);
    }

    return metrics;
}

/**
 * Analyze performance and identify issues
 */
function analyzePerformance(metrics) {
    const issues = [];
    const recommendations = [];
    let overallStatus = 'healthy';

    // Check system resources
    if (metrics.system) {
        if (metrics.system.memory && metrics.system.memory.usagePercent > 85) {
            issues.push(`High memory usage: ${metrics.system.memory.usagePercent}%`);
            recommendations.push('Consider increasing instance size or optimizing memory usage');
            overallStatus = 'warning';
        }

        if (metrics.system.cpu && metrics.system.cpu.load1min > 8) { // 8 CPU cores
            issues.push(`High CPU load: ${metrics.system.cpu.load1min}`);
            recommendations.push('Investigate high CPU processes and optimize queries');
            overallStatus = 'warning';
        }

        if (metrics.system.disk && metrics.system.disk.usagePercent > 90) {
            issues.push(`High disk usage: ${metrics.system.disk.usagePercent}%`);
            recommendations.push('Clean up old logs and temporary files');
            overallStatus = 'critical';
        }
    }

    // Check PM2 process health
    if (metrics.pm2 && metrics.pm2.process) {
        if (metrics.pm2.process.restarts > 100) {
            issues.push(`High restart count: ${metrics.pm2.process.restarts} restarts`);
            recommendations.push('Investigate application crashes and memory leaks');
            overallStatus = 'warning';
        }

        if (metrics.pm2.process.memory && metrics.pm2.process.memory.usage > 300) {
            issues.push(`High process memory: ${metrics.pm2.process.memory.usage}MB`);
            recommendations.push('Monitor for memory leaks and optimize data structures');
            if (overallStatus !== 'critical') overallStatus = 'warning';
        }
    }

    // Check database performance
    if (metrics.database) {
        if (metrics.database.connection && metrics.database.connection.responseTime > 1000) {
            issues.push(`Slow database response: ${metrics.database.connection.responseTime}ms`);
            recommendations.push('Optimize slow queries and check database indices');
            overallStatus = 'warning';
        }

        if (metrics.database.threads && metrics.database.threads.threads_connected > 100) {
            issues.push(`High database connections: ${metrics.database.threads.threads_connected}`);
            recommendations.push('Review connection pooling and implement connection limits');
            if (overallStatus !== 'critical') overallStatus = 'warning';
        }

        if (metrics.database.performance && metrics.database.performance.slow_queries > 200000) {
            issues.push(`High slow query count: ${metrics.database.performance.slow_queries}`);
            recommendations.push('Identify and optimize slow queries, add missing indices');
            overallStatus = 'warning';
        }
    }

    // Check Redis cache performance
    if (metrics.cache) {
        if (metrics.cache.hit_ratio < 50) {
            issues.push(`Low cache hit ratio: ${metrics.cache.hit_ratio}%`);
            recommendations.push('Review cache strategy and TTL settings');
            if (overallStatus !== 'critical') overallStatus = 'warning';
        }

        if (metrics.cache.fragmentation_ratio > 1.5) {
            issues.push(`High memory fragmentation: ${metrics.cache.fragmentation_ratio}`);
            recommendations.push('Consider Redis memory optimization or restart');
        }
    }

    // If no issues found
    if (issues.length === 0) {
        recommendations.push('System performance is optimal');
        recommendations.push('Continue monitoring for trend analysis');
    }

    return { issues, recommendations, overallStatus };
}

module.exports = router;