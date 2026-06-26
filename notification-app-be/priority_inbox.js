const { Log, getAuthToken } = require('logging-middleware');

// Numerical weight mapping for notification types
const WEIGHT_MAP = {
  'placement': 3,
  'result': 2,
  'event': 1
};

// Boost coefficient (in seconds) - represents a 24-hour priority window
const BOOST_SECONDS = 24 * 3600;

async function getPriorityInbox() {
  await Log('backend', 'info', 'service', 'Starting priority inbox calculator');

  try {
    // 1. Get Authentication Token
    await Log('backend', 'debug', 'auth', 'Requesting JWT token for notifications API');
    const token = await getAuthToken();

    // 2. Fetch Notifications from the Test Server
    await Log('backend', 'debug', 'service', 'Fetching notifications list from test server');
    const response = await fetch('http://4.224.186.213/evaluation-service/notifications', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch notifications: ${response.statusText}`);
    }

    const { notifications } = await response.json();
    await Log('backend', 'info', 'service', `Successfully fetched ${notifications.length} notifications`);

    // 3. Process and Rank Notifications
    const rankedNotifications = notifications.map(notif => {
      const type = String(notif.Type || notif.type).toLowerCase();
      const weight = WEIGHT_MAP[type] || 0;
      
      // Parse the timestamp (format: YYYY-MM-DD HH:MM:SS)
      const timestampString = notif.Timestamp || notif.timestamp;
      // Convert space to T for ISO format parsing compatibility
      const isoString = timestampString.replace(' ', 'T');
      const timeMs = Date.parse(isoString) || Date.now();
      const unixSeconds = Math.floor(timeMs / 1000);

      // Score = Weight * 24 hours (in seconds) + Unix Timestamp
      const priorityScore = (weight * BOOST_SECONDS) + unixSeconds;

      return {
        id: notif.ID || notif.id,
        type: notif.Type || notif.type,
        message: notif.Message || notif.message,
        timestamp: timestampString,
        weight: weight,
        unixSeconds: unixSeconds,
        priorityScore: priorityScore
      };
    });

    // Sort descending by priority score, using recency as a secondary sort key if scores match
    rankedNotifications.sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) {
        return b.priorityScore - a.priorityScore;
      }
      return b.unixSeconds - a.unixSeconds;
    });

    // Extract top 10
    const top10 = rankedNotifications.slice(0, 10);
    await Log('backend', 'info', 'service', 'Extracted top 10 priority notifications');

    // Display formatted results
    console.log('\n=========================================');
    console.log('       TOP 10 PRIORITY NOTIFICATIONS     ');
    console.log('=========================================');
    
    const displayTable = top10.map((n, idx) => ({
      Rank: idx + 1,
      Type: n.type,
      Message: n.message.length > 30 ? n.message.slice(0, 27) + '...' : n.message,
      Timestamp: n.timestamp,
      Weight: n.weight,
      Score: n.priorityScore
    }));
    
    console.table(displayTable);
    console.log('=========================================\n');

    // Save outputs locally as a JSON dump
    const fs = require('fs');
    fs.writeFileSync('priority_inbox_output.json', JSON.stringify(top10, null, 2));

  } catch (error) {
    await Log('backend', 'error', 'handler', `Priority inbox error: ${error.message}`);
    console.error('Error fetching priority inbox:', error.message);
  }
}

// Execute the Priority Inbox
getPriorityInbox();
