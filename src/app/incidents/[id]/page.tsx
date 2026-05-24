"use client";

import React, { useState, useEffect, useRef, use } from 'react';
import Link from 'next/link';
import { socket } from '@/lib/socket';
import { apiFetch } from '@/lib/api';
import ServiceGraph from '@/components/ServiceGraph';
import TelemetryChart from '@/components/TelemetryChart';
import AgentChecklist from '@/components/AgentChecklist';
import ChatPanel from '@/components/ChatPanel';
import RemediationPanel from '@/components/RemediationPanel';
import { 
  AlertTriangle, Clock, Terminal, ChevronRight,
  ShieldAlert, CheckCircle2, Circle, RefreshCw, Undo2, ArrowLeft, Download
} from 'lucide-react';
import { Incident, ChatMessage, AgentState, TelemetryPoint, AgentId } from '../../../types';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function IncidentDetail({ params }: PageProps) {
  const { id: incidentId } = use(params);

  // Core incident states
  const [incident, setIncident] = useState<Incident | null>(null);
  const [initialTelemetry, setInitialTelemetry] = useState<TelemetryPoint[]>([]);
  const [logs, setLogs] = useState<{ id: string; text: string; level: string }[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [activeTab, setActiveTab] = useState<'agents' | 'chat' | 'remediation' | 'postmortem'>('agents');
  const [selectedAgent, setSelectedAgent] = useState<AgentId>('log');
  
  // Loading and action states
  const [isLoading, setIsLoading] = useState(true);
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [isRemediating, setIsRemediating] = useState(false);
  const [remediationMsg, setRemediationMsg] = useState('');
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Maintain dynamic incident state in a ref to avoid socket listener tearing down on change
  const incidentRef = useRef<Incident | null>(null);
  useEffect(() => {
    incidentRef.current = incident;
  }, [incident]);

  // Mitigation timeout reference
  const remediationTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => {
    return () => {
      if (remediationTimeoutRef.current) {
        clearTimeout(remediationTimeoutRef.current);
      }
    };
  }, []);

  // Agent checklist state
  const [agents, setAgents] = useState<AgentState[]>([
    { id: 'log', name: 'Log Analysis Agent', status: 'pending' },
    { id: 'metrics', name: 'Metrics Analysis Agent', status: 'pending' },
    { id: 'deployment', name: 'Deployment Correlation Agent', status: 'pending' },
    { id: 'root_cause', name: 'Root Cause Agent', status: 'pending' },
    { id: 'recommendation', name: 'Recommendation Agent', status: 'pending' }
  ]);

  const scenarioType = React.useMemo(() => {
    if (!incident) return undefined;
    if (incident.scenario) return incident.scenario;
    const title = incident.title.toLowerCase();
    if (title.includes('db') || title.includes('query')) return 'db_latency';
    if (title.includes('memory') || title.includes('heap')) return 'memory_leak';
    if (title.includes('redis') || title.includes('cache')) return 'cache_stampede';
    if (title.includes('network') || title.includes('partition')) return 'network_partition';
    return undefined;
  }, [incident]);



  // Fetch initial incident details
  const fetchIncidentDetails = async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const res = await apiFetch(`/api/incidents/${incidentId}`);
      const data = await res.json();
      setIncident(data.incident);
      setInitialTelemetry(data.telemetry || []);
      
      // Setup initial application logs
      if (data.logs) {
        setLogs(data.logs.map((l: any) => ({
          id: l.id || `log-${l.timestamp}-${Math.random()}`,
          text: `[${new Date(l.timestamp).toLocaleTimeString()}] [${l.level.toUpperCase()}] ${l.message}`,
          level: l.level
        })));
      }

      // Setup chat history
      if (data.chatHistory) {
        setChatMessages(data.chatHistory);
      }

      // Initialize agent states if reports are available (avoiding direct state mutations)
      const incidentObj = data.incident as Incident;
      if (incidentObj.reports) {
        setAgents(agents.map(agent => ({
          ...agent,
          status: 'completed',
          report: incidentObj.reports?.[agent.id] || ''
        })));
      }
    } catch (err: any) {
      console.error('Failed to load incident detail page:', err);
      setFetchError(err.message || 'Failed to load SRE Command Room details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchIncidentDetails();
  }, [incidentId]);

  // WebSockets live streaming listeners bound strictly to incidentId using React refs
  useEffect(() => {
    if (!incidentId) return;

    // Join the specific room for this incident on the backend
    const joinRoom = () => {
      socket.emit('join-incident', incidentId);
      console.log(`Joined incident room: ${incidentId}`);
    };

    joinRoom();
    socket.on('connect', joinRoom);

    // 1. Generic application logs stream handler
    const handleLogs = (newLogs: any[]) => {
      const activeInc = incidentRef.current;
      if (!activeInc) return;

      const matchedLogs = newLogs
        .filter(l => l.service === activeInc.service || l.service === 'postgres-db' || l.service === 'api-gateway')
        .map(l => ({
          id: l.id || `log-${l.timestamp}-${Math.random()}`,
          text: `[${new Date(l.timestamp).toLocaleTimeString()}] [${l.level.toUpperCase()}] ${l.message}`,
          level: l.level
        }));
      
      if (matchedLogs.length > 0) {
        setLogs(prev => [...prev, ...matchedLogs].slice(-100));
      }
    };

    // 2. Agent step logger handler
    const handleAgentLog = (data: { incidentId: string; entry: { agent: string; message: string; timestamp: number } }) => {
      if (data.incidentId !== incidentId) return;
      const formatMsg = `[${new Date(data.entry.timestamp).toLocaleTimeString()}] [AI] [${data.entry.agent.toUpperCase()}] ${data.entry.message}`;
      setLogs(prev => [
        ...prev,
        {
          id: `agent-log-${data.entry.timestamp}-${Math.random()}`,
          text: formatMsg,
          level: 'agent'
        }
      ].slice(-100));
    };

    // 3. Agent status update handler
    const handleAgentStatus = (data: { 
      incidentId: string; 
      agent: AgentId; 
      status: 'pending' | 'running' | 'completed'; 
      report?: string;
      confidence?: number;
      rootCause?: string;
    }) => {
      if (data.incidentId !== incidentId) return;
      
      setAgents(prev => 
        prev.map(a => 
          a.id === data.agent 
            ? { ...a, status: data.status, report: data.report || a.report } 
            : a
        )
      );

      if (data.status === 'running' || data.status === 'completed') {
        setSelectedAgent(data.agent);
      }
    };

    // 4. Incident diagnosed completed handler
    const handleIncidentDiagnosed = (data: { incidentId: string; confidence: number; rootCause: string; remediation: string }) => {
      if (data.incidentId !== incidentId) return;
      setIncident(prev => {
        if (!prev) return null;
        return {
          ...prev,
          confidence: data.confidence,
          rootCause: data.rootCause,
          remediation: data.remediation
        };
      });

      // Securely fetch postmortem templates (adding catch blocks to trap unhandled promise rejects)
      apiFetch(`/api/incidents/${incidentId}`)
        .then(res => res.json())
        .then(resData => {
          if (resData.incident && resData.incident.postmortem) {
            setIncident(prev => prev ? { ...prev, postmortem: resData.incident.postmortem } : null);
          }
        })
        .catch(err => {
          console.error('Failed to sync postmortem updates dynamically:', err);
        });
    };

    // 5. Incident resolved handler
    const handleIncidentResolved = (data: { incidentId: string; resolvedAt: number }) => {
      if (data.incidentId !== incidentId) return;
      setIncident(prev => {
        if (!prev) return null;
        return {
          ...prev,
          status: 'resolved',
          resolvedAt: data.resolvedAt,
          remediationStatus: 'applied'
        };
      });
      setLogs(prev => [
        ...prev,
        {
          id: `resolved-${data.resolvedAt}`,
          text: `[${new Date(data.resolvedAt).toLocaleTimeString()}] [SYSTEM] Recovery mitigation success. Telemetry returning to healthy parameters.`,
          level: 'system'
        }
      ].slice(-100));
    };

    // 6. SRE Copilot chat message handler
    const handleChatMessage = (msg: ChatMessage & { incidentId: string }) => {
      if (msg.incidentId !== incidentId) return;
      setChatMessages(prev => {
        if (prev.find(m => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    };

    // Bind event callbacks
    socket.on('logs', handleLogs);
    socket.on('agent-log', handleAgentLog);
    socket.on('agent-status', handleAgentStatus);
    socket.on('incident-diagnosed', handleIncidentDiagnosed);
    socket.on('incident-resolved', handleIncidentResolved);
    socket.on('chat-message', handleChatMessage);

    // Unbind listeners cleanly on unmount
    return () => {
      // Leave the specific room for this incident on the backend
      socket.emit('leave-incident', incidentId);
      socket.off('connect', joinRoom);

      socket.off('logs', handleLogs);
      socket.off('agent-log', handleAgentLog);
      socket.off('agent-status', handleAgentStatus);
      socket.off('incident-diagnosed', handleIncidentDiagnosed);
      socket.off('incident-resolved', handleIncidentResolved);
      socket.off('chat-message', handleChatMessage);
    };
  }, [incidentId]);

  const sendChatMessage = async (userMessage: string) => {
    if (isSendingChat) return;
    setIsSendingChat(true);

    try {
      await apiFetch(`/api/incidents/${incidentId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ message: userMessage }),
      });
    } catch (err: any) {
      console.error(err);
      // Append warning message to terminal screen locally
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        incidentId,
        sender: 'system',
        message: `### Connection Error\nFailed to dispatch prompt to SRE Copilot. Please confirm server ports are active.`,
        timestamp: Date.now()
      };
      setChatMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsSendingChat(false);
    }
  };

  const triggerRemediation = async () => {
    if (!incident || isRemediating) return;
    setIsRemediating(true);
    setRemediationMsg('Connecting to infrastructure APIs. Initiating deployment rollback...');

    try {
      await apiFetch(`/api/incidents/${incidentId}/remediate`, {
        method: 'POST',
        body: JSON.stringify({ action: incident.remediationAction || 'rollback_payment' }),
      });
      setRemediationMsg('Mitigation script triggered. Waiting for container telemetry nodes to heal (15s)...');
      remediationTimeoutRef.current = setTimeout(() => {
        setIsRemediating(false);
        setRemediationMsg('');
      }, 3000);
    } catch (err: any) {
      console.error(err);
      setRemediationMsg(`Failed to apply remediation: ${err.message}`);
      setIsRemediating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center font-mono text-xs text-slate-500 gap-3 py-24">
        <RefreshCw className="h-6 w-6 animate-spin text-neon-info" />
        <span>Synchronizing with SRE Command Room nodes...</span>
      </div>
    );
  }

  if (fetchError || !incident) {
    return (
      <div className="flex-1 p-8 text-center font-mono text-xs text-slate-500 max-w-xl mx-auto space-y-4">
        <ShieldAlert className="h-10 w-10 text-neon-danger mx-auto animate-pulse" />
        <h2 className="text-sm font-bold text-slate-200 uppercase">Outage Command Node Offline</h2>
        <p>{fetchError || 'The incident ID requested does not match database records.'}</p>
        <div className="flex justify-center gap-4">
          <Link href="/" className="inline-flex items-center gap-1.5 text-neon-info hover:underline font-bold">
            <ArrowLeft className="h-3.5 w-3.5" /> Overview
          </Link>
          <button 
            onClick={fetchIncidentDetails}
            className="text-neon-success hover:underline font-bold cursor-pointer flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> RECONNECT
          </button>
        </div>
      </div>
    );
  }

  const isActive = incident.status === 'active';

  return (
    <div className="flex-1 flex flex-col relative z-10">
      {/* 1. Incident Details Bar */}
      <div className="border-b border-slate-900/80 bg-slate-950/40 backdrop-blur-md px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <Link href="/" className="text-slate-400 hover:text-slate-200 transition-colors p-1 rounded-lg hover:bg-slate-900 border border-transparent hover:border-card-border">
                <ArrowLeft className="h-[18px] w-[18px]" />
              </Link>
              <span className={`px-2.5 py-0.5 rounded-full font-mono font-bold text-[8px] border uppercase flex items-center gap-1.5 ${isActive ? 'border-neon-danger/30 text-neon-danger bg-neon-danger/5 glow-danger' : 'border-neon-success/30 text-neon-success bg-neon-success/5'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'led-danger' : 'led-success'}`}></span>
                {incident.status}
              </span>
              <span className={`px-2.5 py-0.5 rounded-full font-mono text-[8px] border font-bold uppercase ${
                incident.severity === 'critical' ? 'border-neon-danger/25 text-neon-danger bg-neon-danger/5' : 
                incident.severity === 'high' ? 'border-neon-warning/25 text-neon-warning bg-neon-warning/5' : 
                'border-neon-info/25 text-neon-info bg-neon-info/5'
              }`}>
                {incident.severity}
              </span>
              <span className="text-[10px] font-mono text-slate-500 uppercase">
                NODE_TARGET: <span className="text-slate-200 font-bold">{incident.service}</span>
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-slate-100">{incident.title}</h2>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed font-mono">{incident.description}</p>
          </div>

          <div className="flex items-center gap-4 bg-slate-950/80 border border-card-border p-3 rounded-xl font-mono text-xs shadow-sm">
            <div className="border-r border-slate-900 pr-4 text-center md:text-left">
              <span className="block text-[8px] text-slate-500 uppercase tracking-widest">Investigating SLA</span>
              <span className="font-bold text-slate-200 text-[10px] mt-0.5 block">
                {isActive ? (
                  <span className="text-neon-danger animate-pulse">ACTIVE ALERTS</span>
                ) : (
                  <span className="text-neon-success">RESOLVED</span>
                )}
              </span>
            </div>
            <div className="text-center md:text-left">
              <span className="block text-[8px] text-slate-500 uppercase tracking-widest">AI Confidence</span>
              <span className={`font-bold text-[10px] mt-0.5 block ${incident.confidence > 80 ? 'text-neon-success' : incident.confidence > 50 ? 'text-neon-warning' : 'text-slate-500'}`}>
                {incident.confidence > 0 ? `${incident.confidence}%` : 'SCANNING...'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Workspace grid */}
      <div className="flex-1 max-w-7xl mx-auto w-full p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: Dependency graph & streaming charts */}
        <div className="lg:col-span-7 space-y-6 flex flex-col">
          {/* Dependency Topology Canvas */}
          <ServiceGraph scenarioType={scenarioType} isResolved={!isActive} />

          {/* High Frequency Telemetry chart */}
          <TelemetryChart service={incident.service} initialTelemetry={initialTelemetry} />

          {/* SRE Event Logs Terminal */}
          <div className="p-4 rounded-xl bg-slate-950 border border-card-border font-mono text-xs crt-terminal flex flex-col h-48 shadow-inner">
            <div className="flex items-center justify-between pb-2 border-b border-slate-900 mb-2.5 text-slate-500 text-[9px] uppercase tracking-wider">
              <span className="flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5 text-neon-info" /> Incident Triage Console</span>
              <span>Buffer size: {logs.length}/100</span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5 scrollbar-thin text-slate-400 select-text pr-2 leading-relaxed">
              {logs.length === 0 ? (
                <div className="text-slate-600 text-[9px] italic">Console stream listening for logs...</div>
              ) : (
                logs.map((log) => {
                  let color = 'text-slate-400';
                  if (log.level === 'error') color = 'text-neon-danger';
                  else if (log.level === 'warn') color = 'text-neon-warning';
                  else if (log.level === 'agent') color = 'text-neon-agent';
                  else if (log.level === 'system') color = 'text-neon-success';
                  
                  return (
                    <div key={log.id} className={`${color} text-[10px]`}>
                      {log.text}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: AI Agent checklist, chat & remediation operations */}
        <div className="lg:col-span-5 flex flex-col border border-card-border bg-card rounded-xl overflow-hidden h-[660px]">
          
          {/* Tab Selection */}
          <div className="flex border-b border-card-border bg-slate-950 font-mono text-[10px] tracking-wider">
            <button
              onClick={() => setActiveTab('agents')}
              className={`flex-1 py-3.5 text-center border-b-2 font-bold cursor-pointer transition-all ${activeTab === 'agents' ? 'border-neon-agent text-neon-agent bg-slate-900/40' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
            >
              INVESTIGATION
            </button>
            <button
              onClick={() => setActiveTab('chat')}
              className={`flex-1 py-3.5 text-center border-b-2 font-bold cursor-pointer transition-all ${activeTab === 'chat' ? 'border-neon-info text-neon-info bg-slate-900/40' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
            >
              AI COPILOT
            </button>
            <button
              onClick={() => setActiveTab('remediation')}
              className={`flex-1 py-3.5 text-center border-b-2 font-bold cursor-pointer transition-all ${activeTab === 'remediation' ? 'border-neon-warning text-neon-warning bg-slate-900/40' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
            >
              MITIGATIONS
            </button>
            <button
              onClick={() => setActiveTab('postmortem')}
              disabled={!incident.postmortem}
              className={`flex-1 py-3.5 text-center border-b-2 font-bold cursor-pointer transition-all disabled:opacity-30 disabled:cursor-not-allowed ${activeTab === 'postmortem' ? 'border-neon-success text-neon-success bg-slate-900/40' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
            >
              POSTMORTEM
            </button>
          </div>

          {/* TAB 1: AI Agent Checklist */}
          {activeTab === 'agents' && (
            <AgentChecklist 
              agents={agents} 
              selectedAgent={selectedAgent} 
              setSelectedAgent={setSelectedAgent} 
            />
          )}

          {/* TAB 2: AI Copilot Chat panel */}
          {activeTab === 'chat' && (
            <ChatPanel 
              chatMessages={chatMessages} 
              onSendMessage={sendChatMessage} 
              isSendingChat={isSendingChat} 
            />
          )}

          {/* TAB 3: Remediation operations control */}
          {activeTab === 'remediation' && (
            <RemediationPanel 
              incident={incident} 
              isActive={isActive} 
              onTriggerRemediation={triggerRemediation} 
              isRemediating={isRemediating} 
              remediationMsg={remediationMsg} 
            />
          )}

          {/* TAB 4: RCA Postmortem Viewer */}
          {activeTab === 'postmortem' && incident.postmortem && (
            <div className="flex-1 flex flex-col p-5 overflow-hidden">
              <div className="flex justify-between items-center pb-3 border-b border-slate-900 mb-3.5 font-mono text-[9px] text-slate-500 uppercase tracking-widest">
                <span>RCA Postmortem Document</span>
                <button className="text-neon-info hover:text-slate-100 flex items-center gap-1 cursor-pointer transition-colors" onClick={() => window.print()}>
                  <Download className="h-3.5 w-3.5" /> PDF
                </button>
              </div>

              <div className="flex-1 bg-slate-950 border border-card-border rounded-xl p-5 overflow-y-auto select-text space-y-4 text-[10.5px] font-sans shadow-inner print-area">
                
                <div className="space-y-1.5 border-b border-slate-900 pb-3">
                  <h4 className="font-mono text-[10px] font-bold text-neon-success uppercase tracking-wider">1. Incident Summary</h4>
                  <p className="text-slate-300 leading-relaxed font-mono text-[10px]">{incident.postmortem.summary}</p>
                </div>

                <div className="space-y-2 border-b border-slate-900 pb-3 font-mono text-[9px]">
                  <h4 className="font-mono text-[10px] font-bold text-neon-success uppercase tracking-wider">2. Timeline of Events</h4>
                  <div className="space-y-1.5 border-l border-slate-800 pl-3.5 ml-2.5">
                    {incident.postmortem.timeline.map((event, idx) => (
                      <div key={`timeline-${idx}-${event.substring(0, 16)}`} className="relative">
                        <span className="absolute -left-[19px] top-1.5 h-1.5 w-1.5 rounded-full bg-neon-success shadow-[0_0_4px_var(--success)]"></span>
                        <div className="text-slate-400">{event}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 border-b border-slate-900 pb-3">
                  <h4 className="font-mono text-[10px] font-bold text-neon-success uppercase tracking-wider">3. Root Cause Diagnosis</h4>
                  <p className="text-slate-300 leading-relaxed font-mono text-[9.5px]">{incident.postmortem.rootCause}</p>
                </div>

                <div className="space-y-1.5 border-b border-slate-900 pb-3">
                  <h4 className="font-mono text-[10px] font-bold text-neon-success uppercase tracking-wider">4. Customer Impact</h4>
                  <p className="text-slate-300 leading-relaxed font-mono text-[10px]">{incident.postmortem.impact}</p>
                </div>

                <div className="space-y-1.5 border-b border-slate-900 pb-3">
                  <h4 className="font-mono text-[10px] font-bold text-neon-success uppercase tracking-wider">5. Actionable Resolution</h4>
                  <p className="text-slate-300 leading-relaxed font-mono text-[10px]">{incident.postmortem.resolution}</p>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-mono text-[10px] font-bold text-neon-success uppercase tracking-wider">6. Preventive Actions</h4>
                  <div className="text-slate-300 space-y-1.5 font-mono text-[9.5px]">
                    {incident.postmortem.preventive.split('\n').map((line, idx) => (
                      <div key={idx}>{line}</div>
                    ))}
                  </div>
                </div>

              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
