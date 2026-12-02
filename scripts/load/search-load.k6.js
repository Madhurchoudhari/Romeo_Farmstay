import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '15s', target: 20 },
    { duration: '30s', target: 50 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:search}': ['p(95)<500'],
    'http_req_duration{endpoint:health}': ['p(95)<100'],
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:4000';

export default function () {
  const healthRes = http.get(`${BASE_URL}/api/v1/health`, {
    tags: { endpoint: 'health' },
  });
  check(healthRes, { 'health 200': (r) => r.status === 200 });

  const searchRes = http.get(
    `${BASE_URL}/api/v1/public/search?location=Lonavala&check_in=2027-06-10&check_out=2027-06-12&guests=4`,
    { tags: { endpoint: 'search' } }
  );
  check(searchRes, { 'search 200': (r) => r.status === 200 });

  sleep(0.2);
}
