/**
 * SURF TELECOM - LAYOUT COMPONENT (Material-UI)
 * 
 * Layout principal modernizado usando Material-UI.
 * Mantém toda a funcionalidade de navegação e sidebar com design system atualizado.
 * 
 * @author Engenheiro de Software Sênior  
 * @version 2.0
 */

import { useState, useEffect } from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Box,
  Drawer,
  AppBar,
  Toolbar,
  List,
  Typography,
  Divider,
  IconButton,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Avatar,
  Menu,
  MenuItem,
  Chip,
  Badge,
  Collapse,
  Paper,
  CircularProgress,
  Alert,
  Button,
  Tooltip,
  useMediaQuery,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Home,
  Dashboard,
  Analytics,
  Assessment,
  People,
  Settings,
  Help,
  Logout,
  ExpandLess,
  ExpandMore,
  ChevronLeft,
  Refresh,
  Storage,
  Memory,
  Router,
  CheckCircle,
  Warning,
  Cancel,
  Computer,
} from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';
import { usePermissions } from '../contexts/PermissionsContext';
import { apiGet } from '../utils/api.js';
import { getUserInitials, getDisplayName, getRoleDisplayName } from '../utils/userUtils';

const DRAWER_WIDTH = 280;
const SUBMENU_WIDTH = 320;

const LayoutMUI = ({ user, onLogout }) => {
  const theme = useTheme();
  const { hasPermission } = usePermissions();
  const location = useLocation();
  const navigate = useNavigate();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  
  // Sidebar states
  const [isSidebarOpen, setIsSidebarOpen] = useState(!isMobile);
  const [isDashboardSubmenuOpen, setIsDashboardSubmenuOpen] = useState(false);
  
  // User menu state
  const [userMenuAnchor, setUserMenuAnchor] = useState(null);
  
  // Systems data
  const [availableSystems, setAvailableSystems] = useState([]);
  const [systemsLoading, setSystemsLoading] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);
  
  // Permissions
  const canManageUsers = () => hasPermission('manage_users');
  
  // Current system detection
  const currentSystemMatch = location.pathname.match(/^\/dashboard\/(.+)$/);
  const currentSystem = currentSystemMatch ? String(currentSystemMatch[1]).toUpperCase() : null;

  // Close submenu when route changes (except within dashboard)
  useEffect(() => {
    if (!location.pathname.startsWith('/dashboard/')) {
      setIsDashboardSubmenuOpen(false);
    }
  }, [location.pathname]);

  // Handle mobile responsiveness
  useEffect(() => {
    if (isMobile) {
      setIsSidebarOpen(false);
    }
  }, [isMobile, location.pathname]);

  // Load available systems
  const loadAvailableSystems = async () => {
    setSystemsLoading(true);
    try {
      const response = await apiGet('/api/dashboard/systems');
      if (response?.systems) {
        setAvailableSystems(response.systems);
        setLastUpdate(new Date());
      }
    } catch (error) {
      console.error('Erro ao carregar sistemas:', error);
    } finally {
      setSystemsLoading(false);
    }
  };

  // Load systems when submenu opens
  useEffect(() => {
    if (isDashboardSubmenuOpen && availableSystems.length === 0) {
      loadAvailableSystems();
    }
  }, [isDashboardSubmenuOpen]);

  // Handle dashboard toggle
  const handleDashboardToggle = () => {
    setIsDashboardSubmenuOpen(!isDashboardSubmenuOpen);
  };

  // Handle system selection
  const handleSystemSelect = (systemName) => {
    navigate(`/dashboard/${systemName.toLowerCase()}`);
    setIsDashboardSubmenuOpen(false);
    if (isMobile) setIsSidebarOpen(false);
  };

  // Get system icon
  const getSystemIcon = (systemName) => {
    const icons = {
      jscp: Settings,
      ussd: Storage,
      mpu: Memory,
      jmg: Router,
    };
    return icons[systemName.toLowerCase()] || Computer;
  };

  // Get redundancy status
  const getRedundancyStatus = (status) => {
    switch (status) {
      case 'redundant':
        return { icon: CheckCircle, color: 'success', text: 'Redundante' };
      case 'single':
        return { icon: Warning, color: 'warning', text: 'Single Node' };
      case 'down':
        return { icon: Cancel, color: 'error', text: 'Inativo' };
      default:
        return { icon: Warning, color: 'default', text: 'Desconhecido' };
    }
  };

  // Navigation items
  const navigationItems = [
    { 
      label: 'Home', 
      path: '/', 
      icon: Home, 
      exact: true 
    },
    { 
      label: 'Análise', 
      path: '/elementos', 
      icon: Analytics 
    },
    { 
      label: 'Relatórios', 
      path: '/relatorios', 
      icon: Assessment 
    },
    ...(canManageUsers() ? [{ 
      label: 'Usuários', 
      path: '/usuarios', 
      icon: People 
    }] : []),
  ];

  // Sidebar content
  const sidebarContent = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box
          component="img"
          src="/logo_surf_colorido.png"
          alt="Surf Telecom"
          sx={{ width: 32, height: 32 }}
        />
        <Typography
          variant="h6"
          component="div"
          color="primary"
          fontWeight="bold"
          sx={{ flexGrow: 1 }}
        >
          SURF
        </Typography>
        {!isMobile && (
          <IconButton 
            onClick={() => setIsSidebarOpen(false)}
            size="small"
          >
            <ChevronLeft />
          </IconButton>
        )}
      </Box>

      <Divider />

      {/* Navigation Menu */}
      <Box sx={{ flexGrow: 1, py: 1 }}>
        <List>
          {/* Regular navigation items */}
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.exact 
              ? location.pathname === item.path
              : location.pathname.startsWith(item.path);

            return (
              <ListItem key={item.path} disablePadding sx={{ px: 1 }}>
                <ListItemButton
                  component={NavLink}
                  to={item.path}
                  selected={isActive}
                  sx={{
                    borderRadius: 2,
                    mx: 1,
                    '&.Mui-selected': {
                      backgroundColor: `${theme.palette.primary.main}15`,
                      '&:hover': {
                        backgroundColor: `${theme.palette.primary.main}25`,
                      },
                    },
                  }}
                  onClick={() => isMobile && setIsSidebarOpen(false)}
                >
                  <ListItemIcon>
                    <Icon color={isActive ? 'primary' : 'action'} />
                  </ListItemIcon>
                  <ListItemText 
                    primary={item.label}
                    primaryTypographyProps={{
                      fontWeight: isActive ? 600 : 400,
                      color: isActive ? 'primary.main' : 'text.primary',
                    }}
                  />
                </ListItemButton>
              </ListItem>
            );
          })}

          {/* Dashboard with submenu */}
          <ListItem disablePadding sx={{ px: 1 }}>
            <ListItemButton
              onClick={handleDashboardToggle}
              selected={location.pathname.startsWith('/dashboard')}
              sx={{
                borderRadius: 2,
                mx: 1,
                '&.Mui-selected': {
                  backgroundColor: `${theme.palette.primary.main}15`,
                },
              }}
            >
              <ListItemIcon>
                <Dashboard 
                  color={location.pathname.startsWith('/dashboard') ? 'primary' : 'action'} 
                />
              </ListItemIcon>
              <ListItemText 
                primary={currentSystem ? `Dashboard • ${currentSystem}` : 'Dashboard'}
                primaryTypographyProps={{
                  fontWeight: location.pathname.startsWith('/dashboard') ? 600 : 400,
                  color: location.pathname.startsWith('/dashboard') ? 'primary.main' : 'text.primary',
                }}
              />
              {currentSystem && (
                <Chip 
                  label={currentSystem} 
                  size="small" 
                  color="primary" 
                  variant="outlined"
                  sx={{ ml: 1 }}
                />
              )}
              {isDashboardSubmenuOpen ? <ExpandLess /> : <ExpandMore />}
            </ListItemButton>
          </ListItem>

          {/* Dashboard Submenu */}
          <Collapse in={isDashboardSubmenuOpen} timeout="auto" unmountOnExit>
            <Paper 
              elevation={2} 
              sx={{ 
                mx: 2, 
                mt: 1, 
                borderRadius: 2,
                backgroundColor: theme.palette.background.paper,
              }}
            >
              {/* Submenu Header */}
              <Box sx={{ p: 2, pb: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="subtitle2" fontWeight="bold">
                    Sistemas Disponíveis
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 0.5 }}>
                    <Tooltip title="Atualizar lista">
                      <IconButton 
                        size="small" 
                        onClick={loadAvailableSystems}
                        disabled={systemsLoading}
                      >
                        <Refresh sx={{ fontSize: 16 }} />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </Box>
                {lastUpdate && (
                  <Typography variant="caption" color="text.secondary">
                    Atualizado: {lastUpdate.toLocaleTimeString('pt-BR')}
                  </Typography>
                )}
              </Box>

              <Divider />

              {/* Systems List */}
              <Box sx={{ p: 2, pt: 1, maxHeight: 300, overflow: 'auto' }}>
                {systemsLoading ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 2 }}>
                    <CircularProgress size={20} />
                    <Typography variant="body2">Carregando sistemas...</Typography>
                  </Box>
                ) : availableSystems.length > 0 ? (
                  <List dense disablePadding>
                    {availableSystems.map((system) => {
                      const SystemIcon = getSystemIcon(system.name);
                      const isSelected = currentSystem?.toLowerCase() === system.name;
                      const status = getRedundancyStatus(system.redundancy_status);
                      const StatusIcon = status.icon;

                      return (
                        <ListItem key={system.name} disablePadding>
                          <ListItemButton
                            onClick={() => handleSystemSelect(system.name)}
                            selected={isSelected}
                            sx={{
                              borderRadius: 1,
                              mb: 0.5,
                              '&.Mui-selected': {
                                backgroundColor: `${theme.palette.primary.main}10`,
                              },
                            }}
                          >
                            <ListItemIcon sx={{ minWidth: 36 }}>
                              <SystemIcon fontSize="small" />
                            </ListItemIcon>
                            <ListItemText
                              primary={system.name?.toUpperCase()}
                              secondary={
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                                  <StatusIcon 
                                    sx={{ 
                                      fontSize: 12, 
                                      color: `${status.color}.main` 
                                    }} 
                                  />
                                  <Typography variant="caption">
                                    {status.text}
                                  </Typography>
                                </Box>
                              }
                              primaryTypographyProps={{
                                variant: 'body2',
                                fontWeight: isSelected ? 600 : 400,
                              }}
                            />
                            {/* Node indicators */}
                            {system.nodes && (
                              <Box sx={{ display: 'flex', gap: 0.5 }}>
                                {system.nodes.map((nodeInfo, index) => {
                                  const nodeId = nodeInfo.node || nodeInfo;
                                  return (
                                    <Chip
                                      key={`${system.name}-${nodeId}-${index}`}
                                      label={String(nodeId).replace('node-', '').toUpperCase()}
                                      size="small"
                                      variant="outlined"
                                      color="primary"
                                      sx={{ 
                                        height: 20, 
                                        fontSize: '0.6rem',
                                        '& .MuiChip-label': { px: 0.5 }
                                      }}
                                    />
                                  );
                                })}
                              </Box>
                            )}
                          </ListItemButton>
                        </ListItem>
                      );
                    })}
                  </List>
                ) : (
                  <Alert 
                    severity="info" 
                    sx={{ 
                      '& .MuiAlert-message': { fontSize: '0.875rem' }
                    }}
                    action={
                      <Button size="small" onClick={loadAvailableSystems}>
                        Tentar Novamente
                      </Button>
                    }
                  >
                    Nenhum sistema encontrado
                  </Alert>
                )}
              </Box>
            </Paper>
          </Collapse>
        </List>
      </Box>

      <Divider />

      {/* User section */}
      <Box sx={{ p: 2 }}>
        <ListItemButton
          onClick={(e) => setUserMenuAnchor(e.currentTarget)}
          sx={{ borderRadius: 2, p: 1 }}
        >
          <Avatar
            sx={{
              width: 32,
              height: 32,
              mr: 1.5,
              backgroundColor: theme.palette.primary.main
            }}
          >
            {getUserInitials(user?.full_name, user?.username)}
          </Avatar>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="body2" fontWeight="bold" noWrap>
              {getDisplayName(user?.full_name, user?.username)}
            </Typography>
          </Box>
        </ListItemButton>

        {/* User Menu */}
        <Menu
          anchorEl={userMenuAnchor}
          open={Boolean(userMenuAnchor)}
          onClose={() => setUserMenuAnchor(null)}
          anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
          transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        >
          <MenuItem 
            component={Link} 
            to="/perfil"
            onClick={() => setUserMenuAnchor(null)}
          >
            <ListItemIcon><Settings fontSize="small" /></ListItemIcon>
            Perfil
          </MenuItem>
          <MenuItem 
            component={Link} 
            to="/configuracoes"
            onClick={() => setUserMenuAnchor(null)}
          >
            <ListItemIcon><Settings fontSize="small" /></ListItemIcon>
            Configurações
          </MenuItem>
          <MenuItem 
            component={Link} 
            to="/ajuda"
            onClick={() => setUserMenuAnchor(null)}
          >
            <ListItemIcon><Help fontSize="small" /></ListItemIcon>
            Ajuda
          </MenuItem>
          <Divider />
          <MenuItem onClick={onLogout}>
            <ListItemIcon><Logout fontSize="small" /></ListItemIcon>
            Sair
          </MenuItem>
        </Menu>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', height: '100vh' }}>
      {/* AppBar for mobile */}
      {isMobile && (
        <AppBar 
          position="fixed" 
          sx={{ 
            zIndex: theme.zIndex.drawer + 1,
            backgroundColor: theme.palette.background.paper,
            color: theme.palette.text.primary,
            boxShadow: 1,
          }}
        >
          <Toolbar>
            <IconButton
              color="inherit"
              aria-label="open drawer"
              edge="start"
              onClick={() => setIsSidebarOpen(true)}
              sx={{ mr: 2 }}
            >
              <MenuIcon />
            </IconButton>
            <Box
              component="img"
              src="/logo_surf_colorido.png"
              alt="Surf Telecom"
              sx={{ width: 24, height: 24, mr: 1 }}
            />
            <Typography variant="h6" noWrap component="div" color="primary">
              Surf Telecom
            </Typography>
          </Toolbar>
        </AppBar>
      )}

      {/* Sidebar Drawer */}
      <Drawer
        variant={isMobile ? 'temporary' : 'persistent'}
        anchor="left"
        open={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        sx={{
          width: DRAWER_WIDTH,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: DRAWER_WIDTH,
            boxSizing: 'border-box',
            borderRight: `1px solid ${theme.palette.divider}`,
          },
        }}
        ModalProps={{
          keepMounted: true, // Better open performance on mobile
        }}
      >
        {sidebarContent}
      </Drawer>

      {/* Main content */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 0,
          mt: isMobile ? 8 : 0, // Account for AppBar height on mobile
          transition: theme.transitions.create(['margin'], {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.leavingScreen,
          }),
          marginLeft: !isMobile && isSidebarOpen ? 0 : `-${DRAWER_WIDTH}px`,
        }}
      >
        <Outlet />
      </Box>
    </Box>
  );
};

export default LayoutMUI;