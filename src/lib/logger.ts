/**
 * Structured JSON Logger for the RootPilot platform.
 * Emits machine-readable JSON logs for ingestion by standard log aggregators.
 */
export const Logger = {
  /**
   * Logs an informational message with structured context.
   * @param message Description of the event
   * @param context Additional metadata parameters
   */
  info: (message: string, context?: Record<string, any>) => {
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'INFO',
        message,
        context,
      })
    );
  },

  /**
   * Logs a warning warning alert with structured context.
   * @param message Warning description
   * @param context Additional metadata parameters
   */
  warn: (message: string, context?: Record<string, any>) => {
    console.warn(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'WARN',
        message,
        context,
      })
    );
  },

  /**
   * Logs an application error with full telemetry trace.
   * @param message Error description
   * @param error Error object or message
   * @param context Additional metadata parameters
   */
  error: (message: string, error?: Error | any, context?: Record<string, any>) => {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'ERROR',
        message,
        error: error instanceof Error ? error.message : error,
        stack: error instanceof Error ? error.stack : undefined,
        context,
      })
    );
  },
};

