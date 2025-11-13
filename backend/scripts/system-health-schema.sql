-- Sistema de Monitoramento de Saúde - Tabelas para Histórico de Métricas EC2
-- Data: 2025-08-29
-- Descrição: Schema para armazenar histórico de métricas de sistema para análise de trends

USE surf_telecom;

-- Tabela para métricas de sistema históricas
CREATE TABLE IF NOT EXISTS system_metrics_history (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    metric_timestamp TIMESTAMP NOT NULL,
    hostname VARCHAR(255) NOT NULL,
    
    -- CPU Metrics
    cpu_usage_percent DECIMAL(5,2) NOT NULL,
    cpu_cores INT NOT NULL,
    cpu_status ENUM('ok', 'warning', 'critical', 'error') NOT NULL,
    cpu_user_percent DECIMAL(5,2) DEFAULT 0,
    cpu_system_percent DECIMAL(5,2) DEFAULT 0,
    cpu_iowait_percent DECIMAL(5,2) DEFAULT 0,
    
    -- Memory Metrics  
    memory_total_bytes BIGINT NOT NULL,
    memory_used_bytes BIGINT NOT NULL,
    memory_available_bytes BIGINT NOT NULL,
    memory_used_percent DECIMAL(5,2) NOT NULL,
    memory_status ENUM('ok', 'warning', 'critical', 'error') NOT NULL,
    swap_total_bytes BIGINT DEFAULT 0,
    swap_used_bytes BIGINT DEFAULT 0,
    swap_used_percent DECIMAL(5,2) DEFAULT 0,
    
    -- Disk Metrics
    disk_total_gb DECIMAL(10,2) NOT NULL,
    disk_used_gb DECIMAL(10,2) NOT NULL,
    disk_available_gb DECIMAL(10,2) NOT NULL,
    disk_used_percent DECIMAL(5,2) NOT NULL,
    disk_status ENUM('ok', 'warning', 'critical', 'error') NOT NULL,
    
    -- Load Average Metrics
    load_1min DECIMAL(8,2) NOT NULL,
    load_5min DECIMAL(8,2) NOT NULL,
    load_15min DECIMAL(8,2) NOT NULL,
    load_status ENUM('ok', 'warning', 'critical', 'error') NOT NULL,
    running_processes INT DEFAULT 0,
    total_processes INT DEFAULT 0,
    
    -- Uptime
    uptime_seconds BIGINT NOT NULL,
    uptime_days DECIMAL(8,2) NOT NULL,
    
    -- Health Score (calculado)
    health_score INT NOT NULL DEFAULT 100,
    overall_status ENUM('ok', 'warning', 'critical', 'error') NOT NULL DEFAULT 'ok',
    
    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_timestamp (metric_timestamp),
    INDEX idx_hostname_timestamp (hostname, metric_timestamp),
    INDEX idx_overall_status (overall_status),
    INDEX idx_created_at (created_at)
);

-- Tabela para alertas de sistema
CREATE TABLE IF NOT EXISTS system_alerts_history (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    alert_timestamp TIMESTAMP NOT NULL,
    hostname VARCHAR(255) NOT NULL,
    alert_id VARCHAR(100) NOT NULL,
    alert_type ENUM('critical', 'warning', 'info', 'success') NOT NULL,
    alert_title VARCHAR(255) NOT NULL,
    alert_message TEXT NOT NULL,
    
    -- Detalhes do alerta
    metric_name VARCHAR(100),
    metric_value DECIMAL(20,4),
    threshold_value DECIMAL(20,4),
    
    -- Status do alerta
    status ENUM('active', 'resolved', 'acknowledged') NOT NULL DEFAULT 'active',
    resolved_at TIMESTAMP NULL,
    acknowledged_at TIMESTAMP NULL,
    acknowledged_by VARCHAR(100) NULL,
    
    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_alert_timestamp (alert_timestamp),
    INDEX idx_hostname_timestamp (hostname, alert_timestamp), 
    INDEX idx_alert_type (alert_type),
    INDEX idx_status (status),
    INDEX idx_alert_id (alert_id),
    INDEX idx_created_at (created_at)
);

-- Tabela para processos com maior uso de CPU (top processes)
CREATE TABLE IF NOT EXISTS system_top_processes (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    metric_timestamp TIMESTAMP NOT NULL,
    hostname VARCHAR(255) NOT NULL,
    
    -- Process Info
    process_user VARCHAR(50) NOT NULL,
    process_pid INT NOT NULL,
    cpu_percent DECIMAL(5,2) NOT NULL,
    memory_percent DECIMAL(5,2) NOT NULL,
    command_line TEXT NOT NULL,
    
    -- Ranking
    cpu_rank TINYINT NOT NULL DEFAULT 1, -- 1=highest CPU
    
    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_timestamp (metric_timestamp),
    INDEX idx_hostname_timestamp (hostname, metric_timestamp),
    INDEX idx_cpu_rank (cpu_rank),
    INDEX idx_cpu_percent (cpu_percent DESC),
    INDEX idx_created_at (created_at)
);

-- Tabela para controle de limpeza automática (retention policy)
CREATE TABLE IF NOT EXISTS system_metrics_retention (
    id INT PRIMARY KEY AUTO_INCREMENT,
    table_name VARCHAR(100) NOT NULL,
    retention_days INT NOT NULL DEFAULT 30,
    last_cleanup TIMESTAMP NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    UNIQUE KEY uk_table_name (table_name)
);

-- Inserir políticas de retenção padrão
INSERT INTO system_metrics_retention (table_name, retention_days, is_active) VALUES
('system_metrics_history', 90, TRUE),      -- 90 dias para métricas
('system_alerts_history', 180, TRUE),      -- 180 dias para alertas
('system_top_processes', 30, TRUE)         -- 30 dias para processos
ON DUPLICATE KEY UPDATE 
    retention_days = VALUES(retention_days),
    is_active = VALUES(is_active),
    updated_at = CURRENT_TIMESTAMP;

-- View para métricas recentes (última hora)
CREATE OR REPLACE VIEW system_metrics_recent AS
SELECT 
    metric_timestamp,
    hostname,
    cpu_usage_percent,
    cpu_status,
    memory_used_percent,
    memory_status,
    disk_used_percent, 
    disk_status,
    load_1min,
    load_status,
    health_score,
    overall_status,
    uptime_days
FROM system_metrics_history
WHERE metric_timestamp >= NOW() - INTERVAL 1 HOUR
ORDER BY metric_timestamp DESC;

-- View para resumo de alertas ativos
CREATE OR REPLACE VIEW system_alerts_active AS
SELECT 
    alert_timestamp,
    hostname,
    alert_id,
    alert_type,
    alert_title,
    alert_message,
    metric_name,
    metric_value,
    threshold_value,
    TIMESTAMPDIFF(MINUTE, alert_timestamp, NOW()) as minutes_active
FROM system_alerts_history
WHERE status = 'active'
AND alert_timestamp >= NOW() - INTERVAL 24 HOUR
ORDER BY alert_timestamp DESC;

-- View para trends de saúde (últimas 24h)
CREATE OR REPLACE VIEW system_health_trends AS
SELECT 
    hostname,
    DATE_FORMAT(metric_timestamp, '%Y-%m-%d %H:00:00') as hour_timestamp,
    AVG(cpu_usage_percent) as avg_cpu,
    AVG(memory_used_percent) as avg_memory,
    AVG(disk_used_percent) as avg_disk,
    AVG(load_1min) as avg_load,
    AVG(health_score) as avg_health_score,
    COUNT(*) as sample_count
FROM system_metrics_history
WHERE metric_timestamp >= NOW() - INTERVAL 24 HOUR
GROUP BY hostname, DATE_FORMAT(metric_timestamp, '%Y-%m-%d %H:00:00')
ORDER BY hostname, hour_timestamp DESC;

-- Trigger para calcular health_score automaticamente
DELIMITER $$

CREATE TRIGGER tr_calculate_health_score 
    BEFORE INSERT ON system_metrics_history
    FOR EACH ROW
BEGIN
    DECLARE score INT DEFAULT 100;
    
    -- CPU (25% do score)
    IF NEW.cpu_status = 'critical' THEN SET score = score - 25;
    ELSEIF NEW.cpu_status = 'warning' THEN SET score = score - 15;
    END IF;
    
    -- Memory (30% do score)  
    IF NEW.memory_status = 'critical' THEN SET score = score - 30;
    ELSEIF NEW.memory_status = 'warning' THEN SET score = score - 20;
    END IF;
    
    -- Disk (25% do score)
    IF NEW.disk_status = 'critical' THEN SET score = score - 25;
    ELSEIF NEW.disk_status = 'warning' THEN SET score = score - 15;
    END IF;
    
    -- Load (20% do score)
    IF NEW.load_status = 'critical' THEN SET score = score - 20;
    ELSEIF NEW.load_status = 'warning' THEN SET score = score - 10;
    END IF;
    
    -- Definir health_score e overall_status
    SET NEW.health_score = GREATEST(0, score);
    
    IF NEW.health_score >= 95 THEN SET NEW.overall_status = 'ok';
    ELSEIF NEW.health_score >= 70 THEN SET NEW.overall_status = 'warning';
    ELSE SET NEW.overall_status = 'critical';
    END IF;
END$$

DELIMITER ;

-- Procedure para limpeza automática de dados antigos
DELIMITER $$

CREATE PROCEDURE CleanupSystemMetrics()
BEGIN
    DECLARE done INT DEFAULT 0;
    DECLARE table_name VARCHAR(100);
    DECLARE retention_days INT;
    DECLARE cur CURSOR FOR 
        SELECT r.table_name, r.retention_days
        FROM system_metrics_retention r
        WHERE r.is_active = TRUE;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;
    
    OPEN cur;
    cleanup_loop: LOOP
        FETCH cur INTO table_name, retention_days;
        IF done THEN LEAVE cleanup_loop; END IF;
        
        CASE table_name
            WHEN 'system_metrics_history' THEN
                DELETE FROM system_metrics_history 
                WHERE created_at < NOW() - INTERVAL retention_days DAY;
                
            WHEN 'system_alerts_history' THEN
                DELETE FROM system_alerts_history 
                WHERE created_at < NOW() - INTERVAL retention_days DAY;
                
            WHEN 'system_top_processes' THEN
                DELETE FROM system_top_processes 
                WHERE created_at < NOW() - INTERVAL retention_days DAY;
        END CASE;
        
        -- Atualizar timestamp da última limpeza
        UPDATE system_metrics_retention 
        SET last_cleanup = NOW()
        WHERE system_metrics_retention.table_name = table_name;
        
    END LOOP;
    CLOSE cur;
    
    SELECT 'Limpeza concluída' as status, NOW() as timestamp;
END$$

DELIMITER ;

-- Comentários para documentação
ALTER TABLE system_metrics_history COMMENT = 'Histórico de métricas de sistema EC2 - CPU, Memory, Disk, Load';
ALTER TABLE system_alerts_history COMMENT = 'Histórico de alertas gerados pelo sistema de monitoramento';
ALTER TABLE system_top_processes COMMENT = 'Top processos por uso de CPU coletados periodicamente';
ALTER TABLE system_metrics_retention COMMENT = 'Controle de retenção de dados para limpeza automática';

-- Exemplo de consulta para verificar saúde atual
-- SELECT * FROM system_metrics_recent WHERE hostname = 'surf-ec2-instance' LIMIT 5;

-- Exemplo de consulta para alertas ativos  
-- SELECT * FROM system_alerts_active WHERE hostname = 'surf-ec2-instance';

-- Exemplo de consulta para trends de 24h
-- SELECT * FROM system_health_trends WHERE hostname = 'surf-ec2-instance' LIMIT 24;

-- Concluído: Schema para System Health Monitoring
-- Próximo passo: Implementar service para salvar métricas históricas