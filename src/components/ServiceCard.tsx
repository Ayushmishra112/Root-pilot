"use client";

import React from 'react';
import { LineChart, Line, ResponsiveContainer } from 'recharts';
import { TelemetryPoint } from '../types';

interface ServiceCardProps {
  name: string;
  type: string;
  history: TelemetryPoint[];
  latest: TelemetryPoint;
}

export default function ServiceCard({ name, type, history, latest }: ServiceCardProps) {
  const isError = latest.errorRate > 0;
  const isHeavyCpu = latest.cpu > 80;
  const isSlow = latest.latency > 150;
  
  let statusText = 'NOMINAL';
  let statusColor = 'text-neon-success';
  let cardBorder = 'border-card-border';
  let cardBg = 'bg-card';
  let ledClass = 'led-success';
  
  if (isError) {
    statusText = 'DISRUPTED';
    statusColor = 'text-neon-danger';
    cardBorder = 'border-neon-danger/35';
    cardBg = 'bg-neon-danger/[0.02]';
    ledClass = 'led-danger';
  } else if (isHeavyCpu || isSlow) {
    statusText = 'DEGRADED';
    statusColor = 'text-neon-warning';
    cardBorder = 'border-neon-warning/35';
    cardBg = 'bg-neon-warning/[0.02]';
    ledClass = 'led-warning';
  }

  return (
    <div className={`p-4 rounded-xl border flex flex-col justify-between hover-scale transition-all duration-300 ${cardBg} ${cardBorder}`}>
      <div className="flex justify-between items-start mb-3">
        <div>
          <h3 className="text-xs font-mono font-bold text-slate-100">{name}</h3>
          <span className="text-[8px] px-2 py-0.5 rounded bg-slate-950 border border-card-border font-mono text-slate-500 uppercase mt-1 inline-block">
            {type}
          </span>
        </div>
        <span className={`text-[9px] font-mono font-bold ${statusColor} flex items-center gap-1.5 bg-slate-950/80 px-2 py-0.5 rounded border border-card-border`}>
          <span className={`h-1.5 w-1.5 rounded-full ${ledClass}`}></span>
          {statusText}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-slate-900/60 text-slate-400 font-mono text-center">
        <div>
          <span className="block text-[8px] text-slate-500 uppercase tracking-widest">CPU</span>
          <span className={`text-xs font-bold ${latest.cpu > 80 ? 'text-neon-danger' : 'text-slate-200'}`}>
            {latest.cpu.toFixed(0)}%
          </span>
        </div>
        <div>
          <span className="block text-[8px] text-slate-500 uppercase tracking-widest">Latency</span>
          <span className={`text-xs font-bold ${latest.latency > 150 ? 'text-neon-warning animate-pulse' : 'text-slate-200'}`}>
            {latest.latency > 1000 ? `${(latest.latency / 1000).toFixed(1)}s` : `${latest.latency.toFixed(0)}ms`}
          </span>
        </div>
        <div>
          <span className="block text-[8px] text-slate-500 uppercase tracking-widest">Errors</span>
          <span className={`text-xs font-bold ${latest.errorRate > 0 ? 'text-neon-danger' : 'text-slate-200'}`}>
            {latest.errorRate.toFixed(0)}%
          </span>
        </div>
      </div>

      {/* Telemetry Micro-Chart Sparkline */}
      <div className="h-10 mt-3.5 flex items-end">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={history}>
            <Line
              type="monotone"
              dataKey={isError || latest.latency > 150 ? "latency" : "cpu"}
              stroke={isError ? "var(--danger)" : isHeavyCpu || isSlow ? "var(--warning)" : "var(--success)"}
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
