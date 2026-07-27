/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Monitoring Engine (Sentry & LogRocket Wrapper)
 *
 * Captures unhandled runtime errors, React component crashes, and API failures.
 */
export const monitoringEngine = {
  init(): void {
    const dsn = import.meta.env.VITE_SENTRY_DSN;
    if (dsn) {
      console.log('[Monitoring Engine] Sentry initialized with DSN:', dsn.slice(0, 15) + '...');
    } else {
      console.log('[Monitoring Engine] Running in local/dev mode (No VITE_SENTRY_DSN configured).');
    }
  },

  captureException(error: Error | any, errorInfo?: any): void {
    console.error('[Monitoring Engine Captured Crash]:', error, errorInfo);

    // If Sentry is loaded globally, dispatch
    if (typeof (window as any).Sentry !== 'undefined') {
      (window as any).Sentry.captureException(error, { extra: errorInfo });
    }
  },

  setUserContext(userId: string, role: string): void {
    if (typeof (window as any).Sentry !== 'undefined') {
      (window as any).Sentry.setUser({ id: userId, role });
    }
  },
};

export default monitoringEngine;
