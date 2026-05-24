"use client";

import React from 'react';
import { AgentState, AgentId } from '../types';
import MarkdownRenderer from './MarkdownRenderer';
import { 
  CheckCircle2, RefreshCw, Circle, ChevronRight, Activity 
} from 'lucide-react';

interface AgentChecklistProps {
  agents: AgentState[];
  selectedAgent: AgentId;
  setSelectedAgent: (id: AgentId) => void;
}

export default function AgentChecklist({ agents, selectedAgent, setSelectedAgent }: AgentChecklistProps) {
  const selectedAgentData = agents.find(a => a.id === selectedAgent);

  return (
    <div className="flex-1 flex flex-col p-4 overflow-hidden">
      {/* checklist elements */}
      <div className="space-y-2 border-b border-slate-900 pb-4 mb-4 font-mono text-xs">
        {agents.map((agent) => {
          const isRunning = agent.status === 'running';
          const isCompleted = agent.status === 'completed';
          
          return (
            <button
              key={agent.id}
              onClick={() => isCompleted && setSelectedAgent(agent.id)}
              disabled={!isCompleted}
              className={`w-full flex items-center justify-between p-3 rounded-lg border text-left transition-all ${
                selectedAgent === agent.id && isCompleted 
                  ? 'bg-slate-900 border-neon-agent text-neon-agent' 
                  : isCompleted 
                    ? 'bg-slate-950/40 border-card-border hover:border-slate-800 text-slate-300 cursor-pointer shadow-sm' 
                    : isRunning 
                      ? 'bg-neon-agent/5 border-neon-agent/30 text-slate-200 animate-pulse' 
                      : 'bg-slate-950/20 border-slate-900 text-slate-600 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {isCompleted ? (
                  <CheckCircle2 className="h-4 w-4 text-neon-success fill-neon-success/15" />
                ) : isRunning ? (
                  <RefreshCw className="h-4 w-4 text-neon-agent animate-spin" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-900" />
                )}
                <span className="font-bold">{agent.name}</span>
              </div>
              {isCompleted && (
                <span className="text-[9px] text-neon-agent underline flex items-center gap-1">
                  Report <ChevronRight className="h-3 w-3" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected agent detail logs */}
      <div className="flex-1 bg-slate-950 border border-card-border rounded-xl p-4 overflow-y-auto select-text shadow-inner">
        {selectedAgentData && selectedAgentData.report ? (
          <MarkdownRenderer content={selectedAgentData.report} />
        ) : (
          <div className="h-full flex flex-col items-center justify-center font-mono text-[10px] text-slate-600 text-center space-y-2">
            <Activity className="h-6 w-6 text-slate-900 animate-pulse" />
            <span>Select a completed checkpoint above to view the analysis dataset.</span>
          </div>
        )}
      </div>
    </div>
  );
}
