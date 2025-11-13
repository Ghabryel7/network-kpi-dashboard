/**
 * Utilitários para formatação de data/hora com timezone Brasil
 */

/**
 * Formata timestamp para horário local do Brasil (GMT-3)
 * @param {string|Date} timestamp - Timestamp UTC do banco
 * @param {boolean} includeSeconds - Se deve incluir segundos
 * @returns {string} Horário formatado (ex: "14:30:07" ou "14:30")
 */
export function formatTimestampBrazil(timestamp, includeSeconds = false) {
  if (!timestamp) return '--:--';
  
  try {
    const date = new Date(timestamp);
    if (isNaN(date.getTime())) return '--:--';
    
    // Converter para horário do Brasil (America/Sao_Paulo)
    const options = {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    };
    
    if (includeSeconds) {
      options.second = '2-digit';
    }
    
    return date.toLocaleTimeString('pt-BR', options);
  } catch (error) {
    console.warn('Erro ao formatar timestamp:', error);
    return '--:--';
  }
}

/**
 * Formata data completa para timezone Brasil
 * @param {string|Date} timestamp - Timestamp UTC do banco
 * @param {boolean} includeTime - Se deve incluir horário
 * @returns {string} Data formatada (ex: "26/08/2025" ou "26/08/2025 14:30")
 */
export function formatDateBrazil(timestamp, includeTime = false) {
  if (!timestamp) return '--/--/----';
  
  try {
    const date = new Date(timestamp);
    if (isNaN(date.getTime())) return '--/--/----';
    
    const options = {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit', 
      year: 'numeric'
    };
    
    if (includeTime) {
      options.hour = '2-digit';
      options.minute = '2-digit';
      options.hour12 = false;
    }
    
    return date.toLocaleString('pt-BR', options);
  } catch (error) {
    console.warn('Erro ao formatar data:', error);
    return '--/--/----';
  }
}

/**
 * Formata timestamp para label de gráfico (apenas HH:MM)
 * Usado nos eixos X dos gráficos Chart.js
 * @param {string|Date} timestamp - Timestamp UTC do banco
 * @returns {string} Horário formatado para label (ex: "14:30")
 */
export function formatChartLabel(timestamp) {
  return formatTimestampBrazil(timestamp, false);
}

/**
 * Formata última atualização para exibição
 * @param {string|Date} timestamp - Timestamp UTC do banco  
 * @returns {string} Texto formatado (ex: "Última atualização: 26/08/2025 às 14:30")
 */
export function formatLastUpdate(timestamp) {
  if (!timestamp) return 'Última atualização: --';
  
  const dateTime = formatDateBrazil(timestamp, true);
  return `Última atualização: ${dateTime}`;
}

/**
 * Calcula diferença em minutos entre duas datas
 * @param {string|Date} timestamp1 - Timestamp mais recente
 * @param {string|Date} timestamp2 - Timestamp mais antigo
 * @returns {number} Diferença em minutos
 */
export function getMinutesDiff(timestamp1, timestamp2) {
  try {
    const date1 = new Date(timestamp1);
    const date2 = new Date(timestamp2);
    
    if (isNaN(date1.getTime()) || isNaN(date2.getTime())) return 0;
    
    return Math.floor((date1 - date2) / (1000 * 60));
  } catch {
    return 0;
  }
}

/**
 * Verifica se timestamp é recente (últimos X minutos)
 * @param {string|Date} timestamp - Timestamp a verificar
 * @param {number} minutes - Minutos de tolerância (padrão: 10)
 * @returns {boolean} true se é recente
 */
export function isRecentTimestamp(timestamp, minutes = 10) {
  try {
    const now = new Date();
    const diff = getMinutesDiff(now, timestamp);
    return diff <= minutes;
  } catch {
    return false;
  }
}

/**
 * Formata timestamp para realtime - apenas horário (HH:MM)
 * Usado em dados em tempo real onde só o horário importa
 * @param {string|Date} timestamp - Timestamp UTC do banco
 * @returns {string} Horário formatado (ex: "14:30")
 */
export function formatRealtimeTimestamp(timestamp) {
  return formatTimestampBrazil(timestamp, false);
}

/**
 * Formata timestamp para histórico - data completa (DD/MM/AAAA HH:MM)
 * Usado em dados históricos onde data e hora são importantes
 * @param {string|Date} timestamp - Timestamp UTC do banco
 * @returns {string} Data e horário formatados (ex: "01/09/2025 14:30")
 */
export function formatHistoricalTimestamp(timestamp) {
  return formatDateBrazil(timestamp, true);
}