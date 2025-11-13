/**
 * SURF TELECOM - SYSTEM STATUS CARD COMPONENT
 * 
 * Componente reutilizável para exibir status de sistemas com design Material-UI.
 * Inclui animações suaves, indicadores visuais e expandibilidade.
 * 
 * @author Engenheiro de Software Sênior
 * @version 1.0
 */

import { useState } from 'react';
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
} from '@mui/material';
import {
  Storage,
  Memory,
  Router,
  Settings,
  Computer,
  ExpandMore,
  ExpandLess,
  CheckCircle,
  Warning,
  Error,
  Circle as CircleIcon,
} from '@mui/icons-material';
import { keyframes } from '@mui/system';

// Animação de pisca-alerta suave
const pulseAnimation = keyframes`
  0% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.7; transform: scale(1.05); }
  100% { opacity: 1; transform: scale(1); }
`;

const SystemStatusCard = ({
  systemName = 'SISTEMA',
  status = 'healthy', // 'healthy', 'warning', 'error', 'offline'
  ramUsage = 0,
  cpuUsage = 0,
  details = {},
  onClick,
  showDetails = false,
  expanded = false,
  onExpandToggle,
}) => {
  const theme = useTheme();
  const [isExpanded, setIsExpanded] = useState(expanded);

  // Ícones por sistema
  const getSystemIcon = (name) => {
    const icons = {
      jscp: Settings,
      ussd: Storage,
      mpu: Memory,
      jmg: Router,
      pts: Computer,
    };
    return icons[name.toLowerCase()] || Computer;
  };

  // Configuração de status
  const getStatusConfig = (status) => {
    switch (status) {
      case 'healthy':
        return {
          color: theme.palette.success.main,
          bgColor: alpha(theme.palette.success.main, 0.1),
          icon: CheckCircle,
          text: 'Operacional',
          shouldPulse: false,
        };
      case 'warning':
        return {
          color: theme.palette.warning.main,
          bgColor: alpha(theme.palette.warning.main, 0.1),
          icon: Warning,
          text: 'Atenção',
          shouldPulse: true,
        };
      case 'error':
        return {
          color: theme.palette.error.main,
          bgColor: alpha(theme.palette.error.main, 0.1),
          icon: Error,
          text: 'Crítico',
          shouldPulse: true,
        };
      case 'offline':
        return {
          color: theme.palette.grey[500],
          bgColor: alpha(theme.palette.grey[500], 0.1),
          icon: CircleIcon,
          text: 'Offline',
          shouldPulse: false,
        };
      default:
        return {
          color: theme.palette.info.main,
          bgColor: alpha(theme.palette.info.main, 0.1),
          icon: CircleIcon,
          text: 'Desconhecido',
          shouldPulse: false,
        };
    }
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
    if (onClick) {
      onClick(systemName);
    }
  };

  const SystemIcon = getSystemIcon(systemName);
  const statusConfig = getStatusConfig(status);
  const StatusIcon = statusConfig.icon;

  // Formato de uso de recursos
  const formatUsage = (value) => `${Math.round(value)}%`;

  return (
    <Card
      elevation={2}
      sx={{
        position: 'relative',
        transition: 'all 0.3s ease-in-out',
        cursor: onClick ? 'pointer' : 'default',
        '&:hover': {
          elevation: 6,
          transform: 'translateY(-2px)',
          boxShadow: theme.shadows[8],
        },
        borderLeft: `4px solid ${statusConfig.color}`,
        backgroundColor: statusConfig.bgColor,
        minHeight: 140,
      }}
    >
      <CardActionArea
        onClick={handleCardClick}
        disabled={!onClick}
        sx={{
          minHeight: 140,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          '&.Mui-disabled': {
            cursor: 'default',
          },
        }}
      >
        <CardContent sx={{ flexGrow: 1, position: 'relative' }}>
          {/* Header do Card */}
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
            {/* Ícone do Sistema */}
            <Avatar
              sx={{
                backgroundColor: statusConfig.color,
                color: 'white',
                mr: 2,
                width: 48,
                height: 48,
              }}
            >
              <SystemIcon />
            </Avatar>

            {/* Nome e Status */}
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography
                variant="h6"
                component="h3"
                fontWeight="bold"
                color="text.primary"
                noWrap
              >
                {systemName.toUpperCase()}
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                <StatusIcon
                  sx={{
                    fontSize: 16,
                    color: statusConfig.color,
                    animation: statusConfig.shouldPulse
                      ? `${pulseAnimation} 2s ease-in-out infinite`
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
              </Box>
            </Box>

            {/* Botão Expandir (apenas se há detalhes) */}
            {showDetails && (
              <IconButton
                onClick={handleExpand}
                size="small"
                sx={{
                  transition: 'transform 0.3s ease',
                  transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                }}
              >
                <ExpandMore />
              </IconButton>
            )}
          </Box>

          {/* Status Chips */}
          <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
            <Chip
              label={statusConfig.text}
              size="small"
              variant="outlined"
              sx={{
                borderColor: statusConfig.color,
                color: statusConfig.color,
                fontWeight: 600,
              }}
            />
            {details.nodeCount && (
              <Chip
                label={`${details.nodeCount} Nodes`}
                size="small"
                variant="outlined"
                color="primary"
              />
            )}
          </Stack>

          {/* Indicadores rápidos de recursos */}
          {(ramUsage > 0 || cpuUsage > 0) && (
            <Box sx={{ mt: 2 }}>
              <Stack spacing={1}>
                {ramUsage > 0 && (
                  <Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                      <Typography variant="caption" color="text.secondary">
                        RAM
                      </Typography>
                      <Typography variant="caption" color="text.secondary" fontWeight="bold">
                        {formatUsage(ramUsage)}
                      </Typography>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={ramUsage}
                      sx={{
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: alpha(theme.palette.grey[300], 0.3),
                        '& .MuiLinearProgress-bar': {
                          backgroundColor: ramUsage > 80 
                            ? theme.palette.error.main
                            : ramUsage > 60
                            ? theme.palette.warning.main
                            : theme.palette.success.main,
                          borderRadius: 3,
                        },
                      }}
                    />
                  </Box>
                )}
                {cpuUsage > 0 && (
                  <Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                      <Typography variant="caption" color="text.secondary">
                        CPU
                      </Typography>
                      <Typography variant="caption" color="text.secondary" fontWeight="bold">
                        {formatUsage(cpuUsage)}
                      </Typography>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={cpuUsage}
                      sx={{
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: alpha(theme.palette.grey[300], 0.3),
                        '& .MuiLinearProgress-bar': {
                          backgroundColor: cpuUsage > 80 
                            ? theme.palette.error.main
                            : cpuUsage > 60
                            ? theme.palette.warning.main
                            : theme.palette.info.main,
                          borderRadius: 3,
                        },
                      }}
                    />
                  </Box>
                )}
              </Stack>
            </Box>
          )}
        </CardContent>
      </CardActionArea>

      {/* Seção Expandível com Detalhes */}
      {showDetails && (
        <Collapse in={isExpanded} timeout="auto" unmountOnExit>
          <Divider />
          <CardContent sx={{ pt: 2 }}>
            <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
              Detalhes do Sistema
            </Typography>
            
            <Stack spacing={2}>
              {/* Informações de Node */}
              {details.nodes && (
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
                    Configuração de Nodes
                  </Typography>
                  <Stack direction="row" spacing={1}>
                    {details.nodes.map((node, index) => (
                      <Chip
                        key={index}
                        label={node.toUpperCase()}
                        size="small"
                        color="primary"
                        variant="outlined"
                      />
                    ))}
                  </Stack>
                </Box>
              )}

              {/* Estatísticas Adicionais */}
              {details.metrics && (
                <Box>
                  <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
                    Métricas Recentes
                  </Typography>
                  <Stack spacing={1}>
                    {Object.entries(details.metrics).map(([key, value]) => (
                      <Box key={key} sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography variant="body2" color="text.secondary">
                          {key}
                        </Typography>
                        <Typography variant="body2" fontWeight="bold">
                          {value}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                </Box>
              )}

              {/* Última Atualização */}
              {details.lastUpdate && (
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Última atualização: {new Date(details.lastUpdate).toLocaleString('pt-BR')}
                  </Typography>
                </Box>
              )}
            </Stack>
          </CardContent>
        </Collapse>
      )}
    </Card>
  );
};

export default SystemStatusCard;