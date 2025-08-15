const fs = require('fs');
const path = require('path');
const logger = require('./logger');

class Analytics {
  constructor() {
    this.metrics = {
      scraping: {
        totalSessions: 0,
        successfulSessions: 0,
        failedSessions: 0,
        totalListings: 0,
        uniqueListings: 0,
        duplicatesRemoved: 0,
        averageSessionDuration: 0,
        averageListingsPerSession: 0
      },
      performance: {
        averageResponseTime: 0,
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        averageListingsPerMinute: 0,
        peakListingsPerMinute: 0
      },
      antiDetection: {
        proxySuccessRate: 0,
        userAgentSuccessRate: 0,
        sessionSuccessRate: 0,
        totalBlockedRequests: 0,
        totalCaptchaChallenges: 0,
        totalIncapsulaBlocks: 0
      },
      sources: {
        autotrader: { listings: 0, successRate: 0, averageTime: 0 },
        kijiji: { listings: 0, successRate: 0, averageTime: 0 },
        facebook: { listings: 0, successRate: 0, averageTime: 0 }
      },
      hourly: {},
      daily: {},
      weekly: {}
    };
    
    this.analyticsFile = path.join(process.cwd(), '.taskmaster', 'analytics.json');
    this.ensureAnalyticsDirectory();
    this.loadAnalytics();
  }

  ensureAnalyticsDirectory() {
    const analyticsDir = path.dirname(this.analyticsFile);
    if (!fs.existsSync(analyticsDir)) {
      fs.mkdirSync(analyticsDir, { recursive: true });
    }
  }

  loadAnalytics() {
    try {
      if (fs.existsSync(this.analyticsFile)) {
        const data = fs.readFileSync(this.analyticsFile, 'utf8');
        this.metrics = JSON.parse(data);
        logger.info('Analytics loaded from file');
      }
    } catch (error) {
      logger.error('Failed to load analytics:', error.message);
    }
  }

  saveAnalytics() {
    try {
      fs.writeFileSync(this.analyticsFile, JSON.stringify(this.metrics, null, 2));
      logger.debug('Analytics saved to file');
    } catch (error) {
      logger.error('Failed to save analytics:', error.message);
    }
  }

  recordScrapingSession(sessionData) {
    const {
      success,
      duration,
      totalListings,
      uniqueListings,
      duplicatesRemoved,
      sourceStats
    } = sessionData;

    this.metrics.scraping.totalSessions++;
    
    if (success) {
      this.metrics.scraping.successfulSessions++;
    } else {
      this.metrics.scraping.failedSessions++;
    }

    this.metrics.scraping.totalListings += totalListings;
    this.metrics.scraping.uniqueListings += uniqueListings;
    this.metrics.scraping.duplicatesRemoved += duplicatesRemoved;

    // Update average session duration
    const currentAvg = this.metrics.scraping.averageSessionDuration;
    const totalSessions = this.metrics.scraping.totalSessions;
    this.metrics.scraping.averageSessionDuration = 
      (currentAvg * (totalSessions - 1) + duration) / totalSessions;

    // Update average listings per session
    this.metrics.scraping.averageListingsPerSession = 
      this.metrics.scraping.totalListings / this.metrics.scraping.totalSessions;

    // Update source statistics
    if (sourceStats) {
      Object.entries(sourceStats).forEach(([source, stats]) => {
        if (this.metrics.sources[source]) {
          this.metrics.sources[source].listings += stats.listingsFound || 0;
          this.metrics.sources[source].successRate = 
            (this.metrics.sources[source].successRate + (stats.successRate || 0)) / 2;
        }
      });
    }

    // Record hourly statistics
    const hour = new Date().getHours();
    if (!this.metrics.hourly[hour]) {
      this.metrics.hourly[hour] = { sessions: 0, listings: 0, successRate: 0 };
    }
    this.metrics.hourly[hour].sessions++;
    this.metrics.hourly[hour].listings += totalListings;
    this.metrics.hourly[hour].successRate = 
      (this.metrics.hourly[hour].successRate * (this.metrics.hourly[hour].sessions - 1) + (success ? 100 : 0)) / 
      this.metrics.hourly[hour].sessions;

    // Record daily statistics
    const today = new Date().toISOString().split('T')[0];
    if (!this.metrics.daily[today]) {
      this.metrics.daily[today] = { sessions: 0, listings: 0, successRate: 0 };
    }
    this.metrics.daily[today].sessions++;
    this.metrics.daily[today].listings += totalListings;
    this.metrics.daily[today].successRate = 
      (this.metrics.daily[today].successRate * (this.metrics.daily[today].sessions - 1) + (success ? 100 : 0)) / 
      this.metrics.daily[today].sessions;

    this.saveAnalytics();
  }

  recordRequest(requestData) {
    const {
      success,
      responseTime,
      source,
      blocked = false,
      captcha = false,
      incapsula = false
    } = requestData;

    this.metrics.performance.totalRequests++;
    
    if (success) {
      this.metrics.performance.successfulRequests++;
    } else {
      this.metrics.performance.failedRequests++;
    }

    // Update average response time
    const currentAvg = this.metrics.performance.averageResponseTime;
    const totalRequests = this.metrics.performance.totalRequests;
    this.metrics.performance.averageResponseTime = 
      (currentAvg * (totalRequests - 1) + responseTime) / totalRequests;

    // Record anti-detection metrics
    if (blocked) this.metrics.antiDetection.totalBlockedRequests++;
    if (captcha) this.metrics.antiDetection.totalCaptchaChallenges++;
    if (incapsula) this.metrics.antiDetection.totalIncapsulaBlocks++;

    this.saveAnalytics();
  }

  recordAntiDetectionMetrics(metrics) {
    const {
      proxySuccessRate,
      userAgentSuccessRate,
      sessionSuccessRate
    } = metrics;

    if (proxySuccessRate !== undefined) {
      this.metrics.antiDetection.proxySuccessRate = 
        (this.metrics.antiDetection.proxySuccessRate + proxySuccessRate) / 2;
    }
    
    if (userAgentSuccessRate !== undefined) {
      this.metrics.antiDetection.userAgentSuccessRate = 
        (this.metrics.antiDetection.userAgentSuccessRate + userAgentSuccessRate) / 2;
    }
    
    if (sessionSuccessRate !== undefined) {
      this.metrics.antiDetection.sessionSuccessRate = 
        (this.metrics.antiDetection.sessionSuccessRate + sessionSuccessRate) / 2;
    }

    this.saveAnalytics();
  }

  getPerformanceReport() {
    const successRate = this.metrics.scraping.totalSessions > 0 
      ? (this.metrics.scraping.successfulSessions / this.metrics.scraping.totalSessions) * 100 
      : 0;

    const requestSuccessRate = this.metrics.performance.totalRequests > 0 
      ? (this.metrics.performance.successfulRequests / this.metrics.performance.totalRequests) * 100 
      : 0;

    return {
      overview: {
        totalSessions: this.metrics.scraping.totalSessions,
        successRate: successRate.toFixed(2) + '%',
        totalListings: this.metrics.scraping.totalListings,
        uniqueListings: this.metrics.scraping.uniqueListings,
        duplicatesRemoved: this.metrics.scraping.duplicatesRemoved,
        averageSessionDuration: (this.metrics.scraping.averageSessionDuration / 1000).toFixed(2) + 's',
        averageListingsPerSession: this.metrics.scraping.averageListingsPerSession.toFixed(2)
      },
      performance: {
        totalRequests: this.metrics.performance.totalRequests,
        requestSuccessRate: requestSuccessRate.toFixed(2) + '%',
        averageResponseTime: this.metrics.performance.averageResponseTime.toFixed(2) + 'ms',
        averageListingsPerMinute: this.metrics.performance.averageListingsPerMinute.toFixed(2)
      },
      antiDetection: {
        proxySuccessRate: this.metrics.antiDetection.proxySuccessRate.toFixed(2) + '%',
        userAgentSuccessRate: this.metrics.antiDetection.userAgentSuccessRate.toFixed(2) + '%',
        sessionSuccessRate: this.metrics.antiDetection.sessionSuccessRate.toFixed(2) + '%',
        totalBlockedRequests: this.metrics.antiDetection.totalBlockedRequests,
        totalCaptchaChallenges: this.metrics.antiDetection.totalCaptchaChallenges,
        totalIncapsulaBlocks: this.metrics.antiDetection.totalIncapsulaBlocks
      },
      sources: this.metrics.sources,
      trends: {
        hourly: this.metrics.hourly,
        daily: this.metrics.daily
      }
    };
  }

  getTrendsReport(days = 7) {
    const now = new Date();
    const dailyData = [];
    
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const dayData = this.metrics.daily[dateStr] || { sessions: 0, listings: 0, successRate: 0 };
      dailyData.push({
        date: dateStr,
        ...dayData
      });
    }

    return {
      dailyTrends: dailyData,
      averageDailySessions: dailyData.reduce((sum, day) => sum + day.sessions, 0) / days,
      averageDailyListings: dailyData.reduce((sum, day) => sum + day.listings, 0) / days,
      averageDailySuccessRate: dailyData.reduce((sum, day) => sum + day.successRate, 0) / days
    };
  }

  getHourlyHeatmap() {
    const heatmap = [];
    for (let hour = 0; hour < 24; hour++) {
      const hourData = this.metrics.hourly[hour] || { sessions: 0, listings: 0, successRate: 0 };
      heatmap.push({
        hour: hour,
        sessions: hourData.sessions,
        listings: hourData.listings,
        successRate: hourData.successRate
      });
    }
    return heatmap;
  }

  exportAnalytics(format = 'json') {
    const report = this.getPerformanceReport();
    
    if (format === 'json') {
      return JSON.stringify(report, null, 2);
    } else if (format === 'csv') {
      // Convert to CSV format
      const csv = [];
      csv.push('Metric,Value');
      csv.push(`Total Sessions,${report.overview.totalSessions}`);
      csv.push(`Success Rate,${report.overview.successRate}`);
      csv.push(`Total Listings,${report.overview.totalListings}`);
      csv.push(`Unique Listings,${report.overview.uniqueListings}`);
      csv.push(`Average Session Duration,${report.overview.averageSessionDuration}`);
      csv.push(`Average Listings Per Session,${report.overview.averageListingsPerSession}`);
      return csv.join('\n');
    }
    
    return report;
  }

  resetAnalytics() {
    this.metrics = {
      scraping: {
        totalSessions: 0,
        successfulSessions: 0,
        failedSessions: 0,
        totalListings: 0,
        uniqueListings: 0,
        duplicatesRemoved: 0,
        averageSessionDuration: 0,
        averageListingsPerSession: 0
      },
      performance: {
        averageResponseTime: 0,
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        averageListingsPerMinute: 0,
        peakListingsPerMinute: 0
      },
      antiDetection: {
        proxySuccessRate: 0,
        userAgentSuccessRate: 0,
        sessionSuccessRate: 0,
        totalBlockedRequests: 0,
        totalCaptchaChallenges: 0,
        totalIncapsulaBlocks: 0
      },
      sources: {
        autotrader: { listings: 0, successRate: 0, averageTime: 0 },
        kijiji: { listings: 0, successRate: 0, averageTime: 0 },
        facebook: { listings: 0, successRate: 0, averageTime: 0 }
      },
      hourly: {},
      daily: {},
      weekly: {}
    };
    
    this.saveAnalytics();
    logger.info('Analytics reset');
  }
}

module.exports = new Analytics();
