import { useState } from 'react';
import {
  HiQuestionMarkCircle,
  HiChevronDown,
  HiChevronRight,
  HiBookOpen,
  HiChartBar,
  HiCog,
  HiUsers,
  HiLightningBolt,
  HiMail
} from 'react-icons/hi';
import './AjudaPage.css';

const AjudaPage = () => {
  const [expandedFaq, setExpandedFaq] = useState(null);

  const toggleFaq = (index) => {
    setExpandedFaq(expandedFaq === index ? null : index);
  };

  const faqs = [
    {
      category: 'Dashboard',
      icon: HiChartBar,
      questions: [
        {
          q: 'Como interpretar os indicadores de status dos sistemas?',
          a: '🟢 Redundante: Ambos os nodes (Node-A e Node-C) estão ativos e funcionando.\n🟡 Single-node: Apenas um node está ativo.\n🔴 Offline: Sistema inativo ou sem dados recentes.'
        },
        {
          q: 'Com que frequência os dados são atualizados?',
          a: 'Os dados são sincronizados automaticamente a cada 1 minuto do Data Lake S3 para o MySQL. O dashboard atualiza em tempo real conforme configurado nas suas preferências.'
        },
        {
          q: 'O que significam as métricas JSCP, USSD, MPU e JMG?',
          a: 'JSCP (Java Service Control Point): Controle de serviços core.\nUSSD (Unstructured Supplementary Service Data): Serviços de mensagens.\nMPU (Message Processing Unit): Processamento de mensagens.\nJMG (Java Message Gateway): Gateway de mensagens.'
        }
      ]
    },
    {
      category: 'Usuários e Permissões',
      icon: HiUsers,
      questions: [
        {
          q: 'Quais são os níveis de acesso disponíveis?',
          a: 'Administrador (Nível 4): Acesso total ao sistema.\nGerente (Nível 3): Dashboards, relatórios e gestão de equipe.\nAnalista (Nível 2): Dashboards e exportação de dados.\nAssistente (Nível 1): Visualização básica de dashboards.'
        },
        {
          q: 'Como alterar minha senha?',
          a: 'Clique no seu avatar na sidebar, vá para "Meu Perfil", clique em "Editar Perfil" e depois em "Alterar Senha".'
        },
        {
          q: 'Como solicitar acesso a mais funcionalidades?',
          a: 'Entre em contato com um administrador do sistema para solicitar elevação de permissões ou acesso a módulos específicos.'
        }
      ]
    },
    {
      category: 'Configurações',
      icon: HiCog,
      questions: [
        {
          q: 'Como ativar notificações de alerta?',
          a: 'Vá em Configurações > Notificações e ative as opções desejadas (Email, Push, Alertas de Sistema). Você pode personalizar quais tipos de alertas deseja receber.'
        },
        {
          q: 'Como mudar o tema da interface?',
          a: 'Acesse Configurações > Aparência e escolha entre tema Claro, Escuro ou Automático (que segue o sistema operacional).'
        },
        {
          q: 'Como configurar o intervalo de atualização automática?',
          a: 'Em Configurações > Atualização Automática, ative a opção e escolha o intervalo desejado (15s, 30s, 1min ou 5min).'
        }
      ]
    },
    {
      category: 'Performance e Troubleshooting',
      icon: HiLightningBolt,
      questions: [
        {
          q: 'O que fazer se os dados não estiverem carregando?',
          a: '1. Verifique sua conexão com a internet\n2. Atualize a página (Ctrl+F5)\n3. Verifique se o sistema backend está online\n4. Entre em contato com o suporte se o problema persistir.'
        },
        {
          q: 'Por que alguns gráficos aparecem vazios?',
          a: 'Pode haver ausência de dados para o período selecionado ou o sistema pode estar temporariamente offline. Verifique o indicador de status do sistema.'
        },
        {
          q: 'Como limpar o cache do navegador?',
          a: 'Pressione Ctrl+Shift+Del, selecione "Cache" e "Cookies", escolha o período "Todo o período" e clique em "Limpar dados".'
        }
      ]
    }
  ];

  const quickLinks = [
    {
      title: 'Documentação Técnica',
      description: 'Guia completo da arquitetura e APIs',
      icon: HiBookOpen,
      link: '/CLAUDE.md'
    },
    {
      title: 'Suporte por Email',
      description: 'suporte@surf.com.br',
      icon: HiMail,
      link: 'mailto:suporte@surf.com.br'
    }
  ];

  return (
    <div className="ajuda-page">
      {/* Hero Section */}
      <div className="ajuda-hero-section">
        <div className="hero-container">
          <div className="hero-content">
            <div className="hero-info">
              <div className="hero-icon">
                <HiQuestionMarkCircle />
              </div>
              <div className="hero-title">
                <h1>Central de Ajuda</h1>
                <p>Encontre respostas para suas dúvidas sobre o Dashboard de Desempenho</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Container Principal */}
      <div className="page-container">
        <div className="ajuda-content">
          {/* Links Rápidos */}
          <div className="quick-links-section">
            <h2>Links Rápidos</h2>
            <div className="quick-links-grid">
              {quickLinks.map((link, index) => (
                <a
                  key={index}
                  href={link.link}
                  className="quick-link-card"
                  target={link.link.startsWith('http') ? '_blank' : '_self'}
                  rel="noopener noreferrer"
                >
                  <link.icon className="quick-link-icon" />
                  <div className="quick-link-info">
                    <h3>{link.title}</h3>
                    <p>{link.description}</p>
                  </div>
                </a>
              ))}
            </div>
          </div>

          {/* FAQ por Categoria */}
          <div className="faq-section">
            <h2>Perguntas Frequentes</h2>
            {faqs.map((category, catIndex) => (
              <div key={catIndex} className="faq-category">
                <div className="faq-category-header">
                  <category.icon className="category-icon" />
                  <h3>{category.category}</h3>
                </div>

                <div className="faq-list">
                  {category.questions.map((faq, qIndex) => {
                    const faqId = `${catIndex}-${qIndex}`;
                    const isExpanded = expandedFaq === faqId;

                    return (
                      <div key={qIndex} className="faq-item">
                        <button
                          className="faq-question"
                          onClick={() => toggleFaq(faqId)}
                        >
                          <span>{faq.q}</span>
                          {isExpanded ? (
                            <HiChevronDown className="faq-icon" />
                          ) : (
                            <HiChevronRight className="faq-icon" />
                          )}
                        </button>
                        {isExpanded && (
                          <div className="faq-answer">
                            <p style={{ whiteSpace: 'pre-line' }}>{faq.a}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Informações do Sistema */}
          <div className="system-info-section">
            <div className="system-info-card">
              <h3>Informações do Sistema</h3>
              <div className="system-info-grid">
                <div className="info-item">
                  <span className="info-label">Versão:</span>
                  <span className="info-value">3.0.0</span>
                </div>
                <div className="info-item">
                  <span className="info-label">API:</span>
                  <span className="info-value">v3.0</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Última Atualização:</span>
                  <span className="info-value">Setembro 2025</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Sync Frequency:</span>
                  <span className="info-value">1 minuto</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AjudaPage;