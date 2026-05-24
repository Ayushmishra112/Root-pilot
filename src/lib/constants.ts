/**
 * Authoritative list of microservices and system components within the RootPilot platform.
 * Shared between backend simulator/database processes and the frontend dashboards/charts.
 */
export const SERVICES = [
  { id: 'api-gateway', name: 'API Gateway', type: 'gateway' },
  { id: 'auth-service', name: 'Auth Service', type: 'service' },
  { id: 'payment-service', name: 'Payment Service', type: 'service' },
  { id: 'postgres-db', name: 'Postgres DB', type: 'database' },
  { id: 'redis-cache', name: 'Redis Cache', type: 'cache' },
  { id: 'notification-service', name: 'Notification Svc', type: 'service' },
] as const;
