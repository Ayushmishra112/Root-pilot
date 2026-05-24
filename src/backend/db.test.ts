import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';

// Import the database module to test
import { initDb, Database } from './db';

describe('Local Database System', () => {
  let existsSpy: any;
  let readSpy: any;
  let copySpy: any;
  let unlinkSpy: any;
  let writeSpy: any;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();

    // Set up spies on fs methods
    existsSpy = vi.spyOn(fs, 'existsSync').mockImplementation(() => false);
    readSpy = vi.spyOn(fs, 'readFileSync').mockImplementation(() => '{}');
    copySpy = vi.spyOn(fs, 'copyFileSync').mockImplementation(() => {});
    unlinkSpy = vi.spyOn(fs, 'unlinkSync').mockImplementation(() => {});
    writeSpy = vi.spyOn(fs.promises, 'writeFile').mockResolvedValue(undefined as any);

    Database.resetAll();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should initialize with seed data if db.json does not exist', () => {
    existsSpy.mockReturnValue(false);

    initDb();

    // Verify initial seed database structures
    const deployments = Database.getDeployments();
    const telemetry = Database.getTelemetry(undefined, 1000);
    const logs = Database.getLogs(undefined, 1000);

    expect(deployments.length).toBeGreaterThan(0);
    expect(telemetry.length).toBeGreaterThan(0);
    expect(logs.length).toBeGreaterThan(0);
    expect(Database.getIncidents()).toHaveLength(0);
  });

  it('should load data from db.json if it exists and is valid', () => {
    existsSpy.mockReturnValue(true);
    
    const mockDbContent = JSON.stringify({
      incidents: [{ id: 'inc-123', service: 'auth-service', description: 'OOM', status: 'active', severity: 'critical', timestamp: Date.now(), agentsLog: [] }],
      telemetry: [],
      logs: [],
      deployments: [],
      chatMessages: [],
    });
    readSpy.mockReturnValue(mockDbContent);

    initDb();

    const incidents = Database.getIncidents();
    expect(incidents).toHaveLength(1);
    expect(incidents[0].id).toBe('inc-123');
    expect(incidents[0].service).toBe('auth-service');
  });

  it('should create forensic backup if db.json is corrupted', () => {
    existsSpy.mockReturnValue(true);
    readSpy.mockImplementation(() => {
      throw new Error('JSON Parse Error');
    });

    initDb();

    // Should create corrupted backup file using copyFileSync
    expect(copySpy).toHaveBeenCalled();
    // And fallback to seeding a fresh database
    expect(Database.getDeployments().length).toBeGreaterThan(0);
  });

  it('should add, get and update incidents correctly', () => {
    existsSpy.mockReturnValue(false);
    initDb();

    const newInc = Database.addIncident({
      service: 'api-gateway',
      description: 'Slow gateway response',
      status: 'investigating',
      severity: 'high',
      timestamp: Date.now(),
      metricsSummary: 'Latency > 2s',
      logSummary: 'Gateway Timeout',
      rootCause: '',
      remediation: '',
      confidence: 0,
      checklist: [],
      scenario: 'db_latency',
      agentsLog: [],
    });

    expect(newInc.id).toBeDefined();
    expect(Database.getIncident(newInc.id)).toEqual(newInc);

    const updated = Database.updateIncident(newInc.id, { status: 'resolved', remediation: 'Rollback complete' });
    expect(updated?.status).toBe('resolved');
    expect(updated?.remediation).toBe('Rollback complete');
    expect(Database.getIncident(newInc.id)?.status).toBe('resolved');
  });

  it('should limit telemetry points buffer size', () => {
    existsSpy.mockReturnValue(false);
    initDb();

    // Fill telemetry buffer past batch prune threshold (MAX_TELEMETRY_POINTS + 200)
    for (let i = 0; i < 2500; i++) {
      Database.addTelemetry({
        timestamp: Date.now(),
        service: 'payment-service',
        cpu: 10,
        memory: 100,
        latency: 5,
        errorRate: 0,
      });
    }

    // Telemetry count should be capped within batch limit (MAX_TELEMETRY_POINTS + 200)
    const allTelemetry = Database.getTelemetry('payment-service', 3000);
    expect(allTelemetry.length).toBeLessThanOrEqual(2200);
  });

  it('should limit log entries buffer size', () => {
    existsSpy.mockReturnValue(false);
    initDb();

    // Fill log buffer past batch prune threshold (MAX_LOGS + 100)
    for (let i = 0; i < 1500; i++) {
      Database.addLog({
        timestamp: Date.now(),
        service: 'api-gateway',
        level: 'info',
        message: 'Log message ' + i,
      });
    }

    const allLogs = Database.getLogs('api-gateway', 2000);
    expect(allLogs.length).toBeLessThanOrEqual(1100);
  });

  it('should debounce file writes when modifications are made', () => {
    existsSpy.mockReturnValue(false);
    initDb();

    // Perform database changes
    Database.addLog({
      timestamp: Date.now(),
      service: 'api-gateway',
      level: 'error',
      message: 'Critical error',
    });

    // Should NOT have run write immediate
    expect(writeSpy).not.toHaveBeenCalled();

    // Fast forward debounce timer (1000ms)
    vi.advanceTimersByTime(1000);

    // Now file write should be triggered
    expect(writeSpy).toHaveBeenCalled();
  });
});
