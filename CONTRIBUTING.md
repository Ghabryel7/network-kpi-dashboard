# 🤝 Contribuindo para o Network KPI Dashboard

Obrigado por considerar contribuir para o Network KPI Dashboard! Este documento fornece diretrizes para contribuições.

## 📋 Índice

- [Código de Conduta](#código-de-conduta)
- [Como Posso Contribuir?](#como-posso-contribuir)
- [Processo de Desenvolvimento](#processo-de-desenvolvimento)
- [Guias de Estilo](#guias-de-estilo)
- [Reportando Bugs](#reportando-bugs)
- [Sugerindo Melhorias](#sugerindo-melhorias)
- [Pull Requests](#pull-requests)

## 📜 Código de Conduta

Este projeto adere a um Código de Conduta. Ao participar, espera-se que você mantenha esse código. Por favor, reporte comportamentos inaceitáveis.

Princípios:
- Seja respeitoso e inclusivo
- Aceite críticas construtivas
- Foque no que é melhor para a comunidade
- Mostre empatia com outros membros

## 🚀 Como Posso Contribuir?

### Reportando Bugs

Bugs são rastreados como issues no GitHub. Ao criar um bug report, inclua:

- **Título claro e descritivo**
- **Passos para reproduzir** o problema
- **Comportamento esperado** vs **comportamento atual**
- **Screenshots** (se aplicável)
- **Informações do ambiente**:
  - OS: [ex: Ubuntu 22.04]
  - Node version: [ex: 18.17.0]
  - Browser: [ex: Chrome 120]

**Exemplo de Bug Report:**

```markdown
## Descrição
Dashboard não carrega métricas do sistema JSCP

## Passos para Reproduzir
1. Fazer login como usuário 'analyst'
2. Navegar para 'Dashboard > JSCP'
3. Aguardar carregamento

## Comportamento Esperado
Métricas devem aparecer em gráficos

## Comportamento Atual
Loading infinito, console mostra erro 500

## Ambiente
- OS: Windows 11
- Node: 18.17.0
- Browser: Firefox 121
```

### Sugerindo Melhorias

Melhorias também são rastreadas como issues. Ao sugerir uma melhoria:

- **Use título claro** que descreva a sugestão
- **Forneça descrição detalhada** do comportamento atual e proposto
- **Explique por que** essa melhoria seria útil
- **Liste exemplos** de como a melhoria funcionaria

**Exemplo de Feature Request:**

```markdown
## Feature Request: Exportação de Dados em Excel

### Problema Atual
Usuários só podem visualizar dados no dashboard, não podem exportar para análise offline.

### Solução Proposta
Adicionar botão "Exportar para Excel" em cada dashboard que gera um arquivo .xlsx com os dados exibidos.

### Benefícios
- Facilita análise offline
- Permite compartilhamento de dados
- Integração com outras ferramentas

### Alternativas Consideradas
- Export em CSV (mais simples mas menos rico)
- Export em PDF (visual mas não editável)
```

## 🔧 Processo de Desenvolvimento

### 1. Fork e Clone

```bash
# Fork no GitHub
# Depois clone seu fork via SSH
git clone git@github.com:Ghabryel7/network-kpi-dashboard.git
cd network-kpi-dashboard
```

### 2. Crie um Branch

```bash
# Para features
git checkout -b feature/nome-da-feature

# Para bugs
git checkout -b fix/nome-do-bug

# Para documentação
git checkout -b docs/descricao
```

### 3. Desenvolva e Teste

```bash
# Instale dependências
cd backend && npm install
cd ../frontend && npm install

# Execute testes
npm test

# Inicie em dev mode
npm run dev
```

### 4. Commit Suas Mudanças

Seguimos [Conventional Commits](https://www.conventionalcommits.org/):

```bash
# Features
git commit -m "feat: adiciona exportação de dados em Excel"

# Bug fixes
git commit -m "fix: corrige loading infinito no dashboard JSCP"

# Documentation
git commit -m "docs: atualiza guia de instalação"

# Refactoring
git commit -m "refactor: reorganiza estrutura de componentes"

# Tests
git commit -m "test: adiciona testes para autenticação JWT"
```

**Tipos de commit:**
- `feat`: Nova funcionalidade
- `fix`: Correção de bug
- `docs`: Documentação
- `style`: Formatação (não afeta código)
- `refactor`: Refatoração
- `test`: Testes
- `chore`: Tarefas de manutenção

### 5. Push e Pull Request

```bash
git push origin feature/nome-da-feature
```

Depois crie um Pull Request no GitHub.

## 📝 Guias de Estilo

### JavaScript/Node.js

- Use **ES6+ syntax** quando possível
- **2 espaços** para indentação
- **Semicolons** são obrigatórios
- Use **async/await** ao invés de callbacks
- Prefira **const** sobre let, nunca use var

**Bom:**
```javascript
const fetchData = async () => {
  try {
    const response = await axios.get('/api/data');
    return response.data;
  } catch (error) {
    console.error('Fetch failed:', error);
    throw error;
  }
};
```

**Evite:**
```javascript
var fetchData = function() {
  axios.get('/api/data').then(function(response) {
    return response.data
  }).catch(function(error) {
    console.log(error)
  })
}
```

### React/JSX

- Use **functional components** com hooks
- **Props destructuring** no parâmetro
- Componentes em **PascalCase**
- Arquivos de componentes: `ComponentName.jsx`

**Bom:**
```jsx
const DashboardCard = ({ title, value, unit }) => {
  const [loading, setLoading] = useState(false);

  return (
    <div className="dashboard-card">
      <h3>{title}</h3>
      <p>{value} {unit}</p>
    </div>
  );
};
```

### Git Commit Messages

- Use presente do indicativo ("adiciona" não "adicionado")
- Primeira linha com no máximo 72 caracteres
- Linha em branco antes da descrição detalhada
- Referência issues quando aplicável

```
feat: adiciona dashboard para sistema PGW

Implementa visualização completa de métricas para PGW/SAEGW
incluindo nós SNE e SPO. Adiciona gráficos de throughput e
sessões ativas.

Closes #123
```

### Documentação

- Documente **todas as funções públicas**
- Use **JSDoc** para documentação inline
- Mantenha **README.md** atualizado
- Adicione **exemplos de uso**

```javascript
/**
 * Fetches KPI metrics from the database
 *
 * @param {string} system - System name (jscp, ussd, etc.)
 * @param {string} node - Node identifier (node-a, node-c)
 * @param {number} hours - Hours of historical data
 * @returns {Promise<Array>} Array of metric objects
 * @throws {Error} If database query fails
 */
async function fetchKPIMetrics(system, node, hours) {
  // Implementation
}
```

## 🐛 Reportando Bugs

Antes de criar um bug report:

1. **Verifique issues existentes** - o bug pode já ter sido reportado
2. **Teste na última versão** - pode já estar corrigido
3. **Colete informações** - logs, screenshots, ambiente

### Template de Bug Report

```markdown
**Descrição do Bug**
Descrição clara e concisa do bug.

**Passos para Reproduzir**
1. Vá para '...'
2. Clique em '....'
3. Role até '....'
4. Veja o erro

**Comportamento Esperado**
O que deveria acontecer.

**Screenshots**
Se aplicável, adicione screenshots.

**Ambiente:**
 - OS: [ex: Ubuntu 22.04]
 - Browser [ex: chrome, safari]
 - Versão [ex: 22]

**Contexto Adicional**
Qualquer outra informação relevante.
```

## 💡 Sugerindo Melhorias

### Template de Feature Request

```markdown
**A feature está relacionada a um problema?**
Descrição clara do problema. Ex: "Estou sempre frustrado quando [...]"

**Descreva a solução que você gostaria**
Descrição clara e concisa do que você quer que aconteça.

**Descreva alternativas que você considerou**
Descrição de soluções ou features alternativas que você considerou.

**Contexto Adicional**
Adicione qualquer outro contexto ou screenshots sobre a feature request.
```

## 🔀 Pull Requests

### Checklist antes de submeter PR

- [ ] Código segue os guias de estilo do projeto
- [ ] Comentei código em áreas difíceis de entender
- [ ] Atualizei a documentação correspondente
- [ ] Minhas mudanças não geram novos warnings
- [ ] Adicionei testes que provam que minha correção funciona
- [ ] Testes unitários passam localmente
- [ ] Mudanças dependentes foram merged

### Template de Pull Request

```markdown
## Descrição
Descrição clara das mudanças realizadas.

## Tipo de mudança
- [ ] Bug fix (non-breaking change que corrige um issue)
- [ ] Nova feature (non-breaking change que adiciona funcionalidade)
- [ ] Breaking change (fix ou feature que causa mudança em funcionalidade existente)
- [ ] Documentação

## Como foi testado?
Descreva os testes que você executou.

## Checklist:
- [ ] Código segue guias de estilo
- [ ] Self-review realizado
- [ ] Comentários em código complexo
- [ ] Documentação atualizada
- [ ] Sem novos warnings
- [ ] Testes adicionados
- [ ] Testes passando

## Screenshots (se aplicável)
Adicione screenshots para demonstrar as mudanças.
```

### Processo de Review

1. **Automated checks** devem passar (linting, testes)
2. **Code review** por pelo menos um mantenedor
3. **Aprovação** necessária antes de merge
4. **Squash and merge** é preferido para manter histórico limpo

## 🏷️ Labels de Issues

- `bug`: Algo não está funcionando
- `enhancement`: Nova feature ou request
- `documentation`: Melhorias na documentação
- `good first issue`: Bom para iniciantes
- `help wanted`: Precisa de atenção extra
- `question`: Mais informações são necessárias
- `wontfix`: Não será trabalhado

## 🎯 Áreas que Precisam de Ajuda

- [ ] Testes unitários e de integração
- [ ] Documentação e tutoriais
- [ ] Melhorias de performance
- [ ] Acessibilidade (a11y)
- [ ] Internacionalização (i18n)
- [ ] Design e UX

## 📚 Recursos Úteis

- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)
- [React Docs](https://react.dev/)
- [Express.js Guide](https://expressjs.com/en/guide/routing.html)
- [Chart.js Documentation](https://www.chartjs.org/docs/latest/)

## 💬 Dúvidas?

Se você tem dúvidas sobre como contribuir, sinta-se livre para:

- Abrir uma issue com a label `question`
- Entrar em contato com os mantenedores
- Discutir nas issues existentes

---

**Obrigado por contribuir! 🎉**
