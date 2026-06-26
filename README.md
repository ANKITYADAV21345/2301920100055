# Evaluation Services Suite

This repository contains the backend deliverables. The suite is organized as follows:

1. **`logging-middleware/`**: A reusable, zero-dependency Node.js package that handles automatic JWT authentication, caching, token renewal, and publishes logs of different stack levels and packages to the central logging server.
2. **`vehicle-scheduler-be/`** / **`vehicle_scheduling_be/`**: A microservice that fetches daily depots and tasks, computes optimal vehicle maintenance schedules using a custom 0/1 Knapsack dynamic programming algorithm (no external libraries), and exposes a REST API to retrieve results.
3. **`notification-app-be/`**: A service featuring a Priority Inbox algorithm that retrieves unread student notifications and ranks the top 10 based on a compound priority weight and age-decay score.
4. **`notification-system-design.md`**: A comprehensive architectural design document detailing REST APIs, persistent schemas, scaling strategies, caching layers, and asynchronous queue-based broadcast architectures for the notifications system.

---

## Getting Started

### 1. Environment Configuration
Create a `.env` file at the root of this project with the following configuration fields:
```env
EVAL_EMAIL=your_email@domain.com
EVAL_NAME=your name
EVAL_ROLL_NO=your_roll_number
EVAL_ACCESS_CODE=your_access_code
EVAL_CLIENT_ID=your_client_id
EVAL_CLIENT_SECRET=your_client_secret
PORT=3000
```

### 2. Logging Middleware Setup
Install dependencies and test the logging package:
```bash
cd logging-middleware
npm install
node test.js
```

### 3. Vehicle Scheduler Service
Install dependencies and start the service:
```bash
cd ../vehicle-scheduler-be
npm install
node server.js
```
The server runs on port 3000. You can query the optimized schedule:
```bash
curl http://localhost:3000/api/schedule
```

### 4. Notification App Service
Install dependencies and run the Priority Inbox CLI:
```bash
cd ../notification-app-be
npm install
node priority_inbox.js
```
This will print a table of the top 10 priority notifications and save the raw JSON output to `priority_inbox_output.json`.
