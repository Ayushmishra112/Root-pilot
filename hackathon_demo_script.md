# RootPilot: 3-Minute Hackathon Demo Script
### Narrative Storyline: The War Room Redefined

* **Target Duration**: 3 Minutes (180 Seconds)
* **Goal**: Win on *Real-world Usability*, *UI/UX Visual Wow*, *Autonomous AI Reasoning*, and *Storytelling*.
* **Presenter Role**: An SRE/DevOps engineer resolving a high-severity production outage.

---

## 🎬 Act 1: The Chaos (0:00 - 0:30)
**Objective**: Grab the judges' attention immediately with high-visual tension.

| Time | Visual on Screen | Action / Interaction | Voiceover Script |
|:---|:---|:---|:---|
| **0:00** | Start on the **Operations Dashboard** (`src/app/page.tsx`). The screen is clean, showing all services in a green, healthy status. | Hover over the live telemetry charts showing stable baseline lines. | "It’s a quiet Sunday afternoon. Your systems are green, your latency is flat, and you’re relaxing." |
| **0:10** | Suddenly, trigger the **Database Latency** anomaly scenario. The page shifts. The top header flashes a crimson red alert: **SYSTEM DEGRADED**. | The `payment-service` card turns yellow, then red. Latency charts spike dramatically from 30ms to 2500ms. | "But at 2:04 PM, production goes down. Latency spikes by 8000%. Credit card transactions are failing. Alerts start storming in." |
| **0:20** | Click on the active incident row in the **Incident Investigation Log** to open the **Incident Command Room** (`src/app/incidents/[id]/page.tsx`). | Click the incident link. Show the animated **Service Graph** requesting packet flows turning red and backup queues building between `api-gateway` and `postgres-db`. | "In a traditional war room, this is where panic sets in. You’d log into Datadog, dig through Splunk, and wake up five engineers. Instead, we open RootPilot—our Autonomous AI SRE Copilot." |

---

## 🔍 Act 2: Autonomous Swarm Triage (0:30 - 1:15)
**Objective**: Show the AI executing stateful, multi-agent coordination rather than standard chatbot text responses.

| Time | Visual on Screen | Action / Interaction | Voiceover Script |
|:---|:---|:---|:---|
| **0:30** | Focus on the **AI Agent Checklist** on the left. The agent checklist cards are firing in real-time. | Point out the progress spinners next to the Log, Metrics, and Deployment agents. | "RootPilot doesn't wait for your commands. It instantly orchestrates a specialized swarm of SRE agents to triage the outage in parallel." |
| **0:45** | The **Log Analysis Agent** finishes. A green checkmark appears. | Click on the Log Agent tab to reveal the diagnostic log parser report showing slow queries. | "First, the Log Agent scans the database engine. It bypasses noise and immediately flags a recurring database deadlock error in the query optimizer." |
| **0:55** | The **Metrics Analysis Agent** completes with a green checkmark. | Click the Metrics Agent tab to display telemetry correlations showing DB CPU peaking at 98%. | "Simultaneously, the Metrics Agent correlates this log event with a 98% spike in database CPU load and database connection pool saturation." |
| **1:05** | The **Deployment Agent** turns green. | Click the Deployment Agent tab to show the git release log (`v1.2.1` deployed 6 hours ago). | "And the Deployment Agent maps the timeline, pointing out a new transaction code deployment pushed to the payment service just hours ago." |

---

## 💡 Act 3: The Detective Reveal (1:15 - 2:00)
**Objective**: Establish the "Holy Shit" moment where the AI isolates the exact code diff.

| Time | Visual on Screen | Action / Interaction | Voiceover Script |
|:---|:---|:---|:---|
| **1:15** | The **Root Cause Agent** completes, outputting: *Confidence: 96%*. | Highlight the text showing the query change details. | "In less than 40 seconds, the Root Cause Specialist synthesizes these findings. With 96% confidence, it identifies the smoking gun: the new deployment introduced an unindexed query on the transactions table." |
| **1:30** | Switch to the **Diagnostic Copilot Chat** panel on the right. | Type: `Why is the DB query slow?` and hit Enter. | "But RootPilot is interactive. If we want to dig deeper, we don't write SQL. We talk directly to the copilot in the integrated SRE Terminal." |
| **1:45** | The chat immediately streams back a Markdown response showing the offending query: `SELECT * FROM transactions WHERE status = 'pending'` and explains it lacks a composite index. | Hover over the code block in the chat response. | "RootPilot replies instantly, showing us the exact unindexed query, the code diff, and explaining why it is locking the table. No guessing. Just cold, hard data." |

---

## 🛠️ Act 4: Rolling Remediation (2:00 - 2:40)
**Objective**: Show execution and closed-loop feedback showing the system returning to health.

| Time | Visual on Screen | Action / Interaction | Voiceover Script |
|:---|:---|:---|:---|
| **2:00** | Switch to the **Remediation Script Engine** tab. | Point to the suggested script: `Roll back payment-service to v1.2.0`. | "Diagnostics are useful, but recovery is what saves businesses. The Recommendation Agent has prepared a rolling rollback command to restore the previous stable version." |
| **2:15** | Click the bright **Execute Suggested Remediation** button. | Click the button. A terminal loader starts spinning, showing system commands running. | "We click execute. RootPilot triggers the rollback script in the background, communicating directly with our application gateway." |
| **2:30** | The terminal log updates to `Rollback successful. Telemetry stabilizing...`. The **Service Graph** request streams slow down and turn green. The latency chart drops back to 30ms. | Watch the charts and graph return to normal. | "Instantly, we see the results in real-time. Request rates stabilize, the database CPU drops back to 15%, and the service graph turns a beautiful, calm green. Production is saved." |

---

## 📄 Act 5: The Closer (2:40 - 3:00)
**Objective**: Deliver a high-impact punchline that judges will remember during scoring.

| Time | Visual on Screen | Action / Interaction | Voiceover Script |
|:---|:---|:---|:---|
| **2:40** | Switch to the **RCA Postmortem** tab. | Show the clean generated report headers: *1. Incident Summary, 2. Timeline of Events, 6. Preventive Actions*. | "Finally, the most tedious part of any incident—writing the postmortem. RootPilot does it for you. With one click, it generates a comprehensive postmortem report, lists second-by-second timelines, and suggests preventive action items." |
| **2:50** | Click the **PDF** download button to open the browser print dialog. | Click PDF. Show the clean layout print sheet. | "What normally takes engineering teams 45 minutes of stressful, chaotic investigation and documentation, RootPilot resolved in exactly 90 seconds." |
| **2:55** | Close on the RootPilot logo/dashboard. | Look at the camera or finish the screen share. | "RootPilot: Keep your systems running, your customers happy, and your sleep uninterrupted. Thank you." |

---

## 💡 Hackathon Tips for a Winning Delivery:
1. **Pace Your Clicks**: Don't click too fast. Let the judges digest each panel's visual polish (the glassmorphic cards, the glowing borders, and the animated graphs).
2. **Emphasize Contrast**: Make sure to contrast the "Chaos" (red flashing, spikes) with the "Resolution" (green lines, flat latency curves). 
3. **Sound Confident**: Talk like an engineer who has actually lived through a 2 AM database outage—it builds immediate empathy and highlights the tool's utility.
