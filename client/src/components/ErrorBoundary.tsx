/**
 * Error Boundary Components
 * Catches JavaScript errors in child components and displays fallback UI
 */

import React, { Component, ReactNode } from 'react';
import { Icon } from './Icon';
import { getEmergencyContact } from '@/utils/emergencyNumbers';

interface ErrorBoundaryProps {
    children: ReactNode;
    fallback?: ReactNode;
    onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
    featureName?: string;
}

interface ErrorBoundaryState {
    hasError: boolean;
    error: Error | null;
}

/**
 * Generic Error Boundary that catches errors in any child component tree
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
    constructor(props: ErrorBoundaryProps) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
        // Log to error reporting service
        console.error('ErrorBoundary caught an error:', error, errorInfo);

        // Call optional error handler
        this.props.onError?.(error, errorInfo);
    }

    handleRetry = (): void => {
        this.setState({ hasError: false, error: null });
    };

    render(): ReactNode {
        if (this.state.hasError) {
            // Custom fallback or default UI
            if (this.props.fallback) {
                return this.props.fallback;
            }

            return (
                <div className="error-boundary-fallback">
                    <div className="error-content">
                        <Icon name="error_outline" size="xl" className="error-icon" />
                        <h3>Something went wrong</h3>
                        <p>
                            {this.props.featureName
                                ? `The ${this.props.featureName} feature encountered an error.`
                                : 'An unexpected error occurred.'}
                        </p>
                        <button className="btn btn-secondary" onClick={this.handleRetry}>
                            <Icon name="refresh" size="md" />
                            <span>Try Again</span>
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

/**
 * Higher-order component to wrap any component with error boundary
 */
export function withErrorBoundary<P extends object>(
    WrappedComponent: React.ComponentType<P>,
    featureName: string
): React.FC<P> {
    const WithErrorBoundary: React.FC<P> = (props) => (
        <ErrorBoundary featureName={featureName}>
            <WrappedComponent {...props} />
        </ErrorBoundary>
    );

    WithErrorBoundary.displayName = `withErrorBoundary(${WrappedComponent.displayName || WrappedComponent.name})`;

    return WithErrorBoundary;
}

/**
 * Feature-specific error boundaries for isolated failure containment
 */
export const SOSErrorBoundary: React.FC<{ children: ReactNode }> = ({ children }) => {
    const emergency = getEmergencyContact();
    return (
        <ErrorBoundary
            featureName="Emergency SOS"
            fallback={
                <div className="error-boundary-fallback sos-error">
                    <div className="error-content">
                        <Icon name="warning" size="xl" className="error-icon" />
                        <h3>SOS Feature Unavailable</h3>
                        <p>Please call emergency services directly if you need immediate help.</p>
                        <a href={`tel:${emergency.tel}`} className="btn btn-sos" aria-label={`Call ${emergency.label}`}>
                            <Icon name="phone" size="lg" />
                            <span>Call {emergency.label}</span>
                        </a>
                    </div>
                </div>
            }
        >
            {children}
        </ErrorBoundary>
    );
};

export const DocumentsErrorBoundary: React.FC<{ children: ReactNode }> = ({ children }) => (
    <ErrorBoundary featureName="Document Vault">{children}</ErrorBoundary>
);

export const ChatErrorBoundary: React.FC<{ children: ReactNode }> = ({ children }) => (
    <ErrorBoundary featureName="Chat">{children}</ErrorBoundary>
);

export const FinanceErrorBoundary: React.FC<{ children: ReactNode }> = ({ children }) => (
    <ErrorBoundary featureName="Finance Tools">{children}</ErrorBoundary>
);

export default ErrorBoundary;
