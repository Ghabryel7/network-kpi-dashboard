import { useLocation, Link, useParams } from 'react-router-dom';
import { HiHome, HiChevronRight, HiChartBar, HiServer, HiCog } from 'react-icons/hi';
import './Breadcrumb.css';

const Breadcrumb = () => {
  const location = useLocation();
  const { systemName } = useParams();

  const getSystemIcon = (systemName) => {
    const icons = {
      jscp: HiCog,
      ussd: HiServer,
      mpu: HiChartBar,
      jmg: HiServer,
      pgw: HiServer
    };
    return icons[systemName] || HiServer;
  };

  const getSystemDisplayName = (systemName) => {
    const names = {
      jscp: 'JSCP Core Services',
      ussd: 'USSD Gateway',
      mpu: 'Message Processing Unit',
      jmg: 'Java Message Gateway',
      pgw: 'PGW/SAEGW'
    };
    return names[systemName] || (systemName ? systemName.toUpperCase() : 'Sistema');
  };

  // Generate breadcrumb items based on current path
  const generateBreadcrumbs = () => {
    const pathSegments = location.pathname.split('/').filter(segment => segment);
    const breadcrumbs = [
      {
        label: 'Home',
        path: '/',
        icon: HiHome,
        isActive: pathSegments.length === 0
      }
    ];

    // Dashboard breadcrumb
    if (pathSegments.includes('dashboard')) {
      breadcrumbs.push({
        label: 'Dashboard',
        path: '/dashboard',
        icon: HiChartBar,
        isActive: pathSegments.length === 1 && pathSegments[0] === 'dashboard'
      });

      // System-specific breadcrumb
      if (systemName) {
        const SystemIcon = getSystemIcon(systemName);
        breadcrumbs.push({
          label: getSystemDisplayName(systemName),
          path: `/dashboard/${systemName}`,
          icon: SystemIcon,
          isActive: true,
          isSystem: true,
          systemCode: systemName.toUpperCase()
        });
      }
    }

    // Other paths
    if (pathSegments.includes('elementos')) {
      breadcrumbs.push({
        label: 'Elementos PowerBI',
        path: '/elementos',
        icon: HiChartBar,
        isActive: true
      });
    }

    if (pathSegments.includes('relatorios')) {
      breadcrumbs.push({
        label: 'Relatórios',
        path: '/relatorios', 
        icon: HiChartBar,
        isActive: true
      });
    }

    if (pathSegments.includes('configuracoes')) {
      breadcrumbs.push({
        label: 'Configurações',
        path: '/configuracoes',
        icon: HiCog,
        isActive: true
      });
    }

    return breadcrumbs;
  };

  const breadcrumbs = generateBreadcrumbs();

  if (breadcrumbs.length <= 1) {
    return null; // Don't show breadcrumb for home page only
  }

  return (
    <nav className="breadcrumb-nav" aria-label="Breadcrumb">
      <ol className="breadcrumb-list">
        {breadcrumbs.map((item, index) => {
          const Icon = item.icon;
          const isLast = index === breadcrumbs.length - 1;

          return (
            <li key={item.path} className="breadcrumb-item">
              {isLast ? (
                <span className={`breadcrumb-current ${item.isSystem ? 'system-breadcrumb' : ''}`}>
                  <Icon className="breadcrumb-icon" />
                  <span className="breadcrumb-text">
                    {item.label}
                    {item.systemCode && (
                      <span className="system-code">({item.systemCode})</span>
                    )}
                  </span>
                </span>
              ) : (
                <>
                  <Link to={item.path} className="breadcrumb-link">
                    <Icon className="breadcrumb-icon" />
                    <span className="breadcrumb-text">{item.label}</span>
                  </Link>
                  <HiChevronRight className="breadcrumb-separator" />
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

export default Breadcrumb;