const { Log } = require('./index');

async function runTest() {
  console.log('Starting Logging Middleware test...');
  try {
    const result = await Log(
      'backend',
      'info',
      'middleware',
      'Logging middleware tested successfully!'
    );
    console.log('Log API Response:', result);
    if (result && result.logID) {
      console.log('SUCCESS: Log pushed successfully. Log ID:', result.logID);
    } else {
      console.log('FAILED: No logID returned from server.');
    }
  } catch (error) {
    console.error('Test execution failed:', error);
  }
}

runTest();
