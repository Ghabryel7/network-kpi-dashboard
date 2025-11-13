#!/usr/bin/env node

/**
 * SURF TELECOM - UNIFIED DATA PROCESSOR v4.0
 * 
 * ARQUITETURA UNIFICADA: 1 COLETA → 1 TRATAMENTO → MÚLTIPLOS USOS
 * 
 * DESIGN PRINCIPLES:
 * - Single source of truth para processamento de dados
 * - Modular: cada tipo de saída é um "consumer" 
 * - Timezone handling centralizado
 * - Fórmulas PT1M/PT5M padronizadas
 * - Node synchronization inteligente
 * - Cache strategy unificada
 */

const AWS = require('aws-sdk');
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

class UnifiedDataProcessor {
  constructor() {
    this.s3 = new AWS.S3({ region: process.env.AWS_REGION || 'sa-east-1' });
    this.bucket = 'bucket-surf-desempenho';
    
    // Configuração de sistemas
    this.systems = [
      { name: 'jscp', nodes: ['node-a', 'node-c'], requiresSync: true, basicFile: true, countersFile: true },
      { name: 'reu', nodes: ['node-a', 'node-c'], requiresSync: true, basicFile: false, countersFile: true },
      // SIU metrics are included in JSCP counters file - no separate system needed
      { name: 'ussd', nodes: ['node-a', 'node-c'], requiresSync: false, basicFile: true, countersFile: true },
      { name: 'mpu', nodes: ['node-a', 'node-c'], requiresSync: false, basicFile: true, countersFile: true },
      // JMG habilitado - processando dados de ambos os nodes
      { name: 'jmg', nodes: ['node-a', 'node-c'], requiresSync: false, basicFile: true, countersFile: true }
    ];
    
    // Métricas por sistema - DEFINIÇÃO CENTRAL
    this.metricsConfig = {
      jscp: {
        performance: { formula: 'PT5M', unit: 'ops/s', priority: 1 },
        alive: { formula: 'AVG', unit: 'count', priority: 1 },
        idp: { formula: 'PT5M', unit: 'calls/s', priority: 2 },
        'idp-call': { formula: 'PT5M', unit: 'calls/s', priority: 2 },
        'idp-call-ocsi': { formula: 'PT5M', unit: 'calls/s', priority: 3 },
        'idp-call-tcsi': { formula: 'PT5M', unit: 'calls/s', priority: 3 },
        'reu-connect': { formula: 'PT5M', unit: 'conn/s', priority: 2, source: 'counters' },
        'reu-reject': { formula: 'PT5M', unit: 'rej/s', priority: 2, source: 'counters' },
        'reu-accept-ach': { formula: 'PT5M', unit: 'ach/s', priority: 2, source: 'counters' },
        // Missing REU Actions metrics from jscp.md
        'reu-action-unknown': { formula: 'PT5M', unit: 'unknown/s', priority: 3, source: 'counters' },
        'reu-alive-01': { formula: 'PT5M', unit: 'alive/s', priority: 3, source: 'counters' },
        'reu-status': { formula: 'PT5M', unit: 'status/s', priority: 3, source: 'counters' },
        // SmartGuard Anti-Spam metrics (from counters file columns KO, KS, KQ)
        'reu-performance': { formula: 'PT5M', unit: 'ops/s', priority: 1, source: 'counters' },
        'blockandsendnack': { formula: 'PT5M', unit: 'block/s', priority: 2, source: 'counters' },
        'noaction': { formula: 'PT5M', unit: 'noact/s', priority: 2, source: 'counters' },
        'tcap.num-ic-dlg': { formula: 'AVG', unit: 'sessions', priority: 1, source: 'counters' },
        'apache.cpuload': { formula: 'AVG', unit: '%', priority: 3 },
        'minisar.mem.%used': { formula: 'AVG', unit: '%', priority: 3 },
        'mysql.conn-%used': { formula: 'AVG', unit: '%', priority: 3 }
      },
      // SmartGuard Anti-Spam metrics (separate system or under REU)
      reu: {
        'reu-performance': { formula: 'PT5M', unit: 'ops/s', priority: 1, source: 'counters' },
        'blockandsendnack': { formula: 'PT5M', unit: 'block/s', priority: 2, source: 'counters' },
        'noaction': { formula: 'PT5M', unit: 'noact/s', priority: 2, source: 'counters' }
      },
      // SIU system metrics (inside counters file but separate naming)
      siu: {
        'tcap.num-ic-dlg': { formula: 'AVG', unit: 'sessions', priority: 1, source: 'counters' }
      },
      ussd: {
        // Performance metrics
        performance: { formula: 'PT5M', unit: 'ops/s', priority: 1, source: 'counters' },
        'smpp-performance': { formula: 'PT5M', unit: 'ops/s', priority: 2, source: 'counters' },
        'sms-performance': { formula: 'PT5M', unit: 'ops/s', priority: 2, source: 'counters' },
        'ussd-performance': { formula: 'PT5M', unit: 'ops/s', priority: 2, source: 'counters' },
        'xml-performance': { formula: 'PT5M', unit: 'ops/s', priority: 1, source: 'counters' },

        // Session metrics
        'xml-sessions': { formula: 'AVG', unit: 'sessions', priority: 1, source: 'counters' },
        'xml-mi': { formula: 'SUM', unit: 'trans/min', priority: 2, source: 'counters' },
        'xml-ni': { formula: 'SUM', unit: 'trans/min', priority: 2, source: 'counters' },

        // HTTP metrics
        'xml-http': { formula: 'PT5M', unit: 'req/s', priority: 1, source: 'counters' },
        'xml-http-success': { formula: 'PT5M', unit: 'req/s', priority: 1, source: 'counters' },
        'xml-http-error': { formula: 'PT5M', unit: 'req/s', priority: 1, source: 'counters' },
        'xml-http-rtt': { formula: 'AVG', unit: 'ms', priority: 2, source: 'counters' },

        // Transaction metrics (usar soma direta para valores baixos)
        'xml-pssd': { formula: 'SUM', unit: 'trans/min', priority: 2, source: 'counters' },
        'xml-pssd-rsp': { formula: 'SUM', unit: 'trans/min', priority: 2, source: 'counters' },
        'xml-ussr': { formula: 'SUM', unit: 'trans/min', priority: 2, source: 'counters' },
        'xml-ussr-final': { formula: 'SUM', unit: 'trans/min', priority: 2, source: 'counters' },
        'xml-ussr-rsp': { formula: 'SUM', unit: 'trans/min', priority: 2, source: 'counters' },
        'xml-ussn': { formula: 'SUM', unit: 'trans/min', priority: 2, source: 'counters' },
        'xml-ussn-rsp': { formula: 'SUM', unit: 'trans/min', priority: 2, source: 'counters' },
        'xml-release': { formula: 'SUM', unit: 'trans/min', priority: 2, source: 'counters' },

        // Release reason metrics (usar soma direta pois são valores baixos)
        'xml-release-app': { formula: 'SUM', unit: 'trans/min', priority: 3, source: 'counters' },
        'xml-release-in': { formula: 'SUM', unit: 'trans/min', priority: 3, source: 'counters' },
        'xml-release-network': { formula: 'SUM', unit: 'trans/min', priority: 3, source: 'counters' }
      },
      mpu: {
        // Performance básica
        performance: { formula: 'PT5M', unit: 'ops/s', priority: 1 },
        alive: { formula: 'AVG', unit: 'count', priority: 1 },

        // Transactions Detail (do JSON)
        'mo-submit': { formula: 'SUM', unit: 'transactions/s', priority: 2 },
        'mo-alert': { formula: 'SUM', unit: 'transactions/s', priority: 2 },
        'mo-command': { formula: 'SUM', unit: 'transactions/s', priority: 2 },
        'mt-deliver': { formula: 'SUM', unit: 'transactions/s', priority: 2 },
        'expired': { formula: 'SUM', unit: 'transactions/s', priority: 2 },
        'cancelled': { formula: 'SUM', unit: 'transactions/s', priority: 2 },
        'eo-total': { formula: 'SUM', unit: 'transactions/s', priority: 2 },
        'et-total': { formula: 'SUM', unit: 'transactions/s', priority: 2 },

        // MO Success and Error metrics (for "Mensagens MPU" charts)
        'mo-ack': { formula: 'SUM', unit: 'acks/s', priority: 1 },
        'mo-ack-rt': { formula: 'AVG', unit: 'ms', priority: 2 },
        'mo-error': { formula: 'SUM', unit: 'errors/s', priority: 1 },
        'mo-error-rt': { formula: 'AVG', unit: 'ms', priority: 2 },
        'mo-error-reason-noreply': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mo-error-reason-memfull': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mo-error-reason-mnp': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mo-error-reason-foreign': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mo-error-reason-roaming': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mo-error-reason-other': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mo-error-reason-fail': { formula: 'SUM', unit: 'errors/s', priority: 2 },

        // MT Success and Error metrics
        'mt-ack': { formula: 'SUM', unit: 'acks/s', priority: 1 },
        'mt-error': { formula: 'SUM', unit: 'errors/s', priority: 1 },
        'mt-error-reason-facnot': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mt-error-reason-inv-addr': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mt-error-reason-notscsub': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mt-error-reason-sc-cong': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mt-error-reason-unk-sub': { formula: 'SUM', unit: 'errors/s', priority: 2 },
        'mt-error-reason-other': { formula: 'SUM', unit: 'errors/s', priority: 2 },

        // Prepaid metrics
        'prepaid-tx': { formula: 'SUM', unit: 'tx/s', priority: 2 },
        'prepaid-tx-charge': { formula: 'SUM', unit: 'charges/s', priority: 2 },
        'prepaid-tx-reserve': { formula: 'SUM', unit: 'reserves/s', priority: 2 },
        'prepaid-tx-commit': { formula: 'SUM', unit: 'commits/s', priority: 2 },
        'prepaid-rx': { formula: 'SUM', unit: 'rx/s', priority: 2 },
        'prepaid-rx-ack': { formula: 'SUM', unit: 'acks/s', priority: 2 },
        'prepaid-rx-err': { formula: 'SUM', unit: 'errors/s', priority: 2 }
      },
      jmg: {
        // Performance básica
        performance: { formula: 'PT5M', unit: 'ops/s', priority: 1 },
        'insms-performance': { formula: 'PT5M', unit: 'ops/s', priority: 1 },
        alive: { formula: 'AVG', unit: 'count', priority: 1 },

        // SMPP SMS Application Interfaces (SAI)
        'smppsai-total-sub': { formula: 'PT5M', unit: 'ops/s', priority: 1 },
        'smppsai-total-dr': { formula: 'PT5M', unit: 'ops/s', priority: 2 },
        'smppsai-total-dlvmo': { formula: 'PT5M', unit: 'ops/s', priority: 2 },

        // SMPP SMSC Interfaces (SI)
        'smppsi-total-sub': { formula: 'PT5M', unit: 'ops/s', priority: 1 },
        'smppsi-total-dr': { formula: 'PT5M', unit: 'ops/s', priority: 2 },
        'smppsi-total-dlvmo': { formula: 'PT5M', unit: 'ops/s', priority: 2 },

        // Other Application Interfaces
        'smtpsai-total-sub': { formula: 'PT5M', unit: 'ops/s', priority: 3 },
        'jxmlsai-total-sub': { formula: 'PT5M', unit: 'ops/s', priority: 2 },
        'soapsai-total-sub': { formula: 'PT5M', unit: 'ops/s', priority: 3 },

        // Legacy metrics for Grafana compatibility
        'surfALG2-smppsix-sub': { formula: 'SUM', unit: 'messages/s', priority: 2 },
        'surfALG2-smppsix-dr': { formula: 'SUM', unit: 'messages/s', priority: 2 },
        'algarTR2-smppsaix-sub': { formula: 'SUM', unit: 'messages/s', priority: 2 },
        'algarTR2-smppsaix-dr': { formula: 'SUM', unit: 'messages/s', priority: 2 },
        'surf2ALG-smppsix-sub': { formula: 'SUM', unit: 'messages/s', priority: 2 },
        'surf2ALG-smppsix-dr': { formula: 'SUM', unit: 'messages/s', priority: 2 },
        'nuageit-jxmlsai-sub': { formula: 'SUM', unit: 'messages/s', priority: 2 }
      }
    };

    // CSV Column Mappings (from jscp.md) - Maps CSV column codes to metric names
    this.columnMappings = {
      // SmartGuard - Anti-Spam - Performance (countersDATA) - Keep original names
      'KO': 'reu.reu-performance',
      'KS': 'reu.blockandsendnack',
      'KQ': 'reu.noaction',

      // JSCP - Performance (countersDATA)
      'CB': 'jscp.performance',

      // IDP - Chamadas por Segundo (countersDATA)
      'CK': 'jscp.idp-call-ocsi',
      'CL': 'jscp.idp-call-tcsi',

      // IDP - Chamadas (countersDATA)
      'CD': 'jscp.idp',
      'CH': 'jscp.idp-call',

      // REU Actions (countersDATA)
      'GT': 'jscp.reu-connect',
      'GU': 'jscp.reu-reject',
      'GY': 'jscp.reu-accept-ach',
      'GZ': 'jscp.reu-action-unknown',
      'KK': 'jscp.reu-alive-01',
      'HA': 'jscp.reu-status',

      // Current Simultaneous Active Sessions (countersDATA)
      'IQ': 'siu.tcap.num-ic-dlg',

      // ============ JMG COLUMN MAPPINGS ============
      // Performance
      'jar.sms-performance': 'jmg.performance',
      'jar.insms-performance': 'jmg.insms-performance',

      // SMPP SMS Application Interfaces (SAI)
      'jar.smppsai-total-sub': 'jmg.smppsai-total-sub',
      'jar.smppsai-total-dr': 'jmg.smppsai-total-dr',
      'jar.smppsai-total-dlvmo': 'jmg.smppsai-total-dlvmo',

      // SMPP SMSC Interfaces (SI)
      'jar.smppsi-total-sub': 'jmg.smppsi-total-sub',
      'jar.smppsi-total-dr': 'jmg.smppsi-total-dr',
      'jar.smppsi-total-dlvmo': 'jmg.smppsi-total-dlvmo',

      // Other Application Interfaces
      'jar.smtpsai-total-sub': 'jmg.smtpsai-total-sub',
      'jar.jxmlsai-total-sub': 'jmg.jxmlsai-total-sub',
      'jar.soapsai-total-sub': 'jmg.soapsai-total-sub',

      // Legacy mappings for Grafana compatibility
      'jar.SurfALG2-smppsix-sub': 'jmg.surfALG2-smppsix-sub',
      'jar.SurfALG2-smppsix-dr': 'jmg.surfALG2-smppsix-dr',
      'jar.AlgarTR2-smppsaix-sub': 'jmg.algarTR2-smppsaix-sub',
      'jar.AlgarTR2-smppsaix-dr': 'jmg.algarTR2-smppsaix-dr',
      'jar.Surf2ALG-smppsix-sub': 'jmg.surf2ALG-smppsix-sub',
      'jar.Surf2ALG-smppsix-dr': 'jmg.surf2ALG-smppsix-dr',
      'jar.nuageit-jxmlsai-sub': 'jmg.nuageit-jxmlsai-sub',

      // ============ MPU COLUMN MAPPINGS ============
      // Performance - encontrei smsc.performance na coluna 89
      'smsc.performance': 'mpu.performance',
      'smsc.alive': 'mpu.alive',

      // Transactions Detail
      'smsc.mo-submit': 'mpu.mo-submit',
      'smsc.mo-alert': 'mpu.mo-alert',
      'smsc.mo-command': 'mpu.mo-command',
      'smsc.mt-deliver': 'mpu.mt-deliver',
      'smsc.expired': 'mpu.expired',
      'smsc.cancelled': 'mpu.cancelled',
      'smsc.eo-total': 'mpu.eo-total',
      'smsc.et-total': 'mpu.et-total',

      // MO Success and Error metrics (for "Mensagens MPU" charts)
      'smsc.mo-ack': 'mpu.mo-ack',
      'smsc.mo-ack-rt': 'mpu.mo-ack-rt',
      'smsc.mo-error': 'mpu.mo-error',
      'smsc.mo-error-rt': 'mpu.mo-error-rt',
      'smsc.mo-error-reason-noreply': 'mpu.mo-error-reason-noreply',
      'smsc.mo-error-reason-memfull': 'mpu.mo-error-reason-memfull',
      'smsc.mo-error-reason-mnp': 'mpu.mo-error-reason-mnp',
      'smsc.mo-error-reason-foreign': 'mpu.mo-error-reason-foreign',
      'smsc.mo-error-reason-roaming': 'mpu.mo-error-reason-roaming',
      'smsc.mo-error-reason-other': 'mpu.mo-error-reason-other',
      'smsc.mo-error-reason-fail': 'mpu.mo-error-reason-fail',

      // MT Success and Error metrics
      'smsc.mt-ack': 'mpu.mt-ack',
      'smsc.mt-error': 'mpu.mt-error',
      'smsc.mt-error-reason-facnot': 'mpu.mt-error-reason-facnot',
      'smsc.mt-error-reason-inv-addr': 'mpu.mt-error-reason-inv-addr',
      'smsc.mt-error-reason-notscsub': 'mpu.mt-error-reason-notscsub',
      'smsc.mt-error-reason-sc-cong': 'mpu.mt-error-reason-sc-cong',
      'smsc.mt-error-reason-unk-sub': 'mpu.mt-error-reason-unk-sub',
      'smsc.mt-error-reason-other': 'mpu.mt-error-reason-other',

      // Prepaid metrics
      'smsc.prepaid-tx': 'mpu.prepaid-tx',
      'smsc.prepaid-tx-charge': 'mpu.prepaid-tx-charge',
      'smsc.prepaid-tx-reserve': 'mpu.prepaid-tx-reserve',
      'smsc.prepaid-tx-commit': 'mpu.prepaid-tx-commit',
      'smsc.prepaid-rx': 'mpu.prepaid-rx',
      'smsc.prepaid-rx-ack': 'mpu.prepaid-rx-ack',
      'smsc.prepaid-rx-err': 'mpu.prepaid-rx-err'
    };

    this.db = null;
  }

  /**
   * TIMEZONE HANDLER CENTRALIZADO
   * Todos os timestamps passam por aqui
   */
  /**
   * Extract date from S3 filename
   */
  extractDateFromFilename(filename) {
    // Extract date from patterns like: counters20250915.csv, jscp-node-1a_20250915.csv
    const dateMatch = filename.match(/(\d{8})/); // Find 8 digits (YYYYMMDD)
    if (dateMatch) {
      const dateStr = dateMatch[1]; // e.g., "20250915"
      const year = dateStr.substring(0, 4);
      const month = dateStr.substring(4, 6);
      const day = dateStr.substring(6, 8);
      return `${year}-${month}-${day}`;
    }

    // Fallback to current date if pattern not found
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  convertTimestamp(csvTimeString, fileKey = '') {
    // Se já é um objeto Date, retorna direto
    if (csvTimeString instanceof Date) {
      return csvTimeString;
    }

    // Se é string, processa normalmente
    if (typeof csvTimeString === 'string') {
      const date = this.extractDateFromFilename(fileKey);

      // Lógica simples: Se S3 está em BR, usar direto. Se em UTC, fazer -3h
      const dateTimeString = `${date}T${csvTimeString}`;
      const localDateTime = new Date(dateTimeString);

      // Verificar se precisa ajustar timezone (detectar se está em UTC ou BR)
      const currentHour = new Date().getHours(); // Hora atual BR
      const csvHour = parseInt(csvTimeString.split(':')[0]); // Hora do CSV

      // Se CSV está 3+ horas à frente, provavelmente está em UTC → fazer -3h
      if (csvHour - currentHour >= 3) {
        localDateTime.setHours(localDateTime.getHours() - 3);
      }

      return localDateTime;
    }

    // Fallback: tentar criar Date do input
    return new Date(csvTimeString);
  }

  /**
   * FÓRMULA CALCULATOR CENTRALIZADA
   */
  calculateMetricValue(metricName, system, rawValues, bucketSize = 60) {
    const config = this.metricsConfig[system]?.[metricName];
    if (!config) return null;

    const sum = rawValues.reduce((a, b) => a + b, 0);
    const count = rawValues.length;
    const avg = sum / count;
    const min = Math.min(...rawValues);
    const max = Math.max(...rawValues);

    switch (config.formula) {
      case 'PT1M':
        return { value: sum / 60, sum, count, min, max, unit: config.unit };
      case 'PT5M':
        // CORRIGIDO para 1min: Dividir soma por 60 segundos em vez de usar média
        // Isso restaura o cálculo correto de throughput/segundo
        return { value: sum / 60, sum, count, min, max, unit: config.unit };
      case 'SUM':
        // Para métricas com valores baixos, usar soma direta (ex: USSD release reasons)
        return { value: sum, sum, count, min, max, unit: config.unit };
      case 'AVG':
      default:
        return { value: avg, sum, count, min, max, unit: config.unit };
    }
  }

  /**
   * NODE SYNCHRONIZATION CHECKER
   */
  async checkNodeSynchronization(system) {
    if (!system.requiresSync || system.nodes.length <= 1) {
      return { synced: true, reason: 'no_sync_required' };
    }

    console.log(`🔄 Checking sync for ${system.name}: ${system.nodes.join(', ')}`);

    const fileInfos = [];

    for (const node of system.nodes) {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const prefix = `desempenho/${system.name}/${node}/raw/${year}/${month}/`;
      
      try {
        const objects = await this.s3.listObjectsV2({
          Bucket: this.bucket,
          Prefix: prefix,
          MaxKeys: 20
        }).promise();

        const latestFile = objects.Contents
          .filter(obj => obj.Key.endsWith('.csv'))
          .sort((a, b) => b.LastModified - a.LastModified)[0];

        if (latestFile) {
          fileInfos.push({
            node,
            file: latestFile.Key,
            lastModified: latestFile.LastModified
          });
        }
      } catch (error) {
        console.warn(`⚠️  Cannot check ${node}: ${error.message}`);
      }
    }

    if (fileInfos.length !== system.nodes.length) {
      return { synced: false, reason: 'missing_nodes', available: fileInfos.length };
    }

    // Calcular diferença entre arquivos
    const timestamps = fileInfos.map(f => f.lastModified.getTime());
    const maxDiff = Math.max(...timestamps) - Math.min(...timestamps);
    const diffMinutes = maxDiff / (1000 * 60);

    console.log(`⏱️  Node time difference: ${diffMinutes.toFixed(2)} minutes`);

    if (diffMinutes <= 20000) { // Buffer aumentado temporariamente para recuperação (20000min ≈ 14 dias)
      return { synced: true, reason: 'within_buffer', diffMinutes };
    } else {
      return { synced: false, reason: 'time_diff_too_large', diffMinutes };
    }
  }

  /**
   * DATA EXTRACTOR - Responsável APENAS por ler e parsear o CSV.
   * A lógica de exclusão de dados parciais foi movida para a camada de agregação.
   */
  async extractDataFromFile(fileKey) {
    console.log(`📄 Extracting: ${fileKey}`);

    try {
      const response = await this.s3.getObject({
        Bucket: this.bucket,
        Key: fileKey
      }).promise();

      const csvContent = response.Body.toString('utf-8');
      const lines = csvContent.split('\n').filter(line => line.trim());

      if (lines.length <= 1) {
        throw new Error('Empty or invalid CSV file');
      }

      const headers = lines[0].split(',');
      const dataRows = [];

      // Apenas extrai todas as linhas válidas do CSV
      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',');

        if (values.length === headers.length && this.isValidTimestamp(values[0])) {
          // Extrai a data do nome do arquivo para criar um timestamp completo
          const fileDate = this.extractDateFromFilename(fileKey); // Ex: "2025-09-15"
          const fullTimestamp = new Date(`${fileDate}T${values[0]}`); // Timestamp completo

          dataRows.push({
            timestamp: fullTimestamp, // Armazena como objeto Date
            values: values.slice(1).map((v, idx) => {
              const csvColumn = headers[idx + 1].trim();
              // Check if this column has a mapping, otherwise use the column name directly
              const metric = this.columnMappings[csvColumn] || csvColumn;
              return {
                metric: metric,
                value: parseFloat(v) || 0,
                originalColumn: csvColumn // Keep track of original CSV column for debugging
              };
            }).filter(item => {
              // Only include items that either have a column mapping or match existing metric patterns
              const metric = item.metric;
              return this.columnMappings[item.originalColumn] ||
                     metric.includes('jscp.') ||
                     metric.includes('reu.') ||
                     metric.includes('siu.') ||
                     metric.includes('ussd.') ||
                     metric.includes('mpu.') ||
                     metric.includes('jmg.');
            })
          });
        }
      }

      console.log(`✅ Extracted ${dataRows.length} total rows from ${fileKey}`);

      // Map headers using column mappings
      const mappedHeaders = headers.slice(1).map(h => {
        const csvColumn = h.trim();
        return this.columnMappings[csvColumn] || csvColumn;
      }).filter(header => {
        // Only include headers that are either mapped or match system patterns
        const originalColumn = headers.slice(1).find(h => (this.columnMappings[h.trim()] || h.trim()) === header);
        return originalColumn && (
          this.columnMappings[originalColumn.trim()] ||
          header.includes('jscp.') ||
          header.includes('reu.') ||
          header.includes('siu.') ||
          header.includes('ussd.') ||
          header.includes('mpu.') ||
          header.includes('jmg.')
        );
      });

      console.log(`🔄 Column mappings applied: ${Object.keys(this.columnMappings).length} mappings available`);
      console.log(`📊 Filtered to ${mappedHeaders.length} relevant metrics from ${headers.length - 1} total columns`);

      return {
        success: true,
        headers: mappedHeaders,
        data: dataRows,
        fileKey
      };

    } catch (error) {
      console.error(`❌ Extraction failed for ${fileKey}:`, error.message);
      return { success: false, error: error.message, fileKey };
    }
  }

  /**
   * DATA PROCESSOR - Processa dados extraídos em diferentes formatos
   */
  processExtractedData(extractedData, system, node, outputFormat = 'aggregated_5min') {
    if (!extractedData.success) {
      return { success: false, error: extractedData.error };
    }

    const { headers, data, fileKey } = extractedData;
    const processedData = [];

    // Filtrar apenas métricas configuradas para o sistema
    const systemMetrics = this.metricsConfig[system] || {};

    switch (outputFormat) {
      case 'aggregated_5min':
        return this.processFor5MinAggregation(data, headers, system, node, systemMetrics, fileKey);
      
      case 'realtime_api':
        return this.processForRealtimeAPI(data, headers, system, node, systemMetrics);
      
      case 'charts_api':
        return this.processForChartsAPI(data, headers, system, node, systemMetrics);
      
      case 'raw_storage':
        return this.processForRawStorage(data, headers, system, node);
      
      default:
        throw new Error(`Unknown output format: ${outputFormat}`);
    }
  }

  /**
   * OUTPUT PROCESSOR: 5-Minute Aggregation (para tabela agregada)
   */
  processFor5MinAggregation(data, headers, system, node, systemMetrics, fileKey = '') {
    const buckets = new Map();

    data.forEach(row => {
      // row.timestamp já é um objeto Date completo
      const bucketTime = this.createTimeBucket(row.timestamp, 1); // 1min buckets for real-time analysis
      const bucketKey = bucketTime.toISOString();

      if (!buckets.has(bucketKey)) {
        buckets.set(bucketKey, new Map());
      }

      row.values.forEach(({ metric, value }) => {
        // Preservar nome original das métricas genéricas (reu.*, apache.*, mysql.*, etc)
        // Só adicionar prefixo do sistema para métricas específicas do sistema
        let fullMetricName;
        let metricName;

        if (metric.startsWith(`${system}.`)) {
          // Métrica específica do sistema - remover prefixo para checagem
          metricName = metric.split('.').slice(1).join('.');
          fullMetricName = metric; // Manter nome original
        } else if (metric.includes('.')) {
          // Métrica genérica (reu.*, apache.*, etc) - manter nome original
          metricName = metric;
          fullMetricName = metric;

          // Log específico para métricas REU para verificação
          // DESATIVADO: Gerava 105MB/min de logs! (24/10/2025)
          // if (metric.startsWith('reu.')) {
          //   console.log(`[REU Metric Fix] Métrica encontrada: '${metric}'. Associando ao sistema: '${system}'.`);
          // }
        } else {
          // Métrica sem prefixo - adicionar prefixo do sistema
          metricName = metric;
          fullMetricName = `${system}.${metric}`;
        }

        // Só processar métricas configuradas OU métricas genéricas (reu.*, apache.*, mysql.*, etc)
        if (!systemMetrics[metricName] && !metricName.includes('.')) return;

        const metricKey = `${fullMetricName}|${node}`;

        if (!buckets.get(bucketKey).has(metricKey)) {
          buckets.get(bucketKey).set(metricKey, []);
        }

        buckets.get(bucketKey).get(metricKey).push(value);
      });
    });

    // FILTRO DE BUCKETS INCOMPLETOS: Remover o bucket mais recente se estiver incompleto
    const sortedBuckets = Array.from(buckets.keys()).sort();
    let filteredBuckets = new Map(buckets);

    if (sortedBuckets.length > 0) {
      const lastBucketKey = sortedBuckets[sortedBuckets.length - 1];
      const lastBucket = buckets.get(lastBucketKey);

      // SMART PARTIAL BUCKET HANDLING - Suaviza buckets parciais para evitar "quedas"
      const sampleMetric = lastBucket.keys().next().value;
      if (sampleMetric) {
        const sampleCount = lastBucket.get(sampleMetric).length;
        const isPartialBucket = sampleCount < 10; // Menos que 10 registros = parcial

        if (isPartialBucket && sortedBuckets.length > 1) {
          // Suavizar bucket parcial com base no bucket anterior
          const prevBucketKey = sortedBuckets[sortedBuckets.length - 2];
          const prevBucket = buckets.get(prevBucketKey);

          // Aplicar suavização nos valores parciais
          for (const [metricKey, values] of lastBucket.entries()) {
            const prevValues = prevBucket.get(metricKey) || [0];
            const avgPrev = prevValues.reduce((a, b) => a + b, 0) / prevValues.length;
            const avgCurrent = values.reduce((a, b) => a + b, 0) / values.length;

            // Interpolar: 70% bucket anterior + 30% atual (suavização)
            const smoothedValue = (avgPrev * 0.7) + (avgCurrent * 0.3);
            lastBucket.set(metricKey, [smoothedValue]);
          }

          console.log(`📊 Smoothed partial bucket ${lastBucketKey} (${sampleCount} records) - Anti-drop filter`);
        } else {
          console.log(`✅ Including latest bucket ${lastBucketKey} (${sampleCount} records) - Real-time analysis`);
        }
      }
    }

    // Processar buckets filtrados em registros para inserção no banco
    const records = [];

    for (const [bucketTime, metricsMap] of filteredBuckets.entries()) {
      for (const [metricKey, values] of metricsMap.entries()) {
        const [fullMetricName, nodeSource] = metricKey.split('|');
        const metricName = fullMetricName.split('.')[1];

        const calculated = this.calculateMetricValue(metricName, system, values);
        if (!calculated) continue;

        records.push({
          timestamp_bucket: bucketTime,
          system_name: system,
          node_name: nodeSource,
          metric_name: fullMetricName,
          avg_value: calculated.value,
          min_value: calculated.min,
          max_value: calculated.max,
          sum_value: calculated.sum,
          count_records: calculated.count
        });
      }
    }

    console.log(`🎯 Generated ${records.length} aggregated records for ${system}/${node}`);
    
    return {
      success: true,
      format: 'aggregated_5min',
      records,
      system,
      node
    };
  }

  /**
   * OUTPUT PROCESSOR: Realtime API Format
   */
  processForRealtimeAPI(data, headers, system, node, systemMetrics) {
    const realtimeData = [];

    data.forEach(row => {
      const utcTimestamp = this.convertTimestamp(row.timestamp);
      
      row.values.forEach(({ metric, value }) => {
        // Extrair nome da métrica sem prefixo do sistema
        const metricName = metric.startsWith(`${system}.`) ? metric.split('.').slice(1).join('.') : metric;
        
        if (!systemMetrics[metricName]) return; // Só métricas configuradas
        
        const calculated = this.calculateMetricValue(metricName, system, [value]);
        if (!calculated) return;

        realtimeData.push({
          system: system,
          node: node,
          metric: `${system}.${metricName}`,
          value: calculated.value,
          unit: calculated.unit,
          timestamp: utcTimestamp.toISOString()
        });
      });
    });

    return {
      success: true,
      format: 'realtime_api',
      data: realtimeData,
      system,
      node
    };
  }

  /**
   * OUTPUT PROCESSOR: Charts API Format (Chart.js compatible)
   */
  processForChartsAPI(data, headers, system, node, systemMetrics) {
    const chartData = new Map();

    data.forEach(row => {
      const utcTimestamp = this.convertTimestamp(row.timestamp);
      const bucketTime = this.createTimeBucket(utcTimestamp, 1); // 1min buckets for real-time charts
      
      row.values.forEach(({ metric, value }) => {
        // Extrair nome da métrica sem prefixo do sistema
        const metricName = metric.startsWith(`${system}.`) ? metric.split('.').slice(1).join('.') : metric;
        
        if (!systemMetrics[metricName]) return;
        
        const fullMetricName = `${system}.${metricName}`;
        
        if (!chartData.has(fullMetricName)) {
          chartData.set(fullMetricName, {
            metric: fullMetricName,
            unit: systemMetrics[metricName].unit,
            data: new Map()
          });
        }
        
        const metricChart = chartData.get(fullMetricName);
        const timeKey = bucketTime.toISOString();
        
        if (!metricChart.data.has(timeKey)) {
          metricChart.data.set(timeKey, []);
        }
        
        metricChart.data.get(timeKey).push(value);
      });
    });

    // Convert to Chart.js format
    const chartResults = [];

    for (const [metricName, chartInfo] of chartData.entries()) {
      const labels = Array.from(chartInfo.data.keys()).sort();
      const values = labels.map(label => {
        const rawValues = chartInfo.data.get(label);
        const metric = metricName.split('.')[1];
        const calculated = this.calculateMetricValue(metric, system, rawValues);
        return calculated ? calculated.value : 0;
      });

      chartResults.push({
        metric: metricName,
        unit: chartInfo.unit,
        node: node,
        labels,
        data: values
      });
    }

    return {
      success: true,
      format: 'charts_api',
      charts: chartResults,
      system,
      node
    };
  }

  /**
   * STORAGE LAYER - Responsável por salvar dados processados
   */
  async storeProcessedData(processedData) {
    if (!processedData.success) {
      throw new Error(`Cannot store failed processing: ${processedData.error}`);
    }

    switch (processedData.format) {
      case 'aggregated_5min':
        return await this.storeAggregatedData(processedData.records);
      
      case 'raw_storage':
        return await this.storeRawData(processedData.records);
      
      default:
        // Formats like 'realtime_api' and 'charts_api' are not stored, just returned
        return { success: true, message: 'Data processed but not stored (API format)' };
    }
  }

  /**
   * DATABASE: Store aggregated data
   */
  async storeAggregatedData(records) {
    if (records.length === 0) return { success: true, inserted: 0 };

    await this.connectToDatabase();

    // BATCH INSERT for large datasets (1min buckets generate 5x more data)
    const BATCH_SIZE = 1000; // MySQL placeholder limit is ~65535, safe batch size
    let totalInserted = 0;

    try {
      for (let i = 0; i < records.length; i += BATCH_SIZE) {
        const batch = records.slice(i, i + BATCH_SIZE);
        const values = [];

        batch.forEach(record => {
          values.push([
            record.timestamp_bucket,
            record.system_name,
            record.node_name,
            record.metric_name,
            record.avg_value,
            record.min_value,
            record.max_value,
            record.sum_value,
            record.count_records,
            new Date()
          ]);
        });

        const placeholders = values.map(() => '(?,?,?,?,?,?,?,?,?,?)').join(',');

        const query = `
          INSERT INTO kpi_metrics_aggregated_1min (
            timestamp_bucket, system_name, node_name, metric_name,
            avg_value, min_value, max_value, sum_value, count_records, created_at
          ) VALUES ${placeholders}
          ON DUPLICATE KEY UPDATE
            avg_value = VALUES(avg_value),
            min_value = VALUES(min_value),
            max_value = VALUES(max_value),
            sum_value = VALUES(sum_value),
            count_records = VALUES(count_records)
        `;

        const flatValues = values.flat();
        await this.db.execute(query, flatValues);
        totalInserted += batch.length;

        console.log(`📦 Stored batch ${Math.ceil((i + BATCH_SIZE) / BATCH_SIZE)}/${Math.ceil(records.length / BATCH_SIZE)}: ${batch.length} records`);
      }

      console.log(`✅ Total stored: ${totalInserted} aggregated records`);
      return { success: true, inserted: totalInserted };

    } catch (error) {
      console.error('❌ Storage error:', error.message);
      throw error;
    }
  }

  /**
   * UNIFIED PROCESSOR - Main orchestrator
   */
  async processSystemUnified(system, outputFormats = ['aggregated_5min']) {
    console.log(`\n🎯 UNIFIED PROCESSING: ${system.name.toUpperCase()}`);

    // 1. Check node synchronization
    const syncCheck = await this.checkNodeSynchronization(system);
    if (!syncCheck.synced) {
      console.log(`⏳ Skipping ${system.name} - ${syncCheck.reason} (${syncCheck.diffMinutes?.toFixed(2)}min)`);
      return { success: false, reason: syncCheck.reason, system: system.name };
    }

    const results = [];

    // 2. Process each node
    for (const node of system.nodes) {
      console.log(`\n📡 Processing node: ${system.name}/${node}`);

      // 3. Determine which files to process
      const filesToProcess = await this.getFilesToProcess(system, node);
      
      for (const fileKey of filesToProcess) {
        // 4. SINGLE DATA EXTRACTION
        const extractedData = await this.extractDataFromFile(fileKey);
        
        if (!extractedData.success) {
          console.warn(`⚠️  Skipping ${fileKey}: ${extractedData.error}`);
          continue;
        }

        // 5. MULTIPLE OUTPUT PROCESSING
        for (const format of outputFormats) {
          const processedData = this.processExtractedData(extractedData, system.name, node, format);
          
          if (processedData.success) {
            // 6. Store if needed
            if (['aggregated_5min', 'raw_storage'].includes(format)) {
              await this.storeProcessedData(processedData);
            }
            
            results.push(processedData);
          }
        }
      }
    }

    console.log(`✅ ${system.name} unified processing complete: ${results.length} outputs`);
    return { success: true, results, system: system.name };
  }

  /**
   * FILE SELECTOR - Inteligent file selection based on metrics needed
   */
  async getFilesToProcess(system, node, maxFiles = 2) {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const prefix = `desempenho/${system.name}/${node}/raw/${year}/${month}/`;
    
    const objects = await this.s3.listObjectsV2({
      Bucket: this.bucket,
      Prefix: prefix,
      MaxKeys: 100 // FIXED: Increased from 50 to 100 to ensure recent files are always included
    }).promise();

    const todayFiles = objects.Contents
      .filter(obj => obj.Key.endsWith('.csv'))
      .sort((a, b) => {
        // Extract date from filename (e.g., jscp-node-1a_20250915.csv or counters20250915.csv)
        const dateA = a.Key.match(/(\d{8})/)?.[1] || '00000000';
        const dateB = b.Key.match(/(\d{8})/)?.[1] || '00000000';
        // FIXED: Always sort by date in filename (newest first), ignore LastModified for date-based selection
        // This ensures we always use the most recent file based on the date in filename, not upload time
        return dateB.localeCompare(dateA);
      });

    // Pegar o arquivo básico mais recente (por data no nome do arquivo)
    const basicFiles = todayFiles.filter(f => f.Key.includes(`${system.name}-node-1`));
    const countersFiles = todayFiles.filter(f => f.Key.includes('counters'));

    console.log(`📋 ALL files for ${system.name}/${node}:`, todayFiles.map(f => ({ key: f.Key, date: f.Key.match(/(\d{8})/)?.[1] })));
    console.log(`🔍 Basic files found:`, basicFiles.map(f => ({ key: f.Key, date: f.Key.match(/(\d{8})/)?.[1] })));
    console.log(`🔍 Counters files found:`, countersFiles.map(f => ({ key: f.Key, date: f.Key.match(/(\d{8})/)?.[1] })));

    const basicFile = basicFiles[0]; // Primeiro na lista ordenada por data
    const countersFile = countersFiles[0]; // Primeiro na lista ordenada por data

    console.log(`📁 Selected: basicFile=${basicFile?.Key}, countersFile=${countersFile?.Key}`);

    const filesToProcess = [];

    // Para sistemas que APENAS usam counters files (JSCP, JMG, MPU)
    if (system.countersFile && !system.basicFile && countersFile) {
      filesToProcess.push(countersFile.Key);
      console.log(`📁 Using ONLY counters file for ${system.name}: ${countersFile.Key}`);
    }
    // Para sistemas que preferem basic files
    else if (system.basicFile && basicFile) {
      filesToProcess.push(basicFile.Key);
      console.log(`📁 Using basic file for ${system.name}: ${basicFile.Key}`);

      // Adicionar counters file se necessário para métricas específicas
      const systemMetrics = this.metricsConfig[system.name] || {};
      const needsCounters = Object.values(systemMetrics).some(m => m.source === 'counters');

      if (needsCounters && countersFile && system.countersFile) {
        filesToProcess.push(countersFile.Key);
        console.log(`📁 Adding counters file for additional metrics: ${countersFile.Key}`);
      }
    }
    // Fallback para counters se basic não disponível
    else if (countersFile && system.countersFile) {
      filesToProcess.push(countersFile.Key);
      console.log(`📁 Using counters file as fallback for ${system.name}: ${countersFile.Key}`);
    }

    return filesToProcess.slice(0, maxFiles);
  }

  /**
   * UTILITIES
   */
  createTimeBucket(timestamp, minutes) {
    const bucket = new Date(timestamp);
    bucket.setMinutes(Math.floor(bucket.getMinutes() / minutes) * minutes);
    bucket.setSeconds(0);
    bucket.setMilliseconds(0);
    return bucket;
  }

  isValidTimestamp(timeStr) {
    return /^([01]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/.test(timeStr);
  }

  async connectToDatabase() {
    if (!this.db) {
      const dbConfig = {
        host: process.env.RDS_MYSQL_HOST || 'rds-desempenho-01.cawiqezxrk9h.sa-east-1.rds.amazonaws.com',
        user: process.env.RDS_MYSQL_USER || 'admin',
        password: process.env.RDS_MYSQL_PASSWORD || 'x3L721\\nfPu(YT>',
        database: process.env.RDS_MYSQL_DATABASE || 'surf_telecom',
        charset: 'utf8mb4',
        timezone: '+00:00'
      };

      this.db = await mysql.createConnection(dbConfig);
      console.log('✅ Unified database connection established');
    }
  }

  /**
   * PUBLIC API - Main entry point
   */
  async runUnifiedSync(outputFormats = ['aggregated_5min']) {
    const startTime = Date.now();
    console.log('🚀 STARTING UNIFIED DATA PROCESSOR v4.0');

    try {
      await this.connectToDatabase();
      
      const results = [];
      for (const system of this.systems) {
        const result = await this.processSystemUnified(system, outputFormats);
        results.push(result);
      }

      const duration = Math.round((Date.now() - startTime) / 1000);
      const successCount = results.filter(r => r.success).length;
      
      console.log('✅ UNIFIED SYNC COMPLETED');
      console.log(`📊 Systems: ${successCount}/${results.length} successful`);
      console.log(`⏱️  Duration: ${duration}s`);

      return { success: true, results, duration };

    } catch (error) {
      console.error('❌ UNIFIED SYNC FAILED:', error.message);
      throw error;
    } finally {
      if (this.db) {
        await this.db.end();
      }
    }
  }
}

// Export for use as module
module.exports = UnifiedDataProcessor;

// CLI execution
if (require.main === module) {
  const processor = new UnifiedDataProcessor();
  processor.runUnifiedSync(['aggregated_5min'])
    .then(() => {
      console.log('🎉 Unified processing completed successfully');
      process.exit(0);
    })
    .catch(error => {
      console.error('💥 Unified processing failed:', error);
      process.exit(1);
    });
}