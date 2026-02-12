import express from 'express';
import cookieParser from 'cookie-parser';
import session from 'express-session';
import passport from 'passport';
import { Server } from 'socket.io';
import { createServer } from 'http';
import { config } from './config/environment';
import { logInfo, logError } from './config/logger';
import { database } from './config/database';
import { redis } from './config/redis';
import { createSessionMiddleware } from './config/session';
import { configurePassport } from './config/passport';
import { SocketService } from './services/socketService';
import { ScheduledJobService } from './services/scheduledJobService';
import { autoRecoveryService } from './services/autoRecoveryService';
import { disasterRecoveryService } from './services/disasterRecoveryService';
import { backupService } from './services/backupService';
import { productionMonitoringService } from './services/productionMonitoringService';
import { apmService } from './services/apmService';

// Middleware imports
import {
  helmetConfig,
  corsConfig,
  apiRateLimiter,
  sanitizeInput,
  preventInjection,
  securityHeaders,
  enforceHTTPS,
  enforceWSS,
} from './middleware/security';
import {
  errorHandler,
  notFoundHandler,
  correlationIdMiddleware,
} from './middleware/errorHandler';
import { performanceTrackingMiddleware } from './middleware/performanceTracking';
import { httpLogger, securityLogger } from './middleware/httpLogger';
import { apmTracking, correlationId } from './middleware/apmTracking';

// Route imports
import authRoutes from './routes/auth';
import donorProfileRoutes from './routes/donorProfile';
import seekerProfileRoutes from './routes/seekerProfile';
import bloodRequestRoutes from './routes/bloodRequest';
import chatRoutes from './routes/chat';
import notificationRoutes from './routes/notifications';
import notificationPreferencesRoutes from './routes/notificationPreferences';
import adminRoutes from './routes/admin';
import abuseReportRoutes from './routes/abuseReport';
import cacheRoutes from './routes/cache';
import performanceRoutes from './routes/performance';
import securityMonitoringRoutes from './routes/securityMonitoring';
import healthRoutes from './routes/health';
import backupRoutes from './routes/backup';
import monitoringRoutes from './routes/monitoring';
import apiDocsRoutes from './routes/apiDocs';
import complianceRoutes from './routes/compliance';

export class App {
  public app: express.Application;
  public server: any;
  public io: Server;
  public socketService!: SocketService; // Use definite assignment assertion
  public scheduledJobService: ScheduledJobService;

  constructor() {
    this.app = express();
    this.server = createServer(this.app);
    this.io = new Server(this.server, {
      cors: {
        origin: config.CORS_ORIGIN,
        methods: ['GET', 'POST'],
        credentials: true,
      },
      // Connection timeout and ping settings
      pingTimeout: 60000,
      pingInterval: 25000,
    });

    this.scheduledJobService = new ScheduledJobService();

    this.initializePassport();
    this.initializeMiddleware();
    this.initializeRoutes();
    this.initializeErrorHandling();
    this.initializeSocketIO();
  }

  private initializePassport(): void {
    // Configure Passport strategies
    configurePassport();

    // Initialize Passport
    this.app.use(passport.initialize());
  }

  private initializeMiddleware(): void {
    // HTTPS/WSS enforcement (must be first)
    this.app.use(enforceHTTPS);
    this.app.use(enforceWSS);

    // Correlation ID middleware (early in the chain)
    this.app.use(correlationId);
    this.app.use(correlationIdMiddleware);

    // APM tracking middleware
    this.app.use(apmTracking);

    // HTTP request logging (production-grade)
    this.app.use(httpLogger);
    this.app.use(securityLogger);

    // Security middleware
    this.app.use(helmetConfig);
    this.app.use(corsConfig);
    this.app.use(securityHeaders);

    // Body parsing middleware (must come before sanitization)
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Input sanitization and injection prevention
    this.app.use(sanitizeInput);
    this.app.use(preventInjection);

    this.app.use(cookieParser());

    // Session middleware with Redis store
    this.app.use(session(createSessionMiddleware()));

    // Performance tracking middleware (before routes)
    this.app.use(performanceTrackingMiddleware);

    // Rate limiting
    this.app.use('/api', apiRateLimiter);
  }

  private initializeRoutes(): void {
    // API Documentation (before other routes for easy access)
    this.app.use('/api/docs', apiDocsRoutes);

    // Health check endpoints (before other routes for quick access)
    this.app.use('/api/health', healthRoutes);

    // Legacy health check endpoint for backward compatibility
    this.app.get('/health', async (_req, res) => {
      const socketStats = this.socketService?.getConnectionStats() || {
        totalConnections: 0,
        activeRooms: 0,
        messagesDelivered: 0,
        averageResponseTime: 0,
      };

      res.status(200).json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        environment: config.NODE_ENV,
        database: database.getConnectionStatus() ? 'connected' : 'disconnected',
        redis: redis.getConnectionStatus() ? 'connected' : 'disconnected',
        websocket: {
          status: 'active',
          connectedUsers: this.socketService?.getConnectedUsersCount() || 0,
          ...socketStats,
        },
      });
    });

    // API routes
    this.app.use('/api/auth', authRoutes);
    this.app.use('/api/donors', donorProfileRoutes);
    this.app.use('/api/seekers', seekerProfileRoutes);
    this.app.use('/api/requests', bloodRequestRoutes);
    this.app.use('/api/chat', chatRoutes);
    this.app.use('/api/notifications', notificationRoutes);
    this.app.use(
      '/api/notification-preferences',
      notificationPreferencesRoutes
    );
    this.app.use('/api/admin', adminRoutes);
    this.app.use('/api/abuse-reports', abuseReportRoutes);
    this.app.use('/api/cache', cacheRoutes);
    this.app.use('/api/performance', performanceRoutes);
    this.app.use('/api/security', securityMonitoringRoutes);
    this.app.use('/api/backup', backupRoutes);
    this.app.use('/api/monitoring', monitoringRoutes);
    this.app.use('/api/compliance', complianceRoutes);

    // Placeholder API endpoint for testing
    this.app.get('/api/test', (_req, res) => {
      res.json({
        message: 'Blood Donation Platform API is running!',
        timestamp: new Date().toISOString(),
        websocket: 'enabled',
      });
    });
  }

  private initializeErrorHandling(): void {
    // 404 handler
    this.app.use(notFoundHandler);

    // Global error handler
    this.app.use(errorHandler);
  }

  private initializeSocketIO(): void {
    // Initialize the Socket service with proper authentication and room management
    this.socketService = new SocketService(this.io);

    // Make socketService available to routes
    this.app.set('socketService', this.socketService);

    console.log('✅ WebSocket infrastructure initialized with Socket.io');
    console.log('🔐 Socket authentication middleware configured');
    console.log('💬 Real-time chat system ready');
    console.log('🔒 Message encryption enabled');
  }

  public async start(): Promise<void> {
    try {
      // Connect to database
      await database.connect();
      logInfo('Database connected successfully');

      // Create optimized indexes
      if (config.NODE_ENV !== 'test') {
        try {
          const { createOptimizedIndexes } = await import('./config/indexes');
          const results = await createOptimizedIndexes();
          const successful = results.filter(r => r.success).length;
          const failed = results.filter(r => !r.success).length;
          logInfo('Database indexes created', { successful, failed });
        } catch (error) {
          logError(error as Error, { context: 'index_creation' });
          // Don't fail startup if index creation fails
        }
      }

      // Connect to Redis
      await redis.connect();
      logInfo('Redis connected successfully');

      // Start scheduled jobs
      this.scheduledJobService.startScheduledJobs();
      logInfo('Scheduled jobs started');

      // Start auto-recovery monitoring
      autoRecoveryService.startMonitoring();
      logInfo('Auto-recovery monitoring started');

      // Initialize disaster recovery and backup services
      if (config.NODE_ENV !== 'test') {
        await disasterRecoveryService.initialize();
        logInfo('Disaster recovery service initialized');
        
        // Schedule automated backups if enabled
        if (config.AUTO_BACKUP_ENABLED) {
          backupService.scheduleAutomatedBackups(config.AUTO_BACKUP_INTERVAL_HOURS);
          logInfo('Automated backups scheduled', {
            interval: `${config.AUTO_BACKUP_INTERVAL_HOURS} hours`,
          });
        }
      }

      // Start production monitoring
      if (config.NODE_ENV === 'production') {
        productionMonitoringService.startMonitoring();
        productionMonitoringService.logStartup(config);
        
        // Start APM service
        apmService.startMonitoring();
        logInfo('APM service started');
      }

      // Start server
      this.server.listen(config.PORT, () => {
        logInfo('Server started successfully', {
          port: config.PORT,
          environment: config.NODE_ENV,
          nodeVersion: process.version,
        });
        
        // Console output for visibility
        console.log(`🚀 Server running on port ${config.PORT}`);
        console.log(`📊 Environment: ${config.NODE_ENV}`);
        console.log(`🔗 Health check: http://localhost:${config.PORT}/health`);
        console.log(`💬 WebSocket server: ws://localhost:${config.PORT}`);
        console.log(`🩸 Blood Donation Platform API ready!`);
      });
    } catch (error) {
      logError(error as Error, { context: 'server_startup' });
      console.error('Failed to start server:', error);
      process.exit(1);
    }
  }

  public async stop(): Promise<void> {
    try {
      logInfo('Initiating graceful shutdown');

      // Stop production monitoring
      if (config.NODE_ENV === 'production') {
        productionMonitoringService.stopMonitoring();
        productionMonitoringService.logShutdown();
        
        // Stop APM service
        apmService.stopMonitoring();
      }

      // Stop disaster recovery monitoring
      if (config.NODE_ENV !== 'test') {
        disasterRecoveryService.stop();
      }

      // Stop auto-recovery monitoring
      autoRecoveryService.stopMonitoring();

      // Stop scheduled jobs
      this.scheduledJobService.stopScheduledJobs();

      // Cleanup socket service
      if (this.socketService) {
        this.socketService.cleanup();
      }

      await database.disconnect();
      await redis.disconnect();
      this.server.close();
      
      logInfo('Server stopped gracefully');
      console.log('Server stopped gracefully');
    } catch (error) {
      logError(error as Error, { context: 'server_shutdown' });
      console.error('Error stopping server:', error);
    }
  }
}

export default App;
