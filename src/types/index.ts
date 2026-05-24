export type ScenarioType = 'db_latency' | 'memory_leak' | 'cache_stampede' | 'network_partition';

export type AgentId = 'log' | 'metrics' | 'deployment' | 'root_cause' | 'recommendation';

export interface AgentLog {
  agent: string;
  message: string;
  timestamp: number;
}

export interface Postmortem {
  summary: string;
  timeline: string[];
  rootCause: string;
  impact: string;
  resolution: string;
  preventive: string;
}

export interface Incident {
  id: string;
  title: string;
  description: string;
  status: 'active' | 'resolved';
  severity: 'low' | 'medium' | 'high' | 'critical';
  service: string;
  timestamp: number;
  resolvedAt?: number;
  confidence: number;
  rootCause?: string;
  remediation?: string;
  remediationAction?: string;
  remediationStatus?: 'pending' | 'applied' | 'failed';
  agentsLog: AgentLog[];
  postmortem?: Postmortem;
  scenario?: ScenarioType;
  reports?: Partial<Record<AgentId, string>>;
}

export interface TelemetryPoint {
  timestamp: number;
  cpu: number;
  memory: number;
  latency: number;
  errorRate: number;
}

export interface Telemetry extends TelemetryPoint {
  service: string;
}

export interface LogEntry {
  id: string;
  timestamp: number;
  service: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface Deployment {
  id: string;
  service: string;
  version: string;
  description: string;
  changes: string[];
  status: 'active' | 'rolled_back';
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  incidentId: string;
  sender: 'user' | 'agent' | 'system';
  message: string;
  timestamp: number;
}

export interface AgentState {
  id: AgentId;
  name: string;
  status: 'pending' | 'running' | 'completed';
  report?: string;
}
