import App from './app';
import { validateSecrets } from './config/secrets';

// Validate secrets before starting the application
try {
  validateSecrets();
} catch (error) {
  console.error('Secret validation failed:', error);
  process.exit(1);
}

// Create and start the application
const app = new App();

// Handle graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  await app.stop();
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully...');
  await app.stop();
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', error => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

// Start the server
app.start().catch(error => {
  console.error('Failed to start application:', error);
  process.exit(1);
});
