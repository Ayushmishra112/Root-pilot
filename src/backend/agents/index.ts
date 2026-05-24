import { Database } from '../db';
import { Incident, AgentLog } from '../../types';
import { Server } from 'socket.io';
import { 
  getLogAgentReport, getMetricsAgentReport, getDeploymentAgentReport, 
  getRootCauseReport, getRecommendationReport, generateRcaPostmortem 
} from './reports';
import { Logger } from '../../lib/logger';

let ioInstance: Server | null = null;

export { handleCopilotChat } from './copilot';

export function setAgentsIo(io: Server) {
  ioInstance = io;
}

function broadcastAgentEvent(incidentId: string, event: string, data: any) {
  if (ioInstance) {
    ioInstance.to(`incident:${incidentId}`).emit(event, data);
  }
}

// Orchestrator loop for multi-agent diagnostic run
export async function runMultiAgentInvestigation(incidentId: string, scenarioType: string): Promise<void> {
  const incident = Database.getIncident(incidentId);
  if (!incident) return;

  const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));
  const fullLogs: AgentLog[] = [];

  const logAgentProgress = (agentName: string, message: string) => {
    const entry: AgentLog = {
      agent: agentName,
      message,
      timestamp: Date.now(),
    };
    fullLogs.push(entry);
    
    const updatedInc = Database.getIncident(incidentId);
    if (updatedInc) {
      Database.updateIncident(incidentId, {
        agentsLog: [...updatedInc.agentsLog, entry]
      });
    }

    broadcastAgentEvent(incidentId, 'agent-log', { incidentId, entry });
  };

  try {
    // Step 1: Log Analysis Agent
    broadcastAgentEvent(incidentId, 'agent-status', { incidentId, agent: 'log', status: 'running' });
    logAgentProgress('Log Analysis Agent', 'Initializing log scanner. Fetching recent events for all microservices...');
    await sleep(1500);
    logAgentProgress('Log Analysis Agent', 'Scanning service query paths and tracing exception profiles...');
    await sleep(1500);
    
    const logReport = getLogAgentReport(scenarioType);
    logAgentProgress('Log Analysis Agent', `Completed analysis: ${logReport.summary}`);
    broadcastAgentEvent(incidentId, 'agent-status', { incidentId, agent: 'log', status: 'completed', report: logReport.detail });
    await sleep(1000);

    // Step 2: Metrics Analysis Agent
    broadcastAgentEvent(incidentId, 'agent-status', { incidentId, agent: 'metrics', status: 'running' });
    logAgentProgress('Metrics Analysis Agent', 'Loading telemetry timeseries snapshots for the last 30 minutes...');
    await sleep(1500);
    logAgentProgress('Metrics Analysis Agent', 'Calculating anomaly deviation matrices and checking system limits...');
    await sleep(1500);
    
    const metricsReport = getMetricsAgentReport(scenarioType);
    logAgentProgress('Metrics Analysis Agent', `Completed analysis: ${metricsReport.summary}`);
    broadcastAgentEvent(incidentId, 'agent-status', { incidentId, agent: 'metrics', status: 'completed', report: metricsReport.detail });
    await sleep(1000);

    // Step 3: Deployment Correlation Agent
    broadcastAgentEvent(incidentId, 'agent-status', { incidentId, agent: 'deployment', status: 'running' });
    logAgentProgress('Deployment Correlation Agent', 'Querying git commit logs and recent continuous integration events...');
    await sleep(1500);
    logAgentProgress('Deployment Correlation Agent', 'Mapping performance regressions to active environment deployments...');
    await sleep(1500);
    
    const deploymentReport = getDeploymentAgentReport(scenarioType);
    logAgentProgress('Deployment Correlation Agent', `Completed analysis: ${deploymentReport.summary}`);
    broadcastAgentEvent(incidentId, 'agent-status', { incidentId, agent: 'deployment', status: 'completed', report: deploymentReport.detail });
    await sleep(1000);

    // Step 4: Root Cause Agent
    broadcastAgentEvent(incidentId, 'agent-status', { incidentId, agent: 'root_cause', status: 'running' });
    logAgentProgress('Root Cause Agent', 'Correlating log failures, resource telemetry, and deployment changes...');
    await sleep(2000);
    logAgentProgress('Root Cause Agent', 'Generating causality trace tree and verifying propagation paths...');
    await sleep(1500);
    
    const rootCauseReport = getRootCauseReport(scenarioType);
    logAgentProgress('Root Cause Agent', `Diagnosis completed. Confidence score: ${rootCauseReport.confidence}%`);
    broadcastAgentEvent(incidentId, 'agent-status', { 
      incidentId, 
      agent: 'root_cause', 
      status: 'completed', 
      report: rootCauseReport.detail,
      confidence: rootCauseReport.confidence,
      rootCause: rootCauseReport.rootCauseSummary
    });
    await sleep(1000);

    // Step 5: Recommendation Agent
    broadcastAgentEvent(incidentId, 'agent-status', { incidentId, agent: 'recommendation', status: 'running' });
    logAgentProgress('Recommendation Agent', 'Evaluating service mitigation configurations and recovery procedures...');
    await sleep(1500);
    logAgentProgress('Recommendation Agent', 'Drafting step-by-step remediation guide and compiling postmortem template...');
    await sleep(1500);
    
    const recommendationReport = getRecommendationReport(scenarioType);
    logAgentProgress('Recommendation Agent', `Remediation formulated: ${recommendationReport.summary}`);
    broadcastAgentEvent(incidentId, 'agent-status', { incidentId, agent: 'recommendation', status: 'completed', report: recommendationReport.detail });

    // Update incident with finalized results
    const finalizedInc = Database.updateIncident(incidentId, {
      confidence: rootCauseReport.confidence,
      rootCause: rootCauseReport.rootCauseSummary,
      remediation: recommendationReport.summary,
      remediationStatus: 'pending',
      reports: {
        log: logReport.detail,
        metrics: metricsReport.detail,
        deployment: deploymentReport.detail,
        root_cause: rootCauseReport.detail,
        recommendation: recommendationReport.detail,
      }
    });

    if (finalizedInc) {
      // Generate postmortem documentation
      const postmortem = generateRcaPostmortem(
        finalizedInc, 
        scenarioType, 
        logReport.detail, 
        metricsReport.detail, 
        rootCauseReport.detail
      );
      Database.updateIncident(incidentId, { postmortem });
    }

    broadcastAgentEvent(incidentId, 'incident-diagnosed', {
      incidentId,
      confidence: rootCauseReport.confidence,
      rootCause: rootCauseReport.rootCauseSummary,
      remediation: recommendationReport.summary,
    });

  } catch (error: any) {
    Logger.error('AI Diagnostics run failed prematurely', error, { incidentId });
    logAgentProgress('SRE AI Coordinator', `CRITICAL ERROR: AI investigation aborted - ${error.message}`);
    
    // Safety Fallback: resolve hung loaders by completing open status slots with warning markers
    const pendingAgents = ['log', 'metrics', 'deployment', 'root_cause', 'recommendation'];
    pendingAgents.forEach(agent => {
      broadcastAgentEvent(incidentId, 'agent-status', { 
        incidentId, 
        agent, 
        status: 'completed', 
        report: `### System Error during investigation\nIncident diagnostics aborted due to: \`${error.message}\`.`
      });
    });
  }
}
