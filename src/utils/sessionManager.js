const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const logger = require('./logger');

class SessionManager {
  constructor() {
    this.sessions = new Map();
    this.sessionFile = path.join(process.cwd(), '.taskmaster', 'sessions.json');
    this.ensureSessionDirectory();
    this.loadSessions();
  }

  ensureSessionDirectory() {
    const sessionDir = path.dirname(this.sessionFile);
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }
  }

  loadSessions() {
    try {
      if (fs.existsSync(this.sessionFile)) {
        const data = fs.readFileSync(this.sessionFile, 'utf8');
        const sessions = JSON.parse(data);
        this.sessions = new Map(Object.entries(sessions));
        logger.info(`Loaded ${this.sessions.size} sessions from file`);
      }
    } catch (error) {
      logger.error('Failed to load sessions:', error.message);
    }
  }

  saveSessions() {
    try {
      const sessionsObj = Object.fromEntries(this.sessions);
      fs.writeFileSync(this.sessionFile, JSON.stringify(sessionsObj, null, 2));
      logger.debug(`Saved ${this.sessions.size} sessions to file`);
    } catch (error) {
      logger.error('Failed to save sessions:', error.message);
    }
  }

  createSession(options = {}) {
    const sessionId = crypto.randomUUID();
    const session = {
      id: sessionId,
      createdAt: new Date().toISOString(),
      lastUsed: new Date().toISOString(),
      userAgent: options.userAgent || null,
      proxy: options.proxy || null,
      location: options.location || 'Canada',
      timezone: options.timezone || 'America/Toronto',
      language: options.language || 'en-CA',
      requests: 0,
      successes: 0,
      failures: 0,
      totalListings: 0,
      cookies: {},
      headers: {},
      fingerprint: this.generateFingerprint(options),
      metadata: {
        browser: options.browser || 'Chrome',
        os: options.os || 'macOS',
        platform: options.platform || 'MacIntel',
        screenResolution: options.screenResolution || '1920x1080',
        colorDepth: options.colorDepth || 24,
        timezoneOffset: options.timezoneOffset || -300
      }
    };

    this.sessions.set(sessionId, session);
    this.saveSessions();
    
    logger.info(`Created new session: ${sessionId}`);
    return sessionId;
  }

  generateFingerprint(options) {
    const fingerprint = {
      userAgent: options.userAgent || '',
      screenResolution: options.screenResolution || '1920x1080',
      timezone: options.timezone || 'America/Toronto',
      language: options.language || 'en-CA',
      platform: options.platform || 'MacIntel',
      colorDepth: options.colorDepth || 24,
      pixelDepth: options.pixelDepth || 24,
      hardwareConcurrency: options.hardwareConcurrency || 4,
      deviceMemory: options.deviceMemory || 4,
      connection: options.connection || '4g'
    };

    return crypto.createHash('sha256').update(JSON.stringify(fingerprint)).digest('hex');
  }

  getSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.lastUsed = new Date().toISOString();
      session.requests++;
      this.saveSessions();
    }
    return session;
  }

  updateSession(sessionId, updates) {
    const session = this.sessions.get(sessionId);
    if (session) {
      Object.assign(session, updates);
      session.lastUsed = new Date().toISOString();
      this.saveSessions();
      return true;
    }
    return false;
  }

  recordSuccess(sessionId, listingsCount = 0) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.successes++;
      session.totalListings += listingsCount;
      session.lastUsed = new Date().toISOString();
      this.saveSessions();
    }
  }

  recordFailure(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.failures++;
      session.lastUsed = new Date().toISOString();
      this.saveSessions();
    }
  }

  getBestSession(location = 'Canada') {
    const sessions = Array.from(this.sessions.values())
      .filter(session => session.failures < 3)
      .sort((a, b) => {
        // Sort by success rate first
        const aSuccessRate = a.successes / Math.max(a.requests, 1);
        const bSuccessRate = b.successes / Math.max(b.requests, 1);
        
        if (bSuccessRate !== aSuccessRate) {
          return bSuccessRate - aSuccessRate;
        }
        
        // Then by location match
        if (a.location === location && b.location !== location) return -1;
        if (b.location === location && a.location !== location) return 1;
        
        // Finally by last used time (prefer less recently used)
        return new Date(a.lastUsed) - new Date(b.lastUsed);
      });

    return sessions[0] || null;
  }

  getGeographicSessions() {
    const geographicSessions = new Map();
    
    this.sessions.forEach(session => {
      if (!geographicSessions.has(session.location)) {
        geographicSessions.set(session.location, []);
      }
      geographicSessions.get(session.location).push(session);
    });

    return geographicSessions;
  }

  rotateSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) {
      // Update session with new fingerprint
      session.fingerprint = this.generateFingerprint({
        userAgent: session.userAgent,
        screenResolution: session.metadata.screenResolution,
        timezone: session.timezone,
        language: session.language,
        platform: session.metadata.platform,
        colorDepth: session.metadata.colorDepth,
        pixelDepth: session.metadata.pixelDepth,
        hardwareConcurrency: session.metadata.hardwareConcurrency,
        deviceMemory: session.metadata.deviceMemory,
        connection: session.metadata.connection
      });
      
      session.lastUsed = new Date().toISOString();
      this.saveSessions();
      
      logger.info(`Rotated session: ${sessionId}`);
      return true;
    }
    return false;
  }

  cleanupOldSessions(maxAge = 24 * 60 * 60 * 1000) { // 24 hours
    const now = new Date();
    let cleanedCount = 0;
    
    for (const [sessionId, session] of this.sessions.entries()) {
      const sessionAge = now - new Date(session.lastUsed);
      if (sessionAge > maxAge) {
        this.sessions.delete(sessionId);
        cleanedCount++;
      }
    }
    
    if (cleanedCount > 0) {
      this.saveSessions();
      logger.info(`Cleaned up ${cleanedCount} old sessions`);
    }
    
    return cleanedCount;
  }

  getStats() {
    const totalSessions = this.sessions.size;
    const activeSessions = Array.from(this.sessions.values()).filter(s => s.failures < 3).length;
    const totalRequests = Array.from(this.sessions.values()).reduce((sum, s) => sum + s.requests, 0);
    const totalSuccesses = Array.from(this.sessions.values()).reduce((sum, s) => sum + s.successes, 0);
    const totalFailures = Array.from(this.sessions.values()).reduce((sum, s) => sum + s.failures, 0);
    
    const geographicDistribution = {};
    this.sessions.forEach(session => {
      geographicDistribution[session.location] = (geographicDistribution[session.location] || 0) + 1;
    });

    return {
      totalSessions,
      activeSessions,
      totalRequests,
      totalSuccesses,
      totalFailures,
      successRate: totalRequests > 0 ? (totalSuccesses / totalRequests) * 100 : 0,
      geographicDistribution
    };
  }
}

module.exports = new SessionManager();
