"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { socket } from '@/lib/socket';
import { apiFetch } from '@/lib/api';
import { Terminal, RefreshCw, Activity } from 'lucide-react';

/**
 * Isolated UTC Clock component.
 * Limits state-driven re-renders to this sub-tree alone.
 */
function UtcClock() {
  const [time, setTime] = useState<string>('');

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setTime(now.toISOString().replace('T', ' ').substring(0, 19) + ' UTC');
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="hidden sm:flex items-center gap-2 bg-slate-900/60 border border-card-border px-3 py-1.5 rounded-md font-mono text-xs text-slate-300">
      <Terminal className="h-3.5 w-3.5 text-slate-500" />
      <span>{time || 'SYS TIMER CLOCK'}</span>
    </div>
  );
}

export default function Header() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    setMounted(true);
    setIsConnected(socket.connected);

    // Safely initiate socket connection on client mount
    if (!socket.connected) {
      socket.connect();
    }

    // Socket connection listeners
    function onConnect() {
      setIsConnected(true);
    }
    function onDisconnect() {
      setIsConnected(false);
    }
    function onConnectError(err: Error) {
      console.error('Socket.IO Connection Error:', err);
    }

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
    };
  }, []);

  const handleReset = async () => {
    setIsResetting(true);
    try {
      const res = await apiFetch('/api/simulator/reset', {
        method: 'POST',
      });
      if (res.ok) {
        // Safe router transition instead of window.location.href
        router.push('/');
      }
    } catch (err) {
      console.error('Failed to reset simulator:', err);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <header className="border-b border-card-border bg-card/80 backdrop-blur-md sticky top-0 z-50 px-6 py-3 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-neon-info/10 border border-neon-info/20 text-neon-info">
            <Activity className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-100 flex items-center gap-1.5">
              Root<span className="text-neon-info">Pilot</span>
            </h1>
            <p className="text-[10px] font-mono text-slate-400 tracking-wider uppercase">Autonomous SRE Copilot</p>
          </div>
        </Link>
      </div>

      <div className="flex items-center gap-6">
        {/* SRE Clock (Isolated subcomponent to optimize re-renders) */}
        <UtcClock />

        {/* Live Socket Status LED */}
        <div className="flex items-center gap-2 bg-slate-900/60 border border-card-border px-3 py-1.5 rounded-md font-mono text-xs">
          <span className={`h-2 w-2 rounded-full ${mounted && isConnected ? 'led-success' : 'led-danger'}`}></span>
          <span className="text-slate-400">WS LINK:</span>
          <span className={mounted && isConnected ? 'text-neon-success' : 'text-neon-danger'}>
            {mounted && isConnected ? 'ONLINE' : 'OFFLINE'}
          </span>
        </div>

        {/* Global Reset Trigger */}
        <button
          onClick={handleReset}
          disabled={isResetting}
          className="flex items-center gap-2 bg-slate-950 hover:bg-slate-900 border border-card-border text-slate-300 hover:text-slate-100 text-xs px-3 py-1.5 rounded-md cursor-pointer hover:glow-info transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isResetting ? 'animate-spin' : ''}`} />
          <span>{isResetting ? 'WIPING...' : 'RESET SIMULATOR'}</span>
        </button>
      </div>
    </header>
  );
}
