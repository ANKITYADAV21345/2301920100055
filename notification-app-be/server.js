const express = require('express');
const { Log, getAuthToken } = require('logging-middleware');

const app = express();
const PORT = process.env.PORT || 3001;

const WEIGHT_MAP = {
  'placement': 3,
  'result': 2,
  'event': 1
};
const BOOST_SECONDS = 24 * 3600;

app.get('/', async (req, res) => {
  await Log('backend', 'info', 'route', 'Web Priority Inbox dashboard hit');
  try {
    const token = await getAuthToken();
    const response = await fetch('http://4.224.186.213/evaluation-service/notifications', {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch notifications: ${response.statusText}`);
    }

    const { notifications } = await response.json();

    const rankedNotifications = notifications.map(notif => {
      const type = String(notif.Type || notif.type).toLowerCase();
      const weight = WEIGHT_MAP[type] || 0;
      const timestampString = notif.Timestamp || notif.timestamp;
      const isoString = timestampString.replace(' ', 'T');
      const timeMs = Date.parse(isoString) || Date.now();
      const unixSeconds = Math.floor(timeMs / 1000);
      const priorityScore = (weight * BOOST_SECONDS) + unixSeconds;

      return {
        id: notif.ID || notif.id,
        type: notif.Type || notif.type,
        message: notif.Message || notif.message,
        timestamp: timestampString,
        weight: weight,
        priorityScore: priorityScore
      };
    });

    rankedNotifications.sort((a, b) => b.priorityScore - a.priorityScore);
    const top10 = rankedNotifications.slice(0, 10);

    // Render a premium styled HTML Dashboard page
    const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Priority Inbox Dashboard</title>
      <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;800&display=swap" rel="stylesheet">
      <style>
        :root {
          --bg-grad: linear-gradient(135deg, #0f0c1b 0%, #1a103c 50%, #05020c 100%);
          --card-bg: rgba(255, 255, 255, 0.03);
          --card-border: rgba(255, 255, 255, 0.08);
          --text-primary: #f3f0ff;
          --text-secondary: #a59fc4;
          --accent-placement: linear-gradient(135deg, #ff416c 0%, #ff4b2b 100%);
          --accent-result: linear-gradient(135deg, #4776e6 0%, #8e54e9 100%);
          --accent-event: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);
        }
        
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        body {
          font-family: 'Outfit', sans-serif;
          background: var(--bg-grad);
          color: var(--text-primary);
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 40px 20px;
          overflow-x: hidden;
        }

        .container {
          width: 100%;
          max-width: 960px;
          background: var(--card-bg);
          border: 1px solid var(--card-border);
          border-radius: 24px;
          backdrop-filter: blur(20px);
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
          padding: 40px;
          position: relative;
        }

        .container::before {
          content: '';
          position: absolute;
          top: -2px;
          left: -2px;
          right: -2px;
          bottom: -2px;
          background: linear-gradient(45deg, #ff416c, #8e54e9, #38ef7d);
          z-index: -1;
          border-radius: 26px;
          opacity: 0.15;
          filter: blur(10px);
        }

        header {
          margin-bottom: 30px;
          text-align: center;
        }

        h1 {
          font-size: 2.2rem;
          font-weight: 800;
          letter-spacing: -0.5px;
          background: linear-gradient(45deg, #ffffff, #a59fc4);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          margin-bottom: 10px;
        }

        p.subtitle {
          color: var(--text-secondary);
          font-size: 1.1rem;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 20px;
          text-align: left;
        }

        th {
          color: var(--text-secondary);
          font-weight: 600;
          font-size: 0.95rem;
          text-transform: uppercase;
          letter-spacing: 1px;
          padding: 16px 20px;
          border-bottom: 1px solid var(--card-border);
        }

        tr {
          transition: background-color 0.2s ease;
        }

        tr:hover {
          background-color: rgba(255, 255, 255, 0.02);
        }

        td {
          padding: 18px 20px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          font-size: 1rem;
        }

        .badge {
          display: inline-block;
          padding: 6px 12px;
          border-radius: 12px;
          font-size: 0.8rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #fff;
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);
        }

        .badge-placement {
          background: var(--accent-placement);
        }

        .badge-result {
          background: var(--accent-result);
        }

        .badge-event {
          background: var(--accent-event);
        }

        .rank {
          font-weight: 800;
          color: #8e54e9;
          font-size: 1.1rem;
        }

        .msg-text {
          font-weight: 400;
        }

        .score-text {
          font-family: monospace;
          color: #38ef7d;
          font-weight: 600;
        }

        .timestamp-text {
          color: var(--text-secondary);
          font-size: 0.9rem;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <header>
          <h1>CAMPUS PRIORITY INBOX</h1>
          <p class="subtitle">Top 10 Most Important Unread Student Notifications</p>
        </header>
        <table>
          <thead>
            <tr>
              <th style="width: 8%;">Rank</th>
              <th style="width: 18%;">Type</th>
              <th style="width: 44%;">Notification Message</th>
              <th style="width: 18%;">Received At</th>
              <th style="width: 12%;">Priority Score</th>
            </tr>
          </thead>
          <tbody>
            ${top10.map((n, idx) => `
              <tr>
                <td class="rank">#${idx + 1}</td>
                <td><span class="badge badge-${n.type.toLowerCase()}">${n.type}</span></td>
                <td class="msg-text">${n.message}</td>
                <td class="timestamp-text">${n.timestamp}</td>
                <td class="score-text">${n.priorityScore}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </body>
    </html>
    `;
    res.send(html);

  } catch (error) {
    res.status(500).send(`Error rendering dashboard: ${error.message}`);
  }
});

app.get('/api/priority', async (req, res) => {
  await Log('backend', 'info', 'route', 'API Priority Inbox endpoint hit');
  try {
    const token = await getAuthToken();
    const response = await fetch('http://4.224.186.213/evaluation-service/notifications', {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch notifications: ${response.statusText}`);
    }

    const { notifications } = await response.json();

    const rankedNotifications = notifications.map(notif => {
      const type = String(notif.Type || notif.type).toLowerCase();
      const weight = WEIGHT_MAP[type] || 0;
      const timestampString = notif.Timestamp || notif.timestamp;
      const isoString = timestampString.replace(' ', 'T');
      const timeMs = Date.parse(isoString) || Date.now();
      const unixSeconds = Math.floor(timeMs / 1000);
      const priorityScore = (weight * BOOST_SECONDS) + unixSeconds;

      return {
        id: notif.ID || notif.id,
        type: notif.Type || notif.type,
        message: notif.Message || notif.message,
        timestamp: timestampString,
        weight: weight,
        priorityScore: priorityScore
      };
    });

    rankedNotifications.sort((a, b) => b.priorityScore - a.priorityScore);
    const top10 = rankedNotifications.slice(0, 10);

    res.json({
      success: true,
      notifications: top10
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.listen(PORT, async () => {
  await Log('backend', 'info', 'config', `Priority Inbox Web Service listening on port ${PORT}`);
  console.log(`Priority Inbox Web Service listening on port ${PORT}`);
});
