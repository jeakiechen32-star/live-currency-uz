// ───────────────────────────────────────────────────────────────────────────
//  Analytics module — tracks visits with IP geolocation
// ───────────────────────────────────────────────────────────────────────────

// In-memory storage
const analytics = {
  visits: [],
  uniqueUsers: new Set(),
  totalRequests: 0,
  startTime: Date.now(),
  ipCache: new Map() // Cache IP geolocation results
};

// Free IP geolocation APIs (HTTPS required for Vercel)
const GEO_API_PRIMARY = 'https://ipapi.co';    // 1000 req/day free, HTTPS
const GEO_API_FALLBACK = 'http://ip-api.com/json/'; // 45 req/min, HTTP only

/**
 * Extract real client IP from request
 * Vercel puts the real client IP in x-forwarded-for as the FIRST entry
 */
function getClientIp(req) {
  // x-forwarded-for format: "client_ip, proxy1, proxy2, ..."
  const forwarded = req.get('x-forwarded-for');
  if (forwarded) {
    const ips = forwarded.split(',').map(ip => ip.trim());
    return ips[0]; // First IP is the real client
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

/**
 * Lookup IP geolocation (with caching)
 */
async function lookupGeo(ip) {
  // Return cached result if available
  if (analytics.ipCache.has(ip)) {
    return analytics.ipCache.get(ip);
  }

  // Don't lookup local/private IPs
  if (ip === '::1' || ip === '127.0.0.1' || ip === 'unknown') {
    const local = { country: 'Local', city: 'Localhost', isp: 'Local', ip, countryCode: 'XX' };
    analytics.ipCache.set(ip, local);
    return local;
  }
  if (ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.')) {
    const local = { country: 'Local Network', city: 'Private', isp: 'Local', ip, countryCode: 'XX' };
    analytics.ipCache.set(ip, local);
    return local;
  }

  // Try primary API (ipapi.co - HTTPS, works on Vercel)
  try {
    const res = await fetch(`${GEO_API_PRIMARY}/${ip}/json/`, {
      signal: AbortSignal.timeout(3000),
      headers: { 'User-Agent': 'LiveCurrencyUZ/1.0' }
    });
    const data = await res.json();

    if (data && !data.error && data.country_code) {
      const geo = {
        country: data.country_name || 'Unknown',
        countryCode: data.country_code || 'XX',
        region: data.region || '',
        city: data.city || 'Unknown',
        isp: data.org || data.asn || 'Unknown',
        org: data.org || '',
        as: data.asn || '',
        ip: data.ip || ip
      };
      analytics.ipCache.set(ip, geo);
      return geo;
    }
  } catch (err) {
    console.error(`[geo] primary lookup failed for ${ip}:`, err.message);
  }

  // Fallback to ip-api.com (HTTP, might not work on Vercel)
  try {
    const res = await fetch(`${GEO_API_FALLBACK}${ip}?fields=status,country,countryCode,regionName,city,isp,org,as,query`, {
      signal: AbortSignal.timeout(3000)
    });
    const data = await res.json();

    if (data.status === 'success') {
      const geo = {
        country: data.country || 'Unknown',
        countryCode: data.countryCode || 'XX',
        region: data.regionName || '',
        city: data.city || 'Unknown',
        isp: data.isp || 'Unknown',
        org: data.org || '',
        as: data.as || '',
        ip: data.query || ip
      };
      analytics.ipCache.set(ip, geo);
      return geo;
    }
  } catch (err) {
    console.error(`[geo] fallback lookup failed for ${ip}:`, err.message);
  }

  // Final fallback
  const fallback = { country: 'Unknown', city: 'Unknown', isp: 'Unknown', ip, countryCode: 'XX' };
  analytics.ipCache.set(ip, fallback);
  return fallback;
}

/**
 * Record a visit (with async geo lookup)
 */
export function recordVisit(req) {
  const ip = getClientIp(req);

  const visit = {
    timestamp: new Date().toISOString(),
    ip,
    userAgent: req.get('User-Agent') || 'unknown',
    path: req.path,
    method: req.method,
    referer: req.get('Referer') || 'direct',
    telegramUser: req.telegramUser || null,
    geo: null // Will be filled async
  };

  // Fire-and-forget geo lookup (don't block the request)
  lookupGeo(ip).then(geo => {
    visit.geo = geo;
  }).catch(() => {});

  analytics.visits.push(visit);
  analytics.totalRequests++;

  if (visit.telegramUser) {
    analytics.uniqueUsers.add(visit.telegramUser.id);
  }

  // Keep only last 1000 visits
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

  // Group by country
  const byCountry = {};
  analytics.visits.forEach(v => {
    const country = v.geo?.country || 'Unknown';
    byCountry[country] = (byCountry[country] || 0) + 1;
  });

  // Group by city
  const byCity = {};
  analytics.visits.forEach(v => {
    const city = v.geo?.city || 'Unknown';
    byCity[city] = (byCity[city] || 0) + 1;
  });

  // Group by ISP
  const byISP = {};
  analytics.visits.forEach(v => {
    const isp = v.geo?.isp || 'Unknown';
    byISP[isp] = (byISP[isp] || 0) + 1;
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
      uniqueIPs: new Set(analytics.visits.map(v => v.ip)).size,
      totalRequests: analytics.totalRequests,
      uptime: Math.floor((now - analytics.startTime) / 1000 / 60),
      todayVisits: today.length,
      lastHourVisits: lastHour.length
    },
    recentVisits: analytics.visits.slice(-50).reverse(),
    byCountry,
    byCity,
    byISP,
    byHour,
    topPaths: getTopPaths()
  };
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
      ip: v.ip,
      geo: v.geo
    }));
}
