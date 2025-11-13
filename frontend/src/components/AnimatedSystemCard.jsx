/**
 * SURF TELECOM - ANIMATED SYSTEM CARD
 * 
 * Versão avançada do SystemStatusCard com animações suaves e efeitos visuais.
 * Inclui transições, hover effects e animações de carregamento.
 * 
 * @author Engenheiro de Software Sênior
 * @version 1.0
 */

import { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  CardActionArea,
  Typography,
  Box,
  Chip,
  LinearProgress,
  Collapse,
  IconButton,
  Avatar,
  Stack,
  Divider,
  useTheme,
  alpha,
  Fade,
  Grow,
  Zoom,
  Slide,
} from '@mui/material';
import {
  Storage,
  Memory,
  Router,
  Settings,
  Computer,
  ExpandMore,
  CheckCircle,
  Warning,
  Error,
  Circle as CircleIcon,
  TrendingUp,
  TrendingDown,
  Remove,
} from '@mui/icons-material';
import { keyframes } from '@mui/system';

// Animações customizadas
const pulseGlow = keyframes`
  0% { 
    box-shadow: 0 0 5px rgba(239, 68, 68, 0.5);
    transform: scale(1);
  }
  50% { 
    box-shadow: 0 0 20px rgba(239, 68, 68, 0.8);
    transform: scale(1.02);
  }
  100% { 
    box-shadow: 0 0 5px rgba(239, 68, 68, 0.5);
    transform: scale(1);
  }
`;

const shimmer = keyframes`
  0% {
    background-position: -200px 0;
  }
  100% {
    background-position: calc(200px + 100%) 0;
  }
`;

const breathe = keyframes`
  0% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.05); opacity: 0.8; }
  100% { transform: scale(1); opacity: 1; }
`;

const slideInUp = keyframes`
  from {
    transform: translateY(30px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
`;

const AnimatedSystemCard = ({
  systemName = 'SISTEMA',
  status = 'healthy',
  ramUsage = 0,
  cpuUsage = 0,
  details = {},
  onClick,
  showDetails = false,
  expanded = false,
  onExpandToggle,
  animationDelay = 0,
  isLoading = false,
}) => {
  const theme = useTheme();
  const [isExpanded, setIsExpanded] = useState(expanded);
  const [isHovered, setIsHovered] = useState(false);
  const [showContent, setShowContent] = useState(false);

  // Animação de entrada escalonada
  useEffect(() => {
    const timer = setTimeout(() => {
      setShowContent(true);
    }, animationDelay * 100);

    return () => clearTimeout(timer);
  }, [animationDelay]);

  // Ícones por sistema
  const getSystemIcon = (name) => {
    const icons = {
      jscp: Settings,
      ussd: Storage,
      mpu: Memory,
      jmg: Router,
      pts: Computer,
      'pgw/saegw': Router,
      pgw: Router,
    };
    return icons[name.toLowerCase()] || Computer;
  };

  // Configuração de status com animações
  const getStatusConfig = (status) => {
    const configs = {
      healthy: {
        color: theme.palette.success.main,
        bgColor: alpha(theme.palette.success.main, 0.08),
        borderColor: theme.palette.success.main,
        icon: CheckCircle,
        text: 'Operacional',
        shouldPulse: false,
        trend: TrendingUp,
        trendColor: theme.palette.success.main,
      },
      warning: {
        color: theme.palette.warning.main,
        bgColor: alpha(theme.palette.warning.main, 0.08),
        borderColor: theme.palette.warning.main,
        icon: Warning,
        text: 'Atenção',
        shouldPulse: true,
        trend: Remove,
        trendColor: theme.palette.warning.main,
      },
      error: {
        color: theme.palette.error.main,
        bgColor: alpha(theme.palette.error.main, 0.08),
        borderColor: theme.palette.error.main,
        icon: Error,
        text: 'Crítico',
        shouldPulse: true,
        trend: TrendingDown,
        trendColor: theme.palette.error.main,
      },
      offline: {
        color: theme.palette.grey[500],
        bgColor: alpha(theme.palette.grey[500], 0.05),
        borderColor: theme.palette.grey[300],
        icon: CircleIcon,
        text: 'Offline',
        shouldPulse: false,
        trend: Remove,
        trendColor: theme.palette.grey[500],
      },
    };
    return configs[status] || configs.offline;
  };

  const handleExpand = (e) => {
    e.stopPropagation();
    if (onExpandToggle) {
      onExpandToggle(!isExpanded);
    } else {
      setIsExpanded(!isExpanded);
    }
  };

  const handleCardClick = () => {
    if (onClick && !isLoading) {
      onClick(systemName);
    }
  };

  const SystemIcon = getSystemIcon(systemName);
  const statusConfig = getStatusConfig(status);
  const StatusIcon = statusConfig.icon;
  const TrendIcon = statusConfig.trend;

  // Componente de loading com shimmer effect
  const LoadingShimmer = () => (
    <Box
      sx={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: `linear-gradient(90deg, transparent, ${alpha(theme.palette.primary.main, 0.1)}, transparent)`,
        animation: `${shimmer} 2s infinite linear`,
        borderRadius: 'inherit',
      }}
    />
  );

  return (
    <Grow in={showContent} timeout={600}>
      <Card
        elevation={isHovered ? 8 : 2}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        sx={{
          position: 'relative',
          overflow: 'visible',
          cursor: onClick && !isLoading ? 'pointer' : 'default',
          transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
          transform: isHovered ? 'translateY(-8px) scale(1.02)' : 'translateY(0) scale(1)',
          borderLeft: `4px solid ${statusConfig.borderColor}`,
          backgroundColor: statusConfig.bgColor,
          minHeight: 160,
          animation: statusConfig.shouldPulse && status === 'error' 
            ? `${pulseGlow} 3s ease-in-out infinite` 
            : 'none',
          '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '2px',
            background: `linear-gradient(90deg, ${statusConfig.color}, transparent)`,
            opacity: isHovered ? 1 : 0.6,
            transition: 'opacity 0.3s ease',
          },
          '&::after': {
            content: '""',
            position: 'absolute',
            top: -4,
            left: -4,
            right: -4,
            bottom: -4,
            background: `linear-gradient(45deg, ${alpha(statusConfig.color, 0.1)}, transparent)`,
            borderRadius: 'inherit',
            opacity: isHovered ? 1 : 0,
            transition: 'opacity 0.3s ease',
            zIndex: -1,
          },
        }}
      >
        {isLoading && <LoadingShimmer />}
        
        <CardActionArea
          onClick={handleCardClick}
          disabled={!onClick || isLoading}
          sx={{
            minHeight: 160,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'stretch',
            '&.Mui-disabled': {
              cursor: 'default',
            },
          }}
        >
          <CardContent sx={{ flexGrow: 1, position: 'relative', overflow: 'hidden' }}>
            {/* Header do Card */}
            <Fade in={showContent} timeout={800}>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                {/* Ícone do Sistema com animação */}
                <Zoom in={showContent} timeout={1000}>
                  <Avatar
                    sx={{
                      backgroundColor: statusConfig.color,
                      color: 'white',
                      mr: 2,
                      width: 52,
                      height: 52,
                      transition: 'all 0.3s ease',
                      animation: statusConfig.shouldPulse 
                        ? `${breathe} 3s ease-in-out infinite` 
                        : 'none',
                      transform: isHovered ? 'scale(1.1)' : 'scale(1)',
                      boxShadow: isHovered 
                        ? `0 8px 16px ${alpha(statusConfig.color, 0.3)}`
                        : `0 2px 8px ${alpha(statusConfig.color, 0.2)}`,
                    }}
                  >
                    <SystemIcon fontSize="large" />
                  </Avatar>
                </Zoom>

                {/* Nome e Status */}
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography
                    variant="h6"
                    component="h3"
                    fontWeight="bold"
                    color="text.primary"
                    noWrap
                    sx={{
                      transition: 'color 0.3s ease',
                      '&:hover': {
                        color: statusConfig.color,
                      },
                    }}
                  >
                    {systemName.toUpperCase()}
                  </Typography>
                  
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                    <StatusIcon
                      sx={{
                        fontSize: 16,
                        color: statusConfig.color,
                        animation: statusConfig.shouldPulse
                          ? `${breathe} 2.5s ease-in-out infinite`
                          : 'none',
                      }}
                    />
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      fontWeight={500}
                    >
                      {statusConfig.text}
                    </Typography>
                    
                    {/* Indicador de tendência */}
                    <TrendIcon
                      sx={{
                        fontSize: 14,
                        color: statusConfig.trendColor,
                        ml: 0.5,
                        opacity: 0.7,
                      }}
                    />
                  </Box>
                </Box>

                {/* Botão Expandir */}
                {showDetails && (
                  <Zoom in={showContent} timeout={1200}>
                    <IconButton
                      onClick={handleExpand}
                      size="small"
                      sx={{
                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                        transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                        backgroundColor: isHovered 
                          ? alpha(statusConfig.color, 0.1) 
                          : 'transparent',
                        '&:hover': {
                          backgroundColor: alpha(statusConfig.color, 0.15),
                          transform: isExpanded ? 'rotate(180deg) scale(1.1)' : 'rotate(0deg) scale(1.1)',
                        },
                      }}
                    >
                      <ExpandMore />
                    </IconButton>
                  </Zoom>
                )}
              </Box>
            </Fade>

            {/* Status Chips com animação */}
            <Slide in={showContent} direction="up" timeout={1000}>
              <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
                <Chip
                  label={statusConfig.text}
                  size="small"
                  variant="outlined"
                  sx={{
                    borderColor: statusConfig.color,
                    color: statusConfig.color,
                    fontWeight: 600,
                    transition: 'all 0.3s ease',
                    '&:hover': {
                      backgroundColor: alpha(statusConfig.color, 0.1),
                      transform: 'scale(1.05)',
                    },
                  }}
                />
                {details.nodeCount && (
                  <Chip
                    label={`${details.nodeCount} Node${details.nodeCount > 1 ? 's' : ''}`}
                    size="small"
                    variant="outlined"
                    color="primary"
                    sx={{
                      transition: 'all 0.3s ease',
                      '&:hover': {
                        backgroundColor: alpha(theme.palette.primary.main, 0.1),
                        transform: 'scale(1.05)',
                      },
                    }}
                  />
                )}
              </Stack>
            </Slide>

            {/* Indicadores de recursos com animação */}
            {(ramUsage > 0 || cpuUsage > 0) && (
              <Fade in={showContent} timeout={1400}>
                <Box sx={{ mt: 2 }}>
                  <Stack spacing={1.5}>
                    {ramUsage > 0 && (
                      <Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="caption" color="text.secondary" fontWeight="bold">
                            RAM
                          </Typography>
                          <Typography variant="caption" color="text.secondary" fontWeight="bold">
                            {Math.round(ramUsage)}%
                          </Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={ramUsage}
                          sx={{
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: alpha(theme.palette.grey[300], 0.3),
                            transition: 'all 0.3s ease',
                            '& .MuiLinearProgress-bar': {
                              backgroundColor: ramUsage > 80 
                                ? theme.palette.error.main
                                : ramUsage > 60
                                ? theme.palette.warning.main
                                : theme.palette.success.main,
                              borderRadius: 4,
                              transition: 'all 0.5s ease',
                            },
                          }}
                        />
                      </Box>
                    )}
                    
                    {cpuUsage > 0 && (
                      <Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="caption" color="text.secondary" fontWeight="bold">
                            CPU
                          </Typography>
                          <Typography variant="caption" color="text.secondary" fontWeight="bold">
                            {Math.round(cpuUsage)}%
                          </Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={cpuUsage}
                          sx={{
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: alpha(theme.palette.grey[300], 0.3),
                            transition: 'all 0.3s ease',
                            '& .MuiLinearProgress-bar': {
                              backgroundColor: cpuUsage > 80 
                                ? theme.palette.error.main
                                : cpuUsage > 60
                                ? theme.palette.warning.main
                                : theme.palette.info.main,
                              borderRadius: 4,
                              transition: 'all 0.5s ease',
                            },
                          }}
                        />
                      </Box>
                    )}
                  </Stack>
                </Box>
              </Fade>
            )}
          </CardContent>
        </CardActionArea>

        {/* Seção Expandível com Detalhes */}
        {showDetails && (
          <Collapse in={isExpanded} timeout="auto" unmountOnExit>
            <Divider sx={{ opacity: 0.6 }} />
            <CardContent sx={{ pt: 2, backgroundColor: alpha(statusConfig.color, 0.02) }}>
              <Fade in={isExpanded} timeout={500}>
                <Box>
                  <Typography variant="subtitle2" fontWeight="bold" gutterBottom color={statusConfig.color}>
                    Detalhes do Sistema
                  </Typography>
                  
                  <Stack spacing={2}>
                    {/* Sub-Nodes Detalhados (PGW: SNE/SPO) */}
                    {details.subNodes && details.hasSubNodes && (
                      <Box>
                        <Typography variant="caption" color="text.secondary" display="block" gutterBottom fontWeight="bold">
                          Nodes Individuais
                        </Typography>
                        <Stack spacing={1.5}>
                          {Object.entries(details.subNodes).map(([nodeName, nodeData], index) => {
                            const nodeStatusConfig = getStatusConfig(nodeData.status);
                            const NodeStatusIcon = nodeStatusConfig.icon;

                            return (
                              <Zoom in={isExpanded} timeout={600 + index * 100} key={nodeName}>
                                <Box
                                  sx={{
                                    p: 1.5,
                                    borderRadius: 1,
                                    backgroundColor: alpha(nodeStatusConfig.color, 0.05),
                                    border: `1px solid ${alpha(nodeStatusConfig.color, 0.2)}`,
                                    transition: 'all 0.3s ease',
                                    '&:hover': {
                                      backgroundColor: alpha(nodeStatusConfig.color, 0.1),
                                      transform: 'translateX(4px)',
                                      boxShadow: `0 2px 8px ${alpha(nodeStatusConfig.color, 0.2)}`,
                                    },
                                  }}
                                >
                                  <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                                    <NodeStatusIcon
                                      sx={{
                                        fontSize: 16,
                                        color: nodeStatusConfig.color,
                                        mr: 1,
                                      }}
                                    />
                                    <Typography variant="body2" fontWeight="bold" sx={{ flexGrow: 1 }}>
                                      {nodeName.toUpperCase()}
                                    </Typography>
                                    <Chip
                                      label={nodeStatusConfig.text}
                                      size="small"
                                      sx={{
                                        backgroundColor: nodeStatusConfig.color,
                                        color: 'white',
                                        fontSize: '0.7rem',
                                        height: 20,
                                      }}
                                    />
                                  </Box>
                                  <Stack direction="row" spacing={2}>
                                    <Box sx={{ flex: 1 }}>
                                      <Typography variant="caption" color="text.secondary" display="block">
                                        CPU
                                      </Typography>
                                      <Typography variant="body2" fontWeight="bold">
                                        {nodeData.cpu}%
                                      </Typography>
                                    </Box>
                                    <Box sx={{ flex: 1 }}>
                                      <Typography variant="caption" color="text.secondary" display="block">
                                        Memory
                                      </Typography>
                                      <Typography variant="body2" fontWeight="bold">
                                        {nodeData.memory}%
                                      </Typography>
                                    </Box>
                                  </Stack>
                                </Box>
                              </Zoom>
                            );
                          })}
                        </Stack>
                      </Box>
                    )}

                    {/* Informações de Node (Sistemas sem sub-nodes) */}
                    {details.nodes && details.nodes.length > 0 && !details.hasSubNodes && (
                      <Box>
                        <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
                          Configuração de Nodes
                        </Typography>
                        <Stack direction="row" spacing={1}>
                          {details.nodes.map((node, index) => (
                            <Zoom in={isExpanded} timeout={600 + index * 100} key={index}>
                              <Chip
                                label={node.toUpperCase()}
                                size="small"
                                color="primary"
                                variant="outlined"
                                sx={{
                                  transition: 'all 0.3s ease',
                                  '&:hover': {
                                    backgroundColor: alpha(theme.palette.primary.main, 0.1),
                                    transform: 'scale(1.05)',
                                  },
                                }}
                              />
                            </Zoom>
                          ))}
                        </Stack>
                      </Box>
                    )}

                    {/* Estatísticas Adicionais */}
                    {details.metrics && Object.keys(details.metrics).length > 0 && (
                      <Box>
                        <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
                          Métricas Recentes
                        </Typography>
                        <Stack spacing={1}>
                          {Object.entries(details.metrics).map(([key, value], index) => (
                            <Slide in={isExpanded} direction="up" timeout={400 + index * 100} key={key}>
                              <Box sx={{ 
                                display: 'flex', 
                                justifyContent: 'space-between',
                                p: 1,
                                borderRadius: 1,
                                backgroundColor: alpha(theme.palette.background.paper, 0.5),
                                transition: 'all 0.3s ease',
                                '&:hover': {
                                  backgroundColor: alpha(statusConfig.color, 0.05),
                                  transform: 'translateX(4px)',
                                },
                              }}>
                                <Typography variant="body2" color="text.secondary">
                                  {key}
                                </Typography>
                                <Typography variant="body2" fontWeight="bold" color={statusConfig.color}>
                                  {value}
                                </Typography>
                              </Box>
                            </Slide>
                          ))}
                        </Stack>
                      </Box>
                    )}

                    {/* Última Atualização */}
                    {details.lastUpdate && (
                      <Fade in={isExpanded} timeout={800}>
                        <Box sx={{ 
                          pt: 1, 
                          borderTop: `1px solid ${alpha(theme.palette.divider, 0.1)}` 
                        }}>
                          <Typography variant="caption" color="text.secondary">
                            Última atualização: {new Date(details.lastUpdate).toLocaleString('pt-BR')}
                          </Typography>
                        </Box>
                      </Fade>
                    )}
                  </Stack>
                </Box>
              </Fade>
            </CardContent>
          </Collapse>
        )}
      </Card>
    </Grow>
  );
};

export default AnimatedSystemCard;