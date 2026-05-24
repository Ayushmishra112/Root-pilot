"use client";

import React from 'react';
import { Incident } from '../types';
import { ShieldAlert, RefreshCw, Undo2, CheckCircle2 } from 'lucide-react';

interface RemediationPanelProps {
  incident: Incident;
  isActive: boolean;
  onTriggerRemediation: () => Promise<void>;
  isRemediating: boolean;
  remediationMsg: string;
}

export default function RemediationPanel({
  incident,
  isActive,
  onTriggerRemediation,
  isRemediating,
  remediationMsg,
}: RemediationPanelProps) {
  return (
    <div className="flex-1 flex flex-col p-6 space-y-6 font-mono">
      <div className="bg-slate-950 border border-card-border rounded-xl p-5 space-y-4 relative overflow-hidden crt-terminal shadow-inner">
        <div className="flex items-center gap-2 relative z-10">
          <ShieldAlert className="h-[18px] w-[18px] text-neon-warning animate-pulse" />
          <h3 className="text-[10px] font-bold text-slate-200 uppercase tracking-widest">Remediation Script Engine</h3>
        </div>
        
        <p className="text-[10px] text-slate-400 leading-relaxed relative z-10">
          Select the automated mitigation command checklist to trigger a rolling rollback:
        </p>

        <div className="p-3.5 bg-slate-900 border border-slate-900 rounded-lg relative z-10">
          <span className="block text-[8px] text-slate-500 uppercase tracking-widest">Automation Action</span>
          <span className="text-[11px] font-bold text-neon-warning mt-0.5 block">
            {incident.remediation || 'Wait for diagnostics to finish.'}
          </span>
        </div>

        <div className="text-[9px] text-slate-500 space-y-1 bg-slate-900/20 p-3 rounded border border-slate-900 relative z-10">
          <span className="block font-bold text-slate-400">Mitigation Automation Script:</span>
          <div>• Fetching package registry updates...</div>
          <div>• Injecting rollback pipeline configuration...</div>
        </div>
      </div>

      {isActive ? (
        <div className="space-y-3">
          <button
            onClick={onTriggerRemediation}
            disabled={isRemediating || !incident.remediation}
            className="w-full bg-neon-warning/10 hover:bg-neon-warning/20 border border-neon-warning/20 hover:border-neon-warning text-neon-warning font-bold py-3.5 px-4 rounded-xl cursor-pointer hover:glow-warning transition-all text-xs flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isRemediating ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Undo2 className="h-4 w-4" />
            )}
            <span>EXECUTE AUTO REMEDIATION</span>
          </button>
          {remediationMsg && (
            <div className="text-[9px] text-neon-warning text-center animate-pulse">
              {remediationMsg}
            </div>
          )}
        </div>
      ) : (
        <div className="p-5 border border-neon-success/20 bg-neon-success/5 rounded-xl text-center space-y-3">
          <CheckCircle2 className="h-8 w-8 text-neon-success mx-auto fill-neon-success/15" />
          <span className="block text-xs font-bold text-neon-success tracking-wider">MITIGATION COMPLETED</span>
          <p className="text-[10px] text-slate-500 leading-normal font-mono">
            This incident has been mitigated. The deployment rollback was successfully executed, and all node telemetry parameters have returned to healthy limits.
          </p>
        </div>
      )}
    </div>
  );
}
