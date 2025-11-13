# 📊 Network KPI Dashboard

<div align="center">

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)
![React](https://img.shields.io/badge/react-19.1.0-61dafb.svg)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)

**Sistema de monitoramento em tempo real de KPIs para redes de telecomunicações**

[Características](#-características) •
[Instalação](#-instalação) •
[Uso](#-uso) •
[Arquitetura](#-arquitetura) •
[Contribuindo](#-contribuindo)

</div>

---

## 📖 Sobre o Projeto

Network KPI Dashboard é um sistema completo de monitoramento de indicadores-chave de desempenho (KPIs) para redes de telecomunicações. Desenvolvido com foco em performance e escalabilidade, oferece visualizações em tempo real estilo Grafana para múltiplos sistemas e nós de rede.

### 🎯 Principais Funcionalidades

- ⚡ **Monitoramento em Tempo Real**: Atualização automática de métricas a cada 5 minutos
- 📈 **Visualizações Avançadas**: Gráficos interativos com Chart.js
- 🔄 **Multi-Sistema**: Suporte para JSCP, USSD, MPU, JMG e PGW/SAEGW
- 🌐 **Redundância de Nós**: Monitoramento de Node-A, Node-C, SNE e SPO
- 🔐 **RBAC Completo**: Sistema de controle de acesso baseado em funções (4 níveis)
- 📊 **Comparação de Nós**: Análise lado a lado de performance
- 💾 **Histórico de Dados**: Armazenamento e consulta de dados históricos
- 🎨 **Interface Moderna**: UI responsiva com Material-UI

## 🚀 Características

### Backend
- **Node.js + Express**: API RESTful otimizada
- **SQLite**: Banco de dados leve e portátil
- **JWT Authentication**: Autenticação segura com tokens
- **Rate Limiting**: Proteção contra abuso de API
- **Winston Logging**: Sistema robusto de logs
- **Cache Opcional**: Suporte a Redis para alta performance

### Frontend
- **React 19**: Framework moderno com hooks
- **Vite**: Build tool ultra-rápido
- **Chart.js**: Visualizações interativas de dados
- **Material-UI**: Componentes de UI profissionais
- **React Router**: Navegação SPA fluida
- **Axios**: Cliente HTTP otimizado

### Segurança
- ✅ Helmet.js para headers HTTP seguros
- ✅ CORS configurável
- ✅ Rate limiting por endpoint
- ✅ Validação de inputs com express-validator
- ✅ Passwords hasheados com bcrypt
- ✅ JWT com expiração configurável

## 📋 Pré-requisitos

- Node.js 18.0.0 ou superior
- npm 8.0.0 ou superior
- (Opcional) Redis para cache de alta performance

## 🔧 Instalação

### 1. Clone o repositório

```bash
git clone git@github.com:Ghabryel7/network-kpi-dashboard.git
cd network-kpi-dashboard
```

### 2. Instale as dependências

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 3. Configure as variáveis de ambiente

```bash
# Backend
cd backend
cp .env.example .env

# Edite o arquivo .env com suas configurações
nano .env
```

**Variáveis principais:**
```env
PORT=3001
JWT_SECRET=seu_secret_super_seguro
FRONTEND_URL=http://localhost:5173
DATABASE_PATH=./data/database.sqlite
```

### 4. Inicialize o banco de dados

```bash
cd backend
npm run seed
```

Este comando irá:
- Criar as tabelas do banco de dados
- Popular com dados de exemplo
- Criar usuários de teste com diferentes níveis de acesso

### 5. Inicie a aplicação

**Modo Desenvolvimento:**

```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm run dev
```

**Acesse:** `http://localhost:5173`

## 👥 Usuários de Teste

Após executar o seed, você terá acesso aos seguintes usuários:

| Usuário | Email | Senha | Nível de Acesso |
|---------|-------|-------|-----------------|
| admin | admin@example.com | admin123 | Administrador (acesso total) |
| manager | manager@example.com | manager123 | Gerente (gestão e visualização) |
| analyst | analyst@example.com | analyst123 | Analista (visualização e exportação) |
| viewer | viewer@example.com | viewer123 | Visualizador (somente leitura) |

## 🏗️ Arquitetura

### Stack Tecnológico

```
Frontend (React 19 + Vite)
         ↓
    API REST (Express)
         ↓
   SQLite Database
         ↓
  (Opcional) Redis Cache
```

### Estrutura de Diretórios

```
network-kpi-dashboard/
├── backend/
│   ├── config/           # Configurações (DB, Redis)
│   ├── middleware/       # Middlewares (auth, cache)
│   ├── routes/           # Endpoints da API
│   ├── services/         # Lógica de negócio
│   ├── scripts/          # Scripts de manutenção
│   └── server.js         # Entry point
│
├── frontend/
│   ├── src/
│   │   ├── components/   # Componentes React
│   │   ├── pages/        # Páginas da aplicação
│   │   ├── contexts/     # Context API (Auth)
│   │   └── services/     # API clients
│   └── public/           # Assets estáticos
│
└── docs/                 # Documentação adicional
```

## 📡 API Endpoints

### Autenticação
```
POST /api/auth/login              # Login de usuário
POST /api/auth/request-access     # Solicitar acesso
```

### Dashboard v3
```
GET /api/v3/dashboard/:system     # Dados do dashboard por sistema
GET /api/v3/health                # Status da API
```

### KPI Metrics
```
GET /api/metrics/kpi/realtime     # Métricas em tempo real
GET /api/metrics/kpi/comparison   # Comparação entre nós
```

### Usuários (Admin)
```
GET    /api/v3/users              # Listar usuários
POST   /api/v3/users              # Criar usuário
PUT    /api/v3/users/:id          # Atualizar usuário
DELETE /api/v3/users/:id          # Deletar usuário
```

## 🎨 Sistemas Monitorados

| Sistema | Descrição | Nós | Métricas Principais |
|---------|-----------|-----|---------------------|
| **JSCP** | Java Service Control Point | Node-A, Node-C | Performance, IDP, CCR/CCA, REU |
| **USSD** | Unstructured Supplementary Service Data | Node-A | Performance, Sessões, Timeouts |
| **MPU** | Message Processing Unit | Node-C | Performance, Transações, Erros |
| **JMG** | Java Message Gateway | Node-A, Node-C | Performance, Mensagens, Fila |
| **PGW** | Packet Gateway / SAEGW | SNE, SPO | Performance, Throughput, Sessões |

## 🔍 Métricas Coletadas

- **Performance**: Percentual de sucesso das operações
- **CPU Usage**: Utilização de processador (%)
- **Memory Usage**: Utilização de memória (%)
- **IDP Call**: Chamadas de Identity Provider
- **CCR/CCA**: Credit Control Request/Answer
- **REU Connect**: Conexões REU estabelecidas
- **Data Throughput**: Taxa de transferência (Mbps)
- **Active Sessions**: Sessões ativas simultâneas

## 🛠️ Desenvolvimento

### Scripts Disponíveis

**Backend:**
```bash
npm start           # Inicia o servidor em produção
npm run dev         # Inicia com nodemon (hot reload)
npm test            # Executa testes
npm run seed        # Popula banco com dados de exemplo
npm run mock-data   # Gera dados mock adicionais
```

**Frontend:**
```bash
npm run dev         # Inicia servidor de desenvolvimento
npm run build       # Build para produção
npm run preview     # Preview do build de produção
npm run lint        # Executa ESLint
npm test            # Executa testes
```

### Adicionando Novos Sistemas

1. Adicione o sistema em `backend/config/systems.js`
2. Defina as métricas em `backend/config/metrics.js`
3. Crie a rota correspondente em `backend/routes/`
4. Adicione o componente no frontend em `frontend/src/pages/`

## 🚢 Deploy em Produção

### Build do Frontend

```bash
cd frontend
npm run build
```

Os arquivos otimizados estarão em `frontend/dist/`

### Variáveis de Ambiente - Produção

```env
NODE_ENV=production
PORT=3001
JWT_SECRET=seu_secret_production_super_seguro_aqui
FRONTEND_URL=https://seu-dominio.com
DATABASE_PATH=/var/lib/dashboard/database.sqlite
REDIS_CACHE_ENABLED=true
REDIS_HOST=seu-redis-host
```

### Usando PM2 (Recomendado)

```bash
# Instalar PM2
npm install -g pm2

# Iniciar aplicação
cd backend
pm2 start server.js --name "kpi-dashboard-api"

# Salvar configuração
pm2 save

# Auto-start no boot
pm2 startup
```

## 🧪 Testes

```bash
# Backend
cd backend
npm test

# Frontend
cd frontend
npm test

# Coverage
npm run test:coverage
```

## 📊 Performance

- **Tempo de resposta API**: < 100ms (médio)
- **Queries no banco**: Otimizadas com índices
- **Cache Redis**: TTL inteligente por tipo de dado
- **Compressão**: Gzip automático para responses > 1KB
- **Rate Limiting**: Proteção contra sobrecarga

## 🐛 Troubleshooting

### Banco de dados corrompido
```bash
cd backend
rm data/database.sqlite
npm run seed
```

### Porta em uso
```bash
# Verificar processo na porta 3001
lsof -i :3001

# Matar processo
kill -9 <PID>
```

### Cache desatualizado (se usar Redis)
```bash
redis-cli FLUSHALL
pm2 restart kpi-dashboard-api
```

## 📝 Licença

Este projeto está licenciado sob a licença MIT - veja o arquivo [LICENSE](LICENSE) para detalhes.

## 🤝 Contribuindo

Contribuições são bem-vindas! Veja o arquivo [CONTRIBUTING.md](CONTRIBUTING.md) para detalhes sobre como contribuir.

## 👤 Autor

**Ghabryel Carvalho**

- GitHub: [@seu-usuario](https://github.com/seu-usuario)
- LinkedIn: [Ghabryel Lucas Soares Carvalho](https://www.linkedin.com/in/ghabryel-lucas-4a462a171)
- Email: ghabryellucas@hotmail.com

---

<div align="center">

**⭐ Se este projeto foi útil, considere dar uma estrela! ⭐**

</div>
