import { describe, it, expect } from 'vitest';
import { 
  getLogAgentReport, 
  getMetricsAgentReport, 
  getDeploymentAgentReport, 
  getRootCauseReport, 
  getRecommendationReport,
  generateRcaPostmortem
} from './reports';
import { Incident } from '../../types';

describe('SRE Reports & Anomaly Agent Templates', () => {
  describe('getLogAgentReport', () => {
    it('should return database latency details for db_latency scenario', () => {
      const report = getLogAgentReport('db_latency');
      expect(report.summary).toContain('slow query');
      expect(report.detail).toContain('postgres-db error log');
    });

    it('should return heap limit details for memory_leak scenario', () => {
      const report = getLogAgentReport('memory_leak');
      expect(report.summary).toContain('Heap Out of Memory');
      expect(report.detail).toContain('auth-service');
    });

    it('should fall back to standard report on invalid scenario', () => {
      const report = getLogAgentReport('unknown_scenario');
      expect(report.summary).toContain('No major log anomalies');
    });
  });

  describe('getMetricsAgentReport', () => {
    it('should identify database CPU spikes under db_latency', () => {
      const report = getMetricsAgentReport('db_latency');
      expect(report.summary).toContain('CPU spiked to 98%');
      expect(report.detail).toContain('postgres-db');
    });

    it('should identify memory growth path under memory_leak', () => {
      const report = getMetricsAgentReport('memory_leak');
      expect(report.summary).toContain('Auth-service memory grew steadily');
      expect(report.detail).toContain('Garbage Collection');
    });
  });

  describe('getDeploymentAgentReport', () => {
    it('should correlate payment-service v1.2.1 deployment with slow queries', () => {
      const report = getDeploymentAgentReport('db_latency');
      expect(report.summary).toContain('payment-service v1.2.1');
      expect(report.detail).toContain('transaction.service.js');
    });
  });

  describe('getRootCauseReport', () => {
    it('should calculate high confidence levels for latency scenario', () => {
      const report = getRootCauseReport('db_latency');
      expect(report.confidence).toBe(96);
      expect(report.rootCauseSummary).toContain('nested database query');
    });
  });

  describe('getRecommendationReport', () => {
    it('should recommend rollback and composite indices for latency', () => {
      const report = getRecommendationReport('db_latency');
      expect(report.summary).toContain('Roll back');
      expect(report.detail).toContain('CREATE INDEX CONCURRENTLY');
    });
  });

  describe('generateRcaPostmortem', () => {
    it('should construct valid postmortem report with timeline and preventative suggestions', () => {
      const mockIncident: Incident = {
        id: 'inc-1',
        title: 'Payment checkouts failing with timeouts',
        service: 'payment-service',
        description: 'Payment checkouts failing with timeouts',
        status: 'active',
        severity: 'critical',
        timestamp: Date.now(),
        rootCause: 'payment-service v1.2.1 slow queries',
        remediation: 'rollback to v1.2.0',
        confidence: 96,
        agentsLog: [],
        scenario: 'db_latency',
      };

      const p = generateRcaPostmortem(
        mockIncident,
        'db_latency',
        'slow queries in logs',
        'cpu 98%',
        'unindexed query'
      );

      expect(p.summary).toBe(mockIncident.description);
      expect(p.rootCause).toBe(mockIncident.rootCause);
      expect(p.resolution).toBe(mockIncident.remediation);
      expect(p.timeline.length).toBeGreaterThan(0);
      expect(p.preventive).toContain('explain plans');
    });
  });
});
