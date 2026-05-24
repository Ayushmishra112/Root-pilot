"use client";

import React, { memo } from 'react';
import { 
  Server, Database as DbIcon, Cpu, RefreshCw, Radio, Network 
} from 'lucide-react';

interface ServiceGraphProps {
  activeService?: string;
  scenarioType?: string;
  isResolved?: boolean;
}

interface Node {
  id: string;
  name: string;
  x: number;
  y: number;
  type: 'gateway' | 'service' | 'database' | 'cache';
}

interface Link {
  source: string;
  target: string;
}

const NODES: Node[] = [
  { id: 'api-gateway', name: 'API Gateway', x: 80, y: 190, type: 'gateway' },
  { id: 'auth-service', name: 'Auth Service', x: 280, y: 90, type: 'service' },
  { id: 'payment-service', name: 'Payment Service', x: 280, y: 290, type: 'service' },
  { id: 'redis-cache', name: 'Redis Cache', x: 480, y: 90, type: 'cache' },
  { id: 'postgres-db', name: 'Postgres DB', x: 480, y: 290, type: 'database' },
  { id: 'notification-service', name: 'Notification Svc', x: 480, y: 190, type: 'service' },
];

const LINKS: Link[] = [
  { source: 'api-gateway', target: 'auth-service' },
  { source: 'api-gateway', target: 'payment-service' },
  { source: 'api-gateway', target: 'notification-service' },
  { source: 'auth-service', target: 'redis-cache' },
  { source: 'auth-service', target: 'postgres-db' },
  { source: 'payment-service', target: 'postgres-db' },
];

const NodeIcon = ({ type, status }: { type: string; status: string }) => {
  const size = 16;
  const color = status === 'danger' ? 'text-neon-danger' : status === 'warning' ? 'text-neon-warning' : status === 'offline' ? 'text-slate-600' : 'text-neon-success';
  
  if (type === 'gateway') return <Network size={size} className={color} />;
  if (type === 'database') return <DbIcon size={size} className={color} />;
  if (type === 'cache') return <Cpu size={size} className={color} />;
  return <Server size={size} className={color} />;
};

function ServiceGraphComponent({ activeService, scenarioType, isResolved }: ServiceGraphProps) {
  // Determine health status of individual nodes based on the scenario
  const getNodeStatus = (nodeId: string) => {
    if (isResolved) return 'healthy';

    if (scenarioType === 'db_latency') {
      if (nodeId === 'postgres-db') return 'danger';
      if (nodeId === 'payment-service') return 'warning';
      if (nodeId === 'api-gateway') return 'warning';
    }
    if (scenarioType === 'memory_leak') {
      if (nodeId === 'auth-service') return 'danger';
      if (nodeId === 'api-gateway') return 'warning';
    }
    if (scenarioType === 'cache_stampede') {
      if (nodeId === 'redis-cache') return 'danger';
      if (nodeId === 'postgres-db') return 'warning';
      if (nodeId === 'auth-service') return 'warning';
    }
    if (scenarioType === 'network_partition') {
      if (nodeId === 'notification-service') return 'offline';
      if (nodeId === 'api-gateway') return 'warning';
    }

    return 'healthy';
  };

  // Determine styling for links
  const getLinkStyle = (link: Link) => {
    if (isResolved) return 'connection-flow-healthy';

    if (scenarioType === 'db_latency') {
      if (link.source === 'payment-service' && link.target === 'postgres-db') return 'connection-flow-danger';
      if (link.source === 'api-gateway' && link.target === 'payment-service') return 'connection-flow-warning';
    }
    if (scenarioType === 'memory_leak') {
      if (link.source === 'api-gateway' && link.target === 'auth-service') return 'connection-flow-danger';
    }
    if (scenarioType === 'cache_stampede') {
      if (link.source === 'auth-service' && link.target === 'redis-cache') return 'connection-offline';
      if (link.source === 'auth-service' && link.target === 'postgres-db') return 'connection-flow-warning';
    }
    if (scenarioType === 'network_partition') {
      if (link.source === 'api-gateway' && link.target === 'notification-service') return 'connection-partition';
    }

    return 'connection-flow-healthy';
  };

  return (
    <div className="w-full glass-card rounded-xl p-5 flex flex-col justify-between relative overflow-hidden select-none">
      {/* Background visual grid elements */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(255,255,255,0.015)_1px,transparent_1px)] bg-[size:15px_15px] pointer-events-none"></div>

      <div className="flex justify-between items-center mb-4 relative z-10">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded bg-neon-agent/10 border border-neon-agent/20 text-neon-agent">
            <Radio className="h-4 w-4 animate-pulse" />
          </div>
          <h3 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider">Service Dependency Topology</h3>
        </div>
        <div className="flex items-center gap-3 text-[9px] font-mono text-slate-500 uppercase">
          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-neon-success shadow-[0_0_6px_var(--success)]"></span> Healthy</span>
          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-neon-warning animate-pulse shadow-[0_0_6px_var(--warning)]"></span> Degraded</span>
          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-neon-danger animate-pulse shadow-[0_0_6px_var(--danger)]"></span> Outage Root</span>
        </div>
      </div>

      <div className="relative overflow-hidden w-full aspect-[2.1/1] min-h-[220px] z-10 bg-slate-950/40 rounded-lg border border-slate-900/60 p-2">
        <svg viewBox="0 0 620 380" className="w-full h-full">
          <defs>
            {/* Glow filters */}
            <filter id="glow-green" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <filter id="glow-red" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="7" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
            <filter id="glow-orange" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>

            {/* Glowing lines gradients */}
            <linearGradient id="link-grad-healthy" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00ffaa" stopOpacity="0.8"/>
              <stop offset="100%" stopColor="#00d2ff" stopOpacity="0.4"/>
            </linearGradient>
            <linearGradient id="link-grad-danger" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ff2a5f" stopOpacity="1.0"/>
              <stop offset="100%" stopColor="#ff8800" stopOpacity="0.6"/>
            </linearGradient>
          </defs>

          {/* 1. Draw Links */}
          {LINKS.map((link, idx) => {
            const sourceNode = NODES.find(n => n.id === link.source)!;
            const targetNode = NODES.find(n => n.id === link.target)!;
            const styleClass = getLinkStyle(link);

            // Curved smooth paths
            const dx = targetNode.x - sourceNode.x;
            const dy = targetNode.y - sourceNode.y;
            const cx1 = sourceNode.x + dx * 0.45;
            const cy1 = sourceNode.y + dy * 0.05;
            const cx2 = sourceNode.x + dx * 0.55;
            const cy2 = sourceNode.y + dy * 0.95;
            const pathData = `M ${sourceNode.x} ${sourceNode.y} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${targetNode.x} ${targetNode.y}`;

            if (styleClass === 'connection-offline') {
              return (
                <g key={`link-${idx}`}>
                  <path d={pathData} stroke="#1e293b" strokeWidth="2.5" strokeDasharray="4,5" fill="none" />
                  {/* Visual cut symbol */}
                  <circle cx={sourceNode.x + dx * 0.5} cy={sourceNode.y + dy * 0.5} r="9" fill="#030712" stroke="var(--danger)" strokeWidth="1.5" />
                  <path d={`M ${sourceNode.x + dx * 0.5 - 3} ${sourceNode.y + dy * 0.5 - 3} L ${sourceNode.x + dx * 0.5 + 3} ${sourceNode.y + dy * 0.5 + 3} M ${sourceNode.x + dx * 0.5 + 3} ${sourceNode.y + dy * 0.5 - 3} L ${sourceNode.x + dx * 0.5 - 3} ${sourceNode.y + dy * 0.5 + 3}`} stroke="var(--danger)" strokeWidth="1.5" />
                </g>
              );
            }

            if (styleClass === 'connection-partition') {
              return (
                <g key={`link-${idx}`}>
                  <path d={pathData} stroke="var(--danger)" strokeWidth="2.5" strokeDasharray="3,3" fill="none" filter="url(#glow-red)" />
                  <circle cx={sourceNode.x + dx * 0.5} cy={sourceNode.y + dy * 0.5} r="10" fill="var(--danger)" />
                  <text x={sourceNode.x + dx * 0.5} y={sourceNode.y + dy * 0.5 + 3.5} fill="#ffffff" fontSize="10" fontWeight="bold" textAnchor="middle" fontFamily="monospace">!</text>
                </g>
              );
            }

            return (
              <g key={`link-${idx}`}>
                {/* Background Shadow line */}
                <path d={pathData} stroke="rgba(2, 4, 8, 0.9)" strokeWidth="4" fill="none" />
                <path d={pathData} stroke="rgba(255, 255, 255, 0.02)" strokeWidth="2" fill="none" />
                {/* Glowing flow animation path */}
                <path 
                  d={pathData} 
                  fill="none" 
                  className={styleClass}
                  strokeWidth={styleClass.includes('danger') ? "2.5" : "1.5"}
                />
              </g>
            );
          })}

          {/* 2. Draw Nodes */}
          {NODES.map((node) => {
            const status = getNodeStatus(node.id);
            let borderStroke = 'rgba(255, 255, 255, 0.05)';
            let fillBg = '#0b0f19';
            let glowFilter = '';
            let ledClass = 'led-success';

            if (status === 'warning') {
              borderStroke = 'var(--warning)';
              glowFilter = 'url(#glow-orange)';
              ledClass = 'led-warning';
              fillBg = 'rgba(12, 10, 8, 0.95)';
            } else if (status === 'danger') {
              borderStroke = 'var(--danger)';
              glowFilter = 'url(#glow-red)';
              ledClass = 'led-danger';
              fillBg = 'rgba(15, 6, 12, 0.95)';
            } else if (status === 'offline') {
              borderStroke = '#1e293b';
              ledClass = 'bg-slate-700';
              fillBg = '#05070a';
            }

            return (
              <g key={node.id} transform={`translate(${node.x}, ${node.y})`} className="group">
                {/* Card Outer Container */}
                <rect 
                  x="-62" 
                  y="-22" 
                  width="124" 
                  height="44" 
                  rx="8" 
                  fill={fillBg} 
                  stroke={borderStroke} 
                  strokeWidth={status !== 'healthy' && status !== 'offline' ? "2" : "1.5"}
                  filter={glowFilter}
                  className="transition-all duration-300"
                />
                
                {/* Floating Glow Indicator for Hover */}
                <rect 
                  x="-62" 
                  y="-22" 
                  width="124" 
                  height="44" 
                  rx="8" 
                  fill="transparent" 
                  stroke="rgba(255, 255, 255, 0.08)" 
                  strokeWidth="1.5"
                  className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
                />

                {/* Node Type Text Badge */}
                <rect 
                  x="-52" 
                  y="-14" 
                  width="36" 
                  height="12" 
                  rx="3" 
                  fill="rgba(0, 0, 0, 0.4)" 
                  stroke="rgba(255, 255, 255, 0.02)"
                  strokeWidth="0.5"
                />
                <text 
                  x="-34" 
                  y="-5.5" 
                  fill="#52525b" 
                  fontSize="7" 
                  fontWeight="bold" 
                  textAnchor="middle" 
                  fontFamily="monospace"
                  className="tracking-wider"
                >
                  {node.type.toUpperCase()}
                </text>

                {/* Node Title & Icon Wrapper (Native SVG group + text replacing foreignObject for cross-browser correctness) */}
                <g transform="translate(-46, -8)">
                  <g className="pointer-events-none">
                    <NodeIcon type={node.type} status={status} />
                  </g>
                  <text
                    x="22"
                    y="12"
                    fill={status === 'offline' ? '#4b5563' : '#e2e8f0'}
                    fontSize="9.5"
                    fontWeight="bold"
                    fontFamily="monospace"
                    className="select-none pointer-events-none"
                  >
                    {node.name}
                  </text>
                </g>

                {/* Live LED Status */}
                <circle 
                  cx="48" 
                  cy="-1" 
                  r="3.5" 
                  className={ledClass}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

// Wrap in React.memo and export
export default memo(ServiceGraphComponent);
