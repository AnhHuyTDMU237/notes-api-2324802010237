const os = require('os');

const BUCKETS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5];
const observations = new Map();
const requests = new Map();

function escapeLabel(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function labels(values) {
  return Object.entries(values)
    .map(([key, value]) => `${key}="${escapeLabel(value)}"`)
    .join(',');
}

function metricsMiddleware(req, res, next) {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const route = req.route ? req.baseUrl + req.route.path : (req.path || 'unmatched');
    const status = String(res.statusCode);
    const key = JSON.stringify({ method: req.method, route, status });
    const elapsed = Number(process.hrtime.bigint() - started) / 1e9;
    const current = observations.get(key) || { labels: { method: req.method, route, status }, count: 0, sum: 0, buckets: BUCKETS.map(() => 0), inf: 0 };
    current.count += 1;
    current.sum += elapsed;
    BUCKETS.forEach((bound, index) => { if (elapsed <= bound) current.buckets[index] += 1; });
    if (elapsed > BUCKETS[BUCKETS.length - 1]) current.inf += 1;
    observations.set(key, current);
    requests.set(key, { labels: current.labels, count: current.count });
  });
  next();
}

function renderMetrics() {
  const lines = [
    '# HELP http_request_duration_seconds Thoi gian xu ly yeu cau HTTP',
    '# TYPE http_request_duration_seconds histogram'
  ];

  for (const item of observations.values()) {
    BUCKETS.forEach((bound, index) => {
      lines.push(`http_request_duration_seconds_bucket{${labels({ ...item.labels, le: bound })}} ${item.buckets[index]}`);
    });
    lines.push(`http_request_duration_seconds_bucket{${labels({ ...item.labels, le: '+Inf' })}} ${item.count}`);
    lines.push(`http_request_duration_seconds_sum{${labels(item.labels)}} ${item.sum}`);
    lines.push(`http_request_duration_seconds_count{${labels(item.labels)}} ${item.count}`);
  }

  const rss = process.memoryUsage().rss;
  lines.push('# HELP process_resident_memory_bytes Resident memory size in bytes');
  lines.push('# TYPE process_resident_memory_bytes gauge');
  lines.push(`process_resident_memory_bytes ${rss}`);
  lines.push('# HELP process_uptime_seconds Process uptime in seconds');
  lines.push('# TYPE process_uptime_seconds gauge');
  lines.push(`process_uptime_seconds ${process.uptime()}`);
  lines.push('# HELP nodejs_heap_size_used_bytes Node.js heap used in bytes');
  lines.push('# TYPE nodejs_heap_size_used_bytes gauge');
  lines.push(`nodejs_heap_size_used_bytes ${process.memoryUsage().heapUsed}`);
  return lines.join('\n') + '\n';
}

module.exports = { metricsMiddleware, renderMetrics };
