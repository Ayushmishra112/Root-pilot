import { Server } from 'socket.io';
import { Database } from './db';
import { Incident, Telemetry, LogEntry, Deployment, ScenarioType } from '../types';
import { runMultiAgentInvestigation } from './agents';
import { v4 as uuidv4 } from 'uuid';

interface ActiveScenario {
  type: ScenarioType;
  incidentId: string;
  startTime: number;
  step: number;
  memoryAccumulator?: number;
}

import { SERVICES } from '../lib/constants';
const SERVICE_IDS = SERVICES.map(s => s.id);

let activeScenario: ActiveScenario | null = null;
let ioInstance: Server | null = null;
let simulationInterval: NodeJS.Timeout | null = null;
let recoveryTimeout: NodeJS.Timeout | null = null;

// Helper to broadcast telemetry and logs to Socket.IO clients
function broadcast(event: string, data: any) {
  if (ioInstance) {
    ioInstance.emit(event, data);
  }
}

// Generate base healthy metrics
function getHealthyBase(service: string): Omit<Telemetry, 'timestamp'> {
  let cpu = 10 + Math.random() * 12;
  let memory = 110 + Math.random() * 15;
  let latency = 15 + Math.random() * 10;
  let errorRate = 0;

  if (service === 'postgres-db') {
    cpu = 20 + Math.random() * 8;
    memory = 1024 + Math.random() * 20;
    latency = 4 + Math.random() * 2;
  } else if (service === 'redis-cache') {
    cpu = 5 + Math.random() * 3;
    memory = 256 + Math.random() * 5;
    latency = 0.5 + Math.random() * 0.5;
  } else if (service === 'api-gateway') {
    latency = 30 + Math.random() * 15;
  } else if (service === 'notification-service') {
    latency = 50 + Math.random() * 20;
  }

  return { service, cpu, memory, latency, errorRate };
}

// Stream of normal logs
function generateNormalLog(service: string): Omit<LogEntry, 'id' | 'timestamp'> | null {
  const rand = Math.random();
  if (rand > 0.15) return null; // 15% chance to log per tick per service

  if (service === 'api-gateway') {
    const endpoints = ['/api/v1/auth/verify', '/api/v1/payments/checkout', '/api/v1/notifications', '/api/v1/user/profile'];
    const endpoint = endpoints[Math.floor(Math.random() * endpoints.length)];
    const status = Math.random() > 0.02 ? 200 : 302;
    return {
      service,
      level: 'info',
      message: `GET ${endpoint} - status: ${status} - request_id: ${uuidv4().substring(0, 8)}`,
    };
  }

  if (service === 'auth-service') {
    return {
      service,
      level: 'info',
      message: `Token refresh completed successfully. Client IP: 192.168.1.${Math.floor(10 + Math.random() * 200)}`,
    };
  }

  if (service === 'payment-service') {
    return {
      service,
      level: 'info',
      message: `Stripe API ping succeeded. Response code: 200. Latency: ${Math.round(120 + Math.random() * 80)}ms`,
    };
  }

  if (service === 'postgres-db') {
    return {
      service,
      level: 'info',
      message: `Database connection pool healthy: 18 active, 32 idle connections.`,
    };
  }

  if (service === 'redis-cache') {
    return {
      service,
      level: 'info',
      message: `Key eviction rate: 0.00/s, Cache hit ratio: ${parseFloat((94 + Math.random() * 5).toFixed(1))}%`,
    };
  }

  return {
    service,
    level: 'info',
    message: `Worker poll completed. 0 jobs in queue.`,
  };
}

// Start simulator loop (every 2 seconds)
export function startSimulator(io: Server): void {
  ioInstance = io;
  
  if (simulationInterval) {
    clearInterval(simulationInterval);
  }

  // Startup Reconciliation: restore active scenario state if an active incident exists in the DB
  const activeIncidents = Database.getIncidents().filter(inc => inc.status === 'active');
  if (activeIncidents.length > 0) {
    const latestActive = activeIncidents[0];
    if (latestActive.scenario) {
      activeScenario = {
        type: latestActive.scenario,
        incidentId: latestActive.id,
        startTime: latestActive.timestamp,
        step: Math.floor((Date.now() - latestActive.timestamp) / 2000),
      };
      console.log(`Reconciled active incident on startup: ${latestActive.id} with scenario ${latestActive.scenario}`);
    }
  }

  simulationInterval = setInterval(() => {
    tickSimulation();
  }, 2000);

  console.log('Telemetry simulator started');
}

export function stopSimulator(): void {
  if (simulationInterval) {
    clearInterval(simulationInterval);
    simulationInterval = null;
  }
  if (recoveryTimeout) {
    clearTimeout(recoveryTimeout);
    recoveryTimeout = null;
  }
}

// Execute a single simulation tick
function tickSimulation(): void {
  const timestamp = Date.now();
  
  // 1. Gather baseline metrics
  const currentMetrics: Record<string, Telemetry> = {};
  SERVICE_IDS.forEach(service => {
    const base = getHealthyBase(service);
    currentMetrics[service] = {
      timestamp,
      ...base
    };
  });

  const generatedLogs: LogEntry[] = [];

  // 2. Apply active scenario abnormalities
  if (activeScenario) {
    activeScenario.step += 1;
    const { type, step, incidentId } = activeScenario;
    const incident = Database.getIncident(incidentId);

    if (incident && incident.status === 'active') {
      if (type === 'db_latency') {
        // Scenario A: Bad DB Query (Inefficient query in payment-service causing database latency)
        // postgres-db spikes
        currentMetrics['postgres-db'].cpu = Math.min(99, 85 + Math.random() * 12);
        currentMetrics['postgres-db'].latency = 600 + Math.random() * 400; // milliseconds
        
        // Cascades to payment-service
        currentMetrics['payment-service'].cpu = Math.min(99, 45 + Math.random() * 15);
        currentMetrics['payment-service'].latency = 1200 + Math.random() * 500;
        currentMetrics['payment-service'].errorRate = Math.min(100, 10 + step * 2.5); // Error builds up
        
        // Cascades to api-gateway
        currentMetrics['api-gateway'].latency = 1500 + Math.random() * 400;
        currentMetrics['api-gateway'].errorRate = Math.min(100, 15 + step * 3);

        // Generate scenario logs
        if (step % 2 === 0) {
          generatedLogs.push(Database.addLog({
            timestamp,
            service: 'postgres-db',
            level: 'warn',
            message: `slow query: SELECT t.*, u.email FROM transactions t JOIN users u ON t.user_id = u.id WHERE t.status = 'pending' AND t.amount > 100 ORDER BY t.created_at DESC LIMIT 1000; duration: ${parseFloat((1.5 + Math.random()).toFixed(2))}s`,
          }));
        }
        if (Math.random() > 0.5) {
          generatedLogs.push(Database.addLog({
            timestamp,
            service: 'payment-service',
            level: 'error',
            message: `Knex: Timeout acquiring connection from pool. Connection timeout of 10000ms exceeded.`,
          }));
        }
        if (Math.random() > 0.4) {
          generatedLogs.push(Database.addLog({
            timestamp,
            service: 'api-gateway',
            level: 'error',
            message: `Gateway Timeout: GET /api/v1/payments/checkout - upstream service 'payment-service' timed out.`,
          }));
        }

      } else if (type === 'memory_leak') {
        // Scenario B: Memory Leak in auth-service
        if (!activeScenario.memoryAccumulator) {
          activeScenario.memoryAccumulator = 180;
        }
        activeScenario.memoryAccumulator += 30 + Math.random() * 15; // Climbs quickly
        
        currentMetrics['auth-service'].memory = activeScenario.memoryAccumulator;
        
        if (activeScenario.memoryAccumulator > 900) {
          // System crashing under memory pressure
          currentMetrics['auth-service'].cpu = Math.min(99, 90 + Math.random() * 9);
          currentMetrics['auth-service'].latency = 2000 + Math.random() * 1000;
          currentMetrics['auth-service'].errorRate = 80 + Math.random() * 20;

          // Gateways fail to reach it
          currentMetrics['api-gateway'].errorRate = Math.min(100, 30 + Math.random() * 15);
          currentMetrics['api-gateway'].latency = 800 + Math.random() * 300;

          if (Math.random() > 0.3) {
            generatedLogs.push(Database.addLog({
              timestamp,
              service: 'auth-service',
              level: 'error',
              message: `FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory`,
            }));
          }
        } else if (activeScenario.memoryAccumulator > 600) {
          // Warning state
          currentMetrics['auth-service'].cpu = Math.min(99, 60 + Math.random() * 15);
          currentMetrics['auth-service'].latency = 250 + Math.random() * 150;
          
          if (step % 3 === 0) {
            generatedLogs.push(Database.addLog({
              timestamp,
              service: 'auth-service',
              level: 'warn',
              message: `Garbage collector thrashing: heap utilization is at ${Math.round((activeScenario.memoryAccumulator / 1024) * 100)}%`,
            }));
          }
        }

      } else if (type === 'cache_stampede') {
        // Scenario C: Cache stampede - redis-cache is completely down, db is crushed
        currentMetrics['redis-cache'].cpu = 0;
        currentMetrics['redis-cache'].memory = 0;
        currentMetrics['redis-cache'].latency = 0;
        currentMetrics['redis-cache'].errorRate = 100;

        currentMetrics['postgres-db'].cpu = Math.min(99, 90 + Math.random() * 9);
        currentMetrics['postgres-db'].latency = 250 + Math.random() * 150;

        currentMetrics['auth-service'].latency = 300 + Math.random() * 100;
        currentMetrics['payment-service'].latency = 400 + Math.random() * 150;

        if (step % 2 === 0) {
          generatedLogs.push(Database.addLog({
            timestamp,
            service: 'auth-service',
            level: 'error',
            message: `Redis connection lost: Redis connection to 10.0.12.5:6379 failed - ECONNREFUSED`,
          }));
          generatedLogs.push(Database.addLog({
            timestamp,
            service: 'postgres-db',
            level: 'warn',
            message: `High connection count detected: 98/100 connections active. Max connections limit reached.`,
          }));
        }

      } else if (type === 'network_partition') {
        // Scenario D: Network partition - api-gateway can't reach notification-service
        currentMetrics['api-gateway'].errorRate = 40 + Math.random() * 15;
        currentMetrics['api-gateway'].latency = 400 + Math.random() * 200;
        
        if (Math.random() > 0.4) {
          generatedLogs.push(Database.addLog({
            timestamp,
            service: 'api-gateway',
            level: 'error',
            message: `Network failure: connect ETIMEDOUT 10.0.8.24:8080 (notification-service)`,
          }));
        }
      }
    } else if (incident && incident.status === 'resolved') {
      // Incident is resolved, we are healing. Gradual return to healthy metrics
      // In activeScenario, we track healing steps. Let's return to normal.
      activeScenario = null; // Clear out active scenario
    }
  }

  // 3. Save telemetry data points and generate standard logs
  SERVICE_IDS.forEach(service => {
    const tel = currentMetrics[service];
    Database.addTelemetry(tel);

    // If no active scenario logs were generated for this service, try generating a normal log
    const norm = generateNormalLog(service);
    if (norm) {
      const added = Database.addLog({
        timestamp,
        ...norm
      });
      generatedLogs.push(added);
    }
  });

  // Broadcast combined telemetry snapshot to clients
  broadcast('telemetry-tick', currentMetrics);

  // Broadcast any generated logs
  if (generatedLogs.length > 0) {
    broadcast('logs', generatedLogs);
  }
}

// Trigger a specific incident scenario
export async function triggerSimulationScenario(type: ScenarioType): Promise<Incident> {
  // If there's already an active incident, let's complete or cancel it
  if (activeScenario) {
    const existing = Database.getIncident(activeScenario.incidentId);
    if (existing && existing.status === 'active') {
      Database.updateIncident(activeScenario.incidentId, {
        status: 'resolved',
        resolvedAt: Date.now()
      });
    }
  }

  let title = '';
  let description = '';
  let service = '';
  let severity: Incident['severity'] = 'high';
  let remediationAction = '';
  let remediation = '';
  let initialLogs: string[] = [];

  const timestamp = Date.now();

  if (type === 'db_latency') {
    title = 'High API Latency and DB Query Timeout';
    description = 'Cascading timeout failures occurring in api-gateway and payment-service, caused by an unoptimized transaction fetch query running against postgres-db.';
    service = 'payment-service';
    severity = 'critical';
    remediationAction = 'rollback_payment';
    remediation = 'Roll back deployment payment-service v1.2.1 to v1.2.0';
    initialLogs = [
      '[API Gateway] WARN: GET /api/v1/payments/checkout latency spiked above 1500ms',
      '[Payment Service] ERROR: Knex pool timeout. Unable to acquire DB connection.',
      '[Postgres DB] WARN: slow query: SELECT t.* FROM transactions t WHERE status = \'pending\' ORDER BY created_at DESC'
    ];

    // Trigger a bad deployment first!
    Database.addDeployment({
      service: 'payment-service',
      version: 'v1.2.1',
      description: 'Feature: paginated transaction dashboard updates.',
      changes: ['Added sorting by transaction amount and date', 'Unindexed sub-query in fetching list'],
      status: 'active',
      timestamp: timestamp - 120000, // 2 minutes ago
    });

  } else if (type === 'memory_leak') {
    title = 'Heap Memory Leak & Crash Loop';
    description = 'Memory usage on auth-service is climbing exponentially, causing severe garbage collection thrashing and eventual Node.js process out of memory crashes.';
    service = 'auth-service';
    severity = 'high';
    remediationAction = 'scale_auth';
    remediation = 'Provision additional heap space and scale instances to 3 nodes';
    initialLogs = [
      '[Auth Service] WARN: Memory usage exceeded 90% of heap capacity',
      '[Auth Service] FATAL: Process exited with code 137 (OOM Killed)'
    ];

    Database.addDeployment({
      service: 'auth-service',
      version: 'v2.1.1',
      description: 'Security: user session token caching refactoring.',
      changes: ['Implemented global Map-based session cache without TTL expiration'],
      status: 'active',
      timestamp: timestamp - 180000, // 3 mins ago
    });

  } else if (type === 'cache_stampede') {
    title = 'Redis Cache Outage & DB Load Spike';
    description = 'redis-cache instance has disconnected completely, resulting in cache stampede where all read traffic is routed to postgres-db, causing connection limits to saturate.';
    service = 'redis-cache';
    severity = 'high';
    remediationAction = 'restart_redis';
    remediation = 'Restart redis-cache service cluster and flush orphan connections';
    initialLogs = [
      '[Auth Service] ERROR: Redis connection failed. Retrying in 2000ms...',
      '[Postgres DB] WARN: Connection limit reached (100/100 active connections)'
    ];

  } else if (type === 'network_partition') {
    title = 'Network Timeout: API Gateway to Notification Service';
    description = 'The API Gateway is experiencing network reachability issues connecting to notification-service, blocking transactional email notifications.';
    service = 'api-gateway';
    severity = 'medium';
    remediationAction = 'reconnect_network';
    remediation = 'Reset container routing rules and restart API Gateway proxies';
    initialLogs = [
      '[API Gateway] ERROR: connect ETIMEDOUT 10.0.8.24:8080 (notification-service)'
    ];
  }

  // Create incident in database
  const incident = Database.addIncident({
    title,
    description,
    status: 'active',
    severity,
    service,
    timestamp,
    confidence: 0, // Starts at 0, filled in by agent diagnostics
    agentsLog: [],
    scenario: type,
  });

  // Log initial alerts
  initialLogs.forEach(msg => {
    Database.addLog({
      timestamp,
      service,
      level: 'error',
      message: msg,
    });
  });

  activeScenario = {
    type,
    incidentId: incident.id,
    startTime: timestamp,
    step: 0,
  };

  broadcast('incident-alert', incident);

  // Trigger Multi-Agent Investigation in background
  runMultiAgentInvestigation(incident.id, type).catch(err => {
    console.error('Error running AI diagnostics:', err);
  });

  return incident;
}

// Apply remediation action
export function applyRemediation(incidentId: string, action: string): { success: boolean; message: string } {
  const incident = Database.getIncident(incidentId);
  if (!incident) {
    return { success: false, message: 'Incident not found' };
  }

  if (incident.status === 'resolved') {
    return { success: false, message: 'Incident is already resolved' };
  }

  const timestamp = Date.now();
  Database.addLog({
    timestamp,
    service: incident.service,
    level: 'info',
    message: `Executing remediation action: ${action.replace('_', ' ').toUpperCase()}...`,
  });

  // Perform remediation updates
  if (action === 'rollback_payment') {
    // Mark the deployment v1.2.1 as rolled_back
    const deployments = Database.getDeployments();
    const activeDep = deployments.find(d => d.service === 'payment-service' && d.status === 'active');
    if (activeDep) {
      Database.updateDeployment(activeDep.id, { status: 'rolled_back' });
    }
    // Add deployment roll-back event
    Database.addDeployment({
      service: 'payment-service',
      version: 'v1.2.0',
      description: 'Rollback of v1.2.1 due to database performance regression.',
      changes: ['Restored index-backed transaction search query'],
      status: 'active',
      timestamp,
    });
    
  } else if (action === 'scale_auth') {
    Database.addLog({
      timestamp,
      service: 'auth-service',
      level: 'info',
      message: 'Provisioned 2 additional auth-service container replicas. Heap limits raised to 2048MB.',
    });
  } else if (action === 'restart_redis') {
    Database.addLog({
      timestamp,
      service: 'redis-cache',
      level: 'info',
      message: 'Redis container node restarted. Flushed invalid socket keys. Connection pool healthy.',
    });
  } else if (action === 'reconnect_network') {
    Database.addLog({
      timestamp,
      service: 'api-gateway',
      level: 'info',
      message: 'Internal gateway routes reloaded. Docker network overlays synchronized.',
    });
  }

  // Update incident status
  Database.updateIncident(incidentId, {
    status: 'resolved',
    resolvedAt: timestamp,
    remediationStatus: 'applied',
  });

  // If this is the active scenario, remove it so metrics heal
  if (activeScenario && activeScenario.incidentId === incidentId) {
    activeScenario = null;
  }

  // Generate logs about system recovery
  if (recoveryTimeout) {
    clearTimeout(recoveryTimeout);
  }
  recoveryTimeout = setTimeout(() => {
    Database.addLog({
      timestamp: Date.now(),
      service: incident.service,
      level: 'info',
      message: `Service [${incident.service}] telemetry returned to nominal thresholds. Incident resolved.`,
    });
    broadcast('incident-resolved', { incidentId, resolvedAt: Date.now() });
    recoveryTimeout = null;
  }, 4000);

  return { success: true, message: 'Remediation initiated successfully' };
}

// Reset everything to healthy
export function resetSimulator(): void {
  activeScenario = null;
  if (recoveryTimeout) {
    clearTimeout(recoveryTimeout);
    recoveryTimeout = null;
  }
  Database.resetAll();
  broadcast('simulator-reset', { success: true });
}
