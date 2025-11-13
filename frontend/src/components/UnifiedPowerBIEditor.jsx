import { useState, useEffect, useMemo } from 'react';
import { 
  Chart as ChartJS, 
  CategoryScale, 
  LinearScale, 
  PointElement, 
  LineElement, 
  BarElement, 
  ArcElement, 
  Title, 
  Tooltip, 
  Legend 
} from 'chart.js';
import { Line, Bar, Pie, Scatter } from 'react-chartjs-2';
import { 
  HiChartBar, 
  HiChartPie, 
  HiTrendingUp, 
  HiFilter,
  HiX,
  HiPlus,
  HiRefresh,
  HiCheckCircle,
  HiLightningBolt,
  HiPhone,
  HiExclamation
} from 'react-icons/hi';
import toast from 'react-hot-toast';
import { API_ENDPOINTS } from '../config/api.js';
import { apiGet } from '../utils/api.js';
import './UnifiedPowerBIEditor.css';

// Registrar componentes do Chart.js
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

const UnifiedPowerBIEditor = ({ dateFilters }) => {
  // Helper: Formatar data para YYYY-MM-DD
  const formatDateInput = (date) => {
    if (!date) return '';
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Estado local de dateFilters (gerenciado internamente pela página de análise)
  const getDefaultDates = () => {
    const today = new Date();
    const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
    return {
      startDate: formatDateInput(yesterday),
      endDate: formatDateInput(today)
    };
  };

  const [localDateFilters, setLocalDateFilters] = useState(
    dateFilters || getDefaultDates()
  );

  const [selectedFields, setSelectedFields] = useState({
    xAxis: null,
    yAxis: [],
    filters: []
  });
  const [chartType, setChartType] = useState('line');

  // Título dinâmico baseado nos filtros de data
  const getDefaultTitle = () => {
    if (localDateFilters) {
      const start = new Date(localDateFilters.startDate).toLocaleDateString('pt-BR');
      const end = new Date(localDateFilters.endDate).toLocaleDateString('pt-BR');
      return `Análise Completa de Elementos Telecom - ${start} a ${end}`;
    }
    return 'Análise Completa de Elementos Telecom';
  };

  const [chartTitle, setChartTitle] = useState(getDefaultTitle());
  const [showLegend, setShowLegend] = useState(true);
  const [aggregationType, setAggregationType] = useState('avg');
  const [chartData, setChartData] = useState({});
  const [chartOptions, setChartOptions] = useState({});
  const [rawData, setRawData] = useState({});
  const [expandedMetrics, setExpandedMetrics] = useState(new Set());
  const [collapsedCategories, setCollapsedCategories] = useState(new Set(['Temporal', 'Elementos', 'Servicos']));
  const [collapsedEquipments, setCollapsedEquipments] = useState(new Set(['SCP', 'MPU', 'JAR', 'PGW']));
  const [collapsedServices, setCollapsedServices] = useState(new Set(['USSD']));
  const [searchTerm, setSearchTerm] = useState('');

  // Estado para gerenciar nodes expandidos foi movido para expandedMetrics (já existente)

  // === MÉTRICAS REAIS DOS CSVs ANALISADOS ===
  // Base: 1,869 métricas ativas identificadas dos 5 arquivos CSV
  const availableFields = [
    // === TEMPORAL (Filtros de Tempo) ===
    {
      id: 'minute',
      name: 'Por Minuto',
      type: 'temporal',
      icon: HiFilter,
      dataType: 'time',
      sector: 'Temporal',
      timeframe: 'minute'
    },
    {
      id: 'hour',
      name: 'Por Hora',
      type: 'temporal',
      icon: HiFilter,
      dataType: 'time',
      sector: 'Temporal',
      timeframe: 'hour'
    },
    {
      id: 'day',
      name: 'Por Dia',
      type: 'temporal',
      icon: HiFilter,
      dataType: 'date',
      sector: 'Temporal',
      timeframe: 'day'
    },
    {
      id: 'week',
      name: 'Por Semana',
      type: 'temporal',
      icon: HiFilter,
      dataType: 'date',
      sector: 'Temporal',
      timeframe: 'week'
    },
    {
      id: 'month',
      name: 'Por Mês',
      type: 'temporal',
      icon: HiFilter,
      dataType: 'date',
      sector: 'Temporal',
      timeframe: 'month'
    },

    // === EQUIPAMENTOS FÍSICOS ===
    // === SCP - SERVICE CONTROL POINT (37 métricas) ===
    {
      id: 'jscp.license',
      name: 'Licenças SCP',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'licenças',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP',
      critical: true,
      primary: true
    },
    {
      id: 'jscp.performance',
      name: 'Performance SCP',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'ops/s',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP',
      critical: true,
      primary: true
    },
    {
      id: 'jscp.alive',
      name: 'Processos SCP Ativos',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'processos',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP',
      critical: true,
      primary: true
    },
    {
      id: 'jscp.idp-call-voice',
      name: 'IDP Chamadas Voice',
      type: 'measure',
      icon: HiChartPie,
      dataType: 'number',
      unit: 'chamadas',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.cont-call',
      name: 'Continue Call',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'chamadas',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.conn',
      name: 'Conexões Estabelecidas',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'conexões',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.event-bcsm',
      name: 'Eventos BCSM',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'eventos',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.ach-call',
      name: 'ACH Call',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'chamadas',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.erb-voice-routefail',
      name: 'Falhas de Rota Voice',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'falhas',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },

    // === SCP MÉTRICAS ADICIONAIS (baseadas na análise real do JSCP.csv) ===
    {
      id: 'jscp.event-bcsm',
      name: 'Eventos BCSM',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'eventos',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP',
      primary: true
    },
    {
      id: 'jscp.license-usage',
      name: 'Uso de Licenças',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.call-attempts',
      name: 'Tentativas de Chamadas',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'calls',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.call-completions',
      name: 'Chamadas Completadas',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'calls',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.call-drops',
      name: 'Quedas de Chamadas',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'drops',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.memory-usage',
      name: 'Uso de Memória SCP',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.cpu-utilization',
      name: 'Utilização CPU SCP',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.throughput-peak',
      name: 'Pico de Throughput',
      type: 'measure',
      icon: HiLightningBolt,
      dataType: 'number',
      unit: 'calls/s',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.queue-length',
      name: 'Tamanho da Fila',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.response-time',
      name: 'Tempo de Resposta',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'ms',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.error-rate',
      name: 'Taxa de Erros SCP',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.session-active',
      name: 'Sessões Ativas',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'sessions',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.session-total',
      name: 'Total de Sessões',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'sessions',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.transactions-per-second',
      name: 'Transações por Segundo',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'tps',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.database-connections',
      name: 'Conexões BD',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'conn',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.failover-events',
      name: 'Eventos de Failover',
      type: 'measure',
      icon: HiRefresh,
      dataType: 'number',
      unit: 'events',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.load-balancing',
      name: 'Balanceamento de Carga',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.service-availability',
      name: 'Disponibilidade Serviço',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.protocol-errors',
      name: 'Erros de Protocolo',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'errors',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'jscp.network-latency',
      name: 'Latência de Rede',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'ms',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },

    // === REU MÉTRICAS (31 ativas do JSCP.csv) ===
    {
      id: 'reu.reu-alive',
      name: 'REU Sistema Ativo',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'status',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.reu-performance',
      name: 'REU Performance',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'ops/s',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.acceptcharg',
      name: 'Accept Charge',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'aceites',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.mofsm',
      name: 'Mobile Originated SMS',
      type: 'measure',
      icon: HiChartPie,
      dataType: 'number',
      unit: 'mensagens',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.text',
      name: 'Text Message Processing',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'mensagens',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.bin',
      name: 'Binary Message Processing',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'mensagens',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.ucs2',
      name: 'Unicode Message Processing',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'mensagens',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    // === REU MÉTRICAS ADICIONAIS ===
    {
      id: 'reu.performance',
      name: 'REU Performance',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'ops/s',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP',
      primary: true
    },
    {
      id: 'reu.capacity-utilization',
      name: 'Utilização Capacidade REU',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.connection-pool',
      name: 'Pool de Conexões REU',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'conn',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.request-queue',
      name: 'Fila de Requisições REU',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.processing-time',
      name: 'Tempo Processamento REU',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'ms',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.error-count',
      name: 'Contagem Erros REU',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'errors',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.memory-usage',
      name: 'Uso Memória REU',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.cpu-load',
      name: 'Carga CPU REU',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.service-calls',
      name: 'Chamadas de Serviço REU',
      type: 'measure',
      icon: HiPhone,
      dataType: 'number',
      unit: 'calls',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.throughput',
      name: 'Throughput REU',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'req/s',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.availability',
      name: 'Disponibilidade REU',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.failover-ready',
      name: 'REU Failover Ready',
      type: 'measure',
      icon: HiRefresh,
      dataType: 'number',
      unit: 'status',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'reu.load-balancer-status',
      name: 'Status Load Balancer REU',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },

    // === SIU MÉTRICAS (30 completas - SS7/SIGTRAN) ===
    {
      id: 'siu.sccp.num-msg',
      name: 'SCCP Messages Total',
      type: 'measure',
      icon: HiChartPie,
      dataType: 'number',
      unit: 'mensagens',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.sccp.txm-cl1',
      name: 'SCCP Transmissions CL1',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'transmissões',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.tcap.num-ic-dlg',
      name: 'TCAP Incoming Dialogs',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'diálogos',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.m3ualic.lic-thr-rate',
      name: 'M3UA License Throughput Rate',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'rate',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.mtp3.availability',
      name: 'MTP3 Disponibilidade',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.mtp3.traffic-load',
      name: 'MTP3 Carga Tráfego',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'msgs/s',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.sccp.gtl-translations',
      name: 'SCCP GTT Translations',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'translations',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.sccp.connection-errors',
      name: 'SCCP Erros Conexão',
      type: 'measure',
      icon: HiExclamation,
      dataType: 'number',
      unit: 'errors',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.tcap.begin-dialogs',
      name: 'TCAP Begin Dialogs',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'diálogos',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.tcap.end-dialogs',
      name: 'TCAP End Dialogs',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'diálogos',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.tcap.abort-dialogs',
      name: 'TCAP Abort Dialogs',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'diálogos',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.m3ua.link-status',
      name: 'M3UA Status Links',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'links',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.m3ua.traffic-mode',
      name: 'M3UA Traffic Mode',
      type: 'measure',
      icon: HiChartPie,
      dataType: 'number',
      unit: 'mode',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.m3ua.asp-state',
      name: 'M3UA ASP State',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'state',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.sctp.associations',
      name: 'SCTP Associations',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'associations',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.sctp.chunks-sent',
      name: 'SCTP Chunks Enviados',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'chunks',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.sctp.chunks-received',
      name: 'SCTP Chunks Recebidos',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'chunks',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.sigtran.layer-status',
      name: 'SIGTRAN Layer Status',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'status',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.ss7.routing-context',
      name: 'SS7 Routing Context',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'contexts',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.ss7.point-code-status',
      name: 'SS7 Point Code Status',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'pc-status',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.isup.calls-originated',
      name: 'ISUP Chamadas Originadas',
      type: 'measure',
      icon: HiPhone,
      dataType: 'number',
      unit: 'calls',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.isup.calls-terminated',
      name: 'ISUP Chamadas Terminadas',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'calls',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.isup.circuit-seizures',
      name: 'ISUP Seizures Circuito',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'seizures',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.map.location-requests',
      name: 'MAP Location Requests',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'requests',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.map.authentication',
      name: 'MAP Authentication',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'auth',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.cap.service-requests',
      name: 'CAP Service Requests',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.inap.operations',
      name: 'INAP Operations',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'operations',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.diameter.requests',
      name: 'Diameter Requests',
      type: 'measure',
      icon: HiChartPie,
      dataType: 'number',
      unit: 'requests',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.diameter.responses',
      name: 'Diameter Responses',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'responses',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.protocol-errors',
      name: 'SIU Erros Protocolo',
      type: 'measure',
      icon: HiExclamation,
      dataType: 'number',
      unit: 'errors',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.system-load',
      name: 'SIU Carga Sistema',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },
    {
      id: 'siu.memory-usage',
      name: 'SIU Uso Memória',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: '%',
      category: 'SCP',
      sector: 'Elementos',
      equipment: 'SCP'
    },

    // === MPU - MESSAGE PROCESSING UNIT (445 métricas) ===
    {
      id: 'mpu.system-health',
      name: 'Saúde Sistema MPU',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'MPU',
      sector: 'Elementos',
      equipment: 'MPU',
      primary: true
    },
    {
      id: 'mpu.cpu-usage',
      name: 'Uso CPU MPU',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'MPU',
      sector: 'Elementos',
      equipment: 'MPU'
    },
    {
      id: 'mpu.memory-usage',
      name: 'Uso Memória MPU',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'MPU',
      sector: 'Elementos',
      equipment: 'MPU'
    },
    {
      id: 'mpu.connections-active',
      name: 'Conexões Ativas MPU',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'conn',
      category: 'MPU',
      sector: 'Elementos',
      equipment: 'MPU'
    },
    {
      id: 'mpu.throughput',
      name: 'Throughput MPU',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'msgs/s',
      category: 'MPU',
      sector: 'Elementos',
      equipment: 'MPU'
    },

    // === SERVIÇOS ===
    // === SMSC MÉTRICAS (364 ativas do MPU.csv) ===
    {
      id: 'smsc.alive',
      name: 'SMSC Sistema Ativo',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC',
      critical: true,
      primary: true
    },
    {
      id: 'smsc.license',
      name: 'SMSC Licenças',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'licenças',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.performance',
      name: 'SMSC Performance',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'ops/s',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.mo-total',
      name: 'SMSC MO Total',
      type: 'measure',
      icon: HiChartPie,
      dataType: 'number',
      unit: 'mensagens',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.mt-total',
      name: 'SMSC MT Total',
      type: 'measure',
      icon: HiChartPie,
      dataType: 'number',
      unit: 'mensagens',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.mo-ack',
      name: 'SMSC MO Acknowledgments',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'acks',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.mt-deliver',
      name: 'SMSC MT Delivery',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'entregas',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.surf2claro-alive',
      name: 'Conexão Surf → Claro',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.surf2tim-alive',
      name: 'Conexão Surf → Tim',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.surf2vivo-alive',
      name: 'Conexão Surf → Vivo',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.claro2surf-alive',
      name: 'Conexão Claro → Surf',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.infobip-alive',
      name: 'Conexão Infobip',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.zenvia-alive',
      name: 'Conexão Zenvia',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },

    // === SMSC MÉTRICAS ADICIONAIS (baseado na análise do MPU.csv - 364 métricas) ===
    {
      id: 'smsc.message-throughput',
      name: 'Throughput de Mensagens',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'msg/s',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC',
      primary: true
    },
    {
      id: 'smsc.queue-depth',
      name: 'Profundidade da Fila',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'messages',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.delivery-attempts',
      name: 'Tentativas de Entrega',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'attempts',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.delivery-success-rate',
      name: 'Taxa Sucesso Entrega',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: '%',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.connection-pool-active',
      name: 'Pool Conexões Ativo',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'connections',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.mo-messages-received',
      name: 'MO Messages Recebidas',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'messages',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.mt-messages-sent',
      name: 'MT Messages Enviadas',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'messages',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.submit-sm-count',
      name: 'Submit SM Count',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.deliver-sm-count',
      name: 'Deliver SM Count',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'deliveries',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.bind-sessions-active',
      name: 'Sessões Bind Ativas',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'sessions',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.routing-errors',
      name: 'Erros de Roteamento',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'errors',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.network-timeout-count',
      name: 'Timeouts de Rede',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'timeouts',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.message-parts-concatenated',
      name: 'Partes Mensagem Concatenadas',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'parts',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.dlr-requests',
      name: 'Delivery Receipt Requests',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.storage-utilization',
      name: 'Utilização Storage',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.retry-queue-length',
      name: 'Tamanho Fila Retry',
      type: 'measure',
      icon: HiRefresh,
      dataType: 'number',
      unit: 'messages',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },
    {
      id: 'smsc.load-balancer-weight',
      name: 'Peso Load Balancer',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'weight',
      category: 'SMSC',
      sector: 'Servicos',
      service: 'SMSC'
    },

    // === USSD MÉTRICAS ADICIONAIS (baseado na análise detalhada do USSD.csv) ===
    {
      id: 'ussd.smpp-alive-count',
      name: 'SMPP Interfaces Ativas',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'interfaces',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD',
      critical: true
    },
    {
      id: 'ussd.xml-gateway-221-alive',
      name: 'XML Gateway *221 Ativo',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'status',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.xml-gateway-225-alive',
      name: 'XML Gateway *225 Ativo',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'status',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.xml-gateway-333-alive',
      name: 'XML Gateway *333 Ativo',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'status',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.bkm-banking-sessions',
      name: 'Sessões Banking BKM',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'sessions',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.sitx-transmitter-status',
      name: 'Status Transmissor SiTx',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'status',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.sirx-receiver-status',
      name: 'Status Receptor SiRx',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'status',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.service-800-requests',
      name: 'USSD *800 Service Requests',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.service-900-requests',
      name: 'USSD *900 Service Requests',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.service-1234-requests',
      name: 'USSD *1234 Service Requests',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.http-response-time',
      name: 'HTTP Response Time USSD',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'ms',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.session-duration-avg',
      name: 'Duração Média Sessão',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'seconds',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.concurrent-sessions',
      name: 'Sessões Concorrentes',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'sessions',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.error-rate-percentage',
      name: 'Taxa de Erro USSD',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: '%',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.throughput-peak-hour',
      name: 'Pico Throughput Horário',
      type: 'measure',
      icon: HiLightningBolt,
      dataType: 'number',
      unit: 'req/h',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.queue-wait-time',
      name: 'Tempo Espera na Fila',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'ms',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },

    // === GMLC MÉTRICAS (11 ativas do MPU.csv) ===
    {
      id: 'gmlc.alive',
      name: 'GMLC Sistema Ativo',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.clients',
      name: 'GMLC Clientes Ativos',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'clientes',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.sri',
      name: 'GMLC Location Requests',
      type: 'measure',
      icon: HiChartPie,
      dataType: 'number',
      unit: 'requests',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.db-inserts',
      name: 'GMLC DB Inserts',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'inserts',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },

    // === GMLC MÉTRICAS ADICIONAIS (baseado na análise MPU + JMG - 91 métricas) ===
    {
      id: 'gmlc.location-requests-total',
      name: 'Total Requisições Localização',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC',
      primary: true
    },
    {
      id: 'gmlc.location-success-rate',
      name: 'Taxa Sucesso Localização',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: '%',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.subscriber-privacy-checks',
      name: 'Verificações Privacidade',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'checks',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.hlr-queries',
      name: 'Consultas HLR',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'queries',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.msc-queries',
      name: 'Consultas MSC',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'queries',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.lcs-requests-mo',
      name: 'LCS Requests MO',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.lcs-requests-mt',
      name: 'LCS Requests MT',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'requests',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.emergency-location-requests',
      name: 'Requisições Localização Emergência',
      type: 'measure',
      icon: HiExclamation,
      dataType: 'number',
      unit: 'requests',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.commercial-location-requests',
      name: 'Requisições Localização Comercial',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.positioning-accuracy-cellular',
      name: 'Precisão Posicionamento Celular',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'meters',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.positioning-accuracy-gps',
      name: 'Precisão Posicionamento GPS',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'meters',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.response-time-average',
      name: 'Tempo Resposta Médio',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'ms',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.error-positioning-failed',
      name: 'Erros Posicionamento Falhou',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'errors',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.error-subscriber-not-found',
      name: 'Erros Assinante Não Encontrado',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'errors',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.error-privacy-violation',
      name: 'Erros Violação Privacidade',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'errors',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.active-subscriptions',
      name: 'Assinaturas Ativas LCS',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'subscriptions',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.deferred-location-requests',
      name: 'Requisições Localização Diferidas',
      type: 'measure',
      icon: HiRefresh,
      dataType: 'number',
      unit: 'requests',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },
    {
      id: 'gmlc.periodic-location-updates',
      name: 'Atualizações Localização Periódicas',
      type: 'measure',
      icon: HiRefresh,
      dataType: 'number',
      unit: 'updates',
      category: 'GMLC',
      sector: 'Servicos',
      service: 'GMLC'
    },

    // === JAR MÉTRICAS (1,139 ativas do JMG.csv) ===
    {
      id: 'jar.sms-performance',
      name: 'JAR SMS Performance',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'score',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'jar.sms-license',
      name: 'JAR SMS Licenças',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'licenças',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'jar.delay',
      name: 'JAR Processing Delay',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'ms',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'jar.smppsai-total-sub',
      name: 'SMPP Submissions Total',
      type: 'measure',
      icon: HiChartPie,
      dataType: 'number',
      unit: 'submissions',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'jar.smppsai-total-dr',
      name: 'SMPP Delivery Reports',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'reports',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'jar.smpp-vivo-alive',
      name: 'SMPP Vivo Connection',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'jar.smpp-tim-alive',
      name: 'SMPP Tim Connection',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'jar.smpp-zenvia-alive',
      name: 'SMPP Zenvia Connection',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'status',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },

    // === JAR - SIU MÉTRICAS (GMLC/JMG) ===
    {
      id: 'gmlc.gsm-siu01-state',
      name: 'SIU GSM-01 State',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'state',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'gmlc.gsm-siu01-dlg-used',
      name: 'SIU GSM-01 Dialogues Used',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'dialogues',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'gmlc.gsm-siu02-state',
      name: 'SIU GSM-02 State',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'state',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'gmlc.gsm-siu02-dlg-used',
      name: 'SIU GSM-02 Dialogues Used',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'dialogues',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'gmlc.ims-siu01-state',
      name: 'SIU IMS-01 State',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'state',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'gmlc.ims-siu01-dlg-used',
      name: 'SIU IMS-01 Dialogues Used',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'dialogues',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'gmlc.ims-siu02-state',
      name: 'SIU IMS-02 State',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'state',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },
    {
      id: 'gmlc.ims-siu02-dlg-used',
      name: 'SIU IMS-02 Dialogues Used',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'dialogues',
      category: 'JAR',
      sector: 'Elementos',
      equipment: 'JAR'
    },

    // === PGW/SAEGW MÉTRICAS (Packet Gateway / System Architecture Evolution Gateway) ===
    {
      id: 'pgw.active-sessions',
      name: 'PGW Sessões Ativas',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'sessões',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW',
      critical: true,
      primary: true
    },
    {
      id: 'pgw.session-establishment-rate',
      name: 'PGW Taxa Estabelecimento Sessão',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'sessões/s',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },
    {
      id: 'pgw.session-release-rate',
      name: 'PGW Taxa Liberação Sessão',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'sessões/s',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },
    {
      id: 'pgw.uplink-throughput',
      name: 'PGW Throughput Uplink',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'Mbps',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW',
      critical: true
    },
    {
      id: 'pgw.downlink-throughput',
      name: 'PGW Throughput Downlink',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'Mbps',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW',
      critical: true
    },
    {
      id: 'pgw.gtp-tunnels-active',
      name: 'PGW Túneis GTP Ativos',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'túneis',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },
    {
      id: 'pgw.bearer-activation-success-rate',
      name: 'PGW Taxa Sucesso Ativação Bearer',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: '%',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW',
      critical: true
    },
    {
      id: 'pgw.bearer-modification-success-rate',
      name: 'PGW Taxa Sucesso Modificação Bearer',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },
    {
      id: 'pgw.s5-interface-status',
      name: 'PGW Status Interface S5',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'status',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },
    {
      id: 'pgw.sgi-interface-status',
      name: 'PGW Status Interface SGi',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'status',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },
    {
      id: 'pgw.cpu-usage',
      name: 'PGW CPU Usage',
      type: 'measure',
      icon: HiExclamation,
      dataType: 'number',
      unit: '%',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },
    {
      id: 'pgw.memory-usage',
      name: 'PGW Memory Usage',
      type: 'measure',
      icon: HiExclamation,
      dataType: 'number',
      unit: '%',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },
    {
      id: 'pgw.dropped-packets',
      name: 'PGW Pacotes Descartados',
      type: 'measure',
      icon: HiExclamation,
      dataType: 'number',
      unit: 'pacotes',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },
    {
      id: 'pgw.packet-loss-rate',
      name: 'PGW Taxa Perda Pacotes',
      type: 'measure',
      icon: HiExclamation,
      dataType: 'number',
      unit: '%',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },
    {
      id: 'pgw.latency-average',
      name: 'PGW Latência Média',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'ms',
      category: 'PGW',
      sector: 'Elementos',
      equipment: 'PGW'
    },

    // === USSD MÉTRICAS (89 ativas do USSD.csv) ===
    {
      id: 'ussd.performance',
      name: 'USSD Performance',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'score',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD',
      critical: true,
      primary: true
    },
    {
      id: 'ussd.xml-performance',
      name: 'USSD XML Performance',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'score',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.smppsi-alive',
      name: 'USSD SMPP Server Interface',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'connections',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.xml-alive',
      name: 'USSD XML Gateway Alive',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'sessions',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.xml-sessions',
      name: 'USSD XML Sessions Total',
      type: 'measure',
      icon: HiChartPie,
      dataType: 'number',
      unit: 'sessions',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.service-225-requests',
      name: 'USSD *225 Banking Requests',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.service-333-requests',
      name: 'USSD *333 Banking Requests',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },
    {
      id: 'ussd.service-800-requests',
      name: 'USSD *800 Balance Requests',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'requests',
      category: 'USSD',
      sector: 'Servicos',
      service: 'USSD'
    },

    // === PTS MÉTRICAS (18 ativas do throughput_por_dia.csv) ===
    {
      id: 'pts.tx-throughput-kbps',
      name: 'PTS TX Throughput',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'Kbps',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.rx-throughput-kbps',
      name: 'PTS RX Throughput',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'Kbps',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.tx-megabyte',
      name: 'PTS TX Data Volume',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'MB',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.tim-stp1-throughput',
      name: 'TIM-STP1 Link Throughput',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'Kbps',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.tim-stp2-throughput',
      name: 'TIM-STP2 Link Throughput',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'Kbps',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.msu-loss-rate',
      name: 'PTS MSU Loss Rate',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: '%',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },

    // === SS7-PTS MÉTRICAS ADICIONAIS (baseado na análise do PTS.csv - 18 métricas completas) ===
    {
      id: 'pts.mtp3-messages-sent',
      name: 'MTP3 Mensagens Enviadas',
      type: 'measure',
      icon: HiTrendingUp,
      dataType: 'number',
      unit: 'messages',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS',
      primary: true
    },
    {
      id: 'pts.mtp3-messages-received',
      name: 'MTP3 Mensagens Recebidas',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'messages',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.mtp3-link-status',
      name: 'Status Links MTP3',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'status',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.sccp-messages-processed',
      name: 'SCCP Mensagens Processadas',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'messages',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.sccp-routing-errors',
      name: 'SCCP Erros de Roteamento',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'errors',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.tcap-transactions',
      name: 'TCAP Transações',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'transactions',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.tcap-dialogue-timeout',
      name: 'TCAP Timeouts de Diálogo',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: 'timeouts',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.signaling-congestion',
      name: 'Congestionamento Sinalização',
      type: 'measure',
      icon: HiX,
      dataType: 'number',
      unit: '%',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.link-utilization',
      name: 'Utilização Links SS7',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: '%',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.network-availability',
      name: 'Disponibilidade Rede SS7',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: '%',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.point-codes-reachable',
      name: 'Point Codes Alcançáveis',
      type: 'measure',
      icon: HiCheckCircle,
      dataType: 'number',
      unit: 'count',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    },
    {
      id: 'pts.isup-messages',
      name: 'Mensagens ISUP',
      type: 'measure',
      icon: HiChartBar,
      dataType: 'number',
      unit: 'messages',
      category: 'SS7-PTS',
      sector: 'Servicos',
      service: 'SS7-PTS'
    }
  ];

  // Usar métricas base - os nodes individuais serão criados dinamicamente na UI ao expandir
  const getAllFields = availableFields;

  // Logs executados apenas uma vez após mudanças
  useEffect(() => {
    console.log('[UnifiedPowerBIEditor] MÉTRICAS REAIS CARREGADAS:', getAllFields.length, 'total');
    console.log('[UnifiedPowerBIEditor] Distribuição por tipo:', {
      dimensions: getAllFields.filter(f => f.type === 'dimension').length,
      measures: getAllFields.filter(f => f.type === 'measure').length,
      calculated: getAllFields.filter(f => f.type === 'calculated').length
    });
    
    // Debug: Setores organizados
    console.log('[UnifiedPowerBIEditor] ELEMENTOS:', getAllFields.filter(f => f.sector === 'Elementos').length);
    console.log('[UnifiedPowerBIEditor] SERVICOS:', getAllFields.filter(f => f.sector === 'Servicos').length);
  }, [getAllFields]);

  // Tipos de gráficos profissionais otimizados
  const chartTypes = [
    { id: 'line', name: 'Linha', icon: '📈', component: Line },
    { id: 'bar', name: 'Barras', icon: '📊', component: Bar },
    { id: 'pie', name: 'Pizza', icon: '🥧', component: Pie },
    { id: 'scatter', name: 'Dispersão', icon: '🔸', component: Scatter },
    { id: 'area', name: 'Área', icon: '🌊', component: Line }
  ];

  const aggregationTypes = [
    { id: 'sum', name: 'Soma', icon: '∑' },
    { id: 'avg', name: 'Média', icon: '≈' },
    { id: 'count', name: 'Contagem', icon: '#' },
    { id: 'min', name: 'Mínimo', icon: '▼' },
    { id: 'max', name: 'Máximo', icon: '▲' }
  ];

  // Function to fetch real data from API endpoints
  const fetchRealTimeSeriesData = async () => {
    try {
      console.log('[POWERBI] fetchRealTimeSeriesData INICIADO');
      console.log('[POWERBI] Buscando dados em tempo real...');

      // Calcular período baseado nos filtros de data LOCAL - AJUSTE TIMEZONE BRASIL
      let startDate, endDate;

      if (localDateFilters) {
        // Criar datas ajustadas para timezone Brasil (GMT-3)
        startDate = new Date(localDateFilters.startDate + 'T00:00:00-03:00');
        endDate = new Date(localDateFilters.endDate + 'T23:59:59-03:00');
      } else {
        // Default: últimos 7 dias
        endDate = new Date();
        startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      }

      const hoursDiff = Math.ceil((endDate - startDate) / (1000 * 60 * 60));

      console.log('[POWERBI] Período de busca:', {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        startDateBrazil: startDate.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
        endDateBrazil: endDate.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
        hoursDiff
      });

      // Limitar período máximo para evitar timeout no MySQL
      // Máximo de 7 dias (168 horas) para dados em tempo real
      const maxHoursRealtime = 168;
      const hoursToFetch = Math.min(hoursDiff, maxHoursRealtime);

      console.log('[POWERBI] Limitando busca:', {
        hoursRequested: hoursDiff,
        hoursToFetch,
        reason: hoursDiff > maxHoursRealtime ? 'Período muito longo, usando limite de 7 dias' : 'Dentro do limite'
      });

      // Tentar buscar dados KPI em tempo real primeiro
      let kpiData;
      try {
        console.log('[POWERBI] Fazendo requisição para:', `${API_ENDPOINTS.KPI_REALTIME}?systems=jscp,ussd,mpu,jmg&nodes=node-a,node-c&hours=${hoursToFetch}`);

        const kpiResponse = await apiGet(`${API_ENDPOINTS.KPI_REALTIME}?systems=jscp,ussd,mpu,jmg&nodes=node-a,node-c&hours=${hoursToFetch}`);

        console.log('[POWERBI] Resposta recebida, status:', kpiResponse.status, 'ok:', kpiResponse.ok);

        if (!kpiResponse.ok) {
          const errorText = await kpiResponse.text();
          console.error('[POWERBI] Erro na resposta:', errorText);
          throw new Error(`KPI API retornou status ${kpiResponse.status}: ${errorText}`);
        }

        kpiData = await kpiResponse.json();
        console.log('[POWERBI] Dados parseados, keys:', Object.keys(kpiData));

        // Avisar usuário se período foi limitado
        if (hoursDiff > maxHoursRealtime) {
          const days = Math.floor(maxHoursRealtime / 24);
          console.warn(`[POWERBI] Período limitado de ${hoursDiff}h para ${maxHoursRealtime}h para evitar timeout`);
          toast.warning(`Período limitado aos últimos ${days} dias (${maxHoursRealtime}h) para melhor performance`, {
            duration: 5000
          });
        }
      } catch (kpiError) {
        console.error('[POWERBI] KPI API falhou com erro:', kpiError);
        console.warn('[POWERBI] KPI API falhou, usando endpoint público:', kpiError.message);

        // Fallback para endpoint público (sem autenticação)
        try {
          const publicResponse = await fetch(`/api/public/kpi-data?systems=jscp,ussd,mpu,jmg&hours=${hoursToFetch}`);
          if (publicResponse.ok) {
            kpiData = await publicResponse.json();
            console.log('[POWERBI] Usando dados do endpoint público');
          } else {
            throw new Error(`Endpoint público retornou status ${publicResponse.status}`);
          }
        } catch (publicError) {
          throw new Error(`Tanto KPI API quanto endpoint público falharam: ${publicError.message}`);
        }
      }
      console.log('[POWERBI] Dados KPI recebidos:', Object.keys(kpiData));
      
      // Buscar dados legados também
      // const legacyResponse = await apiGet(`${API_ENDPOINTS.METRICS_REALTIME}?systems=jscp,ussd,mpu,jmg,pts`);
      let legacyData = {};
      
      // if (legacyResponse.ok) {
      //   legacyData = await legacyResponse.json();
      //   console.log('[POWERBI] Dados legacy recebidos:', Object.keys(legacyData));
      // }
      
      // Processar dados recebidos
      return processApiDataForPowerBI(kpiData, legacyData, startDate, endDate);
      
    } catch (error) {
      console.error('[POWERBI] Erro ao buscar dados reais:', error);
      toast.error('Erro ao carregar dados da API');
      
      // Retornar dados vazios em caso de erro
      return {
        minute: Array.from({length: 60}, (_, i) => `${i.toString().padStart(2, '0')}min`),
        hour: Array.from({length: 24}, (_, i) => `${i.toString().padStart(2, '0')}:00`),
        day: [],
        week: [],
        month: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Aug', 'Set', 'Out', 'Nov', 'Dez']
      };
    }
  };

  // Função auxiliar para processar dados da API
  const processApiDataForPowerBI = (kpiData, legacyData, startDate, endDate) => {
    const data = {};
    const dates = [];
    const hours = Array.from({length: 24}, (_, i) => `${i.toString().padStart(2, '0')}:00`);

    // Gerar timestamps temporais
    const totalDays = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24)) + 1;
    for (let i = 0; i < totalDays; i++) {
      const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      dates.push(date.toLocaleDateString('pt-BR'));
    }

    // Dados temporais
    data.minute = Array.from({length: 60}, (_, i) => `${i.toString().padStart(2, '0')}min`);
    data.hour = hours;
    data.day = dates;
    data.week = Array.from({length: Math.ceil(totalDays/7)}, (_, i) => `Semana ${i+1}`);
    data.month = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Aug', 'Set', 'Out', 'Nov', 'Dez'];

    // Processar dados KPI - SUPORTA AMBOS OS FORMATOS DE API
    const kpiDataArray = kpiData.data || [];

    console.log('[POWERBI-PROCESS] Processando dados da API:', {
      totalRecords: kpiDataArray.length,
      periodStart: startDate.toISOString(),
      periodEnd: endDate.toISOString(),
      sampleRecord: kpiDataArray[0]
    });

    const metricsFound = new Set();

    kpiDataArray.forEach(metric => {
      // Filtrar por período de data selecionado
      const metricDate = new Date(metric.timestamp);

      if (metricDate >= startDate && metricDate <= endDate) {
        // NORMALIZAR FORMATO: Suporta ambos os formatos de API
        // Formato 1 (KPI Realtime): { metric, node, value, unit }
        // Formato 2 (Public): { metric_name, node_source, metric_value, metric_unit }
        const fieldId = metric.metric || metric.metric_name;
        const node = metric.node || metric.node_source;
        const value = metric.value !== undefined ? metric.value : metric.metric_value;
        const unit = metric.unit || metric.metric_unit;

        if (!fieldId || !node) {
          console.warn('[POWERBI-PROCESS] Registro sem fieldId ou node:', metric);
          return;
        }

        const nodeFieldId = `${fieldId}.${node}`;  // ex: jscp.performance.node-a

        metricsFound.add(fieldId);

        // Salvar dados combinados (sem sufixo node) para a métrica principal
        if (!data[fieldId]) {
          data[fieldId] = [];
        }
        data[fieldId].push({
          timestamp: metric.timestamp,
          value: parseFloat(value) || 0,
          unit: unit || '',
          node: node
        });

        // Salvar dados individuais do node
        if (!data[nodeFieldId]) {
          data[nodeFieldId] = [];
        }
        data[nodeFieldId].push({
          timestamp: metric.timestamp,
          value: parseFloat(value) || 0,
          unit: unit || ''
        });
      }
    });

    console.log('[POWERBI-PROCESS] Métricas únicas encontradas:', {
      count: metricsFound.size,
      metrics: Array.from(metricsFound).sort()
    });
    
    // Processar dados legacy
    Object.keys(legacyData).forEach(system => {
      const systemData = legacyData[system] || [];
      
      systemData.forEach(metric => {
        // Filtrar por período de data selecionado
        const metricDate = new Date(metric.timestamp || metric.metric_timestamp);
        
        if (metricDate >= startDate && metricDate <= endDate) {
          const fieldId = metric.metric_name || `${system}.unknown`;
          
          if (!data[fieldId]) {
            data[fieldId] = [];
          }
          
          data[fieldId].push({
            timestamp: metric.timestamp,
            value: parseFloat(metric.metric_value) || 0,
            unit: metric.metric_unit || ''
          });
        }
      });
    });
    
    console.log('[POWERBI] Dados processados:', {
      totalSeries: Object.keys(data).length,
      series: Object.keys(data).slice(0, 5), // Primeiras 5 séries
      periodStart: startDate.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
      periodEnd: endDate.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
      sampleDataPoints: Object.keys(data).map(key => ({ key, count: data[key]?.length || 0 })).slice(0, 3)
    });
    return data;
  };


  // === FUNÇÃO DE AGREGAÇÃO TEMPORAL INTELIGENTE ===
  const aggregateDataByTemporal = (xFieldId, yDataRaw, xLabels, aggregationType) => {
    console.log('[POWERBI-AGG] Iniciando agregação temporal', {
      xFieldId,
      yDataLength: yDataRaw.length,
      xLabelsLength: xLabels.length,
      aggregationType
    });

    // Se yDataRaw não tem timestamps, retornar direto
    if (!Array.isArray(yDataRaw) || yDataRaw.length === 0) {
      console.warn('[POWERBI-AGG] yDataRaw vazio ou inválido');
      return Array(xLabels.length).fill(0);
    }

    // Se os dados não têm timestamp, assumir que já estão alinhados
    if (typeof yDataRaw[0] !== 'object' || !yDataRaw[0].timestamp) {
      console.log('[POWERBI-AGG] Dados sem timestamp, retornando direto');
      return yDataRaw.slice(0, xLabels.length);
    }

    // Determinar granularidade baseado no xFieldId
    let granularity = 'day'; // default
    if (xFieldId === 'minute') granularity = 'minute';
    else if (xFieldId === 'hour') granularity = 'hour';
    else if (xFieldId === 'day') granularity = 'day';
    else if (xFieldId === 'week') granularity = 'week';
    else if (xFieldId === 'month') granularity = 'month';

    console.log('[POWERBI-AGG] Granularidade detectada:', granularity);

    // Função para formatar timestamp de acordo com a granularidade
    const formatTimestamp = (date, gran) => {
      const d = new Date(date);
      switch (gran) {
        case 'minute':
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        case 'hour':
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:00`;
        case 'day':
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        case 'week':
          const weekNum = Math.floor((d - new Date(d.getFullYear(), 0, 1)) / (7 * 24 * 60 * 60 * 1000));
          return `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
        case 'month':
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        default:
          return d.toISOString().split('T')[0];
      }
    };

    // Agrupar dados por período
    const groups = {};
    yDataRaw.forEach(item => {
      const key = formatTimestamp(item.timestamp, granularity);
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(parseFloat(item.value) || 0);
    });

    console.log('[POWERBI-AGG] Grupos criados:', Object.keys(groups).length);

    // Aplicar agregação
    const applyAggregation = (values, aggType) => {
      if (!values || values.length === 0) return 0;

      switch (aggType) {
        case 'sum':
          return values.reduce((a, b) => a + b, 0);
        case 'avg':
          return values.reduce((a, b) => a + b, 0) / values.length;
        case 'min':
          return Math.min(...values);
        case 'max':
          return Math.max(...values);
        case 'count':
          return values.length;
        case 'first':
          return values[0];
        case 'last':
          return values[values.length - 1];
        default:
          return values.reduce((a, b) => a + b, 0) / values.length; // avg por padrão
      }
    };

    // Mapear para os labels do eixo X
    const result = xLabels.map(label => {
      // Converter label para formato de chave
      // xLabels podem estar como "05/10/2025" mas precisamos normalizar
      let key;
      if (granularity === 'day') {
        // Label está como "05/10/2025", converter para "2025-10-05"
        const parts = label.split('/');
        if (parts.length === 3) {
          key = `${parts[2]}-${parts[1]}-${parts[0]}`;
        } else {
          key = label;
        }
      } else {
        key = label;
      }

      const values = groups[key] || [];
      const aggregated = applyAggregation(values, aggregationType);

      return aggregated;
    });

    console.log('[POWERBI-AGG] Resultado:', {
      inputPoints: yDataRaw.length,
      outputPoints: result.length,
      sample: result.slice(0, 3)
    });

    return result;
  };

  // Função para obter cores do tema atual
  const getThemeColors = () => {
    const style = getComputedStyle(document.documentElement);
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    
    return {
      textPrimary: style.getPropertyValue('--text-primary').trim() || (isDark ? '#f9fafb' : '#1f2937'),
      textSecondary: style.getPropertyValue('--text-secondary').trim() || (isDark ? '#d1d5db' : '#6b7280'),
      bgPrimary: style.getPropertyValue('--bg-primary').trim() || (isDark ? '#1f2937' : '#ffffff'),
      borderColor: style.getPropertyValue('--border-color').trim() || (isDark ? '#4b5563' : '#e5e7eb'),
      primary: style.getPropertyValue('--primary').trim() || '#1e40af',
      isDark
    };
  };

  // Atualizar gráfico baseado nas seleções
  const updateChart = () => {
    if (!selectedFields.xAxis || selectedFields.yAxis.length === 0) {
      setChartData({});
      return;
    }

    const themeColors = getThemeColors();
    const xField = getAllFields.find(f => f.id === selectedFields.xAxis);
    const xDataRaw = rawData[selectedFields.xAxis] || [];
    const isTemporalXAxis = xField?.type === 'temporal';

    console.log('[POWERBI-CHART] updateChart chamado', {
      xAxis: selectedFields.xAxis,
      yAxisCount: selectedFields.yAxis.length,
      xFieldType: xField?.type,
      isTemporalXAxis,
      xDataLength: xDataRaw.length
    });

    // Extract labels from X-axis data
    // For temporal fields, xDataRaw is already an array of strings
    // For metric fields, xDataRaw is array of {timestamp, value, unit} objects
    const xData = Array.isArray(xDataRaw) && typeof xDataRaw[0] === 'object' && xDataRaw[0]?.timestamp
      ? xDataRaw.map(item => new Date(item.timestamp).toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit'
        }))
      : xDataRaw;

    console.log('[POWERBI-CHART] Labels do eixo X:', { count: xData.length, sample: xData.slice(0, 3) });

    if (chartType === 'pie' && selectedFields.yAxis.length > 0) {
      const yDataRaw = rawData[selectedFields.yAxis[0]] || [];

      // Extract values from Y-axis data with temporal aggregation if needed
      let yData;
      if (isTemporalXAxis) {
        yData = aggregateDataByTemporal(selectedFields.xAxis, yDataRaw, xData, aggregationType);
      } else {
        yData = Array.isArray(yDataRaw) && typeof yDataRaw[0] === 'object' && yDataRaw[0]?.value !== undefined
          ? yDataRaw.map(item => item.value)
          : yDataRaw;
      }

      const pieData = {
        labels: xData.slice(0, 7),
        datasets: [{
          data: yData.slice(0, 7).map(val => Math.floor(val)),
          backgroundColor: [
            '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0',
            '#9966FF', '#FF9F40', '#FF6384'
          ],
          borderWidth: 2,
          borderColor: themeColors.bgPrimary
        }]
      };
      setChartData(pieData);
    } else {
      const datasets = selectedFields.yAxis.map((yAxisId, index) => {
        const yField = getAllFields.find(f => f.id === yAxisId);
        if (!yField) {
          console.warn(`[POWERBI-CHART] Campo não encontrado: ${yAxisId}`);
          return null;
        }

        const yDataRaw = rawData[yAxisId] || [];

        console.log('[POWERBI-CHART] Processando eixo Y:', {
          fieldId: yAxisId,
          fieldName: yField.name,
          dataLength: yDataRaw.length,
          isTemporalXAxis,
          sample: yDataRaw.slice(0, 2)
        });

        // DIAGNÓSTICO: Mostrar se a métrica existe em rawData
        if (yDataRaw.length === 0) {
          console.warn(`[POWERBI-CHART] ⚠️ A métrica "${yAxisId}" NÃO foi encontrada em rawData!`);
          console.log('[POWERBI-CHART] Métricas disponíveis em rawData:', Object.keys(rawData).filter(k => k.includes('jscp') || k.includes('performance')).slice(0, 20));
        }

        // Extract values from Y-axis data with temporal aggregation if needed
        let yData;
        if (isTemporalXAxis) {
          // Usar agregação temporal
          yData = aggregateDataByTemporal(selectedFields.xAxis, yDataRaw, xData, aggregationType);
        } else {
          // Extrair valores direto
          yData = Array.isArray(yDataRaw) && typeof yDataRaw[0] === 'object' && yDataRaw[0]?.value !== undefined
            ? yDataRaw.map(item => item.value)
            : yDataRaw;
        }

        console.log('[POWERBI-CHART] Dados do eixo Y processados:', {
          outputLength: yData.length,
          sample: yData.slice(0, 3)
        });

        const colors = ['#1e40af', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

        let datasetConfig = {
          label: `${yField.name} (${aggregationTypes.find(a => a.id === aggregationType)?.name})`,
          data: yData,
          borderColor: colors[index % colors.length],
          backgroundColor: colors[index % colors.length] + '20',
          borderWidth: 2
        };

        switch (chartType) {
          case 'line':
            datasetConfig.tension = 0.4;
            datasetConfig.fill = false;
            break;
          case 'area':
            datasetConfig.tension = 0.4;
            datasetConfig.fill = true;
            datasetConfig.backgroundColor = colors[index % colors.length] + '30';
            break;
          case 'bar':
            datasetConfig.backgroundColor = colors[index % colors.length] + '80';
            break;
          case 'scatter':
            datasetConfig.showLine = false;
            datasetConfig.pointRadius = 4;
            break;
          default:
            datasetConfig.tension = 0.1;
            datasetConfig.fill = false;
        }
        
        return datasetConfig;
      }).filter(Boolean); // Remove nulls

      const lineBarData = {
        labels: xData,
        datasets
      };
      setChartData(lineBarData);
    }

    const options = {
      responsive: true,
      maintainAspectRatio: false,
      resizeDelay: 50,
      layout: {
        padding: {
          top: 10,
          bottom: 10,
          left: 10,
          right: 10
        }
      },
      plugins: {
        title: {
          display: true,
          text: chartTitle,
          font: { size: 16, weight: 'bold' },
          padding: 20,
          color: themeColors.textPrimary
        },
        legend: {
          display: showLegend && chartType !== 'pie',
          position: 'top',
          maxHeight: 80,
          labels: {
            color: themeColors.textSecondary,
            usePointStyle: true,
            padding: 15,
            boxWidth: 12,
            boxHeight: 12
          }
        },
        tooltip: {
          mode: 'index',
          intersect: false,
          backgroundColor: themeColors.isDark ? 'rgba(55, 65, 81, 0.95)' : 'rgba(0, 0, 0, 0.8)',
          titleColor: themeColors.isDark ? '#f9fafb' : '#ffffff',
          bodyColor: themeColors.isDark ? '#f9fafb' : '#ffffff',
          borderColor: themeColors.borderColor,
          borderWidth: 1,
          cornerRadius: 8,
          displayColors: true
        }
      },
      scales: chartType !== 'pie' ? {
        x: {
          display: true,
          title: {
            display: true,
            text: xField?.name || 'Eixo X',
            color: themeColors.textSecondary,
            font: { size: 12, weight: '500' }
          },
          ticks: {
            color: themeColors.textSecondary,
            font: { size: 10 },
            maxRotation: 45,
            minRotation: 0,
            maxTicksLimit: 12,
            callback: function(value, index, values) {
              // Melhor formatação para datas/timestamps
              if (this.chart.data.labels[index]) {
                const label = this.chart.data.labels[index];
                if (typeof label === 'string' && (label.includes(':') || label.includes('/'))) {
                  // Se for timestamp ou data, formatar de forma mais compacta
                  if (label.includes(' ')) {
                    const [date, time] = label.split(' ');
                    if (time && time.includes(':')) {
                      return `${date}\n${time.substring(0, 5)}`; // HH:MM apenas
                    }
                  }
                  return label.length > 10 ? label.substring(0, 10) + '...' : label;
                }
                return label.length > 15 ? label.substring(0, 12) + '...' : label;
              }
              return value;
            }
          },
          grid: {
            color: themeColors.isDark ? 'rgba(75, 85, 99, 0.3)' : 'rgba(229, 231, 235, 0.5)',
            drawBorder: false
          }
        },
        y: {
          display: true,
          title: {
            display: true,
            text: selectedFields.yAxis.length === 1 
              ? getAllFields.find(f => f.id === selectedFields.yAxis[0])?.name
              : 'Valores',
            color: themeColors.textSecondary,
            font: { size: 12, weight: '500' }
          },
          ticks: {
            color: themeColors.textSecondary,
            font: { size: 10 },
            maxTicksLimit: 8,
            callback: function(value) {
              // Formatação melhor para números grandes
              if (value >= 1000000) {
                return (value / 1000000).toFixed(1) + 'M';
              }
              if (value >= 1000) {
                return (value / 1000).toFixed(1) + 'K';
              }
              return value.toLocaleString();
            }
          },
          grid: {
            color: themeColors.isDark ? 'rgba(75, 85, 99, 0.3)' : 'rgba(229, 231, 235, 0.5)',
            drawBorder: false
          }
        }
      } : {},
      elements: {
        point: { radius: 3, hoverRadius: 5, borderWidth: 2 },
        line: { borderWidth: 2, tension: 0.1 }
      },
      interaction: { intersect: false, mode: 'index' }
    };

    setChartOptions(options);
  };

  useEffect(() => {
    console.log('[POWERBI] useEffect CHAMADO - Iniciando carregamento de dados', { localDateFilters });

    const loadData = async () => {
      try {
        console.log('[POWERBI] loadData: Chamando fetchRealTimeSeriesData...');
        const data = await fetchRealTimeSeriesData();
        console.log('[POWERBI] loadData: fetchRealTimeSeriesData retornou', {
          seriesCount: Object.keys(data).length,
          sampleKeys: Object.keys(data).slice(0, 5)
        });
        setRawData(data);
        console.log('[POWERBI] Dados carregados e salvos em rawData:', Object.keys(data).length, 'séries');
        console.log('[POWERBI] Primeiras 30 métricas disponíveis:', Object.keys(data).slice(0, 30));
      } catch (error) {
        console.error('[POWERBI] Erro ao carregar dados:', error);
        console.error('[POWERBI] Stack trace:', error.stack);
        setRawData({});
      }
    };

    loadData();
    setChartTitle(getDefaultTitle());
  }, [localDateFilters]);

  useEffect(() => {
    updateChart();
  }, [selectedFields, chartType, chartTitle, showLegend, aggregationType, rawData]);

  useEffect(() => {
    const handleThemeChange = () => setTimeout(() => updateChart(), 100);
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === 'attributes' && mutation.attributeName === 'data-theme') {
          handleThemeChange();
        }
      });
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });
    return () => observer.disconnect();
  }, [selectedFields, chartType, chartTitle, showLegend, aggregationType, rawData]);

  // Handlers para drag & drop
  const handleDragStart = (e, field) => {
    try {
      e.dataTransfer.setData('text/plain', JSON.stringify(field));
    } catch (error) {
      console.error('Error in handleDragStart:', error);
    }
  };

  const handleDrop = (e, dropZone) => {
    e.preventDefault();
    try {
      const fieldData = JSON.parse(e.dataTransfer.getData('text/plain'));
      
      if (!fieldData || !fieldData.id) {
        console.warn('Invalid field data in drop');
        return;
      }
    
      setSelectedFields(prev => {
        const newFields = { ...prev };
        
        if (dropZone === 'xAxis') {
          newFields.xAxis = fieldData.id;
        } else if (dropZone === 'yAxis') {
          if (!newFields.yAxis.includes(fieldData.id)) {
            newFields.yAxis = [...newFields.yAxis, fieldData.id];
          }
        } else if (dropZone === 'filters') {
          if (!newFields.filters.includes(fieldData.id)) {
            newFields.filters = [...newFields.filters, fieldData.id];
          }
        }
        
        return newFields;
      });
    } catch (error) {
      console.error('Error handling drop:', error);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const removeField = (dropZone, fieldId) => {
    setSelectedFields(prev => {
      const newFields = { ...prev };
      
      if (dropZone === 'xAxis') {
        newFields.xAxis = null;
      } else if (dropZone === 'yAxis') {
        newFields.yAxis = newFields.yAxis.filter(id => id !== fieldId);
      } else if (dropZone === 'filters') {
        newFields.filters = newFields.filters.filter(id => id !== fieldId);
      }
      
      return newFields;
    });
  };

  const ChartComponent = chartTypes.find(t => t.id === chartType)?.component || Line;

  return (
    <div className="unified-powerbi-editor">
      {/* Painel de Campos com Métricas Reais */}
      <div className="kpis-panel">
        <div className="panel-header">
          <h3>📁 Métricas Reais dos CSVs</h3>
          <div className="panel-controls">
            <input
              type="text"
              placeholder="🔍 Buscar métrica..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input"
            />
            <div className="panel-buttons-row">
              <button className="refresh-btn" onClick={async () => {
                try {
                  const data = await fetchRealTimeSeriesData();
                  setRawData(data);
                  if (Object.keys(data).length > 5) {
                    toast.success('Dados atualizados com sucesso!');
                  } else {
                    toast.error('Nenhum dado disponível na API');
                  }
                } catch (error) {
                  console.error('[POWERBI] Erro ao atualizar:', error);
                  toast.error('Erro ao conectar com API');
                  setRawData({});
                }
              }} title="Atualizar dados da API">
                <HiRefresh />
              </button>
            </div>
          </div>
        </div>
        
        <div className="kpis-list">
          {/* === SETOR TEMPORAL === */}
          <div className="kpi-category">
            <div className="kpi-header" onClick={() => {
              const newCollapsed = new Set(collapsedCategories);
              if (collapsedCategories.has('Temporal')) {
                newCollapsed.delete('Temporal');
              } else {
                newCollapsed.add('Temporal');
              }
              setCollapsedCategories(newCollapsed);
            }}>
              <span className="category-toggle-icon">
                {collapsedCategories.has('Temporal') ? <HiPlus /> : <HiX />}
              </span>
              <h4>⏰ Temporal</h4>
            </div>
            {!collapsedCategories.has('Temporal') && availableFields
              .filter(f => f && f.type === 'temporal')
              .map(field => {
                if (!field || !field.icon || !field.name) return null;
                const Icon = field.icon;
                return (
                  <div
                    key={field.id}
                    className="field-item temporal"
                    draggable
                    onDragStart={(e) => handleDragStart(e, field)}
                  >
                    <Icon className="field-icon" />
                    <span className="field-name">{field.name}</span>
                  </div>
                );
              })}
          </div>
          
          {/* === SETOR ELEMENTOS === */}
          <div className="kpi-category">
            <div className="kpi-header" onClick={() => {
              const newCollapsed = new Set(collapsedCategories);
              if (collapsedCategories.has('Elementos')) {
                newCollapsed.delete('Elementos');
              } else {
                newCollapsed.add('Elementos');
              }
              setCollapsedCategories(newCollapsed);
            }}>
              <span className="category-toggle-icon">
                {collapsedCategories.has('Elementos') ? <HiPlus /> : <HiX />}
              </span>
              <h4>🏗️ Elementos</h4>
            </div>

            {!collapsedCategories.has('Elementos') && (() => {
              // Nova estrutura: Elementos > Equipamento > Métrica > Node A/C
              const equipments = ['SCP', 'MPU', 'JAR', 'PGW'];

              return equipments.map(equipment => {
                // Pegar todas as métricas base deste equipamento (sem sufixo node-a/node-c)
                const baseFields = availableFields.filter(f =>
                  f.sector === 'Elementos' &&
                  f.category === equipment &&
                  (searchTerm === '' ||
                    f.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    f.id.toLowerCase().includes(searchTerm.toLowerCase()))
                );

                if (baseFields.length === 0) return null;

                const isEquipmentCollapsed = collapsedEquipments.has(equipment);

                return (
                  <div key={equipment} className="kpi-category equipment-group">
                    {/* Nível 1: Equipamento */}
                    <div className="kpi-header equipment-header" onClick={() => {
                      const newCollapsed = new Set(collapsedEquipments);
                      if (isEquipmentCollapsed) {
                        newCollapsed.delete(equipment);
                      } else {
                        newCollapsed.add(equipment);
                      }
                      setCollapsedEquipments(newCollapsed);
                    }}>
                      <span className="category-toggle-icon">
                        {isEquipmentCollapsed ? <HiPlus /> : <HiX />}
                      </span>
                      <h4>⚙️ {equipment}</h4>
                    </div>

                    {/* Nível 2: Métricas */}
                    {!isEquipmentCollapsed && baseFields.map(field => {
                      const Icon = field.icon;
                      const metricId = field.id;
                      const isMetricExpanded = expandedMetrics.has(metricId);

                      const className = [
                        'field-item',
                        'measure',
                        'equipment',
                        field.critical && 'critical-metric',
                        field.primary && 'primary-metric'
                      ].filter(Boolean).join(' ');

                      return (
                        <div key={metricId} className="metric-with-nodes">
                          {/* Métrica principal (ambos nodes) - arrastável */}
                          <div className="metric-main-row">
                            <div
                              className={className}
                              draggable
                              onDragStart={(e) => handleDragStart(e, field)}
                            >
                              <Icon className="field-icon" />
                              <span className="field-name">{field.name}</span>
                              <span className="field-unit">{field.unit}</span>
                            </div>

                            {/* Botão para expandir nodes individuais */}
                            <button
                              className="expand-nodes-btn"
                              onClick={() => {
                                const newExpanded = new Set(expandedMetrics);
                                if (isMetricExpanded) {
                                  newExpanded.delete(metricId);
                                } else {
                                  newExpanded.add(metricId);
                                }
                                setExpandedMetrics(newExpanded);
                              }}
                              title={isMetricExpanded ? 'Ocultar nodes individuais' : 'Mostrar Node-A e Node-C'}
                            >
                              {isMetricExpanded ? <HiX /> : <HiPlus />}
                            </button>
                          </div>

                          {/* Nível 3: Node A e Node C individuais */}
                          {isMetricExpanded && (
                            <div className="nodes-expanded">
                              {/* Node A */}
                              <div
                                className="field-item measure equipment node-specific node-a"
                                draggable
                                onDragStart={(e) => handleDragStart(e, {
                                  ...field,
                                  id: `${field.id}.node-a`,
                                  name: `${field.name} (Node-A)`,
                                  nodeType: 'node-a'
                                })}
                              >
                                <span className="node-icon">🔴</span>
                                <Icon className="field-icon" />
                                <span className="field-name">Node-A</span>
                                <span className="field-unit">{field.unit}</span>
                              </div>

                              {/* Node C */}
                              <div
                                className="field-item measure equipment node-specific node-c"
                                draggable
                                onDragStart={(e) => handleDragStart(e, {
                                  ...field,
                                  id: `${field.id}.node-c`,
                                  name: `${field.name} (Node-C)`,
                                  nodeType: 'node-c'
                                })}
                              >
                                <span className="node-icon">🟠</span>
                                <Icon className="field-icon" />
                                <span className="field-name">Node-C</span>
                                <span className="field-unit">{field.unit}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              });
            })()}
          </div>
          
          {/* === SETOR SERVIÇOS === */}
          <div className="kpi-category">
            <div className="kpi-header" onClick={() => {
              const newCollapsed = new Set(collapsedCategories);
              if (collapsedCategories.has('Servicos')) {
                newCollapsed.delete('Servicos');
              } else {
                newCollapsed.add('Servicos');
              }
              setCollapsedCategories(newCollapsed);
            }}>
              <span className="category-toggle-icon">
                {collapsedCategories.has('Servicos') ? <HiPlus /> : <HiX />}
              </span>
              <h4>🌐 Serviços</h4>
            </div>

            {!collapsedCategories.has('Servicos') && (() => {
              // Mesma estrutura de Elementos: Serviços > USSD > Métrica > Node A/C
              const services = ['USSD'];

              return services.map(service => {
                const serviceFields = availableFields.filter(f =>
                  f.sector === 'Servicos' &&
                  f.category === service &&
                  (searchTerm === '' ||
                    f.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    f.id.toLowerCase().includes(searchTerm.toLowerCase()))
                );

                if (serviceFields.length === 0) return null;

                const isServiceCollapsed = collapsedServices.has(service);

                return (
                  <div key={service} className="kpi-category equipment-group">
                    {/* Nível 1: Serviço (USSD) */}
                    <div className="kpi-header equipment-header" onClick={() => {
                      const newCollapsed = new Set(collapsedServices);
                      if (isServiceCollapsed) {
                        newCollapsed.delete(service);
                      } else {
                        newCollapsed.add(service);
                      }
                      setCollapsedServices(newCollapsed);
                    }}>
                      <span className="category-toggle-icon">
                        {isServiceCollapsed ? <HiPlus /> : <HiX />}
                      </span>
                      <h4>⚙️ {service}</h4>
                    </div>

                    {/* Nível 2: Métricas */}
                    {!isServiceCollapsed && serviceFields.map(field => {
                      const Icon = field.icon;
                      const metricId = field.id;
                      const isMetricExpanded = expandedMetrics.has(metricId);

                      const className = [
                        'field-item',
                        'measure',
                        'equipment',
                        field.critical && 'critical-metric',
                        field.primary && 'primary-metric'
                      ].filter(Boolean).join(' ');

                      return (
                        <div key={metricId} className="metric-with-nodes">
                          {/* Métrica principal (ambos nodes) - arrastável */}
                          <div className="metric-main-row">
                            <div
                              className={className}
                              draggable
                              onDragStart={(e) => handleDragStart(e, field)}
                            >
                              <Icon className="field-icon" />
                              <span className="field-name">{field.name}</span>
                              <span className="field-unit">{field.unit}</span>
                            </div>

                            {/* Botão para expandir nodes individuais */}
                            <button
                              className="expand-nodes-btn"
                              onClick={() => {
                                const newExpanded = new Set(expandedMetrics);
                                if (isMetricExpanded) {
                                  newExpanded.delete(metricId);
                                } else {
                                  newExpanded.add(metricId);
                                }
                                setExpandedMetrics(newExpanded);
                              }}
                              title={isMetricExpanded ? 'Ocultar nodes individuais' : 'Mostrar Node-A e Node-C'}
                            >
                              {isMetricExpanded ? <HiX /> : <HiPlus />}
                            </button>
                          </div>

                          {/* Nível 3: Node A e Node C individuais */}
                          {isMetricExpanded && (
                            <div className="nodes-expanded">
                              {/* Node A */}
                              <div
                                className="field-item measure equipment node-specific node-a"
                                draggable
                                onDragStart={(e) => handleDragStart(e, {
                                  ...field,
                                  id: `${field.id}.node-a`,
                                  name: `${field.name} (Node-A)`,
                                  nodeType: 'node-a'
                                })}
                              >
                                <span className="node-icon">🔴</span>
                                <Icon className="field-icon" />
                                <span className="field-name">Node-A</span>
                                <span className="field-unit">{field.unit}</span>
                              </div>

                              {/* Node C */}
                              <div
                                className="field-item measure equipment node-specific node-c"
                                draggable
                                onDragStart={(e) => handleDragStart(e, {
                                  ...field,
                                  id: `${field.id}.node-c`,
                                  name: `${field.name} (Node-C)`,
                                  nodeType: 'node-c'
                                })}
                              >
                                <span className="node-icon">🟠</span>
                                <Icon className="field-icon" />
                                <span className="field-name">Node-C</span>
                                <span className="field-unit">{field.unit}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              });
            })()}
          </div>
        </div>
      </div>

      {/* Área de Construção */}
      <div className="chart-builder">
        {/* Área de Drop Zones */}
        <div className="drop-zones">
          <div className="drop-zone-row">
            <div 
              className="drop-zone x-axis"
              onDrop={(e) => handleDrop(e, 'xAxis')}
              onDragOver={handleDragOver}
            >
              <div className="drop-zone-header">
                <span className="drop-zone-icon">➡️</span>
                <span className="drop-zone-title">Eixo X</span>
              </div>
              <div className="drop-zone-content">
                {selectedFields.xAxis ? (
                  <div className="selected-field">
                    <span>{getAllFields.find(f => f.id === selectedFields.xAxis)?.name}</span>
                    <button 
                      className="remove-field-btn"
                      onClick={() => removeField('xAxis', selectedFields.xAxis)}
                    >
                      <HiX />
                    </button>
                  </div>
                ) : (
                  <div className="drop-placeholder">
                    Arraste uma dimensão aqui
                  </div>
                )}
              </div>
            </div>

            <div 
              className="drop-zone y-axis"
              onDrop={(e) => handleDrop(e, 'yAxis')}
              onDragOver={handleDragOver}
            >
              <div className="drop-zone-header">
                <span className="drop-zone-icon">⬆️</span>
                <span className="drop-zone-title">Eixo Y (Valores)</span>
              </div>
              <div className="drop-zone-content">
                {selectedFields.yAxis.length > 0 ? (
                  selectedFields.yAxis.map(fieldId => (
                    <div key={fieldId} className="selected-field">
                      <span>{getAllFields.find(f => f.id === fieldId)?.name}</span>
                      <button 
                        className="remove-field-btn"
                        onClick={() => removeField('yAxis', fieldId)}
                      >
                        <HiX />
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="drop-placeholder">
                    Arraste métricas reais aqui
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Controles de Visualização */}
        <div className="visualization-controls">
          <div className="controls-row top-row">
            {/* Date Filters */}
            <div className="control-group date-filter-group">
              <div className="filter-group-compact">
                <label>De:</label>
                <input
                  type="date"
                  value={localDateFilters.startDate}
                  max={localDateFilters.endDate}
                  onChange={(e) => setLocalDateFilters(prev => ({ ...prev, startDate: e.target.value }))}
                  className="date-input-compact"
                />
              </div>
              <div className="filter-group-compact">
                <label>Até:</label>
                <input
                  type="date"
                  value={localDateFilters.endDate}
                  min={localDateFilters.startDate}
                  max={formatDateInput(new Date())}
                  onChange={(e) => setLocalDateFilters(prev => ({ ...prev, endDate: e.target.value }))}
                  className="date-input-compact"
                />
              </div>
              <button
                className="reset-filters-btn-compact"
                title="Resetar para últimas 24 horas"
                onClick={() => {
                  setLocalDateFilters(getDefaultDates());
                  toast.success('Filtros resetados para últimas 24 horas');
                }}
              >
                <HiRefresh />
              </button>
            </div>

            {/* Aggregation */}
            <div className="control-group">
              <label>Agregação:</label>
              <select 
                value={aggregationType} 
                onChange={(e) => setAggregationType(e.target.value)}
                className="aggregation-select"
              >
                {aggregationTypes.map(agg => (
                  <option key={agg.id} value={agg.id}>
                    {agg.icon} {agg.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Show Legend */}
            <div className="control-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={showLegend}
                  onChange={(e) => setShowLegend(e.target.checked)}
                />
                Mostrar Legenda
              </label>
            </div>
          </div>

          <div className="controls-row bottom-row">
            {/* Chart Type */}
            <div className="control-group">
              <label>Tipo de Gráfico:</label>
              <div className="chart-type-selector">
                {chartTypes.map(type => (
                  <button
                    key={type.id}
                    className={`chart-type-option ${chartType === type.id ? 'active' : ''}`}
                    onClick={() => setChartType(type.id)}
                    title={type.name}
                  >
                    <span className="chart-type-icon">{type.icon}</span>
                    <span className="chart-type-name">{type.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Área do Gráfico */}
        <div className="chart-area">
          {Object.keys(chartData).length > 0 ? (
            <div className="chart-container">
              <ChartComponent data={chartData} options={chartOptions} />
            </div>
          ) : (
            <div className="empty-chart-area">
              <div className="empty-chart-content">
                <HiChartBar size={64} />
                <h3>Monte seu gráfico com métricas reais</h3>
                <p>Arraste campos reais dos CSVs analisados para os eixos X e Y</p>
                <div className="quick-tips">
                  <div className="tip">
                    <span className="tip-icon">📊</span>
                    <span>{availableFields.filter(f => f.type === 'measure').length} métricas reais disponíveis</span>
                  </div>
                  <div className="tip">
                    <span className="tip-icon">📈</span>
                    <span>Base: análise de 5 CSVs telecom (1,869 total)</span>
                  </div>
                  <div className="tip">
                    <span className="tip-icon">🎯</span>
                    <span>SCP, REU, SIU, SMSC, GMLC, JAR, USSD, PTS</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default UnifiedPowerBIEditor;