import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { logger, logInfo, logError } from '../config/logger';

interface LogEntry {
  timestamp: string;
  level: string;
  message: string;
  [key: string]: any;
}

interface LogAnalysis {
  totalEntries: number;
  byLevel: { [level: string]: number };
  errorPatterns: { pattern: string; count: number }[];
  topErrors: { message: string; count: number }[];
  timeDistribution: { hour: number; count: number }[];
  slowRequests: { endpoint: string; duration: number; timestamp: string }[];
  securityEvents: { event: string; count: number }[];
}

interface LogSearchResult {
  entries: LogEntry[];
  total: number;
  page: number;
  pageSize: number;
}

class LogAnalysisService {
  private readonly LOG_DIR = 'logs';
  private readonly MAX_SEARCH_RESULTS = 1000;

  /**
   * Analyze logs from a specific date
   */
  public async analyzeLogs(date?: string): Promise<LogAnalysis> {
    const logDate = date || this.formatDate(new Date());
    const logFile = path.join(this.LOG_DIR, `combined-${logDate}.log`);

    if (!fs.existsSync(logFile)) {
      throw new Error(`Log file not found for date: ${logDate}`);
    }

    const entries = await this.readLogFile(logFile);
    return this.performAnalysis(entries);
  }

  /**
   * Search logs
   */
  public async searchLogs(
    query: string,
    options: {
      level?: string;
      startDate?: string;
      endDate?: string;
      page?: number;
      pageSize?: number;
    } = {}
  ): Promise<LogSearchResult> {
    const { level, startDate, endDate, page = 1, pageSize = 100 } = options;

    // Get log files in date range
    const logFiles = this.getLogFilesInRange(startDate, endDate);
    
    let allEntries: LogEntry[] = [];

    for (const logFile of logFiles) {
      const entries = await this.readLogFile(logFile);
      allEntries = allEntries.concat(entries);
    }

    // Filter by query and level
    let filtered = allEntries.filter(entry => {
      const matchesQuery = query
        ? JSON.stringify(entry).toLowerCase().includes(query.toLowerCase())
        : true;
      
      const matchesLevel = level
        ? entry.level === level
        : true;

      return matchesQuery && matchesLevel;
    });

    // Sort by timestamp (newest first)
    filtered.sort((a, b) => 
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    // Paginate
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const paginatedEntries = filtered.slice(start, end);

    return {
      entries: paginatedEntries,
      total: filtered.length,
      page,
      pageSize,
    };
  }

  /**
   * Get error summary
   */
  public async getErrorSummary(days: number = 7): Promise<{
    totalErrors: number;
    errorsByDay: { date: string; count: number }[];
    topErrors: { message: string; count: number; lastOccurrence: string }[];
    errorTrend: 'increasing' | 'decreasing' | 'stable';
  }> {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

    const logFiles = this.getLogFilesInRange(
      this.formatDate(startDate),
      this.formatDate(endDate)
    );

    const errorsByDay: { [date: string]: number } = {};
    const errorMessages: { [message: string]: { count: number; lastOccurrence: string } } = {};
    let totalErrors = 0;

    for (const logFile of logFiles) {
      const entries = await this.readLogFile(logFile);
      const errors = entries.filter(e => e.level === 'error');
      
      const date = this.extractDateFromFilename(logFile);
      errorsByDay[date] = errors.length;
      totalErrors += errors.length;

      errors.forEach(error => {
        const message = error.message || 'Unknown error';
        if (!errorMessages[message]) {
          errorMessages[message] = { count: 0, lastOccurrence: error.timestamp };
        }
        errorMessages[message].count++;
        if (new Date(error.timestamp) > new Date(errorMessages[message].lastOccurrence)) {
          errorMessages[message].lastOccurrence = error.timestamp;
        }
      });
    }

    // Calculate trend
    const errorCounts = Object.values(errorsByDay);
    const firstHalf = errorCounts.slice(0, Math.floor(errorCounts.length / 2));
    const secondHalf = errorCounts.slice(Math.floor(errorCounts.length / 2));
    
    const firstHalfAvg = firstHalf.reduce((sum, c) => sum + c, 0) / firstHalf.length;
    const secondHalfAvg = secondHalf.reduce((sum, c) => sum + c, 0) / secondHalf.length;
    
    let errorTrend: 'increasing' | 'decreasing' | 'stable' = 'stable';
    if (secondHalfAvg > firstHalfAvg * 1.2) {
      errorTrend = 'increasing';
    } else if (secondHalfAvg < firstHalfAvg * 0.8) {
      errorTrend = 'decreasing';
    }

    // Top errors
    const topErrors = Object.entries(errorMessages)
      .map(([message, data]) => ({
        message,
        count: data.count,
        lastOccurrence: data.lastOccurrence,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalErrors,
      errorsByDay: Object.entries(errorsByDay).map(([date, count]) => ({ date, count })),
      topErrors,
      errorTrend,
    };
  }

  /**
   * Get performance insights
   */
  public async getPerformanceInsights(date?: string): Promise<{
    slowRequests: { endpoint: string; duration: number; count: number }[];
    averageResponseTime: number;
    p95ResponseTime: number;
    requestsByEndpoint: { endpoint: string; count: number }[];
  }> {
    const logDate = date || this.formatDate(new Date());
    const logFile = path.join(this.LOG_DIR, `combined-${logDate}.log`);

    if (!fs.existsSync(logFile)) {
      throw new Error(`Log file not found for date: ${logDate}`);
    }

    const entries = await this.readLogFile(logFile);
    const performanceEntries = entries.filter(e => e.type === 'performance' || e.duration);

    // Group by endpoint
    const endpointMetrics: { 
      [endpoint: string]: { durations: number[]; count: number } 
    } = {};

    performanceEntries.forEach(entry => {
      const endpoint = entry.endpoint || entry.operation || 'unknown';
      const duration = entry.duration || 0;

      if (!endpointMetrics[endpoint]) {
        endpointMetrics[endpoint] = { durations: [], count: 0 };
      }

      endpointMetrics[endpoint].durations.push(duration);
      endpointMetrics[endpoint].count++;
    });

    // Calculate slow requests
    const slowRequests = Object.entries(endpointMetrics)
      .map(([endpoint, data]) => ({
        endpoint,
        duration: Math.max(...data.durations),
        count: data.durations.filter(d => d > 1000).length,
      }))
      .filter(r => r.count > 0)
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 10);

    // Calculate overall metrics
    const allDurations = Object.values(endpointMetrics)
      .flatMap(m => m.durations)
      .sort((a, b) => a - b);

    const averageResponseTime = allDurations.length > 0
      ? allDurations.reduce((sum, d) => sum + d, 0) / allDurations.length
      : 0;

    const p95Index = Math.floor(allDurations.length * 0.95);
    const p95ResponseTime = allDurations[p95Index] || 0;

    // Requests by endpoint
    const requestsByEndpoint = Object.entries(endpointMetrics)
      .map(([endpoint, data]) => ({
        endpoint,
        count: data.count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      slowRequests,
      averageResponseTime,
      p95ResponseTime,
      requestsByEndpoint,
    };
  }

  /**
   * Get security insights
   */
  public async getSecurityInsights(days: number = 7): Promise<{
    totalSecurityEvents: number;
    eventsByType: { type: string; count: number }[];
    suspiciousIPs: { ip: string; eventCount: number }[];
    failedAuthAttempts: number;
    rateLimitViolations: number;
  }> {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

    const logFiles = this.getLogFilesInRange(
      this.formatDate(startDate),
      this.formatDate(endDate)
    );

    const eventsByType: { [type: string]: number } = {};
    const ipEvents: { [ip: string]: number } = {};
    let totalSecurityEvents = 0;
    let failedAuthAttempts = 0;
    let rateLimitViolations = 0;

    for (const logFile of logFiles) {
      const entries = await this.readLogFile(logFile);
      const securityEntries = entries.filter(e => 
        e.type === 'security_event' || e.event
      );

      totalSecurityEvents += securityEntries.length;

      securityEntries.forEach(entry => {
        const eventType = entry.event || 'unknown';
        eventsByType[eventType] = (eventsByType[eventType] || 0) + 1;

        if (entry.ip) {
          ipEvents[entry.ip] = (ipEvents[entry.ip] || 0) + 1;
        }

        if (eventType === 'failed_authentication') {
          failedAuthAttempts++;
        }

        if (eventType === 'rate_limit_exceeded') {
          rateLimitViolations++;
        }
      });
    }

    const suspiciousIPs = Object.entries(ipEvents)
      .map(([ip, eventCount]) => ({ ip, eventCount }))
      .filter(item => item.eventCount > 5)
      .sort((a, b) => b.eventCount - a.eventCount)
      .slice(0, 10);

    return {
      totalSecurityEvents,
      eventsByType: Object.entries(eventsByType)
        .map(([type, count]) => ({ type, count }))
        .sort((a, b) => b.count - a.count),
      suspiciousIPs,
      failedAuthAttempts,
      rateLimitViolations,
    };
  }

  /**
   * Read log file
   */
  private async readLogFile(filePath: string): Promise<LogEntry[]> {
    const entries: LogEntry[] = [];

    if (!fs.existsSync(filePath)) {
      return entries;
    }

    const fileStream = fs.createReadStream(filePath);
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity,
    });

    for await (const line of rl) {
      try {
        const entry = JSON.parse(line);
        entries.push(entry);
      } catch (error) {
        // Skip invalid JSON lines
      }
    }

    return entries;
  }

  /**
   * Perform analysis on log entries
   */
  private performAnalysis(entries: LogEntry[]): LogAnalysis {
    const byLevel: { [level: string]: number } = {};
    const errorMessages: { [message: string]: number } = {};
    const timeDistribution: { [hour: number]: number } = {};
    const slowRequests: { endpoint: string; duration: number; timestamp: string }[] = [];
    const securityEvents: { [event: string]: number } = {};

    entries.forEach(entry => {
      // Count by level
      byLevel[entry.level] = (byLevel[entry.level] || 0) + 1;

      // Track error messages
      if (entry.level === 'error') {
        const message = entry.message || 'Unknown error';
        errorMessages[message] = (errorMessages[message] || 0) + 1;
      }

      // Time distribution
      const hour = new Date(entry.timestamp).getHours();
      timeDistribution[hour] = (timeDistribution[hour] || 0) + 1;

      // Slow requests
      if (entry.duration && entry.duration > 1000) {
        slowRequests.push({
          endpoint: entry.endpoint || entry.operation || 'unknown',
          duration: entry.duration,
          timestamp: entry.timestamp,
        });
      }

      // Security events
      if (entry.type === 'security_event' && entry.event) {
        securityEvents[entry.event] = (securityEvents[entry.event] || 0) + 1;
      }
    });

    return {
      totalEntries: entries.length,
      byLevel,
      errorPatterns: [],
      topErrors: Object.entries(errorMessages)
        .map(([message, count]) => ({ message, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      timeDistribution: Object.entries(timeDistribution)
        .map(([hour, count]) => ({ hour: parseInt(hour), count }))
        .sort((a, b) => a.hour - b.hour),
      slowRequests: slowRequests
        .sort((a, b) => b.duration - a.duration)
        .slice(0, 10),
      securityEvents: Object.entries(securityEvents)
        .map(([event, count]) => ({ event, count }))
        .sort((a, b) => b.count - a.count),
    };
  }

  /**
   * Get log files in date range
   */
  private getLogFilesInRange(startDate?: string, endDate?: string): string[] {
    if (!fs.existsSync(this.LOG_DIR)) {
      return [];
    }

    const files = fs.readdirSync(this.LOG_DIR);
    const logFiles = files.filter(f => f.startsWith('combined-') && f.endsWith('.log'));

    if (!startDate && !endDate) {
      return logFiles.map(f => path.join(this.LOG_DIR, f));
    }

    return logFiles
      .filter(f => {
        const fileDate = this.extractDateFromFilename(f);
        const matchesStart = startDate ? fileDate >= startDate : true;
        const matchesEnd = endDate ? fileDate <= endDate : true;
        return matchesStart && matchesEnd;
      })
      .map(f => path.join(this.LOG_DIR, f));
  }

  /**
   * Extract date from filename
   */
  private extractDateFromFilename(filename: string): string {
    const match = filename.match(/combined-(\d{4}-\d{2}-\d{2})\.log/);
    return match ? match[1] : '';
  }

  /**
   * Format date as YYYY-MM-DD
   */
  private formatDate(date: Date): string {
    return date.toISOString().split('T')[0];
  }

  /**
   * Export logs to JSON
   */
  public async exportLogs(
    startDate: string,
    endDate: string,
    outputPath: string
  ): Promise<void> {
    const logFiles = this.getLogFilesInRange(startDate, endDate);
    let allEntries: LogEntry[] = [];

    for (const logFile of logFiles) {
      const entries = await this.readLogFile(logFile);
      allEntries = allEntries.concat(entries);
    }

    fs.writeFileSync(outputPath, JSON.stringify(allEntries, null, 2));
    logInfo('Logs exported', { outputPath, entryCount: allEntries.length });
  }
}

export const logAnalysisService = new LogAnalysisService();
