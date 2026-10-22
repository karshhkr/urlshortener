import http from 'k6/http';
import { check } from 'k6';
import exec from 'k6/execution';

const BASE = __ENV.BASE_URL || 'http://localhost:8080';
const MISS_COUNT = 500;

export const options = {
  setupTimeout: '120s',
  scenarios: {
    // Every code is requested exactly once, so every request is a cache miss (DB lookup).
    cache_miss: {
      executor: 'shared-iterations',
      vus: 10,
      iterations: MISS_COUNT,
      exec: 'missTest',
      maxDuration: '1m',
    },
    // One code requested over and over, so almost every request is a cache hit.
    cache_hit: {
      executor: 'constant-vus',
      vus: 20,
      duration: '30s',
      exec: 'hitTest',
      startTime: '30s',
    },
  },
  thresholds: {
    'http_req_duration{scenario:cache_miss}': ['p(95)<1000'],
    'http_req_duration{scenario:cache_hit}': ['p(95)<1000'],
    'http_reqs{scenario:cache_miss}': ['count>0'],
    'http_reqs{scenario:cache_hit}': ['count>0'],
    http_req_failed: ['rate<0.01'],
  },
};

export function setup() {
  const headers = { 'Content-Type': 'application/json' };
  if (__ENV.TOKEN) headers['Authorization'] = 'Bearer ' + __ENV.TOKEN;

  const codes = [];
  for (let i = 0; i <= MISS_COUNT; i++) {
    const res = http.post(
      `${BASE}/api/shorten`,
      JSON.stringify({ url: `https://example.com/page/${i}` }),
      { headers }
    );
    if (res.status !== 201) {
      throw new Error('Shorten failed with status ' + res.status + ': ' + res.body);
    }
    codes.push(res.json('shortCode'));
  }
  console.log('HIT_CODE=' + codes[MISS_COUNT]);
  return { codes };
}

export function missTest(data) {
  const code = data.codes[exec.scenario.iterationInTest];
  const res = http.get(`${BASE}/${code}`, { redirects: 0 });
  check(res, { 'status is 302': (r) => r.status === 302 });
}

export function hitTest(data) {
  const res = http.get(`${BASE}/${data.codes[MISS_COUNT]}`, { redirects: 0 });
  check(res, { 'status is 302': (r) => r.status === 302 });
}