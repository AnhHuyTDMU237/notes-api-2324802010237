import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '20s', target: 10 },
    { duration: '40s', target: 10 },
    { duration: '10s', target: 0 }
  ],
  thresholds: {
    http_req_duration: ['p(95)<800'],
    http_req_failed: ['rate<0.01']
  }
};

const BASE = __ENV.BASE_URL || 'http://localhost:3000';
const TOKEN = __ENV.TOKEN;

export default function () {
  const response = http.get(`${BASE}/api/notes`, {
    headers: { Authorization: `Bearer ${TOKEN}` }
  });
  check(response, { 'status 200': (r) => r.status === 200 });
  sleep(1);
}
