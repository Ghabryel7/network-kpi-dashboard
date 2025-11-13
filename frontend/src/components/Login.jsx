import { useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { 
  Box,
  Card,
  CardContent,
  TextField,
  Button,
  Typography,
  InputAdornment,
  IconButton,
  Paper,
  Container,
  Avatar,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  Divider
} from '@mui/material';
import { 
  Visibility, 
  VisibilityOff, 
  Person, 
  Lock,
  Email,
  PersonAdd 
} from '@mui/icons-material';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import theme from '../theme/theme.js';
import { API_ENDPOINTS } from '../config/api.js';

function Login({ onLoginSuccess }) {
  const [isRegisterMode, setIsRegisterMode] = useState(false);
  const [usernameError, setUsernameError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [credentials, setCredentials] = useState({
    username: '',
    password: '',
    email: '',
    fullName: '',
    confirmPassword: ''
  });
  const [isLoading, setIsLoading] = useState(false);

  const validateUsername = (username) => {
    const invalidChars = /[@#\$%&\*\+\-=\[\]{}|\\:";'<>\?,\/_]/;
    if (invalidChars.test(username)) {
      return 'Use apenas letras, números e pontos (.). Sem @ ou outros símbolos.';
    }
    if (username.length > 0 && username.length < 3) {
      return 'Usuário deve ter pelo menos 3 caracteres.';
    }
    return '';
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    
    setCredentials({
      ...credentials,
      [name]: value
    });

    // Validação em tempo real para username
    if (name === 'username') {
      const error = validateUsername(value);
      setUsernameError(error);
    }
  };

  const validateEmail = (email) => {
    return email.endsWith('@surf.com.br');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (isRegisterMode) {
      // Validação para solicitação de acesso
      if (!credentials.username || !credentials.password || !credentials.email || !credentials.fullName || !credentials.confirmPassword) {
        toast.error('Por favor, preencha todos os campos');
        return;
      }

      if (usernameError) {
        toast.error('Corrija o formato do usuário antes de continuar');
        return;
      }

      if (!validateEmail(credentials.email)) {
        toast.error('O email deve ser do domínio @surf.com.br');
        return;
      }

      if (credentials.password !== credentials.confirmPassword) {
        toast.error('As senhas não coincidem');
        return;
      }

      if (credentials.password.length < 6) {
        toast.error('A senha deve ter pelo menos 6 caracteres');
        return;
      }

      // Enviar solicitação de acesso para o backend
      setIsLoading(true);
      try {
        const requestData = {
          username: credentials.username,
          password: credentials.password,
          email: credentials.email,
          fullName: credentials.fullName
        };

        const response = await axios.post(`${API_ENDPOINTS.AUTH}/request-access`, requestData, {
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (response.data.success) {
          toast.success(response.data.message, {
            duration: 6000
          });
          
          setIsRegisterMode(false);
          setCredentials({
            username: '',
            password: '',
            email: '',
            fullName: '',
            confirmPassword: ''
          });
          setUsernameError('');
        }
      } catch (error) {
        let errorMessage = 'Erro ao enviar solicitação. Tente novamente.';
        
        if (error.response?.data?.error) {
          errorMessage = error.response.data.error;
        }
        
        toast.error(errorMessage);
        console.error('Erro na solicitação:', error);
      } finally {
        setIsLoading(false);
      }
    } else {
      // Login existente
      if (!credentials.username || !credentials.password) {
        toast.error('Por favor, preencha todos os campos');
        return;
      }

      setIsLoading(true);

      try {
        // Login via JSON API (não FormData)
        const loginData = {
          username: credentials.username,
          password: credentials.password
        };

        const response = await axios.post(API_ENDPOINTS.LOGIN, loginData, {
          headers: {
            'Content-Type': 'application/json',
          },
          timeout: 15000, // 15 segundos timeout
        });

        if (response.data.success && response.data.token) {
          toast.success('Login realizado com sucesso!');
          onLoginSuccess(response.data.token, response.data.user);
        }
      } catch (error) {
        let errorMessage = 'Erro ao fazer login';
        
        if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
          errorMessage = 'Login demorou muito para responder. Tente novamente.';
        } else if (error.response?.data?.error) {
          errorMessage = error.response.data.error;
        } else if (error.response?.status === 401) {
          errorMessage = 'Credenciais inválidas';
        } else if (error.response?.status === 500) {
          errorMessage = 'Erro interno do servidor. Tente novamente.';
        } else if (!error.response) {
          errorMessage = 'Erro de conectividade. Verifique sua conexão.';
        }
        
        toast.error(errorMessage, {
          duration: 5000,
          position: 'top-center'
        });
        console.error('Erro de login:', error);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const toggleMode = () => {
    setIsRegisterMode(!isRegisterMode);
    setCredentials({
      username: '',
      password: '',
      email: '',
      fullName: '',
      confirmPassword: ''
    });
    setShowPassword(false);
    setUsernameError('');
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        sx={{
          minHeight: '100vh',
          width: '100vw',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 50%, #60a5fa 100%)',
          padding: 3,
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0
        }}
      >
        <Card 
          elevation={8}
          sx={{
            padding: 4,
            borderRadius: 3,
            maxWidth: 480,
            width: '100%',
            background: 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(10px)'
          }}
        >
          <CardContent>
            <Box display="flex" flexDirection="column" alignItems="center" mb={3}>
              <Avatar
                sx={{
                  width: 80,
                  height: 80,
                  mb: 2,
                  bgcolor: 'transparent'
                }}
              >
                <img 
                  src="/logo_surf_colorido.png" 
                  alt="Surf Telecom" 
                  width="80" 
                  height="80"
                  style={{ objectFit: 'contain' }}
                />
              </Avatar>
              <Typography variant="h4" component="h1" gutterBottom fontWeight="bold" color="primary">
                Surf Telecom
              </Typography>
              <Typography variant="body1" color="text.secondary" textAlign="center">
                {isRegisterMode ? 'Solicitação de Acesso ao Sistema' : 'Acesso ao sistema de monitoramento'}
              </Typography>
            </Box>

            <Box mb={3}>
              <Tabs 
                value={isRegisterMode ? 1 : 0} 
                onChange={(e, newValue) => {
                  setIsRegisterMode(newValue === 1);
                  setCredentials({
                    username: '',
                    password: '',
                    email: '',
                    fullName: '',
                    confirmPassword: ''
                  });
                  setShowPassword(false);
                  setUsernameError('');
                }}
                variant="fullWidth"
                sx={{ borderBottom: 1, borderColor: 'divider' }}
              >
                <Tab label="Login" />
                <Tab label="Solicitar Acesso" />
              </Tabs>
            </Box>

            <Box component="form" onSubmit={handleSubmit} noValidate>
              {isRegisterMode && (
                <>
                  <TextField
                    fullWidth
                    margin="normal"
                    label="Nome Completo"
                    name="fullName"
                    value={credentials.fullName}
                    onChange={handleChange}
                    disabled={isLoading}
                    autoComplete="name"
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <PersonAdd />
                        </InputAdornment>
                      ),
                    }}
                    sx={{ mb: 2 }}
                  />

                  <TextField
                    fullWidth
                    margin="normal"
                    label="Email Corporativo"
                    name="email"
                    type="email"
                    value={credentials.email}
                    onChange={handleChange}
                    disabled={isLoading}
                    autoComplete="email"
                    placeholder="usuario@surf.com.br"
                    helperText="Use seu email corporativo @surf.com.br"
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <Email />
                        </InputAdornment>
                      ),
                    }}
                    sx={{ mb: 2 }}
                  />
                </>
              )}

              <TextField
                fullWidth
                margin="normal"
                label={isRegisterMode ? 'Usuário (nome de login)' : 'Usuário'}
                name="username"
                value={credentials.username}
                onChange={handleChange}
                disabled={isLoading}
                autoComplete="username"
                placeholder={isRegisterMode ? "Ex: surf.surf" : "Usuário (sem @surf.com.br)"}
                error={!!usernameError}
                helperText={
                  usernameError || 
                  (isRegisterMode && !usernameError && credentials.username ? `✓ Formato válido: ${credentials.username}` : '')
                }
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Person />
                    </InputAdornment>
                  ),
                }}
                sx={{ mb: 2 }}
              />

              <TextField
                fullWidth
                margin="normal"
                label="Senha"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={credentials.password}
                onChange={handleChange}
                disabled={isLoading}
                autoComplete={isRegisterMode ? "new-password" : "current-password"}
                helperText={isRegisterMode ? 'Mínimo de 6 caracteres' : ''}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Lock />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        onClick={() => setShowPassword(!showPassword)}
                        disabled={isLoading}
                        edge="end"
                      >
                        {showPassword ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={{ mb: 2 }}
              />

              {isRegisterMode && (
                <TextField
                  fullWidth
                  margin="normal"
                  label="Confirmar Senha"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  value={credentials.confirmPassword}
                  onChange={handleChange}
                  disabled={isLoading}
                  autoComplete="new-password"
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Lock />
                      </InputAdornment>
                    ),
                  }}
                  sx={{ mb: 3 }}
                />
              )}

              <Button
                type="submit"
                fullWidth
                variant="contained"
                size="large"
                disabled={isLoading}
                sx={{ 
                  mt: 3, 
                  mb: 2,
                  py: 1.5,
                  position: 'relative'
                }}
              >
                {isLoading ? (
                  <>
                    <CircularProgress 
                      size={20} 
                      sx={{ 
                        position: 'absolute',
                        left: '50%',
                        marginLeft: '-10px'
                      }} 
                    />
                    <Box ml={4}>
                      {isRegisterMode ? 'Criando conta...' : 'Entrando...'}
                    </Box>
                  </>
                ) : (
                  isRegisterMode ? 'Solicitar Acesso' : 'Entrar'
                )}
              </Button>
            </Box>

            <Divider sx={{ my: 2 }} />
            
            <Box textAlign="center">
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Problemas com o acesso? Entre em contato com o suporte.
              </Typography>
            </Box>
          </CardContent>
        </Card>
      </Box>
    </ThemeProvider>
  );
}

export default Login;
