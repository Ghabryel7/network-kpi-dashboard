/**
 * System Health Service
 * Serviço para coleta e armazenamento de métricas de sistema EC2
 * Data: 2025-08-29
 */

const mysql = require('mysql2/promise');

// Configuração específica para System Health (sem propriedades extras)
const dbConfig = {
  host: process.env.RDS_MYSQL_HOST,
  port: process.env.RDS_MYSQL_PORT || 3306,
  user: process.env.RDS_MYSQL_USER,
  password: process.env.RDS_MYSQL_PASSWORD,
  database: process.env.RDS_MYSQL_DATABASE,
  ssl: {
    rejectUnauthorized: false
  }
};
const { exec } = require('child_process');
const { promisify } = require('util');

const execAsync = promisify(exec);

class SystemHealthService {
  constructor() {
    this.isCollecting = false;
    this.collectionInterval = null;
  }

  /**
   * Inicia coleta automática de métricas (se não estiver rodando)
   * @param {number} intervalMs - Intervalo em milissegundos (padrão: 5 minutos)
   */
  startCollection(intervalMs = 5 * 60 * 1000) {
    if (this.isCollecting) {
      console.log('[SYSTEM-HEALTH] Coleta já está em execução');
      return;
    }

    console.log(`[SYSTEM-HEALTH] Iniciando coleta automática (${intervalMs / 1000}s)`);
    
    // Primeira coleta imediata
    this.collectAndStoreMetrics().catch(error => {
      console.error('[SYSTEM-HEALTH] Erro na coleta inicial:', error);
    });

    // Coleta periódica
    this.collectionInterval = setInterval(async () => {
      try {
        await this.collectAndStoreMetrics();
      } catch (error) {
        console.error('[SYSTEM-HEALTH] Erro na coleta periódica:', error);
      }
    }, intervalMs);

    this.isCollecting = true;
  }

  /**
   * Para a coleta automática
   */
  stopCollection() {
    if (this.collectionInterval) {
      clearInterval(this.collectionInterval);
      this.collectionInterval = null;
    }
    this.isCollecting = false;
    console.log('[SYSTEM-HEALTH] Coleta automática parada');
  }

  /**
   * Coleta métricas atuais e salva no banco
   */
  async collectAndStoreMetrics() {
    let connection;
    
    try {
      console.log('[SYSTEM-HEALTH] Coletando métricas do sistema...');

      // Coletar métricas
      const metrics = await this.collectSystemMetrics();
      
      // Conectar ao banco
      connection = await mysql.createConnection(dbConfig);
      
      // Salvar métricas principais
      await this.saveMetrics(connection, metrics);
      
      // Salvar top processos
      if (metrics.processes && metrics.processes.top_cpu) {
        await this.saveTopProcesses(connection, metrics);
      }

      console.log(`[SYSTEM-HEALTH] Métricas salvas - CPU: ${metrics.cpu.usage_percent}%, RAM: ${metrics.memory.used_percent}%, Disk: ${metrics.disk.used_percent}%`);

    } catch (error) {
      console.error('[SYSTEM-HEALTH] Erro ao coletar e salvar métricas:', error);
      throw error;
    } finally {
      if (connection) {
        await connection.end();
      }
    }
  }

  /**
   * Coleta métricas do sistema usando comandos Linux
   */
  async collectSystemMetrics() {
    try {
      const [
        cpuInfo,
        memoryInfo, 
        diskInfo,
        loadInfo,
        uptimeInfo,
        processInfo,
        hostname
      ] = await Promise.all([
        this.getCPUUsage(),
        this.getMemoryUsage(),
        this.getDiskUsage(),
        this.getLoadAverage(),
        this.getSystemUptime(),
        this.getTopProcesses(),
        this.getHostname()
      ]);

      return {
        timestamp: new Date(),
        hostname,
        cpu: cpuInfo,
        memory: memoryInfo,
        disk: diskInfo,
        load: loadInfo,
        uptime: uptimeInfo,
        processes: processInfo
      };
    } catch (error) {
      console.error('[SYSTEM-HEALTH] Erro ao coletar métricas:', error);
      throw error;
    }
  }

  /**
   * Salva métricas principais na tabela system_metrics_history
   */
  async saveMetrics(connection, metrics) {
    const insertQuery = `
      INSERT INTO system_metrics_history (
        metric_timestamp,
        hostname,
        cpu_usage_percent,
        cpu_cores,
        cpu_status,
        cpu_user_percent,
        cpu_system_percent,
        cpu_iowait_percent,
        memory_total_bytes,
        memory_used_bytes,
        memory_available_bytes,
        memory_used_percent,
        memory_status,
        swap_total_bytes,
        swap_used_bytes,
        swap_used_percent,
        disk_total_gb,
        disk_used_gb,
        disk_available_gb,
        disk_used_percent,
        disk_status,
        load_1min,
        load_5min,
        load_15min,
        load_status,
        running_processes,
        total_processes,
        uptime_seconds,
        uptime_days
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    // Extrair valores de disco (converter de string para número)
    const diskTotalGb = this.parseStorageValue(metrics.disk.total);
    const diskUsedGb = this.parseStorageValue(metrics.disk.used);
    const diskAvailableGb = this.parseStorageValue(metrics.disk.available || '0');

    const values = [
      metrics.timestamp,
      metrics.hostname,
      metrics.cpu.usage_percent,
      metrics.cpu.cores,
      metrics.cpu.status,
      metrics.cpu.details?.user || 0,
      metrics.cpu.details?.system || 0,
      metrics.cpu.details?.iowait || 0,
      metrics.memory.total_bytes,
      metrics.memory.used_bytes,
      metrics.memory.available_bytes,
      metrics.memory.used_percent,
      metrics.memory.status,
      metrics.memory.swap?.total_bytes || 0,
      metrics.memory.swap?.used_bytes || 0,
      metrics.memory.swap?.used_percent || 0,
      diskTotalGb,
      diskUsedGb,
      diskAvailableGb,
      metrics.disk.used_percent,
      metrics.disk.status,
      metrics.load.load_1min,
      metrics.load.load_5min,
      metrics.load.load_15min,
      metrics.load.status,
      metrics.load.running_processes,
      metrics.load.total_processes,
      metrics.uptime.uptime_seconds,
      metrics.uptime.uptime_days
    ];

    await connection.execute(insertQuery, values);
  }

  /**
   * Salva top processos na tabela system_top_processes
   */
  async saveTopProcesses(connection, metrics) {
    const insertQuery = `
      INSERT INTO system_top_processes (
        metric_timestamp,
        hostname,
        process_user,
        process_pid,
        cpu_percent,
        memory_percent,
        command_line,
        cpu_rank
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;

    // Salvar apenas os top 5 processos
    const topProcesses = metrics.processes.top_cpu.slice(0, 5);
    
    for (let i = 0; i < topProcesses.length; i++) {
      const process = topProcesses[i];
      const values = [
        metrics.timestamp,
        metrics.hostname,
        process.user,
        process.pid,
        process.cpu_percent,
        process.memory_percent,
        process.command.substring(0, 500), // Limitar tamanho do comando
        i + 1 // ranking (1-5)
      ];

      await connection.execute(insertQuery, values);
    }
  }

  /**
   * Converte valores de storage (ex: "9.6G", "100G") para GB numérico
   */
  parseStorageValue(storageStr) {
    if (!storageStr || typeof storageStr !== 'string') return 0;
    
    const match = storageStr.match(/([\d.]+)([KMGT]?)/);
    if (!match) return 0;
    
    const value = parseFloat(match[1]);
    const unit = match[2];
    
    switch (unit) {
      case 'K': return value / 1024 / 1024; // KB to GB
      case 'M': return value / 1024; // MB to GB
      case 'G': return value; // GB
      case 'T': return value * 1024; // TB to GB
      default: return value / 1024 / 1024 / 1024; // Bytes to GB
    }
  }

  /**
   * CPU Usage via /proc/stat
   */
  async getCPUUsage() {
    try {
      const { stdout: stat1 } = await execAsync('cat /proc/stat | head -1');
      await new Promise(resolve => setTimeout(resolve, 1000));
      const { stdout: stat2 } = await execAsync('cat /proc/stat | head -1');
      
      const parseStatLine = (line) => {
        const values = line.trim().split(/\s+/).slice(1).map(Number);
        const [user, nice, system, idle, iowait, irq, softirq, steal] = values;
        return {
          user, nice, system, idle, iowait, irq, softirq, steal,
          total: values.reduce((a, b) => a + b, 0)
        };
      };

      const stats1 = parseStatLine(stat1);
      const stats2 = parseStatLine(stat2);
      
      const totalDiff = stats2.total - stats1.total;
      const idleDiff = stats2.idle - stats1.idle;
      
      const cpuUsage = totalDiff > 0 ? ((totalDiff - idleDiff) / totalDiff) * 100 : 0;

      const { stdout: coresInfo } = await execAsync('nproc');
      const cores = parseInt(coresInfo.trim());

      return {
        usage_percent: Math.round(cpuUsage * 100) / 100,
        cores: cores,
        status: cpuUsage > 90 ? 'critical' : cpuUsage > 75 ? 'warning' : 'ok',
        details: {
          user: ((stats2.user - stats1.user) / totalDiff) * 100,
          system: ((stats2.system - stats1.system) / totalDiff) * 100,
          iowait: ((stats2.iowait - stats1.iowait) / totalDiff) * 100
        }
      };
    } catch (error) {
      return { usage_percent: 0, cores: 1, status: 'error', error: error.message };
    }
  }

  /**
   * Memory Usage via /proc/meminfo
   */
  async getMemoryUsage() {
    try {
      const { stdout } = await execAsync('cat /proc/meminfo');
      const lines = stdout.split('\n');
      
      const memInfo = {};
      lines.forEach(line => {
        const match = line.match(/^(\w+):\s*(\d+)\s*kB/);
        if (match) {
          memInfo[match[1]] = parseInt(match[2]) * 1024;
        }
      });

      const totalMem = memInfo.MemTotal || 0;
      const availableMem = memInfo.MemAvailable || 0;
      const usedMem = totalMem - availableMem;
      const usedPercent = totalMem > 0 ? (usedMem / totalMem) * 100 : 0;

      const totalSwap = memInfo.SwapTotal || 0;
      const freeSwap = memInfo.SwapFree || 0;
      const usedSwap = totalSwap - freeSwap;

      return {
        total_bytes: totalMem,
        used_bytes: usedMem,
        available_bytes: availableMem,
        used_percent: Math.round(usedPercent * 100) / 100,
        status: usedPercent > 90 ? 'critical' : usedPercent > 80 ? 'warning' : 'ok',
        swap: {
          total_bytes: totalSwap,
          used_bytes: usedSwap,
          free_bytes: freeSwap,
          used_percent: totalSwap > 0 ? Math.round((usedSwap / totalSwap) * 10000) / 100 : 0
        }
      };
    } catch (error) {
      return { total_bytes: 0, used_bytes: 0, available_bytes: 0, used_percent: 0, status: 'error', error: error.message };
    }
  }

  /**
   * Disk Usage via df command
   */
  async getDiskUsage() {
    try {
      const { stdout } = await execAsync('df -h --total --exclude-type=tmpfs --exclude-type=devtmpfs');
      const lines = stdout.split('\n').filter(line => line.trim());
      
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (line.includes('total')) {
          const parts = line.split(/\s+/);
          const usedPercent = parseInt(parts[4]?.replace('%', '')) || 0;
          
          return {
            total: parts[1] || '0',
            used: parts[2] || '0', 
            available: parts[3] || '0',
            used_percent: usedPercent,
            status: usedPercent > 85 ? 'critical' : usedPercent > 75 ? 'warning' : 'ok'
          };
        }
      }

      return { total: '0', used: '0', available: '0', used_percent: 0, status: 'ok' };
    } catch (error) {
      return { total: '0', used: '0', available: '0', used_percent: 0, status: 'error', error: error.message };
    }
  }

  /**
   * Load Average via /proc/loadavg
   */
  async getLoadAverage() {
    try {
      const { stdout } = await execAsync('cat /proc/loadavg');
      const parts = stdout.trim().split(' ');
      
      const load1 = parseFloat(parts[0]) || 0;
      const load5 = parseFloat(parts[1]) || 0;
      const load15 = parseFloat(parts[2]) || 0;
      
      const processParts = parts[3]?.split('/') || ['0', '0'];
      const runningProcesses = parseInt(processParts[0]) || 0;
      const totalProcesses = parseInt(processParts[1]) || 0;

      return {
        load_1min: load1,
        load_5min: load5,
        load_15min: load15,
        running_processes: runningProcesses,
        total_processes: totalProcesses,
        status: load1 > 8 ? 'critical' : load1 > 4 ? 'warning' : 'ok'
      };
    } catch (error) {
      return { load_1min: 0, load_5min: 0, load_15min: 0, running_processes: 0, total_processes: 0, status: 'error', error: error.message };
    }
  }

  /**
   * System Uptime via /proc/uptime
   */
  async getSystemUptime() {
    try {
      const { stdout } = await execAsync('cat /proc/uptime');
      const uptimeSeconds = parseFloat(stdout.split(' ')[0]) || 0;
      
      return {
        uptime_seconds: Math.floor(uptimeSeconds),
        uptime_days: Math.round((uptimeSeconds / 86400) * 100) / 100
      };
    } catch (error) {
      return { uptime_seconds: 0, uptime_days: 0, error: error.message };
    }
  }

  /**
   * Top processes by CPU usage
   */
  async getTopProcesses() {
    try {
      const { stdout } = await execAsync('ps aux --sort=-%cpu | head -6');
      const lines = stdout.split('\n').filter(line => line.trim());
      
      const processes = [];
      for (let i = 1; i < lines.length && i <= 5; i++) {
        const parts = lines[i].split(/\s+/);
        if (parts.length >= 11) {
          processes.push({
            user: parts[0],
            pid: parseInt(parts[1]),
            cpu_percent: parseFloat(parts[2]),
            memory_percent: parseFloat(parts[3]),
            command: parts.slice(10).join(' ')
          });
        }
      }

      return {
        top_cpu: processes,
        count: processes.length
      };
    } catch (error) {
      return { top_cpu: [], count: 0, error: error.message };
    }
  }

  /**
   * Get hostname
   */
  async getHostname() {
    try {
      const { stdout } = await execAsync('hostname');
      return stdout.trim();
    } catch (error) {
      return 'unknown';
    }
  }

  /**
   * Limpeza de dados antigos
   */
  async cleanupOldMetrics() {
    let connection;
    
    try {
      connection = await mysql.createConnection(dbConfig);
      
      // Executar procedure de limpeza
      await connection.execute('CALL CleanupSystemMetrics()');
      
      console.log('[SYSTEM-HEALTH] Limpeza de dados antigos concluída');
      
    } catch (error) {
      console.error('[SYSTEM-HEALTH] Erro na limpeza de dados antigos:', error);
    } finally {
      if (connection) {
        await connection.end();
      }
    }
  }
}

// Singleton instance
const systemHealthService = new SystemHealthService();

module.exports = systemHealthService;