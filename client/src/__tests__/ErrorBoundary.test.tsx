/**
 * ErrorBoundary Component Tests
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary, withErrorBoundary } from '@/components/ErrorBoundary';

// Test component that throws
function ThrowingComponent({ shouldThrow }: { shouldThrow: boolean }) {
    if (shouldThrow) {
        throw new Error('Test error');
    }
    return <div>Content rendered successfully</div>;
}

describe('ErrorBoundary', () => {
    // Suppress console.error for expected errors
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => { });

    afterEach(() => {
        consoleSpy.mockClear();
    });

    it('renders children when no error', () => {
        render(
            <ErrorBoundary>
                <div>Test content</div>
            </ErrorBoundary>
        );

        expect(screen.getByText('Test content')).toBeInTheDocument();
    });

    it('renders fallback UI when error occurs', () => {
        render(
            <ErrorBoundary>
                <ThrowingComponent shouldThrow={true} />
            </ErrorBoundary>
        );

        expect(screen.getByText('Something went wrong')).toBeInTheDocument();
        expect(screen.getByText('Try Again')).toBeInTheDocument();
    });

    it('shows feature name in error message when provided', () => {
        render(
            <ErrorBoundary featureName="Test Feature">
                <ThrowingComponent shouldThrow={true} />
            </ErrorBoundary>
        );

        expect(screen.getByText(/Test Feature feature encountered an error/)).toBeInTheDocument();
    });

    it('renders custom fallback when provided', () => {
        render(
            <ErrorBoundary fallback={<div>Custom error UI</div>}>
                <ThrowingComponent shouldThrow={true} />
            </ErrorBoundary>
        );

        expect(screen.getByText('Custom error UI')).toBeInTheDocument();
    });

    it('calls onError callback when error occurs', () => {
        const onError = vi.fn();

        render(
            <ErrorBoundary onError={onError}>
                <ThrowingComponent shouldThrow={true} />
            </ErrorBoundary>
        );

        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError.mock.calls[0][0].message).toBe('Test error');
    });

    it('recovers when Try Again is clicked', () => {
        // Use a stateful wrapper to control throwing behavior
        let shouldThrowRef = { current: true };

        const ConditionalThrow = () => {
            if (shouldThrowRef.current) {
                throw new Error('Test error');
            }
            return <div>Content rendered successfully</div>;
        };

        render(
            <ErrorBoundary>
                <ConditionalThrow />
            </ErrorBoundary>
        );

        // Should show error state
        expect(screen.getByText('Something went wrong')).toBeInTheDocument();

        // Update ref so next render won't throw
        shouldThrowRef.current = false;

        // Click retry - this resets the ErrorBoundary's hasError state
        fireEvent.click(screen.getByText('Try Again'));

        // After clicking Try Again and state reset, re-render happens
        // The boundary should now try to render children again
        expect(screen.getByText('Content rendered successfully')).toBeInTheDocument();
    });

    it('resets error state on retry click', () => {
        render(
            <ErrorBoundary>
                <ThrowingComponent shouldThrow={true} />
            </ErrorBoundary>
        );

        // Initial error state
        expect(screen.getByText('Something went wrong')).toBeInTheDocument();

        // Verify retry button exists and is clickable
        const retryButton = screen.getByText('Try Again');
        expect(retryButton).toBeInTheDocument();

        // Click should not throw
        expect(() => fireEvent.click(retryButton)).not.toThrow();
    });
});

describe('withErrorBoundary HOC', () => {
    it('wraps component with error boundary', () => {
        const TestComponent = () => <div>HOC wrapped content</div>;
        const WrappedComponent = withErrorBoundary(TestComponent, 'Test');

        render(<WrappedComponent />);

        expect(screen.getByText('HOC wrapped content')).toBeInTheDocument();
    });

    it('has correct display name', () => {
        const TestComponent = () => <div>Test</div>;
        TestComponent.displayName = 'TestComponent';

        const WrappedComponent = withErrorBoundary(TestComponent, 'Test');

        expect(WrappedComponent.displayName).toBe('withErrorBoundary(TestComponent)');
    });
});
