# Vehicle Maintenance Scheduler Microservice

An Express service that optimizes daily vehicle maintenance schedules to maximize operational impact across multiple depots under strict mechanic-hour budgets.

## Knapsack Solver Algorithm
We modeled this optimization problem as the classic **0/1 Knapsack problem**:
- **Capacity**: Depot `MechanicHours` budget.
- **Items**: Vehicles requiring service, where each has a `Duration` (weight) and an `Impact` score (value).
- **Goal**: Select a subset of vehicles for each depot to maximize the sum of their impact scores without exceeding the mechanic-hour budget.

We implemented a custom Dynamic Programming solver with a 2D state matrix ($O(N \times W)$ time and space complexity) to guarantee absolute mathematical optimality and handle large input limits efficiently. Backtracking is performed to reconstruct the chronological list of selected vehicles.

## Setup & Running
Install dependencies:
```bash
npm install
```

Start the application:
```bash
node server.js
```

## REST API Endpoint

### Get Daily Schedule
- **URL**: `GET /api/schedule`
- **Response**:
  ```json
  {
    "success": true,
    "executionTimeMs": 28,
    "depots": [
      {
        "depotID": 1,
        "mechanicHoursBudget": 60,
        "totalImpact": 181,
        "hoursUsed": 60,
        "vehiclesToService": [
          { "TaskID": "...", "Duration": 2, "Impact": 9 },
          ...
        ]
      }
    ]
  }
  ```
