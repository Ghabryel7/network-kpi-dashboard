-- =====================================================================
-- Tabelas para Métricas PGW/SAEGW (SNE e SPO)
-- Criado: 2025-09-30
-- Descrição: Estrutura otimizada para dados XML 3GPP (granularidade 10min)
-- =====================================================================

-- Tabela agregada de 10 minutos (compatível com granularidade PT600S do XML)
CREATE TABLE IF NOT EXISTS `pgw_metrics_aggregated_10min` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `system_name` VARCHAR(50) NOT NULL COMMENT 'pgw',
  `node_name` VARCHAR(50) NOT NULL COMMENT 'sne ou spo',
  `metric_category` VARCHAR(50) NOT NULL COMMENT 'health, connectivity, policy',
  `metric_name` VARCHAR(100) NOT NULL COMMENT 'cpu, memory, gxSuccessRate, etc',

  -- Valores estatísticos
  `avg_value` DECIMAL(15,4) NOT NULL,
  `min_value` DECIMAL(15,4) NOT NULL,
  `max_value` DECIMAL(15,4) NOT NULL,
  `sum_value` DECIMAL(15,4) NOT NULL,
  `count_records` INT NOT NULL,
  `last_value` DECIMAL(15,4) NULL COMMENT 'Último valor no período',

  -- Threshold status (calculado no insert)
  `alert_status` ENUM('green', 'yellow', 'red', 'neutral') DEFAULT 'neutral',

  -- Timestamp
  `timestamp_bucket` TIMESTAMP NOT NULL COMMENT 'Bucket de 10 minutos (endTime do XML)',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_pgw_metric_bucket` (`system_name`, `node_name`, `metric_category`, `metric_name`, `timestamp_bucket`),
  KEY `idx_pgw_system_bucket` (`system_name`, `timestamp_bucket`),
  KEY `idx_pgw_node_bucket` (`node_name`, `timestamp_bucket`),
  KEY `idx_pgw_category_bucket` (`metric_category`, `timestamp_bucket`),
  KEY `idx_pgw_timestamp` (`timestamp_bucket`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
COMMENT='Métricas agregadas PGW/SAEGW (SNE/SPO) - granularidade 10 minutos';

-- Tabela de métricas brutas (opcional - para debugging e análise detalhada)
CREATE TABLE IF NOT EXISTS `pgw_metrics_raw` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `system_name` VARCHAR(50) NOT NULL,
  `node_name` VARCHAR(50) NOT NULL,
  `metric_group` VARCHAR(100) NOT NULL COMMENT 'measInfoId do XML (KPISystemCP-ISA, etc)',
  `metric_name` VARCHAR(100) NOT NULL,
  `metric_value` DECIMAL(20,6) NOT NULL,
  `object_ldn` VARCHAR(255) NULL COMMENT 'measObjLdn completo (slot/card)',
  `metric_timestamp` TIMESTAMP NOT NULL COMMENT 'endTime do granPeriod',
  `file_source` VARCHAR(500) NULL COMMENT 'Nome do arquivo S3 origem',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (`id`),
  KEY `idx_pgw_raw_timestamp` (`system_name`, `node_name`, `metric_timestamp`),
  KEY `idx_pgw_raw_metric` (`metric_name`, `metric_timestamp`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
COMMENT='Métricas brutas PGW (antes da agregação) - opcional para análise detalhada';

-- Tabela de status de sincronização S3
CREATE TABLE IF NOT EXISTS `pgw_sync_status` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `node_name` VARCHAR(50) NOT NULL,
  `file_path` VARCHAR(500) NOT NULL,
  `file_timestamp` TIMESTAMP NOT NULL,
  `sync_status` ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending',
  `records_processed` INT DEFAULT 0,
  `error_message` TEXT NULL,
  `processed_at` TIMESTAMP NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_pgw_file` (`node_name`, `file_path`),
  KEY `idx_pgw_sync_status` (`sync_status`, `created_at`),
  KEY `idx_pgw_file_timestamp` (`file_timestamp`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
COMMENT='Controle de sincronização de arquivos XML PGW do S3';

-- View para facilitar queries do dashboard (opcional)
CREATE OR REPLACE VIEW `pgw_latest_metrics` AS
SELECT
  system_name,
  node_name,
  metric_category,
  metric_name,
  avg_value AS value,
  alert_status,
  timestamp_bucket AS timestamp
FROM pgw_metrics_aggregated_10min
WHERE timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
ORDER BY timestamp_bucket DESC;

-- =====================================================================
-- Stored Procedure para cleanup automático (manter apenas 10 dias)
-- =====================================================================
DELIMITER $$

CREATE PROCEDURE IF NOT EXISTS `cleanup_pgw_old_metrics`()
BEGIN
  DECLARE deleted_aggregated INT DEFAULT 0;
  DECLARE deleted_raw INT DEFAULT 0;
  DECLARE retention_date TIMESTAMP;

  SET retention_date = DATE_SUB(NOW(), INTERVAL 10 DAY);

  -- Limpar métricas agregadas antigas
  DELETE FROM pgw_metrics_aggregated_10min
  WHERE timestamp_bucket < retention_date;
  SET deleted_aggregated = ROW_COUNT();

  -- Limpar métricas brutas antigas (se existir)
  DELETE FROM pgw_metrics_raw
  WHERE metric_timestamp < retention_date;
  SET deleted_raw = ROW_COUNT();

  -- Limpar status de sync antigos
  DELETE FROM pgw_sync_status
  WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY)
  AND sync_status IN ('completed', 'failed');

  -- Log do cleanup
  SELECT
    'PGW Cleanup Completed' AS status,
    deleted_aggregated AS aggregated_records_deleted,
    deleted_raw AS raw_records_deleted,
    retention_date AS retention_cutoff_date;

  -- Otimizar tabelas após cleanup grande
  IF deleted_aggregated > 10000 THEN
    OPTIMIZE TABLE pgw_metrics_aggregated_10min;
  END IF;
END$$

DELIMITER ;

-- =====================================================================
-- Inserir configuração inicial
-- =====================================================================

-- Adicionar PGW aos sistemas monitorados (se tiver tabela de config)
-- INSERT IGNORE INTO systems (system_name, display_name, node_redundancy, active)
-- VALUES ('pgw', 'PGW/SAEGW', TRUE, TRUE);

-- =====================================================================
-- Grants (ajustar conforme usuários da aplicação)
-- =====================================================================
-- GRANT SELECT, INSERT, UPDATE ON surf_telecom.pgw_* TO 'app_user'@'%';
-- GRANT EXECUTE ON PROCEDURE surf_telecom.cleanup_pgw_old_metrics TO 'app_user'@'%';

-- =====================================================================
-- Nota: Índices adicionais já estão definidos inline na CREATE TABLE
-- =====================================================================

-- =====================================================================
-- Exemplo de uso
-- =====================================================================

/*
-- Inserir métrica agregada
INSERT INTO pgw_metrics_aggregated_10min
  (system_name, node_name, metric_category, metric_name, avg_value, min_value, max_value,
   sum_value, count_records, last_value, alert_status, timestamp_bucket)
VALUES
  ('pgw', 'sne', 'health', 'cpu', 32.5, 28.0, 38.0, 325.0, 10, 35.0, 'green', '2025-09-25 12:10:00'),
  ('pgw', 'spo', 'health', 'cpu', 36.2, 30.0, 42.0, 362.0, 10, 38.0, 'green', '2025-09-25 12:10:00');

-- Query para dashboard
SELECT
  node_name,
  metric_name,
  avg_value,
  alert_status,
  timestamp_bucket
FROM pgw_metrics_aggregated_10min
WHERE system_name = 'pgw'
  AND metric_category = 'health'
  AND timestamp_bucket >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
ORDER BY timestamp_bucket DESC, node_name;

-- Executar cleanup manual
CALL cleanup_pgw_old_metrics();
*/