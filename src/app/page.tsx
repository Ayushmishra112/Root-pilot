"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { socket } from '@/lib/socket';
import { apiFetch } from '@/lib/api';
import { SERVICES } from '@/lib/constants';
import ServiceCard from '@/components/ServiceCard';
import { 
  Activity, AlertTriangle, ShieldCheck, Clock, Play, 
  ArrowRight, ShieldAlert, RefreshCw, Terminal, Webhook
} from 'lucide-react';
import { Incident, TelemetryPoint } from '../types';

export default function Dashboard() {
  const router = useRouter();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [telemetry, setTelemetry] = useState<Record<string, TelemetryPoint[]>>({});
  const [isLoadingIncidents, setIsLoadingIncidents] = useState(true);
  const [triggeringScenario, setTriggeringScenario] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Fetch active and historical incidents
  const fetchIncidents = async () => {
    setIsLoadingIncidents(true);
    setErrorText(null);
    try {
      const res = await apiFetch('/api/incidents');
      const data = await res.json();
      setIncidents(data);
    } catch (err: any) {
      console.error('Failed to fetch incidents:', err);
      setErrorText('Failed to establish connection with RootPilot backend API.');
    } finally {
      setIsLoadingIncidents(false);
    }
  };

  // Initialize telemetry arrays on mount
  useEffect(() => {
    const initialTel: Record<string, TelemetryPoint[]> = {};
    SERVICES.forEach(s => {
      initialTel[s.id] = Array.from({ length: 15 }, (_, i) => ({
        timestamp: Date.now() - (15 - i) * 30000,
        cpu: 0,
        memory: 0,
        latency: 0,
        errorRate: 0
      }));
    });
    setTelemetry(initialTel);

    fetchIncidents();
  }, []);

  // WebSockets telemetry & incident listeners with named cleanup references
  useEffect(() => {
    // 1. Telemetry Tick batch handler
    const handleTelemetryTick = (snapshot: Record<string, TelemetryPoint>) => {
      setTelemetry(prev => {
        const updated = { ...prev };
        SERVICES.forEach(s => {
          const point = snapshot[s.id];
          if (point) {
            const currentList = prev[s.id] ? [...prev[s.id]] : [];
            currentList.push(point);
            if (currentList.length > 15) {
              currentList.shift();
            }
            updated[s.id] = currentList;
          }
        });
        return updated;
      });
    };

    // 2. Incident alert handler
    const handleIncidentAlert = (newIncident: Incident) => {
      setIncidents(prev => {
        if (prev.find(i => i.id === newIncident.id)) return prev;
        return [newIncident, ...prev];
      });
    };

    // 3. Incident resolved handler
    const handleIncidentResolved = ({ incidentId, resolvedAt }: { incidentId: string; resolvedAt: number }) => {
      setIncidents(prev => 
        prev.map(inc => 
          inc.id === incidentId 
            ? { ...inc, status: 'resolved' as const, resolvedAt } 
            : inc
        )
      );
    };

    // 4. Incident diagnosed handler
    const handleIncidentDiagnosed = (data: { incidentId: string; confidence: number; rootCause: string; remediation: string }) => {
      setIncidents(prev => 
        prev.map(inc => 
          inc.id === data.incidentId 
            ? { ...inc, confidence: data.confidence, rootCause: data.rootCause, remediation: data.remediation } 
            : inc
        )
      );
    };

    // Bind socket events
    socket.on('telemetry-tick', handleTelemetryTick);
    socket.on('incident-alert', handleIncidentAlert);
    socket.on('incident-resolved', handleIncidentResolved);
    socket.on('incident-diagnosed', handleIncidentDiagnosed);

    // Unbind listeners cleanly
    return () => {
      socket.off('telemetry-tick', handleTelemetryTick);
      socket.off('incident-alert', handleIncidentAlert);
      socket.off('incident-resolved', handleIncidentResolved);
      socket.off('incident-diagnosed', handleIncidentDiagnosed);
    };
  }, []);

  const triggerScenario = async (scenario: string) => {
    setTriggeringScenario(scenario);
    setErrorText(null);
    try {
      const res = await apiFetch('/api/simulator/trigger', {
        method: 'POST',
        body: JSON.stringify({ scenario }),
      });
      const data = await res.json();
      if (data.incident && data.incident.id) {
        router.push(`/incidents/${data.incident.id}`);
      }
    } catch (err: any) {
      console.error('Failed to trigger scenario:', err);
      setErrorText(err.message || 'Failed to trigger incident scenario.');
    } finally {
      setTriggeringScenario(null);
    }
  };

  const { activeIncidents, resolvedIncidents, systemHealth, mttrText } = React.useMemo(() => {
    const active = incidents.filter(i => i.status === 'active');
    const resolved = incidents.filter(i => i.status === 'resolved');
    
    let health = 100;
    if (active.length > 0) {
      // SRE Capacity Deduction Formula:
      // Critical incidents deduct 52%, High deduct 26%, Medium/Low deduct 15%. Capped at 0%.
      const deductions = active.reduce((sum, inc) => {
        if (inc.severity === 'critical') return sum + 52;
        if (inc.severity === 'high') return sum + 26;
        return sum + 15;
      }, 0);
      health = Math.max(0, 100 - deductions);
    }

    let mttr = 'N/A';
    if (resolved.length > 0) {
      const totalDuration = resolved.reduce((sum, inc) => {
        const start = inc.timestamp;
        const end = inc.resolvedAt || Date.now();
        return sum + (end - start);
      }, 0);
      const avgDurationSeconds = Math.round((totalDuration / resolved.length) / 1000);
      if (avgDurationSeconds < 60) {
        mttr = `${avgDurationSeconds}s`;
      } else {
        mttr = `${(avgDurationSeconds / 60).toFixed(1)}m`;
      }
    }

    return {
      activeIncidents: active,
      resolvedIncidents: resolved,
      systemHealth: health,
      mttrText: mttr
    };
  }, [incidents]);

  return (
    <div className="flex-1 p-6 space-y-6 max-w-7xl mx-auto w-full relative z-10">
      {/* Dynamic Error Notification Bar */}
      {errorText && (
        <div className="p-4 rounded-xl border border-neon-danger/30 bg-neon-danger/10 text-neon-danger flex items-center justify-between font-mono text-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-neon-danger animate-pulse" />
            <span>{errorText}</span>
          </div>
          <button 
            onClick={fetchIncidents}
            className="px-3 py-1 rounded bg-neon-danger/25 border border-neon-danger/40 text-slate-100 hover:bg-neon-danger hover:border-neon-danger transition-all cursor-pointer font-bold"
          >
            RETRY
          </button>
        </div>
      )}

      {/* 1. Global Metrics Panel */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {/* System Health */}
        <div className={`p-5 rounded-xl glass-card hover-scale ${activeIncidents.length > 0 ? (activeIncidents.some(i => i.severity === 'critical') ? 'glow-danger' : 'glow-warning') : 'hover:glow-success'}`}>
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-mono font-bold tracking-wider text-slate-400 uppercase">System Capacity</span>
            <div className={`p-1.5 rounded-lg ${systemHealth === 100 ? 'bg-neon-success/10 text-neon-success border border-neon-success/20' : activeIncidents.some(i => i.severity === 'critical') ? 'bg-neon-danger/10 text-neon-danger border border-neon-danger/20' : 'bg-neon-warning/10 text-neon-warning border border-neon-warning/20'}`}>
              {systemHealth === 100 ? <ShieldCheck className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-3xl font-mono font-black tracking-tight ${systemHealth === 100 ? 'text-neon-success' : activeIncidents.some(i => i.severity === 'critical') ? 'text-neon-danger' : 'text-neon-warning'}`}>{systemHealth}%</span>
            <span className="text-[9px] font-mono text-slate-500 uppercase">operational</span>
          </div>
          <div className="mt-2 text-[10px] font-mono text-slate-400">
            {activeIncidents.length === 0 ? 'All nodes within safe ranges.' : `${activeIncidents.length} active service warnings.`}
          </div>
        </div>

        {/* Active Outages */}
        <div className={`p-5 rounded-xl glass-card hover-scale ${activeIncidents.length > 0 ? 'glow-danger' : 'hover:glow-danger'}`}>
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-mono font-bold tracking-wider text-slate-400 uppercase">Active Alerts</span>
            <div className={`p-1.5 rounded-lg ${activeIncidents.length > 0 ? 'bg-neon-danger/10 text-neon-danger border border-neon-danger/20' : 'bg-slate-900 border border-card-border text-slate-500'}`}>
              <ShieldAlert className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-mono font-black tracking-tight text-slate-100">{activeIncidents.length}</span>
            <span className="text-[9px] font-mono text-slate-500 uppercase">live triggers</span>
          </div>
          <div className="mt-2 text-[10px] font-mono text-slate-400">
            {activeIncidents.length > 0 ? 'AI agent pipeline running...' : 'Zero unmitigated incidents.'}
          </div>
        </div>

        {/* MTTR */}
        <div className="p-5 rounded-xl glass-card hover-scale hover:glow-info">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-mono font-bold tracking-wider text-slate-400 uppercase">Average MTTR</span>
            <div className="p-1.5 rounded-lg bg-neon-info/10 border border-neon-info/20 text-neon-info">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-mono font-black tracking-tight text-slate-100">{mttrText}</span>
            <span className="text-[9px] font-mono text-slate-500 uppercase">sla response</span>
          </div>
          <div className="mt-2 text-[10px] font-mono text-slate-400">
            SLA response threshold limit: 5.0m.
          </div>
        </div>

        {/* Total Events */}
        <div className="p-5 rounded-xl glass-card hover-scale hover:glow-agent">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-mono font-bold tracking-wider text-slate-400 uppercase">RCA Reports</span>
            <div className="p-1.5 rounded-lg bg-neon-agent/10 border border-neon-agent/20 text-neon-agent">
              <Terminal className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-mono font-black tracking-tight text-slate-100">{incidents.length}</span>
            <span className="text-[9px] font-mono text-slate-500 uppercase">archived logs</span>
          </div>
          <div className="mt-2 text-[10px] font-mono text-slate-400">
            Incident root causes diagnosed.
          </div>
        </div>
      </div>

      {/* 2. Simulator Controls Console */}
      <div className="p-6 rounded-xl glass-card relative overflow-hidden crt-terminal">
        <div className="flex items-center gap-2 mb-3 relative z-10">
          <div className="h-2 w-2 rounded-full led-warning animate-pulse"></div>
          <h2 className="text-xs font-bold tracking-wider text-slate-200 uppercase font-mono">Incident Simulation Console</h2>
        </div>
        <p className="text-[11px] text-slate-400 mb-5 font-mono leading-relaxed relative z-10">
          Trigger simulated microservice regression patterns. RootPilot will ingest telemetry anomalies and spin up its SRE diagnostic agents.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5 relative z-10">
          <button
            onClick={() => triggerScenario('db_latency')}
            disabled={triggeringScenario !== null}
            className="flex items-center justify-between p-4 rounded-xl bg-slate-950/90 border border-card-border hover:border-neon-danger/30 text-left cursor-pointer transition-all duration-300 disabled:opacity-40"
          >
            <div>
              <span className="block text-[10px] font-mono font-bold text-slate-300">SCENARIO A</span>
              <span className="text-[9px] font-mono text-slate-500 uppercase mt-0.5 block">Slow DB Queries</span>
            </div>
            <Play className="h-4 w-4 text-neon-danger fill-neon-danger/10" />
          </button>

          <button
            onClick={() => triggerScenario('memory_leak')}
            disabled={triggeringScenario !== null}
            className="flex items-center justify-between p-4 rounded-xl bg-slate-950/90 border border-card-border hover:border-neon-danger/30 text-left cursor-pointer transition-all duration-300 disabled:opacity-40"
          >
            <div>
              <span className="block text-[10px] font-mono font-bold text-slate-300">SCENARIO B</span>
              <span className="text-[9px] font-mono text-slate-500 uppercase mt-0.5 block">Auth Heap Leak</span>
            </div>
            <Play className="h-4 w-4 text-neon-danger fill-neon-danger/10" />
          </button>

          <button
            onClick={() => triggerScenario('cache_stampede')}
            disabled={triggeringScenario !== null}
            className="flex items-center justify-between p-4 rounded-xl bg-slate-950/90 border border-card-border hover:border-neon-warning/30 text-left cursor-pointer transition-all duration-300 disabled:opacity-40"
          >
            <div>
              <span className="block text-[10px] font-mono font-bold text-slate-300">SCENARIO C</span>
              <span className="text-[9px] font-mono text-slate-500 uppercase mt-0.5 block">Cache Stampede</span>
            </div>
            <Play className="h-4 w-4 text-neon-warning fill-neon-warning/10" />
          </button>

          <button
            onClick={() => triggerScenario('network_partition')}
            disabled={triggeringScenario !== null}
            className="flex items-center justify-between p-4 rounded-xl bg-slate-950/90 border border-card-border hover:border-neon-warning/30 text-left cursor-pointer transition-all duration-300 disabled:opacity-40"
          >
            <div>
              <span className="block text-[10px] font-mono font-bold text-slate-300">SCENARIO D</span>
              <span className="text-[9px] font-mono text-slate-500 uppercase mt-0.5 block">Network Partition</span>
            </div>
            <Play className="h-4 w-4 text-neon-warning fill-neon-warning/10" />
          </button>
        </div>
      </div>

      {/* 3. Live Telemetry Panel (Modular components) */}
      <div>
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <Activity className="h-[18px] w-[18px] text-neon-success animate-pulse" />
            <h2 className="text-xs font-bold tracking-wider text-slate-200 uppercase font-mono">Live Telemetry Feeds</h2>
          </div>
          <span className="text-[9px] font-mono text-slate-600 uppercase tracking-wider bg-slate-950 px-2 py-0.5 rounded border border-card-border">Stream snapshot: 2000ms</span>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {SERVICES.map(service => {
            const history = telemetry[service.id] || [];
            const latest = history[history.length - 1] || { cpu: 0, memory: 0, latency: 0, errorRate: 0 };
            return (
              <ServiceCard 
                key={service.id}
                name={service.name}
                type={service.type}
                history={history}
                latest={latest}
              />
            );
          })}
        </div>
      </div>

      {/* 4. Incidents Tracking Table */}
      <div className="p-5 rounded-xl glass-card">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <Webhook className="h-4.5 w-4.5 text-neon-danger" />
            <h2 className="text-xs font-bold tracking-wider text-slate-200 uppercase font-mono">Incident Investigation Log</h2>
          </div>
          <span className="text-[9px] bg-slate-950 border border-card-border px-2 py-0.5 rounded font-mono text-slate-500 uppercase">
            {incidents.length} logs
          </span>
        </div>

        {isLoadingIncidents ? (
          <div className="py-12 text-center text-xs font-mono text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw className="h-4 w-4 animate-spin text-neon-info" />
            <span>Scanning incident records database...</span>
          </div>
        ) : incidents.length === 0 ? (
          <div className="py-12 text-center text-xs font-mono text-slate-500 border border-dashed border-card-border rounded-xl">
            <span>No incidents reported. System operates in optimal state.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-900 text-slate-500 uppercase tracking-wider text-[9px] pb-2">
                  <th className="py-2.5">Status</th>
                  <th className="py-2.5">Incident Title</th>
                  <th className="py-2.5">Severity</th>
                  <th className="py-2.5">Service</th>
                  <th className="py-2.5 text-center">Confidence</th>
                  <th className="py-2.5">Start Time</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((incident) => {
                  const isActive = incident.status === 'active';
                  
                  let sevColor = 'border-slate-800 text-slate-400 bg-slate-900';
                  if (incident.severity === 'critical') sevColor = 'border-neon-danger/30 text-neon-danger bg-neon-danger/5';
                  else if (incident.severity === 'high') sevColor = 'border-neon-warning/30 text-neon-warning bg-neon-warning/5';
                  else if (incident.severity === 'medium') sevColor = 'border-neon-info/30 text-neon-info bg-neon-info/5';

                  return (
                    <tr 
                      key={incident.id} 
                      className={`border-b border-slate-900/60 hover:bg-slate-900/20 transition-all ${isActive ? 'bg-neon-danger/[0.005]' : ''}`}
                    >
                      <td className="py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold text-[8px] border uppercase ${isActive ? 'border-neon-danger/30 text-neon-danger bg-neon-danger/5 glow-danger' : 'border-neon-success/30 text-neon-success bg-neon-success/5'}`}>
                          <span className={`h-1 w-1 rounded-full ${isActive ? 'led-danger' : 'led-success'}`}></span>
                          {incident.status}
                        </span>
                      </td>
                      <td className="py-4 font-sans font-bold text-slate-200 text-sm">
                        {incident.title}
                        {incident.rootCause && (
                          <span className="block text-[9px] font-mono text-slate-500 font-normal mt-0.5 line-clamp-1 uppercase">
                            RCA: {incident.rootCause}
                          </span>
                        )}
                      </td>
                      <td className="py-4">
                        <span className={`px-2 py-0.5 rounded text-[9px] uppercase font-bold border ${sevColor}`}>
                          {incident.severity}
                        </span>
                      </td>
                      <td className="py-4 text-slate-300">{incident.service}</td>
                      <td className="py-4 text-center font-bold text-slate-200">
                        {incident.confidence > 0 ? `${incident.confidence}%` : '--'}
                      </td>
                      <td className="py-4 text-slate-400">
                        {new Date(incident.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="py-4 text-right">
                        <Link 
                          href={`/incidents/${incident.id}`}
                          className="inline-flex items-center gap-1.5 text-[10px] text-neon-info hover:text-slate-100 bg-neon-info/5 border border-neon-info/20 hover:border-neon-info px-3 py-1 rounded-lg cursor-pointer transition-all"
                        >
                          <span>{isActive ? 'Command Room' : 'View RCA'}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
