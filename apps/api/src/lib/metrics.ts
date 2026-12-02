interface MetricsState {
  totalRequests: number;
  error5xxCount: number;
  error4xxCount: number;
  recentDurationsMs: number[];
}

const state: MetricsState = {
  totalRequests: 0,
  error5xxCount: 0,
  error4xxCount: 0,
  recentDurationsMs: [],
};

const MAX_SAMPLES = 500;

export function recordHttpRequest(statusCode: number, durationMs: number): void {
  state.totalRequests += 1;
  if (statusCode >= 500) {
    state.error5xxCount += 1;
  } else if (statusCode >= 400) {
    state.error4xxCount += 1;
  }
  state.recentDurationsMs.push(durationMs);
  if (state.recentDurationsMs.length > MAX_SAMPLES) {
    state.recentDurationsMs.shift();
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

export function getMetricsSnapshot() {
  const sorted = [...state.recentDurationsMs].sort((a, b) => a - b);
  return {
    uptimeSeconds: Math.round(process.uptime()),
    totalRequests: state.totalRequests,
    error4xxCount: state.error4xxCount,
    error5xxCount: state.error5xxCount,
    latencyMs: {
      sampleCount: sorted.length,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      p99: percentile(sorted, 99),
    },
    memoryMb: {
      rss: Math.round((process.memoryUsage().rss / 1024 / 1024) * 10) / 10,
      heapUsed: Math.round((process.memoryUsage().heapUsed / 1024 / 1024) * 10) / 10,
    },
  };
}
