# Centralized Logging Middleware

A reusable Node.js logging package that connects to the central evaluation logging server.

## Features
- **Auto-Authentication**: Transparently handles JWT token retrieval using configured credentials.
- **In-Memory Caching & Renewal**: Caches the active JWT token and auto-refreshes it prior to expiry, ensuring zero request overhead.
- **Local Validation**: Validates stack, level, and package fields locally to minimize invalid network requests.
- **Defensive Truncation**: Automatically trims log messages exceeding 48 characters to conform to server database constraints.

## Usage
Add to dependencies in `package.json`:
```json
"dependencies": {
  "logging-middleware": "file:../logging-middleware"
}
```

Import and call the function in your application:
```javascript
const { Log } = require('logging-middleware');

// Send logs
await Log('backend', 'info', 'service', 'Service started successfully');
await Log('backend', 'error', 'db', 'Connection timeout');
```
