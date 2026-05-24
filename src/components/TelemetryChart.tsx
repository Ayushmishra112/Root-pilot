"use client";

import React, { useState, useEffect, useRef } from 'react';
import { socket } from '@/lib/socket';
import { Activity } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { TelemetryPoint } from '../types';

interface TelemetryChartProps {
  service: string;
  initialTelemetry?: TelemetryPoint[];
}

export default function TelemetryChart({ service, initialTelemetry = [] }: TelemetryChartProps) {
  const [history, setHistory] = useState<TelemetryPoint[]>([]);
  const [metric, setMetric] = useState<'latency' | 'cpu' | 'memory'>('latency');

  // 1. Sync initial telemetry data using useRef reference to avoid reference mismatch loops
  const initialTelemetryRef = useRef(initialTelemetry);
  useEffect(() => {
    initialTelemetryRef.current = initialTelemetry;
  }, [initialTelemetry]);

  useEffect(() => {
    if (initialTelemetryRef.current && initialTelemetryRef.current.length > 0) {
      setHistory(initialTelemetryRef.current);
    }
  }, [service]);

  // 2. Manage WebSockets live tick listener using named callbacks to prevent global unbind issues
  useEffect(() => {
    const handleTelemetryTick = (snapshot: Record<string, TelemetryPoint>) => {
      const dataPoint = snapshot[service];
      if (!dataPoint) return;

      setHistory(prev => [...prev, dataPoint].slice(-25));
    };

    socket.on('telemetry-tick', handleTelemetryTick);
    return () => {
      socket.off('telemetry-tick', handleTelemetryTick);
    };
  }, [service]);

  // Color mappings for neon SRE themes (mapped to defined CSS custom variables)
  const activeColors = React.useMemo(() => {
    if (metric === 'cpu') return { stroke: 'var(--danger)', fill: 'rgba(255, 42, 95, 0.15)' };
    if (metric === 'memory') return { stroke: 'var(--agent)', fill: 'rgba(182, 70, 255, 0.15)' };
    return { stroke: 'var(--info)', fill: 'rgba(0, 210, 255, 0.15)' };
  }, [metric]);

  return (
    <div className="p-5 rounded-xl glass-card flex-1 flex flex-col justify-between">
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded bg-neon-info/10 border border-neon-info/20 text-neon-info">
            <Activity className="h-4 w-4 animate-pulse" />
          </div>
          <h3 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">
            Live Diagnostics Chart — {service}
          </h3>
        </div>

        {/* Dynamic Metric Toggles */}
        <div className="flex gap-1 bg-slate-950 p-0.5 rounded-lg border border-card-border font-mono text-[9px]">
          {(['latency', 'cpu', 'memory'] as const).map(type => (
            <button
              key={type}
              onClick={() => setMetric(type)}
              className={`px-3 py-1 rounded-md uppercase font-bold cursor-pointer transition-all ${
                metric === type 
                  ? 'bg-slate-900 border border-card-border text-neon-info shadow-sm' 
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Recharts chart */}
      <div className="h-48 w-full">
        {history.length === 0 ? (
          <div className="h-full w-full flex items-center justify-center font-mono text-[10px] text-slate-600">
            Awaiting telemetry stream from service container...
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={history} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
              <defs>
                <linearGradient id={`glow-${metric}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={activeColors.stroke} stopOpacity={0.25}/>
                  <stop offset="95%" stopColor={activeColors.stroke} stopOpacity={0.0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.02)" />
              <XAxis 
                dataKey="timestamp" 
                tickFormatter={(t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                stroke="#475569" 
                fontSize={9}
                fontFamily="monospace"
              />
              <YAxis 
                stroke="#475569" 
                fontSize={9}
                fontFamily="monospace"
                domain={['auto', 'auto']}
              />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: 'rgba(8, 12, 22, 0.9)', 
                  borderColor: 'rgba(255, 255, 255, 0.08)', 
                  borderRadius: '8px',
                  backdropFilter: 'blur(10px)',
                  fontSize: '10px', 
                  fontFamily: 'monospace' 
                }}
                labelFormatter={(l) => new Date(l).toLocaleTimeString()}
              />
              <Area 
                type="monotone" 
                dataKey={metric} 
                stroke={activeColors.stroke} 
                strokeWidth={2}
                fillOpacity={1} 
                fill={`url(#glow-${metric})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
