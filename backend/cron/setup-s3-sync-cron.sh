#!/bin/bash

# Setup de cron jobs para sincronização S3 → RDS
# Executa sincronização incremental a cada 5 minutos

PROJECT_DIR="/projetos/dash_desempenho"
SCRIPT_PATH="$PROJECT_DIR/backend/scripts/sync-s3-incremental.js"
LOG_PATH="$PROJECT_DIR/backend/logs/s3-sync-cron.log"

# Verifica se o script existe
if [ ! -f "$SCRIPT_PATH" ]; then
    echo "❌ Script não encontrado: $SCRIPT_PATH"
    exit 1
fi

# Cria diretório de logs se não existir
mkdir -p "$(dirname "$LOG_PATH")"

# Remove cron job existente (se houver)
crontab -l 2>/dev/null | grep -v "sync-s3-incremental.js" | crontab -

# Adiciona novo cron job
echo "Configurando cron job para sincronização S3..."
(crontab -l 2>/dev/null; echo "*/5 * * * * cd $PROJECT_DIR && /usr/bin/node $SCRIPT_PATH >> $LOG_PATH 2>&1") | crontab -

# Verifica se foi adicionado
echo "✅ Cron job configurado:"
crontab -l | grep sync-s3-incremental.js

echo ""
echo "📋 Configuração:"
echo "   Frequência: A cada 5 minutos"
echo "   Script: $SCRIPT_PATH"
echo "   Log: $LOG_PATH"
echo ""
echo "📝 Comandos úteis:"
echo "   Verificar cron: crontab -l | grep sync-s3"
echo "   Ver logs: tail -f $LOG_PATH"
echo "   Remover cron: crontab -e"
echo "   Teste manual: cd $PROJECT_DIR && node $SCRIPT_PATH"