"use client";

import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage } from '../types';
import { ShieldAlert, RefreshCw, Send } from 'lucide-react';
import MarkdownRenderer from './MarkdownRenderer';

interface ChatPanelProps {
  chatMessages: ChatMessage[];
  onSendMessage: (message: string) => Promise<void>;
  isSendingChat: boolean;
}

export default function ChatPanel({ chatMessages, onSendMessage, isSendingChat }: ChatPanelProps) {
  const [input, setInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom when messages update
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isSendingChat) return;

    const query = input;
    setInput('');
    await onSendMessage(query);
  };

  const handleShortcutClick = (text: string) => {
    setInput(text);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-slate-950">
      
      {/* Messages Feed */}
      <div className="flex-1 p-4 overflow-y-auto space-y-4 select-text">
        {chatMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center font-mono text-center max-w-xs mx-auto space-y-2">
            <ShieldAlert className="h-7 w-7 text-neon-info animate-pulse" />
            <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">RootPilot SRE Assistant</span>
            <p className="text-[9.5px] text-slate-500 leading-normal">
              Ask questions about this outage. Shortcuts: <br />
              <button 
                type="button" 
                onClick={() => handleShortcutClick('What is the root cause?')}
                className="text-neon-info hover:underline cursor-pointer font-bold inline mt-1"
              >
                "What is the root cause?"
              </button> or <br />
              <button 
                type="button" 
                onClick={() => handleShortcutClick('What changed in the last deployment?')}
                className="text-neon-info hover:underline cursor-pointer font-bold inline"
              >
                "What changed in the last deployment?"
              </button>
            </p>
          </div>
        ) : (
          chatMessages.map((msg) => {
            const isUser = msg.sender === 'user';
            
            return (
              <div 
                key={msg.id}
                className={`flex flex-col max-w-[85%] font-mono text-[10px] ${isUser ? 'ml-auto items-end' : 'mr-auto items-start'}`}
              >
                <span className="text-[8px] text-slate-500 mb-1">
                  {isUser ? 'SRE_OPERATOR' : 'ROOTPILOT_AGENT'} - {new Date(msg.timestamp).toLocaleTimeString()}
                </span>
                <div 
                  className={`p-3 rounded-xl border leading-relaxed ${
                    isUser 
                      ? 'bg-slate-900 border-card-border text-slate-200 rounded-tr-none' 
                      : 'bg-card border-neon-info/15 text-slate-300 rounded-tl-none hover:border-neon-info/20 shadow-sm'
                  }`}
                >
                  <MarkdownRenderer content={msg.message} />
                </div>
              </div>
            );
          })
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Input controls */}
      <form onSubmit={handleSubmit} className="border-t border-slate-900 p-3 flex gap-2 bg-slate-900/40 backdrop-blur-sm">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask copilot details about logs, metrics, or deployments..."
          disabled={isSendingChat}
          className="flex-1 bg-slate-950 border border-card-border rounded-lg px-3.5 py-2.5 text-[10px] font-mono text-slate-200 focus:outline-none focus:glow-info focus:border-neon-info/30 placeholder-slate-600 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!input.trim() || isSendingChat}
          className="bg-neon-info/10 hover:bg-neon-info/20 border border-neon-info/20 hover:border-neon-info text-neon-info px-4 py-2.5 rounded-lg cursor-pointer transition-all disabled:opacity-30 disabled:cursor-not-allowed"
        >
          {isSendingChat ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </button>
      </form>
    </div>
  );
}
