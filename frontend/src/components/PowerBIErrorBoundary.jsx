import React from 'react';
import { HiExclamation, HiRefresh, HiChartBar } from 'react-icons/hi';
import './PowerBIErrorBoundary.css';

/**
 * Error Boundary Component for PowerBI Editor
 * Prevents crashes and displays user-friendly error messages
 * with retry functionality instead of showing the "blue page" error
 */
class PowerBIErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      isRetrying: false,
      retryKey: 0 // Force component remount on retry
    };
  }

  static getDerivedStateFromError(error) {
    // Update state to show the fallback UI
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // Log error details for debugging (console only)
    console.error('PowerBI Editor Error Boundary caught an error:', error);
    console.error('Error Info:', errorInfo);
    
    this.setState({
      error,
      errorInfo,
      hasError: true
    });

    // Optional: Send error to monitoring service
    // this.reportErrorToService(error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ isRetrying: true });
    
    // Simulate brief loading state for better UX
    setTimeout(() => {
      this.setState({
        hasError: false,
        error: null,
        errorInfo: null,
        isRetrying: false,
        retryKey: this.state.retryKey + 1 // Force remount
      });
    }, 1000);
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="powerbi-error-boundary">
          <div className="error-content">
            <div className="error-icon">
              <HiExclamation size={48} />
            </div>
            
            <div className="error-message">
              <h3>PowerBI Editor Failed to Load</h3>
              <p>
                The dashboard editor encountered an error and couldn't display properly. 
                This might be due to data loading issues or component conflicts.
              </p>
            </div>

            <div className="error-actions">
              <button 
                className="retry-button"
                onClick={this.handleRetry}
                disabled={this.state.isRetrying}
              >
                {this.state.isRetrying ? (
                  <>
                    <div className="spinner"></div>
                    Retrying...
                  </>
                ) : (
                  <>
                    <HiRefresh />
                    Try Again
                  </>
                )}
              </button>
              
              <button 
                className="fallback-button"
                onClick={() => window.location.href = '/dashboard'}
              >
                <HiChartBar />
                Go to Dashboard
              </button>
            </div>

            <div className="error-help">
              <details className="error-details">
                <summary>Technical Details (for debugging)</summary>
                <div className="error-stack">
                  <p><strong>Error:</strong> {this.state.error && this.state.error.toString()}</p>
                  {this.state.errorInfo && (
                    <pre>{this.state.errorInfo.componentStack}</pre>
                  )}
                </div>
              </details>
            </div>
          </div>
        </div>
      );
    }

    // If no error, render children with retry key to force remount
    return (
      <div key={this.state.retryKey}>
        {this.props.children}
      </div>
    );
  }
}

export default PowerBIErrorBoundary;