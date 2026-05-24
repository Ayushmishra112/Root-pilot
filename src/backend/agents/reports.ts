import { Incident, Postmortem } from '../../types';

export function getLogAgentReport(scenario: string) {
  switch (scenario) {
    case 'db_latency':
      return {
        summary: 'Detected 42 slow query warnings on postgres-db and 87 timeouts on payment-service.',
        detail: `### Log Analysis Findings
* **postgres-db error log**:
  * 18:54:12 - \`WARN: slow query detected: SELECT t.*, u.email FROM transactions t JOIN users u ON t.user_id = u.id WHERE t.status = 'pending' ORDER BY t.created_at DESC (duration: 2.1s)\` (Repeated 42 times).
* **payment-service application logs**:
  * 18:54:30 - \`ERROR: Knex: Timeout acquiring connection from pool. Pool size: 10, active: 10, idle: 0.\` (Repeated 87 times).
* **api-gateway log stream**:
  * 18:54:35 - \`WARN: upstream connection timed out - GET /api/v1/payments/checkout (504 Gateway Timeout)\` (Repeated 125 times).

**Conclusion**: The database is choking on an unoptimized query, exhausting the connection pool on the downstream payment service.`
      };
    case 'memory_leak':
      return {
        summary: 'Detected V8 Heap Out of Memory fatal crash in auth-service.',
        detail: `### Log Analysis Findings
* **auth-service console logs**:
  * 18:53:15 - \`WARN: [V8 Garbage Collector] Heap memory utilization exceeds 85%. Current: 890MB, Max: 1024MB\`
  * 18:54:02 - \`WARN: [V8 Garbage Collector] GC thrashing detected. CPU time spent in GC: 82%.\`
  * 18:54:10 - \`FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory\`
  * 18:54:12 - \`Container orchestrator restarted auth-service (Exit Code 137 - OOM Killed)\`

**Conclusion**: The Javascript engine ran out of heap space. The service crashed and was restarted, initiating a crash loop.`
      };
    case 'cache_stampede':
      return {
        summary: 'Detected Redis server disconnection and direct DB query stampede.',
        detail: `### Log Analysis Findings
* **auth-service application logs**:
  * 18:54:10 - \`ERROR: redis-client failed to connect to redis-cache:6379 - ECONNREFUSED\`
  * 18:54:12 - \`WARN: cache client bypassed. Routing authentication check directly to postgres-db.\`
* **postgres-db console logs**:
  * 18:54:20 - \`WARN: connection pool saturation. Active connections: 100/100 (Max limit reached).\`
  * 18:54:22 - \`FATAL: remaining connection slots are reserved for non-replication superuser connections.\`

**Conclusion**: Complete Redis cache outage has bypassed the cache layer, resulting in direct DB lookup overload.`
      };
    case 'network_partition':
      return {
        summary: 'Detected ETIMEDOUT connection errors in api-gateway when calling notification-service.',
        detail: `### Log Analysis Findings
* **api-gateway proxy logs**:
  * 18:54:05 - \`ERROR: connect ETIMEDOUT 10.0.8.24:8080 (notification-service) at TCPConnectWrap.afterConnect\` (Occurred 218 times).
  * 18:54:15 - \`WARN: failed to deliver push webhook for transaction event. Status code 503.\`
* **notification-service console logs**:
  * No warning or error logs recorded. Service reports CPU: 4%, Memory: 80MB. Heartbeat active.

**Conclusion**: The destination service is healthy, but the gateway proxy cannot establish TCP handshakes. Indicates network partition.`
      };
    default:
      return {
        summary: 'No major log anomalies detected.',
        detail: 'Standard log analysis shows system is operating within healthy boundaries.'
      };
  }
}

export function getMetricsAgentReport(scenario: string) {
  switch (scenario) {
    case 'db_latency':
      return {
        summary: 'Postgres CPU spiked to 98%, Payment latency spiked to 1.8s.',
        detail: `### Infrastructure Metrics Analysis
* **postgres-db**:
  * **CPU**: Spiked from **22% to 98%** at 18:54:00 and remained flat-lined.
  * **Latency**: Query execution times increased by **400x** (average: 1.2 seconds, peak: 3.5s).
* **payment-service**:
  * **Latency**: API response times increased from **32ms to 1820ms**.
  * **Error Rate**: Increased from **0% to 28%** (timeouts).
* **api-gateway**:
  * **Latency**: Spiked to **2100ms** (due to gateway timeout configs).
  
**Conclusion**: Resource bottleneck is isolated to the Database CPU. Other services have normal CPU usage but show cascading API response latency.`
      };
    case 'memory_leak':
      return {
        summary: 'Auth-service memory grew steadily from 120MB to 1024MB before crash.',
        detail: `### Infrastructure Metrics Analysis
* **auth-service**:
  * **Memory**: Linear upward trajectory starting at 18:50:00 (120MB) and reaching **1024MB** at 18:54:10.
  * **CPU**: Spiked to **96%** in the final minutes (Garbage Collection thrashing).
  * **Error Rate**: 100% during container crashes, followed by temporary recovery, then crashing again.
* **api-gateway**:
  * **Error Rate**: Spiked to **38%** (502 Bad Gateway) whenever Auth was down.
  
**Conclusion**: Diagnostic pattern indicates a textbook memory leak inside the node process heap memory space.`
      };
    case 'cache_stampede':
      return {
        summary: 'Redis CPU & Memory dropped to zero. Postgres CPU spiked to 92%.',
        detail: `### Infrastructure Metrics Analysis
* **redis-cache**:
  * **CPU / Memory / NetIO**: Dropped to **0** at 18:54:05. Indicator of service death.
* **postgres-db**:
  * **CPU**: Spiked from **18% to 92%** instantly following the Redis outage.
  * **IOPS**: Read IOPS increased by **850%**.
* **auth-service**:
  * **Latency**: Increased from **12ms to 240ms** (direct DB queries instead of cache fetches).
  
**Conclusion**: Redis cache cluster node failure has shifted high-frequency cache read hits directly onto database disks.`
      };
    case 'network_partition':
      return {
        summary: 'Api-gateway HTTP 504 error rate spiked to 45%. Notification service healthy.',
        detail: `### Infrastructure Metrics Analysis
* **api-gateway**:
  * **Error Rate**: Spiked to **45%** on routing endpoint \`/api/v1/notifications\`.
  * **Network Out**: Packet drops increased on interface \`eth1\` when routing to subnets \`10.0.8.x\`.
* **notification-service**:
  * **CPU / Memory / Health**: 100% nominal (CPU 3%, Mem 80MB).
  
**Conclusion**: Gateway is dropping packets to the Notification service subnet, while notification-service itself has zero telemetry anomalies.`
      };
    default:
      return {
        summary: 'All telemetry metrics within standard operating thresholds.',
        detail: 'CPU, Memory, Latency, and Error rates show zero anomalous deviations.'
      };
  }
}

export function getDeploymentAgentReport(scenario: string) {
  switch (scenario) {
    case 'db_latency':
      return {
        summary: 'Deployment of payment-service v1.2.1 occurred 2 minutes prior to incident.',
        detail: `### Deployment History & Change Audit
* **Active Deployment**:
  * **Service**: \`payment-service\`
  * **Version**: \`v1.2.1\`
  * **Deployed At**: 18:52:00 (2 minutes before telemetry anomaly).
* **Git Commit Diff**:
  * Modified file: \`src/services/transaction.service.js\`
  * Line 47: Added sorting filters without specifying DB indices.
  * Line 59: Introduced a subquery lookup inside a loop:
    \`\`\`javascript
    // Code diff:
    - const transactions = await db('transactions').where({ user_id });
    + const transactions = await db('transactions')
    +    .where({ user_id })
    +    .whereIn('id', db('transactions').select('id').where('amount', '>', 100))
    +    .orderBy('created_at', 'desc');
    \`\`\`

**Conclusion**: The payment-service v1.2.1 deployment is highly correlated. The code diff introduces an unindexed sub-query on the main transactions table.`
      };
    case 'memory_leak':
      return {
        summary: 'Deployment of auth-service v2.1.1 occurred 3 minutes prior to incident.',
        detail: `### Deployment History & Change Audit
* **Active Deployment**:
  * **Service**: \`auth-service\`
  * **Version**: \`v2.1.1\`
  * **Deployed At**: 18:51:00.
* **Git Commit Diff**:
  * Modified file: \`src/middleware/auth.middleware.js\`
  * Code diff:
    \`\`\`javascript
    // Code diff:
    + const sessionCache = new Map(); // Global memory map
    + export async function verifyToken(req, res, next) {
    +   // Memory leak: Tokens are appended but never cleaned up or expired
    +   sessionCache.set(req.headers.authorization, userProfile);
    + }
    \`\`\`

**Conclusion**: The auth-service v2.1.1 release is highly correlated. It introduces a global map cache that accumulates token data infinitely without any TTL.`
      };
    case 'cache_stampede':
      return {
        summary: 'No deployments recorded in the last 6 hours.',
        detail: `### Deployment History & Change Audit
* **Recent Deployments**:
  * \`auth-service\` v2.1.0 (6 hours ago) - Healthy.
  * No deployment events match the timestamp of the outage (18:54:05).
  * System event log indicates a node failure on Redis VM instance due to system kernel memory allocation issues.

**Conclusion**: The outage is infrastructure-driven and not directly triggered by any application code deployment.`
      };
    case 'network_partition':
      return {
        summary: 'Deployment of api-gateway v1.4.0 occurred 1 day ago. Network proxy route config modified.',
        detail: `### Deployment History & Change Audit
* **Recent Deployments**:
  * \`api-gateway\` v1.4.0 (24 hours ago) - Healthy initially.
  * **System Event Audit**: A scheduled Kubernetes node scaling event occurred at 18:53:30.
  * Node \`ip-10-0-8-12\` holding \`api-gateway\` container was rescheduled, changing local proxy endpoints.
  
**Conclusion**: Security groups or container network daemon (Calico/Flannel) failed to re-route policies when the gateway pod rescheduled.`
      };
    default:
      return {
        summary: 'No recent deployments detected.',
        detail: 'System configuration and deployments have been stable for the last 48 hours.'
      };
  }
}

export function getRootCauseReport(scenario: string) {
  switch (scenario) {
    case 'db_latency':
      return {
        confidence: 96,
        rootCauseSummary: 'Unindexed nested database query in payment-service v1.2.1 deployment causing PostgreSQL CPU saturation.',
        detail: `### AI Root Cause Correlation
Using causal graph verification, I traced the cascading incident vector:

1. **Trigger**: Deployment of version \`v1.2.1\` of \`payment-service\` at 18:52:00.
2. **Causal Link 1**: Code change introduced a nested subquery selection on the \`transactions\` table in \`transaction.service.js\`.
3. **Causal Link 2**: The query lacks appropriate indexing. Under mock load, PostgreSQL started running full-table sequential scans.
4. **Causal Link 3**: Postgres CPU reached **98%** saturation, ballooning read lock latencies.
5. **Causal Link 4**: The \`payment-service\` database connection pool (Knex) exhausted all 10 slots waiting for slow queries.
6. **Impact**: \`api-gateway\` threw 504 Gateway Timeouts on user checkout requests due to cascading latency.

**Causality Graph Map:**
\`\`\`
[payment-service v1.2.1] 
       │ (introduces slow query)
       ▼
[postgres-db CPU 98%] 
       │ (saturates query queue)
       ▼
[payment-service pool exhaust] 
       │ (blocks checkout threads)
       ▼
[api-gateway timeouts 504]
\`\`\`

**Root Cause Confirmed**: payment-service v1.2.1 unindexed query.`
      };
    case 'memory_leak':
      return {
        confidence: 94,
        rootCauseSummary: 'Memory leak in session cache Map in auth-service v2.1.1, leading to V8 Heap saturation and process crash loop.',
        detail: `### AI Root Cause Correlation
Using causal graph verification, I traced the cascading incident vector:

1. **Trigger**: Deployment of version \`v2.1.1\` of \`auth-service\` at 18:51:00.
2. **Causal Link 1**: Session token caching middleware initialized a global \`Map\` store.
3. **Causal Link 2**: Client authorization headers are pushed to the map on every request, but there is no TTL cleanup or size limit.
4. **Causal Link 3**: Memory grew from 120MB to **1024MB** (default Node.js container memory limit).
5. **Causal Link 4**: V8 Garbage Collector spent 80%+ CPU time attempting to free memory, causing a latency spike.
6. **Impact**: Memory limit breached -> OS sent SIGKILL (Code 137). Services calling Auth failed.

**Causality Graph Map:**
\`\`\`
[auth-service v2.1.1] 
       │ (session cache Map leak)
       ▼
[V8 Heap Saturation 1024MB] 
       │ (garbage collector thrashing)
       ▼
[Process SIGKILL / OOM] 
       │ (crash loop starts)
       ▼
[api-gateway 502 Bad Gateway]
\`\`\`

**Root Cause Confirmed**: Memory leak in auth-service v2.1.1 session cache.`
      };
    case 'cache_stampede':
      return {
        confidence: 89,
        rootCauseSummary: 'Crash of redis-cache cluster, triggering cache stampede read traffic to postgres-db, causing connection pool exhaustion.',
        detail: `### AI Root Cause Correlation
Using causal graph verification, I traced the cascading incident vector:

1. **Trigger**: Sudden VM crash on host containing \`redis-cache\` container at 18:54:05.
2. **Causal Link 1**: All authentication and session cache lookups in \`auth-service\` missed.
3. **Causal Link 2**: High read load shifted immediately to \`postgres-db\` (\`transactions\` and \`users\` queries).
4. **Causal Link 3**: Postgres read IOPS spiked 850%. Database connection pool (100 slots) became instantly saturated.
5. **Impact**: Auth-service and Payment-service API latencies spiked due to blocked DB connection threads.

**Causality Graph Map:**
\`\`\`
[redis-cache VM Crash] 
       │ (caching layer offline)
       ▼
[100% Cache Misses] 
       │ (bypasses cache filter)
       ▼
[Postgres Read IOPS Spike 8.5x] 
       │ (saturates 100/100 DB pool slots)
       ▼
[Cascading API latency hikes]
\`\`\`

**Root Cause Confirmed**: Redis cluster node hardware crash.`
      };
    case 'network_partition':
      return {
        confidence: 91,
        rootCauseSummary: 'Kubernetes overlay network (Calico) fail to sync iptables on API Gateway node reschedule, blocking communication to notification-service.',
        detail: `### AI Root Cause Correlation
Using causal graph verification, I traced the cascading incident vector:

1. **Trigger**: K8s node scaling rescheduling at 18:53:30 moved \`api-gateway\` pod.
2. **Causal Link 1**: The new hosting node did not receive updated overlay network routing policies.
3. **Causal Link 2**: TCP handshakes from \`api-gateway\` to \`notification-service\` IP (10.0.8.24) timed out (ETIMEDOUT).
4. **Impact**: Clients attempting actions triggering notifications (checkout, registration) threw 504 Gateway errors.

**Causality Graph Map:**
\`\`\`
[K8s Node Reschedule] 
       │ (gateway pod moves to ip-10-0-8-12)
       ▼
[Overlay Route Policy Sync Fail] 
       │ (iptables rules missing)
       ▼
[api-gateway TCP timeouts] 
       │ (connect ETIMEDOUT to 10.0.8.24)
       ▼
[Notification-triggered API failures]
\`\`\`

**Root Cause Confirmed**: Overlay networking daemon synchronization failure.`
      };
    default:
      return {
        confidence: 0,
        rootCauseSummary: 'Under investigation.',
        detail: 'Gathering metrics and log data to determine root cause.'
      };
  }
}

export function getRecommendationReport(scenario: string) {
  switch (scenario) {
    case 'db_latency':
      return {
        summary: 'Roll back payment-service to v1.2.0 and apply missing database indices.',
        detail: `### Recommended Remediation Steps
1. **Immediate Mitigation (Action Panel)**:
   * **Roll back** \`payment-service\` to deployment version **v1.2.0** to remove the nested subquery.
2. **Secondary Actions**:
   * Add a composite database index to Postgres:
     \`CREATE INDEX CONCURRENTLY idx_transactions_user_status_date ON transactions(user_id, status, created_at DESC);\`
   * Update the Knex connection pool configuration to dynamically expand from 10 to 25 slots during peak loads.
   * Wrap transaction list requests in a circuit breaker to protect database threads.`
      };
    case 'memory_leak':
      return {
        summary: 'Scale auth-service pods and double heap size limits to provision cache buffer.',
        detail: `### Recommended Remediation Steps
1. **Immediate Mitigation (Action Panel)**:
   * **Scale** \`auth-service\` cluster from 1 to 3 pods, setting container environment parameter \`NODE_OPTIONS="--max-old-space-size=2048"\`.
2. **Secondary Actions**:
   * Refactor \`auth.middleware.js\` sessionCache storage to use standard Redis cache with a strict TTL policy (e.g., 15 minutes cache expiration).
   * Put user authentication traffic through memory profiling tests in continuous integration staging before releases.`
      };
    case 'cache_stampede':
      return {
        summary: 'Restart redis-cache container cluster node and clear blocked client threads.',
        detail: `### Recommended Remediation Steps
1. **Immediate Mitigation (Action Panel)**:
   * **Restart** the \`redis-cache\` cluster service. This will spawn a fresh VM container and restore memory maps.
2. **Secondary Actions**:
   * Configure fallback cache logic in auth-service to use local memory cache (with LFU eviction policy) when Redis goes offline, preventing direct database stampedes.
   * Implement read replicas for PostgreSQL database to handle read surges.`
      };
    case 'network_partition':
      return {
        summary: 'Reload overlay route daemons on the gateway host nodes to sync iptables policies.',
        detail: `### Recommended Remediation Steps
1. **Immediate Mitigation (Action Panel)**:
   * **Reconnect Network**: Execute iptables flush and reload router daemons on the rescheduled gateway hosting node \`ip-10-0-8-12\`.
2. **Secondary Actions**:
   * Configure retry policies with exponential backoff on API gateway communication.
   * Move notification dispatches into an asynchronous job queue (e.g., RabbitMQ or BullMQ) to decouple notification latency from synchronous API responses.`
      };
    default:
      return {
        summary: 'Monitor system telemetry closely.',
        detail: 'No remediation necessary at this time.'
      };
  }
}

export function generateRcaPostmortem(
  incident: Incident,
  scenario: string,
  logSummary: string,
  metricsSummary: string,
  rootCauseSummary: string
): Postmortem {
  const timeline: string[] = [];
  const now = Date.now();
  const formatTime = (offsetMs: number) => new Date(now - offsetMs).toISOString();

  if (scenario === 'db_latency') {
    timeline.push(`${formatTime(120000)} - Deployment of payment-service v1.2.1 initiated`);
    timeline.push(`${formatTime(90000)} - Slow query alert triggered on postgres-db`);
    timeline.push(`${formatTime(60000)} - Connection pool limit reached on payment-service`);
    timeline.push(`${formatTime(30000)} - API Gateway started returning HTTP 504 Gateway Timeouts`);
    timeline.push(`${formatTime(10000)} - Autonomous AI Copilot launched incident investigation`);
  } else if (scenario === 'memory_leak') {
    timeline.push(`${formatTime(180000)} - Deployment of auth-service v2.1.1 completed`);
    timeline.push(`${formatTime(120000)} - Auth memory usage exceeded warning threshold (600MB)`);
    timeline.push(`${formatTime(60000)} - Auth container crashed (OOM - Code 137)`);
    timeline.push(`${formatTime(40000)} - Gateway routes to auth threw HTTP 502 Bad Gateway`);
    timeline.push(`${formatTime(10000)} - Autonomous AI Copilot launched incident investigation`);
  } else {
    timeline.push(`${formatTime(120000)} - Service health anomaly detected`);
    timeline.push(`${formatTime(90000)} - Alerts fired for latency thresholds`);
    timeline.push(`${formatTime(30000)} - cascading errors started showing up in gateway logs`);
    timeline.push(`${formatTime(10000)} - Autonomous AI Copilot launched incident investigation`);
  }

  return {
    summary: incident.description,
    timeline,
    rootCause: incident.rootCause || 'Under investigation',
    impact: 'Customers experienced transaction checkouts failing with timeouts. API gateway error rates peaked at 45% with average latency climbing to 2.1s.',
    resolution: incident.remediation || 'Under investigation',
    preventive: '1. Require explain plans for database queries in CI pipeline.\n2. Configure circuit breakers on API dependencies.\n3. Add auto-rollback rules on deployment telemetry regression alerts.',
  };
}
