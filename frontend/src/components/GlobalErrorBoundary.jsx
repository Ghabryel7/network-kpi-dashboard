import React from 'react';
import { HiExclamation, HiRefresh, HiHome, HiMail } from 'react-icons/hi';

/**
 * Global Error Boundary for the entire SURF Dashboard application
 * Catches all unhandled JavaScript errors and provides user-friendly error handling
 * Added as part of comprehensive improvements
 */
class GlobalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      retryCount: 0,
      isRetrying: false
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('🚨 Global Error Boundary caught an error:', {
      error: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      timestamp: new Date().toISOString()
    });
    
    this.setState({
      error,
      errorInfo,
      hasError: true
    });

    // Report to monitoring service (if available)
    this.reportError(error, errorInfo);
  }

  reportError = (error, errorInfo) => {
    try {
      // Send error report to backend for monitoring
      fetch('/api/monitoring/error', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          error: {
            message: error.message,
            stack: error.stack,
            name: error.name
          },
          errorInfo: errorInfo.componentStack,
          timestamp: new Date().toISOString(),
          userAgent: navigator.userAgent,
          url: window.location.href,
          userId: localStorage.getItem('userId') || 'anonymous'
        })
      }).catch(() => {
        // Silently fail if error reporting fails
        console.warn('Failed to report error to monitoring service');
      });
    } catch (reportingError) {
      console.warn('Error reporting failed:', reportingError);
    }
  };

  handleRetry = () => {
    const newRetryCount = this.state.retryCount + 1;
    
    // Limit retry attempts
    if (newRetryCount > 3) {
      alert('Too many retry attempts. Please refresh the page manually.');
      return;
    }

    this.setState({ isRetrying: true });
    
    setTimeout(() => {
      this.setState({
        hasError: false,
        error: null,
        errorInfo: null,
        isRetrying: false,
        retryCount: newRetryCount
      });
    }, 1500);
  };

  handleRefreshPage = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.href = '/';
  };

  getErrorSeverity = (error) => {
    // Null safety check
    if (!error) return 'low';
    
    // Categorize error severity based on error type
    if (error.name === 'ChunkLoadError') return 'low';
    if (error.message && error.message.includes('Network Error')) return 'medium';
    if (error.message && error.message.includes('ReferenceError')) return 'high';
    return 'medium';
  };

  getErrorSuggestion = (error) => {
    // Null safety checks
    if (!error) return 'An unexpected error occurred. Our team has been notified.';
    
    if (error.name === 'ChunkLoadError') {
      return 'This might be caused by a recent update. Try refreshing the page.';
    }
    if (error.message && error.message.includes('Network Error')) {
      return 'Check your internet connection and try again.';
    }
    if (error.message && error.message.includes('fetch')) {
      return 'Server connection issue. The system may be temporarily unavailable.';
    }
    return 'An unexpected error occurred. Our team has been notified.';
  };

  render() {
    if (this.state.hasError) {
      const severity = this.getErrorSeverity(this.state.error);
      const suggestion = this.getErrorSuggestion(this.state.error);

      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f8fafc',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
        }}>
          <div style={{
            maxWidth: '600px',
            margin: '0 auto',
            padding: '2rem',
            backgroundColor: 'white',
            borderRadius: '12px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
            textAlign: 'center'
          }}>
            {/* Error Icon */}
            <div style={{
              display: 'flex',
              justifyContent: 'center',
              marginBottom: '1.5rem'
            }}>
              <div style={{
                padding: '1rem',
                borderRadius: '50%',
                backgroundColor: severity === 'high' ? '#fee2e2' : '#fef3c7'
              }}>
                <HiExclamation 
                  size={48} 
                  color={severity === 'high' ? '#dc2626' : '#d97706'} 
                />
              </div>
            </div>

            {/* Error Message */}
            <h1 style={{
              fontSize: '1.5rem',
              fontWeight: 'bold',
              color: '#1f2937',
              marginBottom: '1rem'
            }}>
              Oops! Something went wrong
            </h1>

            <p style={{
              color: '#6b7280',
              marginBottom: '1rem',
              lineHeight: '1.5'
            }}>
              {suggestion}
            </p>

            {/* Retry Information */}
            {this.state.retryCount > 0 && (
              <p style={{
                fontSize: '0.875rem',
                color: '#9ca3af',
                marginBottom: '1rem'
              }}>
                Retry attempt: {this.state.retryCount} of 3
              </p>
            )}

            {/* Action Buttons */}
            <div style={{
              display: 'flex',
              gap: '1rem',
              justifyContent: 'center',
              marginBottom: '2rem',
              flexWrap: 'wrap'
            }}>
              <button
                onClick={this.handleRetry}
                disabled={this.state.isRetrying || this.state.retryCount >= 3}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.75rem 1.5rem',
                  backgroundColor: this.state.isRetrying ? '#9ca3af' : '#3b82f6',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '1rem',
                  cursor: this.state.isRetrying || this.state.retryCount >= 3 ? 'not-allowed' : 'pointer',
                  opacity: this.state.isRetrying || this.state.retryCount >= 3 ? 0.6 : 1,
                  transition: 'all 0.2s'
                }}
              >
                <HiRefresh />
                {this.state.isRetrying ? 'Retrying...' : 'Try Again'}
              </button>

              <button
                onClick={this.handleRefreshPage}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.75rem 1.5rem',
                  backgroundColor: '#10b981',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '1rem',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                <HiRefresh />
                Refresh Page
              </button>

              <button
                onClick={this.handleGoHome}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.75rem 1.5rem',
                  backgroundColor: '#6b7280',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '1rem',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                <HiHome />
                Go Home
              </button>
            </div>

            {/* Error Details (expandable) */}
            <details style={{
              textAlign: 'left',
              backgroundColor: '#f9fafb',
              padding: '1rem',
              borderRadius: '8px',
              marginTop: '1rem'
            }}>
              <summary style={{
                cursor: 'pointer',
                fontWeight: '500',
                color: '#374151',
                marginBottom: '0.5rem'
              }}>
                Error Details (for technical support)
              </summary>
              
              <div style={{
                fontSize: '0.875rem',
                color: '#6b7280',
                fontFamily: 'monospace',
                backgroundColor: '#f3f4f6',
                padding: '1rem',
                borderRadius: '4px',
                marginTop: '0.5rem',
                overflowX: 'auto'
              }}>
                <p><strong>Error:</strong> {this.state.error?.message}</p>
                <p><strong>Type:</strong> {this.state.error?.name}</p>
                <p><strong>Time:</strong> {new Date().toLocaleString()}</p>
                {this.state.errorInfo && (
                  <pre style={{
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    fontSize: '0.75rem',
                    marginTop: '0.5rem'
                  }}>
                    {this.state.errorInfo.componentStack}
                  </pre>
                )}
              </div>
            </details>

            {/* Contact Support */}
            <div style={{
              marginTop: '2rem',
              padding: '1rem',
              backgroundColor: '#f0f9ff',
              borderRadius: '8px',
              border: '1px solid #e0f2fe'
            }}>
              <p style={{
                fontSize: '0.875rem',
                color: '#0369a1',
                margin: 0
              }}>
                <HiMail style={{ display: 'inline', marginRight: '0.5rem' }} />
                If this problem persists, please contact the technical team with the error details above.
              </p>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default GlobalErrorBoundary;