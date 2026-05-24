# RootPilot: Autonomous AI SRE Copilot

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Testing: Vitest](https://img.shields.io/badge/Testing-Vitest-brightgreen.svg)](#running-unit-tests)
[![Framework: Next.js 16](https://img.shields.io/badge/Framework-Next.js%2016-black.svg)](https://nextjs.org/)

**RootPilot** is an autonomous AI Site Reliability Engineering (SRE) copilot designed to help engineering teams detect, investigate, triage, and resolve production incidents. 

By continuously monitoring simulated service telemetry, streaming system logs, tracking deployment events, and rendering visual dependency graphs, RootPilot acts as an interactive command room during outages, finding probable root causes and issuing recommendations in seconds.

---

## Key Features

1. **Operations Overview**: A premium, real-time glassmorphic dashboard showcasing overall system health, active incidents, and latency/error-rate/CPU graphs.
2. **Interactive Service Topology**: An animated dependency graph visualization illustrating service status, tracing real-time request paths, and highlighting flowing failure propagation.
3. **Multi-Agent SRE Triage**: Automated investigations driven by specialized AI agents:
   - **Log Agent**: Scans service errors, stack traces, and warning anomalies.
   - **Metrics Agent**: Correlates spikes in CPU, memory saturation, and database pools.
   - **Deployment Agent**: Scrapes recent releases and inspects Git code diff commits.
   - **RCA Specialist**: Assembles causality graphs to compute root-cause confidence.
4. **Actionable Remediation**: Safe rollback commands, replica scaling, and network reconnect controls to immediately recover degraded nodes.
5. **Interactive Diagnostic Chat**: Direct SRE-to-Copilot dialogue to ask queries or run system commands in isolated mode.
6. **One-Click Postmortems**: Generates structured markdown postmortems outlining root causes, timelines, and preventative items.

---

## System Architecture

```mermaid
graph TD
  A[Next.js 16 Web Dashboard] <-->|HTTP REST / Socket.IO| B[Express.js Server :3001]
  B -->|Simulates Anomaly Ingestion| C[Telemetry & Incident Simulator]
  B -->|Cache Operations / Data Queue| D[In-Memory DB / Debounced Async Writer]
  D <-->|State Storage| E[db.json]
  B <-->|Orchestrates Pipeline| F[SRE Agent Coordinator]
  F -->|Structured Queries| G[LLM / Gemini or OpenAI Provider]
  F -->|Fallback Modes| H[Predefined Diagnostics Engine]
```

---

## Directory Structure

```
Root-Pilot/
├── src/
│   ├── app/                 # Next.js App Router Page Layouts
│   │   ├── page.tsx         # Operations Dashboard
│   │   └── incidents/[id]/  # SRE Incident Command Room
│   ├── components/          # Reusable Glassmorphic Components
│   │   ├── ServiceGraph.tsx # Animated SVG Topology
│   │   ├── TelemetryChart.tsx
│   │   ├── ChatPanel.tsx    # Copilot Chat
│   │   └── ...
│   ├── backend/             # Express.js backend services
│   │   ├── db.ts            # Debounced async database queue
│   │   ├── server.ts        # Express server, CORS & Token auth
│   │   ├── simulator.ts     # Telemetry Tick Generator
│   │   └── agents/          # AI SRE Reasoning Agents
│   ├── types/               # Shared Type Registry definitions
│   └── lib/                 # Loggers, API clients, and constants
├── public/                  # Static assets and fonts
├── package.json             # Scripts and packages manifest
└── next.config.ts           # Next.js 16 Security and Headers configs
```

---

## Quick Start Setup

### 1. Configure Environments
Create a `.env` file in the root directory by copying the template:
```bash
cp .env.example .env
```
Provide your LLM credentials (optional):
- **GEMINI_API_KEY**: Enables Gemini SRE reasoning.
- **OPENAI_API_KEY**: Enables OpenAI SRE reasoning.
*If neither key is provided, the platform automatically triggers high-fidelity fallback diagnostic pipelines.*

### 2. Run Development Servers
Install dependencies and boot up both the Next.js frontend and Express.js backend concurrently:
```bash
npm install
npm run dev
```
- **Web Dashboard**: Access at [http://localhost:3000](http://localhost:3000)
- **API Backend**: Listening on [http://localhost:3001](http://localhost:3001)

---

## Running Unit Tests

The backend database write queues and SRE report generators are fully covered with unit tests using **Vitest**:
```bash
# Run test suite once
npm run test

# Run tests in active watch mode
npx vitest
```

## Security Policy

- **Token Protection**: All mutating API actions (remediations, chat dispatches, scenario triggers) require a `Bearer` token gate header.
- **Production Secret Configuration**: Ensure to configure custom, secure values for `API_TOKEN` and `NEXT_PUBLIC_API_TOKEN` in your server/client environment variables. Leaving them as default values exposes mutating routes to anyone inspecting the frontend JavaScript bundles.
- **Response Headers**: Express and Next.js disable `x-powered-by` signature tags, denying frames-embedding (`X-Frame-Options: DENY`) to block clickjacking, and enforce strict Content-Security-Policy (CSP) headers.
