import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { Database, initDb } from './db';
import { startSimulator, triggerSimulationScenario, applyRemediation, resetSimulator } from './simulator';
import { ScenarioType } from '../types';
import { setAgentsIo, handleCopilotChat } from './agents';
import { Logger } from '../lib/logger';

// Load environment variables
dotenv.config();

// Validate startup environment setting keys
if (!process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) {
  Logger.warn('No LLM API keys detected in configuration environments. SRE Copilot will execute in Mock reasoning mode.');
}

const app = express();
app.set('trust proxy', 1); // Trust reverse proxies (nginx/ALB)

const PORT = process.env.PORT || 3001;
const API_TOKEN = process.env.API_TOKEN || 'rootpilot-enterprise-token-2026';

if (API_TOKEN === 'rootpilot-enterprise-token-2026') {
  Logger.warn('CRITICAL SECURITY WARNING: RootPilot is using the default API_TOKEN. Configure a unique API_TOKEN in your environment variables for production deployments.');
}

// Disable X-Powered-By fingerprinting
app.disable('x-powered-by');

// Register custom security headers middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'");
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Read allowed origins from env or default to localhost
const allowedOrigins = process.env.ALLOWED_ORIGINS 
  ? process.env.ALLOWED_ORIGINS.split(',') 
  : ['http://localhost:3000', 'http://127.0.0.1:3000'];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      Logger.warn('CORS rejection for origin request', { origin });
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  credentials: true,
}));

// Limit request payloads to 10kb to guard against cost flooding and DoS
app.use(express.json({ limit: '10kb' }));

// Initialize Local JSON database
initDb();

const server = http.createServer(app);

// Initialize Socket.IO with CORS settings matching REST
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  }
});

// Configure Socket.IO in SRE Agent Manager & Telemetry Simulator
setAgentsIo(io);
startSimulator(io);

// WebSocket connection room scoped subscriptions
io.on('connection', (socket) => {
  Logger.info(`WebSocket client connected`, { socketId: socket.id });
  
  socket.on('join-incident', (incidentId: string) => {
    if (incidentId) {
      socket.join(`incident:${incidentId}`);
      Logger.info(`WebSocket client ${socket.id} joined room: incident:${incidentId}`);
    }
  });

  socket.on('leave-incident', (incidentId: string) => {
    if (incidentId) {
      socket.leave(`incident:${incidentId}`);
      Logger.info(`WebSocket client ${socket.id} left room: incident:${incidentId}`);
    }
  });

  socket.on('disconnect', () => {
    Logger.info(`WebSocket client disconnected`, { socketId: socket.id });
  });
});

// ----------------------------------------------------
// SECURITY MIDDLEWARE
// ----------------------------------------------------

const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    Logger.warn('Access denied: Missing or malformed authentication header', { url: req.url, clientIp: req.ip });
    return res.status(401).json({ error: 'Unauthorized. Missing API token.' });
  }

  const token = authHeader.split(' ')[1];
  if (token !== API_TOKEN) {
    Logger.warn('Access denied: Invalid API token credentials', { url: req.url, clientIp: req.ip });
    return res.status(401).json({ error: 'Unauthorized. Invalid API token.' });
  }

  next();
};

const chatRateLimits = new Map<string, { count: number; resetTime: number }>();

// Sweep interval to evict expired rate limit entries from memory every 5 minutes
const rateLimitSweepInterval = setInterval(() => {
  const now = Date.now();
  chatRateLimits.forEach((data, ip) => {
    if (now > data.resetTime) {
      chatRateLimits.delete(ip);
    }
  });
}, 5 * 60 * 1000);

// Ensure the sweep interval doesn't prevent Node from exiting cleanly in test/CI contexts
if (rateLimitSweepInterval.unref) {
  rateLimitSweepInterval.unref();
}

const chatRateLimitMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const limitWindowMs = 60 * 1000; // 1 minute
  const maxRequests = 10;

  const rateData = chatRateLimits.get(ip);
  if (!rateData || now > rateData.resetTime) {
    chatRateLimits.set(ip, { count: 1, resetTime: now + limitWindowMs });
    return next();
  }

  if (rateData.count >= maxRequests) {
    Logger.warn('Rate limit exceeded for chat API route', { ip });
    return res.status(429).json({
      error: 'Too many requests. Please wait before messaging the copilot again.'
    });
  }

  rateData.count += 1;
  next();
};

// ----------------------------------------------------
// REST API ROUTING
// ----------------------------------------------------

// Root endpoint status check (public)
app.get('/', (req: Request, res: Response) => {
  res.json({
    status: 'online',
    message: 'RootPilot SRE Copilot Autonomous Backend API is running.',
    endpoints: {
      health: '/api/health',
      incidents: '/api/incidents',
      simulator_reset: '/api/simulator/reset'
    }
  });
});

// System Health status check (public)
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'healthy', timestamp: Date.now() });
});

// Get all incidents (public)
app.get('/api/incidents', (req: Request, res: Response) => {
  const incidents = Database.getIncidents();
  res.json(incidents);
});

// Get detailed incident (public)
app.get('/api/incidents/:id', (req: Request, res: Response) => {
  const id = req.params.id as string;
  const incident = Database.getIncident(id);
  
  if (!incident) {
    return res.status(404).json({ error: 'Incident not found' });
  }

  const serviceLogs = Database.getLogs(incident.service, 80);
  const deployments = Database.getDeployments();
  const chatHistory = Database.getChatMessages(id);
  const telemetryData = Database.getTelemetry(incident.service, 30);

  res.json({
    incident,
    logs: serviceLogs,
    deployments,
    chatHistory,
    telemetry: telemetryData
  });
});

// Execute remediation trigger (authorized)
app.post('/api/incidents/:id/remediate', authMiddleware, (req: Request, res: Response) => {
  const id = req.params.id as string;
  const { action } = req.body;

  if (!action) {
    return res.status(400).json({ error: 'Remediation action is required' });
  }

  // Route-level action switch guard validation
  const validActions = ['rollback_payment', 'scale_auth', 'restart_redis', 'reconnect_network'];
  if (!validActions.includes(action)) {
    return res.status(400).json({ error: `Invalid action parameter. Must be one of: ${validActions.join(', ')}` });
  }

  const result = applyRemediation(id, action);
  if (result.success) {
    res.json(result);
  } else {
    res.status(400).json(result);
  }
});

// Send message to SRE Copilot (authorized + rate limited)
app.post('/api/incidents/:id/chat', authMiddleware, chatRateLimitMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  const id = req.params.id as string;
  const { message } = req.body;

  if (!message) {
    return res.status(400).json({ error: 'Message content is required' });
  }

  try {
    // Add user message to DB
    const userMsg = Database.addChatMessage({
      incidentId: id,
      sender: 'user',
      message
    });

    // Notify clients of new user message via websockets room scoping
    io.to(`incident:${id}`).emit('chat-message', userMsg);

    // Call SRE Copilot Diagnostics
    const reply = await handleCopilotChat(id, message);

    // Save agent message to DB
    const agentMsg = Database.addChatMessage({
      incidentId: id,
      sender: 'agent',
      message: reply
    });

    // Notify clients of agent message
    io.to(`incident:${id}`).emit('chat-message', agentMsg);

    res.json({ message: agentMsg });
  } catch (error) {
    next(error);
  }
});

// ----------------------------------------------------
// SIMULATOR MANUAL CONTROLS
// ----------------------------------------------------

// Trigger an outage scenario manually (authorized)
app.post('/api/simulator/trigger', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  const { scenario } = req.body;
  const validScenarios: ScenarioType[] = ['db_latency', 'memory_leak', 'cache_stampede', 'network_partition'];

  if (!scenario || !validScenarios.includes(scenario as ScenarioType)) {
    return res.status(400).json({ error: `Invalid scenario. Must be one of: ${validScenarios.join(', ')}` });
  }

  try {
    const incident = await triggerSimulationScenario(scenario as ScenarioType);
    res.json({ success: true, incident });
  } catch (error) {
    next(error);
  }
});

// Reset simulation environment (authorized)
app.post('/api/simulator/reset', authMiddleware, (req: Request, res: Response) => {
  resetSimulator();
  res.json({ success: true, message: 'Simulator and database reset to clean state.' });
});

// ----------------------------------------------------
// GLOBAL EXCEPTION HANDLER MIDDLEWARE
// ----------------------------------------------------
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  Logger.error('Unhandled request exception', err, {
    url: req.url,
    method: req.method,
    clientIp: req.ip,
  });
  
  res.status(500).json({ 
    error: 'Internal Server Error. Please contact system operators.' 
  });
});

// Start Server listening
if (process.env.NODE_ENV !== 'test') {
  server.listen(PORT, () => {
    Logger.info(`RootPilot backend server initialized`, { url: `http://localhost:${PORT}` });
  });
}

export { app, server };
