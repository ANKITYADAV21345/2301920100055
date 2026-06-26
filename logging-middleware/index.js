const fs = require('fs');
const path = require('path');

// Reusable zero-dependency .env loader
function loadEnv() {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      content.split(/\r?\n/).forEach(line => {
        const part = line.trim();
        if (!part || part.startsWith('#')) return;
        const index = part.indexOf('=');
        if (index > 0) {
          const key = part.slice(0, index).trim();
          const val = part.slice(index + 1).trim().replace(/^['"]|['"]$/g, '');
          process.env[key] = val;
        }
      });
    }
  } catch (e) {
    // Ignore error
  }
}

// Load env at module initialization
loadEnv();

let cachedToken = null;
let tokenExpiry = 0;

// Configuration values from environment
const email = process.env.EVAL_EMAIL || 'cse23167@glbitm.ac.in';
const name = process.env.EVAL_NAME || 'ankit yadav';
const rollNo = process.env.EVAL_ROLL_NO || '2301920100055';
const accessCode = process.env.EVAL_ACCESS_CODE || 'xxkJnk';
const clientID = process.env.EVAL_CLIENT_ID || '6a8f8ae9-1928-4f3d-9c85-2b7309dbb970';
const clientSecret = process.env.EVAL_CLIENT_SECRET || 'zvSycdywSVphHDcM';

const VALID_STACKS = new Set(['backend', 'frontend']);
const VALID_LEVELS = new Set(['debug', 'info', 'warn', 'error', 'fatal']);
const VALID_PACKAGES = new Set([
  'cache', 'controller', 'cron_job', 'db', 'domain', 'handler',
  'repository', 'route', 'service', 'auth', 'config', 'middleware', 'utils'
]);

/**
 * Automatically fetch or renew the Auth Token (JWT)
 */
async function getAuthToken() {
  const now = Math.floor(Date.now() / 1000);
  // Re-use token if it is valid and has at least 15 seconds remaining
  if (cachedToken && now < (tokenExpiry - 15)) {
    return cachedToken;
  }

  try {
    const response = await fetch('http://4.224.186.213/evaluation-service/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        name,
        rollNo,
        accessCode,
        clientID,
        clientSecret
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Auth failed with status ${response.status}: ${errText}`);
    }

    const data = await response.json();
    cachedToken = data.access_token;
    tokenExpiry = data.expires_in;
    return cachedToken;
  } catch (error) {
    console.error('[Logger Auth Error]:', error.message);
    throw error;
  }
}

/**
 * Log message to the Test Server
 * @param {string} stack - 'backend' or 'frontend'
 * @param {string} level - 'debug', 'info', 'warn', 'error', 'fatal'
 * @param {string} pkg - package identifier
 * @param {string} message - description of the event
 */
async function Log(stack, level, pkg, message) {
  // Normalize parameters
  const s = String(stack).toLowerCase();
  const l = String(level).toLowerCase();
  const p = String(pkg).toLowerCase();

  // Truncate message to 48 characters to meet test server constraints
  const msg = String(message).slice(0, 48);

  // Validate fields locally to prevent invalid API calls
  if (!VALID_STACKS.has(s)) {
    console.warn(`[Local Logger Warning] Invalid stack value: "${stack}"`);
  }
  if (!VALID_LEVELS.has(l)) {
    console.warn(`[Local Logger Warning] Invalid level value: "${level}"`);
  }
  if (!VALID_PACKAGES.has(p)) {
    console.warn(`[Local Logger Warning] Invalid package value: "${pkg}"`);
  }

  try {
    const token = await getAuthToken();
    const response = await fetch('http://4.224.186.213/evaluation-service/logs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        stack: s,
        level: l,
        package: p,
        message: msg
      })
    });

    const resJson = await response.json();
    if (!response.ok) {
      console.error('[Logger Send Failed]:', resJson);
      return null;
    }
    return resJson;
  } catch (error) {
    console.error('[Logger Error]: Failed to send log to server:', error.message);
    return null;
  }
}

module.exports = { Log, getAuthToken };
