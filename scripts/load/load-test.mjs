const BASE_URL = process.env.API_URL ?? 'http://localhost:4000';
const CONCURRENCY = Number(process.env.LOAD_CONCURRENCY ?? 20);
const TOTAL_REQUESTS = Number(process.env.LOAD_REQUESTS ?? 200);

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

async function runScenario(name, urlFactory) {
  const latencies = [];
  let ok = 0;
  let failed = 0;
  let index = 0;
  const start = performance.now();

  async function worker() {
    while (index < TOTAL_REQUESTS) {
      const current = index++;
      const t0 = performance.now();
      try {
        const res = await fetch(urlFactory(current));
        await res.arrayBuffer();
        latencies.push(performance.now() - t0);
        if (res.ok) ok++;
        else failed++;
      } catch {
        latencies.push(performance.now() - t0);
        failed++;
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const totalMs = performance.now() - start;
  latencies.sort((a, b) => a - b);

  return {
    name,
    requests: TOTAL_REQUESTS,
    concurrency: CONCURRENCY,
    ok,
    failed,
    rps: Math.round((TOTAL_REQUESTS / (totalMs / 1000)) * 10) / 10,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
  };
}

async function main() {
  const results = [];
  results.push(
    await runScenario(
      'public-search',
      () =>
        `${BASE_URL}/api/v1/public/search?location=Lonavala&check_in=2027-06-10&check_out=2027-06-12&guests=4`
    )
  );
  results.push(await runScenario('health-ready', () => `${BASE_URL}/api/v1/health/ready`));
  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
