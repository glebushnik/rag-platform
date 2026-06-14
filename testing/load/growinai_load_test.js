import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

export const options = {
  stages: [
    { duration: '30s', target: 5 },
    { duration: '1m', target: 20 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000', 'max<5000'],
    scenario_failures: ['rate<0.01'],
    authenticated_iteration_duration: ['p(95)<1500'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const EMAIL = __ENV.TEST_EMAIL || 'loadtest@example.local';
const PASSWORD = __ENV.TEST_PASSWORD || 'TestPass123!';

export const scenarioFailures = new Rate('scenario_failures');
export const authenticatedIterationDuration = new Trend('authenticated_iteration_duration');

export function setup() {
  const res = http.post(
    `${BASE_URL}/api/auth/register`,
    JSON.stringify({ email: EMAIL, password: PASSWORD, name: 'Load Tester' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  // 200/201 = registered, 409 = already exists — оба варианта приемлемы
  if (res.status !== 200 && res.status !== 201 && res.status !== 409) {
    console.error(`setup: register failed with ${res.status}: ${res.body}`);
  }
}

function login() {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  const ok = check(res, {
    'вход возвращает HTTP 200': r => r.status === 200,
    'ответ входа содержит access token': r => Boolean(r.json('accessToken')),
  });
  if (!ok) {
    scenarioFailures.add(1);
    return null;
  }
  return res.json('accessToken');
}

export default function () {
  const started = Date.now();
  const token = login();
  if (!token) {
    sleep(1);
    return;
  }

  const params = { headers: { Authorization: `Bearer ${token}` } };
  const responses = http.batch([
    ['GET', `${BASE_URL}/api/courses`, null, params],
    ['GET', `${BASE_URL}/api/sources`, null, params],
    ['GET', `${BASE_URL}/api/community`, null, params],
    ['GET', `${BASE_URL}/api/notifications`, null, params],
    ['GET', `${BASE_URL}/api/analytics`, null, params],
  ]);

  const ok = responses.every(res => res.status >= 200 && res.status < 300);
  scenarioFailures.add(ok ? 0 : 1);
  check({ ok }, { 'все endpoint-ы чтения возвращают 2xx': v => v.ok });
  authenticatedIterationDuration.add(Date.now() - started);
  sleep(1);
}
