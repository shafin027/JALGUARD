import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "20s", target: 10 },
    { duration: "30s", target: 50 },
    { duration: "20s", target: 10 },
  ],
  thresholds: {
    http_req_duration: ["p(95)<250"],
    http_req_failed: ["rate<0.01"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";

export default function queueLoadTest() {
  const roll = Math.random();
  if (roll < 0.8) {
    const res = http.get(`${BASE_URL}/api/queue`);
    check(res, { "GET /api/queue 200": (r) => r.status === 200 });
  } else if (roll < 0.95) {
    const res = http.get(`${BASE_URL}/api/dmas/DMA-GUL-014`);
    check(res, { "GET /api/dmas/DMA-GUL-014 200": (r) => r.status === 200 });
  } else {
    const res = http.get(`${BASE_URL}/api/health`);
    check(res, { "GET /api/health 200": (r) => r.status === 200 });
  }
  sleep(0.2);
}
