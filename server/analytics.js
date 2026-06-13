// ───────────────────────────────────────────────────────────────────────────
//  Analytics module — tracks visits, users, and conversions
// ───────────────────────────────────────────────────────────────────────────

// In-memory storage (for demo; use a database in production)
const analytics = {
  visits: [],           // Array of visit records
  uniqueUsers: new Set(),
  totalRequests: 0,
  startTime: Date.now()
};

/**
 * Record a visit
 */
export function recordVisit(req) {
  const visit = {
    timestamp: new Date().toISOString(),
    ip: req.ip || req.connection.remoteAddress || 'unknown',
    userAgent: req.get('User-Agent') || 'unknown',
    path: req.path,
    method: req.method,
    referer: req.get('Referer') || 'direct',
    telegramUser: req.telegramUser || null
  };

  analytics.visits.push(visit);
  analytics.totalRequests++;

  if (visit.telegramUser) {
    analytics.uniqueUsers.add(visit.telegramUser.id);
  }

  // Keep only last 1000 visits in memory
  if (analytics.visits.length > 1000) {
    analytics.visits = analytics.visits.slice(-1000);
  }

  return visit;
}

/**
 * Get analytics summary
 */
export function getAnalytics() {
  const now = Date.now();
  const dayAgo = now - 24 * 60 * 60 * 1000;
  const hourAgo = now - 60 * 60 * 1000;

  const today = analytics.visits.filter(v => new Date(v.timestamp).getTime() > dayAgo);
  const lastHour = analytics.visits.filter(v => new Date(v.timestamp).getTime() > hourAgo);

  // Group by country (from IP - simplified)
  const byCountry = {};
  analytics.visits.forEach(v => {
    const country = extractCountry(v.ip);
    byCountry[country] = (byCountry[country] || 0) + 1;
  });

  // Group by hour
  const byHour = {};
  analytics.visits.forEach(v => {
    const hour = new Date(v.timestamp).getHours();
    byHour[hour] = (byHour[hour] || 0) + 1;
  });

  return {
    summary: {
      totalVisits: analytics.visits.length,
      uniqueUsers: analytics.uniqueUsers.size,
      totalRequests: analytics.totalRequests,
      uptime: Math.floor((now - analytics.startTime) / 1000 / 60), // minutes
      todayVisits: today.length,
      lastHourVisits: lastHour.length
    },
    recentVisits: analytics.visits.slice(-20).reverse(), // Last 20 visits
    byCountry,
    byHour,
    topPaths: getTopPaths()
  };
}

/**
 * Extract country from IP (simplified - shows IP for now)
 */
function extractCountry(ip) {
  // In production, use a GeoIP service
  if (ip === '::1' || ip === '127.0.0.1') return 'Local';
  if (ip.startsWith('192.168.')) return 'Local Network';
  return ip; // Show IP for now
}

/**
 * Get top visited paths
 */
function getTopPaths() {
  const paths = {};
  analytics.visits.forEach(v => {
    paths[v.path] = (paths[v.path] || 0) + 1;
  });
  return Object.entries(paths)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([path, count]) => ({ path, count }));
}

/**
 * Get user details
 */
export function getUserDetails(userId) {
  return analytics.visits
    .filter(v => v.telegramUser && v.telegramUser.id === userId)
    .map(v => ({
      timestamp: v.timestamp,
      path: v.path,
      ip: v.ip
    }));
}
