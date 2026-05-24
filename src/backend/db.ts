import fs from 'fs';
import { promises as fsPromises } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { 
  Incident, Telemetry, LogEntry, Deployment, ChatMessage 
} from '../types';
import { Logger } from '../lib/logger';

// Named configuration constants
const MAX_TELEMETRY_POINTS = 2000;
const MAX_LOGS = 1000;
const DEBOUNCE_FLUSH_MS = 1000;

interface DatabaseSchema {
  incidents: Incident[];
  telemetry: Telemetry[];
  logs: LogEntry[];
  deployments: Deployment[];
  chatMessages: ChatMessage[];
}

const DB_FILE = path.join(process.cwd(), 'db.json');

// In-Memory database cache
let db: DatabaseSchema = {
  incidents: [],
  telemetry: [],
  logs: [],
  deployments: [],
  chatMessages: [],
};

// Async debounced write queue states
let isSaving = false;
let pendingSave = false;
let writeTimeout: NodeJS.Timeout | null = null;

// Save database to file asynchronously and non-blockingly
export function saveDb(): void {
  if (writeTimeout) {
    clearTimeout(writeTimeout);
  }

  writeTimeout = setTimeout(async () => {
    if (isSaving) {
      pendingSave = true;
      return;
    }

    isSaving = true;
    try {
      const dataStr = JSON.stringify(db, null, 2);
      await fsPromises.writeFile(DB_FILE, dataStr, 'utf8');
      Logger.info('Database state flushed to disk asynchronously.', { path: DB_FILE });
    } catch (error) {
      Logger.error('Failed to save database asynchronously:', error);
    } finally {
      isSaving = false;
      if (pendingSave) {
        pendingSave = false;
        saveDb(); // Process queue changes
      }
    }
  }, DEBOUNCE_FLUSH_MS);
}

// Initialize and seed database with strict data safety
export function initDb(): void {
  if (fs.existsSync(DB_FILE)) {
    try {
      const content = fs.readFileSync(DB_FILE, 'utf8');
      db = JSON.parse(content);
      Logger.info('Database cache successfully loaded from disk.', { path: DB_FILE });
      return;
    } catch (error) {
      // Data Integrity: Do NOT silently wipe the file. Backup the corrupted database first.
      const backupPath = `${DB_FILE}.corrupted-${Date.now()}`;
      Logger.error('Database file corrupted! Creating forensic backup copy.', error, {
        source: DB_FILE,
        backup: backupPath,
      });

      try {
        fs.copyFileSync(DB_FILE, backupPath);
      } catch (backupErr) {
        Logger.error('Failed to write forensic backup copy of corrupted DB:', backupErr);
      }
    }
  }

  // Generate initial seed data
  Logger.info('Initializing fresh database with operational seed data...');
  
  // Seed initial deployments
  const initialDeployments: Deployment[] = [
    {
      id: uuidv4(),
      service: 'api-gateway',
      version: 'v1.4.0',
      description: 'Minor router optimizations and rate-limiting updates.',
      changes: ['Optimized path parsing in auth filter', 'Added client rate-limiter'],
      status: 'active',
      timestamp: Date.now() - 3600000 * 24, // 1 day ago
    },
    {
      id: uuidv4(),
      service: 'postgres-db',
      version: 'v11.4.2',
      description: 'Database schema migration and index updates.',
      changes: ['Added composite index on transactions(user_id, status)', 'Updated user profiles table constraint'],
      status: 'active',
      timestamp: Date.now() - 3600000 * 12, // 12 hours ago
    },
    {
      id: uuidv4(),
      service: 'auth-service',
      version: 'v2.1.0',
      description: 'Upgrade OAuth2 tokens strategy.',
      changes: ['Refactored JWT signature generation', 'Added Redis token blacklist validation'],
      status: 'active',
      timestamp: Date.now() - 3600000 * 6, // 6 hours ago
    }
  ];

  db.deployments = initialDeployments;
  
  const services = [
    'api-gateway',
    'auth-service',
    'payment-service',
    'postgres-db',
    'redis-cache',
    'notification-service'
  ];

  const now = Date.now();
  const thirtyMinutesAgo = now - 30 * 60 * 1000;
  
  for (let i = 0; i < 60; i++) {
    const ts = thirtyMinutesAgo + i * 30000; // Every 30 seconds
    services.forEach(service => {
      let baseCpu = 15 + Math.random() * 10;
      let baseMem = 120 + Math.random() * 20;
      let baseLat = 20 + Math.random() * 15;
      let baseErr = 0;

      if (service === 'postgres-db') {
        baseCpu = 25 + Math.random() * 10;
        baseMem = 1024 + Math.random() * 50;
        baseLat = 5 + Math.random() * 3;
      } else if (service === 'redis-cache') {
        baseCpu = 8 + Math.random() * 4;
        baseMem = 256 + Math.random() * 10;
        baseLat = 1 + Math.random() * 1;
      } else if (service === 'api-gateway') {
        baseLat = 40 + Math.random() * 20;
      }

      db.telemetry.push({
        timestamp: ts,
        service,
        cpu: parseFloat(baseCpu.toFixed(2)),
        memory: parseFloat(baseMem.toFixed(2)),
        latency: parseFloat(baseLat.toFixed(2)),
        errorRate: baseErr,
      });
    });

    if (i % 5 === 0) {
      db.logs.push({
        id: uuidv4(),
        timestamp: ts,
        service: 'api-gateway',
        level: 'info',
        message: `GET /api/v1/user/profile 200 OK - ${Math.round(25 + Math.random() * 20)}ms`,
      });
      db.logs.push({
        id: uuidv4(),
        timestamp: ts,
        service: 'auth-service',
        level: 'info',
        message: 'Token verification succeeded for user ID: ' + Math.floor(1000 + Math.random() * 9000),
      });
    }
  }

  saveDb();
}

// Database query interfaces (O(1) memory accesses)
export const Database = {
  getIncidents: (): Incident[] => db.incidents,
  
  getIncident: (id: string): Incident | undefined => 
    db.incidents.find(inc => inc.id === id),
  
  addIncident: (incident: Omit<Incident, 'id'>): Incident => {
    const newIncident: Incident = {
      ...incident,
      id: uuidv4(),
    };
    db.incidents.unshift(newIncident);
    saveDb();
    return newIncident;
  },
  
  updateIncident: (id: string, updates: Partial<Incident>): Incident | undefined => {
    const index = db.incidents.findIndex(inc => inc.id === id);
    if (index === -1) return undefined;
    
    db.incidents[index] = {
      ...db.incidents[index],
      ...updates,
    };
    saveDb();
    return db.incidents[index];
  },

  getTelemetry: (service?: string, limit = 100): Telemetry[] => {
    if (service) {
      return db.telemetry
        .filter(t => t.service === service)
        .slice(-limit);
    }
    return db.telemetry.slice(-limit);
  },

  addTelemetry: (data: Telemetry): void => {
    db.telemetry.push(data);
    
    if (db.telemetry.length > MAX_TELEMETRY_POINTS + 200) {
      db.telemetry = db.telemetry.slice(-MAX_TELEMETRY_POINTS);
    }
  },

  getLogs: (service?: string, limit = 100): LogEntry[] => {
    if (limit <= 0) return [];
    if (service) {
      const matched: LogEntry[] = [];
      for (let i = db.logs.length - 1; i >= 0; i--) {
        if (db.logs[i].service === service) {
          matched.push(db.logs[i]);
          if (matched.length === limit) {
            break;
          }
        }
      }
      return matched.reverse();
    }
    return db.logs.slice(-limit);
  },

  addLog: (entry: Omit<LogEntry, 'id'>): LogEntry => {
    const newEntry: LogEntry = {
      ...entry,
      id: uuidv4(),
    };
    db.logs.push(newEntry);
    
    if (db.logs.length > MAX_LOGS + 100) {
      db.logs = db.logs.slice(-MAX_LOGS);
    }
    saveDb();
    return newEntry;
  },

  getDeployments: (): Deployment[] => db.deployments,

  addDeployment: (deployment: Omit<Deployment, 'id'>): Deployment => {
    const newDeployment: Deployment = {
      ...deployment,
      id: uuidv4(),
    };
    db.deployments.unshift(newDeployment);
    saveDb();
    return newDeployment;
  },

  updateDeployment: (id: string, updates: Partial<Deployment>): Deployment | undefined => {
    const index = db.deployments.findIndex(d => d.id === id);
    if (index === -1) return undefined;
    
    db.deployments[index] = {
      ...db.deployments[index],
      ...updates,
    };
    saveDb();
    return db.deployments[index];
  },

  getChatMessages: (incidentId: string): ChatMessage[] => 
    db.chatMessages.filter(msg => msg.incidentId === incidentId),

  addChatMessage: (msg: Omit<ChatMessage, 'id' | 'timestamp'>): ChatMessage => {
    const newMsg: ChatMessage = {
      ...msg,
      id: uuidv4(),
      timestamp: Date.now(),
    };
    db.chatMessages.push(newMsg);
    saveDb();
    return newMsg;
  },

  resetAll: (): void => {
    db.incidents = [];
    db.chatMessages = [];
    db.telemetry = [];
    db.logs = [];
    db.deployments = [];
    if (fs.existsSync(DB_FILE)) {
      try {
        fs.unlinkSync(DB_FILE);
      } catch (err) {
        Logger.error('Failed to delete database file:', err);
      }
    }
    initDb();
  }
};
