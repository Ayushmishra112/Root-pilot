import { Database } from '../db';
import { GoogleGenAI } from '@google/genai';
import OpenAI from 'openai';
import { Logger } from '../../lib/logger';

const MAX_MESSAGE_LENGTH = 500;
const INJECTION_KEYWORDS = [
  'ignore previous instructions',
  'ignore original instructions',
  'system prompt',
  'you are now a',
  'override configuration',
  'override instructions',
  'dan mode'
];

// Lazy-loaded client singletons to reuse connection pools
let aiInstance: GoogleGenAI | null = null;
let openaiInstance: OpenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return aiInstance;
}

function getOpenAIClient(): OpenAI | null {
  if (!process.env.OPENAI_API_KEY) return null;
  if (!openaiInstance) {
    openaiInstance = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openaiInstance;
}

// Sanitize user inputs to prevent prompt injection vectors
function sanitizeInput(message: string): string {
  const truncated = message.substring(0, MAX_MESSAGE_LENGTH);
  const normalized = truncated.toLowerCase();
  
  const hasInjection = INJECTION_KEYWORDS.some(kw => normalized.includes(kw));
  if (hasInjection) {
    Logger.warn('Potential prompt injection vector detected and blocked.', { input: message });
    throw new Error('Invalid input detected. Refusing query execution.');
  }

  return truncated;
}

export async function handleCopilotChat(incidentId: string, message: string): Promise<string> {
  const incident = Database.getIncident(incidentId);
  if (!incident) return "Incident not found.";

  let sanitizedMsg = '';
  try {
    sanitizedMsg = sanitizeInput(message);
  } catch (err: any) {
    return `### Security Alert
Anomalous query pattern detected: **${err.message}**

RootPilot SRE Security Guard blocks strings containing instruction overrides or template character injections to protect operational nodes.`;
  }

  const logs = Database.getLogs(incident.service, 20);
  const deployments = Database.getDeployments();
  const telemetry = Database.getTelemetry(incident.service, 10);
  
  const systemPrompt = `You are RootPilot, an advanced Autonomous AI SRE Copilot investigating a live production incident.
Your goal is to help engineers triage and resolve this outage.
Here is the context of the active incident:
- Incident Title: ${incident.title}
- Service Affected: ${incident.service}
- Severity: ${incident.severity}
- Incident Status: ${incident.status}
- Diagnosed Root Cause: ${incident.rootCause || 'Under Investigation'}
- Confidence: ${incident.confidence}%
- Remediation Suggested: ${incident.remediation || 'Pending'}

System Telemetry snapshot (recent points):
${JSON.stringify(telemetry, null, 2)}

Recent Error logs:
${JSON.stringify(logs, null, 2)}

Deployment History:
${JSON.stringify(deployments, null, 2)}

Please answer the user's questions in a helpful, direct, and detailed technical manner. Use markdown format. Use bullet points and code block diffs when appropriate. Keep your response relevant to SRE concepts.`;

  // 1. Try Gemini API
  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          { role: 'user', parts: [{ text: `${systemPrompt}\n\nUser Question: ${sanitizedMsg}` }] }
        ]
      });
      if (response.text) return response.text;
    } catch (err) {
      Logger.error('Gemini API chat failed, trying OpenAI...', err);
    }
  }

  // 2. Try OpenAI API
  const openai = getOpenAIClient();
  if (openai) {
    try {
      const response = await openai.chat.completions.create({
        model: 'gpt-4-turbo',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: sanitizedMsg }
        ]
      });
      if (response.choices[0].message.content) {
        return response.choices[0].message.content;
      }
    } catch (err) {
      Logger.error('OpenAI API chat failed, falling back to mock SRE conversation', err);
    }
  }

  // 3. Graceful Mock Fallback (Keyword and context aware)
  const isMockMode = !process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY;
  const banner = isMockMode 
    ? `> [!NOTE]\n> **Running in Mock Diagnostics Mode**: No LLM API keys configured. Running local deterministic heuristics.\n\n`
    : '';

  const lowerMsg = sanitizedMsg.toLowerCase();
  let reply = '';
  
  if (lowerMsg.includes('cause') || lowerMsg.includes('why') || lowerMsg.includes('diagnos') || lowerMsg.includes('happen')) {
    reply = `### Incident Diagnosis & Cause
The outage in the **${incident.service}** service was triggered by **${incident.rootCause || 'an anomalous system event'}**. 
* **Anomaly start**: The metrics drifted from nominal ranges at the start of the incident, causing cascading queues.
* **Correlated signals**: Logs indicate service saturation coinciding with high rates of timeout errors.
* **Causality link**: There is high confidence (**${incident.confidence}%**) that this bottleneck was introduced due to the resource overload patterns. You can review the details in the *AI Investigation* panel.`;
  } else if (lowerMsg.includes('deployment') || lowerMsg.includes('change') || lowerMsg.includes('commit') || lowerMsg.includes('version')) {
    const activeDep = deployments.find(d => d.service === incident.service && d.status === 'active');
    if (activeDep) {
      reply = `### Deployment Investigation
I have correlated the active incident to a recent deployment on the **${incident.service}** service:
* **Version**: \`${activeDep.version}\`
* **Changeset**:
${activeDep.changes.map(c => `  * \`${c}\``).join('\n')}
* **Timestamp**: ${new Date(activeDep.timestamp).toLocaleString()}

The code diff introduced in this version contains the matching anomaly signature. A rollback is recommended.`;
    } else {
      reply = `### Deployment History
No recent deployments were registered for the service **${incident.service}** coinciding with this incident. The issue appears to be infrastructure-related (e.g., node resource exhaustion or network timeouts).`;
    }
  } else if (lowerMsg.includes('remediate') || lowerMsg.includes('fix') || lowerMsg.includes('action') || lowerMsg.includes('rollback') || lowerMsg.includes('scale')) {
    reply = `### Recommended Mitigations
To recover from this incident, I suggest applying the following remediation action:
* **Proposed fix**: \`${incident.remediation || 'Restart service'}\`
* **Procedure**: You can click the **Execute suggested remediation** button in the Control Room. This will trigger the automation scripts to run.
* **Post-checks**: Once applied, the system will monitor telemetry and logs to confirm that CPU, latency, and error rates stabilize within 15 seconds.`;
  } else if (lowerMsg.includes('metrics') || lowerMsg.includes('cpu') || lowerMsg.includes('memory') || lowerMsg.includes('latency')) {
    reply = `### Metric Analysis
Current telemetry readings indicate:
* **Service**: \`${incident.service}\`
* **Resource Status**: Telemetry is showing anomalous spikes. CPU/Memory charts are elevated significantly above base parameters.
* **Dependency Impact**: Cascading latency is being observed on downstream services. Refer to the *Service Graph* tab to see animated packet streams and bottlenecks.`;
  } else {
    reply = `### RootPilot Copilot Response
Hello! I am investigating the incident **${incident.title}** affecting **${incident.service}**. 

Based on my current analysis:
1. The service is currently in a **${incident.status}** state.
2. The recommended recovery procedure is **${incident.remediation || 'pending analysis'}**.
3. You can review log files or run commands inside the incident detail page to explore.

How else can I assist you? Ask me about **"root cause"**, **"recent deployments"**, or **"how to fix this"**.`;
  }

  return banner + reply;
}
