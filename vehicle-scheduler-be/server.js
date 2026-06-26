const express = require('express');
const { Log, getAuthToken } = require('logging-middleware');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Knapsack solver logic (0/1 Knapsack dynamic programming)
function solveKnapsack(vehicles, capacity) {
  const n = vehicles.length;
  // Initialize dynamic programming table
  const dp = Array.from({ length: n + 1 }, () => Array(capacity + 1).fill(0));

  // Build the DP table
  for (let i = 1; i <= n; i++) {
    const { Duration, Impact } = vehicles[i - 1];
    for (let w = 0; w <= capacity; w++) {
      if (Duration <= w) {
        dp[i][w] = Math.max(dp[i - 1][w], dp[i - 1][w - Duration] + Impact);
      } else {
        dp[i][w] = dp[i - 1][w];
      }
    }
  }

  // Backtrack to find the selected vehicles
  let w = capacity;
  const selected = [];
  for (let i = n; i > 0; i--) {
    if (dp[i][w] !== dp[i - 1][w]) {
      selected.push(vehicles[i - 1]);
      w -= vehicles[i - 1].Duration;
    }
  }

  // Reverse list to preserve input chronological order
  selected.reverse();

  return {
    selectedVehicles: selected,
    totalImpact: dp[n][capacity],
    hoursUsed: capacity - w
  };
}

// Health check endpoint
app.get('/', async (req, res) => {
  await Log('backend', 'info', 'route', 'Health check endpoint hit');
  res.json({
    status: 'online',
    service: 'vehicle-scheduler-be',
    timestamp: new Date().toISOString()
  });
});

// Scheduling endpoint
app.get('/api/schedule', async (req, res) => {
  const startTime = Date.now();
  await Log('backend', 'info', 'controller', 'Received request to calculate daily vehicle scheduling');

  try {
    // 1. Fetch Auth Token
    await Log('backend', 'debug', 'auth', 'Requesting JWT token for test server APIs');
    const token = await getAuthToken();

    // 2. Fetch Depots from Test Server
    await Log('backend', 'debug', 'service', 'Fetching depots data from test server');
    const depotsRes = await fetch('http://4.224.186.213/evaluation-service/depots', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!depotsRes.ok) {
      throw new Error(`Failed to fetch depots: ${depotsRes.statusText}`);
    }
    const { depots } = await depotsRes.json();
    await Log('backend', 'info', 'service', `Successfully fetched ${depots.length} depots`);

    // 3. Fetch Vehicles from Test Server
    await Log('backend', 'debug', 'service', 'Fetching vehicles data from test server');
    const vehiclesRes = await fetch('http://4.224.186.213/evaluation-service/vehicles', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!vehiclesRes.ok) {
      throw new Error(`Failed to fetch vehicles: ${vehiclesRes.statusText}`);
    }
    const { vehicles } = await vehiclesRes.json();
    await Log('backend', 'info', 'service', `Successfully fetched ${vehicles.length} vehicles`);

    // 4. Calculate schedule for each depot
    await Log('backend', 'debug', 'service', 'Starting Knapsack optimization scheduling calculations');
    const results = [];
    for (const depot of depots) {
      const { ID, MechanicHours } = depot;
      const knapsackResult = solveKnapsack(vehicles, MechanicHours);
      
      results.push({
        depotID: ID,
        mechanicHoursBudget: MechanicHours,
        totalImpact: knapsackResult.totalImpact,
        hoursUsed: knapsackResult.hoursUsed,
        vehiclesToService: knapsackResult.selectedVehicles
      });
      
      await Log(
        'backend',
        'info',
        'service',
        `Depot ID ${ID}: Optimized schedule with total impact ${knapsackResult.totalImpact} using ${knapsackResult.hoursUsed}/${MechanicHours} mechanic-hours.`
      );
    }

    const duration = Date.now() - startTime;
    await Log(
      'backend',
      'info',
      'controller',
      `Calculations completed successfully in ${duration}ms. Returning schedule response.`
    );

    res.json({
      success: true,
      executionTimeMs: duration,
      depots: results
    });

  } catch (error) {
    await Log('backend', 'error', 'handler', `Scheduling calculation error: ${error.message}`);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.listen(PORT, async () => {
  // Use Logging Middleware to log app startup (first function execution)
  await Log('backend', 'info', 'config', `Vehicle Scheduler Microservice listening on port ${PORT}`);
  console.log(`Vehicle Scheduler Microservice listening on port ${PORT}`);
});
