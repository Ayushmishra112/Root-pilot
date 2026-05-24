"use client";

import React from 'react';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

/**
 * Parses inline bold text (**text**) and inline code (`text`) into safe React elements.
 * Prevents HTML escaping issues and ensures stable typography.
 * 
 * @param text Raw inline text string
 * @returns Array of React elements or plain text
 */
function parseInlineStyles(text: string): React.ReactNode[] {
  // Regex to split on bold (**text**) and code (`text`) delimiters
  const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="text-slate-100 font-bold font-mono">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={index} className="px-1 py-0.5 rounded bg-slate-900 border border-card-border text-neon-info text-[9.5px] font-mono">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export default function MarkdownRenderer({ content, className = '' }: MarkdownRendererProps) {
  if (!content) return null;

  const lines = content.split('\n');
  const renderedElements: React.ReactNode[] = [];
  
  let inCodeBlock = false;
  let codeBlockLines: string[] = [];
  let currentListItems: React.ReactNode[] = [];

  const flushList = (keyIndex: number) => {
    if (currentListItems.length > 0) {
      renderedElements.push(
        <ul key={`ul-${keyIndex}`} className="list-disc list-inside space-y-1 mb-2">
          {currentListItems}
        </ul>
      );
      currentListItems = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Check for fenced code block toggling
    if (trimmed.startsWith('```')) {
      flushList(i);
      if (inCodeBlock) {
        const codeText = codeBlockLines.join('\n');
        renderedElements.push(
          <pre key={`code-${i}`} className="block font-mono bg-slate-950 border border-card-border p-3 rounded-lg text-[9.5px] overflow-x-auto my-2.5 leading-normal text-slate-300 select-text">
            <code>{codeText}</code>
          </pre>
        );
        codeBlockLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBlockLines.push(line);
      continue;
    }

    // Skip empty lines, but map a clean layout gap
    if (trimmed === '') {
      flushList(i);
      renderedElements.push(<div key={`empty-${i}`} className="h-1.5" />);
      continue;
    }

    // Headers with leading space support
    const headerMatch = line.match(/^(\s*)(#{1,6})\s+(.*)$/);
    if (headerMatch) {
      flushList(i);
      const level = headerMatch[2].length;
      const text = headerMatch[3];
      if (level === 3) {
        renderedElements.push(
          <h4 key={i} className="text-neon-agent font-bold border-b border-slate-900 pb-1 mt-4 mb-2 uppercase tracking-wide">
            {parseInlineStyles(text)}
          </h4>
        );
      } else {
        renderedElements.push(
          <h5 key={i} className="text-slate-100 font-bold mt-3 mb-1.5 font-mono text-[10.5px]">
            {parseInlineStyles(text)}
          </h5>
        );
      }
      continue;
    }

    // List items with leading space support
    const listMatch = line.match(/^(\s*)[\*\-]\s+(.*)$/);
    if (listMatch) {
      const text = listMatch[2];
      currentListItems.push(
        <li key={`li-${i}-${text.substring(0, 16)}`} className="list-disc list-inside ml-3 mb-1 text-slate-300 leading-relaxed font-mono">
          {parseInlineStyles(text)}
        </li>
      );
      continue;
    }

    // Normal paragraph
    flushList(i);
    renderedElements.push(
      <p key={i} className="mb-1.5 leading-relaxed text-slate-300 font-mono">
        {parseInlineStyles(line)}
      </p>
    );
  }

  // Flush remaining lists at the end
  flushList(lines.length);

  return (
    <div className={`prose prose-invert prose-xs text-slate-300 max-w-none font-sans text-[10.5px] ${className}`}>
      {renderedElements}
    </div>
  );
}
