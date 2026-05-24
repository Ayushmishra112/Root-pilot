import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { server } from './server';
import { AddressInfo } from 'net';

describe('Express API Integration Tests', () => {
  let testUrl = '';

  beforeAll((): Promise<void> => {
    return new Promise((resolve) => {
      server.listen(0, () => {
        const address = server.address() as AddressInfo;
        testUrl = `http://localhost:${address.port}`;
        resolve();
      });
    });
  });

  afterAll((): Promise<void> => {
    return new Promise((resolve) => {
      server.close(() => resolve());
    });
  });

  it('GET / should return api online metadata', async () => {
    const res = await fetch(testUrl);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('online');
    expect(body.endpoints).toBeDefined();
  });

  it('GET /api/health should return status healthy', async () => {
    const res = await fetch(`${testUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
  });

  it('GET /api/incidents should return list of incidents', async () => {
    const res = await fetch(`${testUrl}/api/incidents`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
  });

  it('POST mutating routes without Bearer token should fail with 401', async () => {
    const res = await fetch(`${testUrl}/api/simulator/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(401);
  });

  it('POST mutating routes with invalid token should fail with 401', async () => {
    const res = await fetch(`${testUrl}/api/simulator/reset`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer invalid-token',
      },
    });
    expect(res.status).toBe(401);
  });
});
