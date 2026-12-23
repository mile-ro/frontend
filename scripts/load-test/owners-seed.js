// 주인 OWNERS 명을 만든다: 각자 세션 + 마일섬 1개 + 다른 사람이 봉인한 편지 LETTERS 통.
// 결과 한 줄 = "OWNER <session> <mapId> <letterId,...>" (stdout 로그). 임시 서버 전용.
import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const BASE = __ENV.BASE;
if (!/^https:\/\/lt\.internal$/.test(BASE || '')) throw new Error('BASE 는 https://lt.internal 만 허용');
const OWNERS = Number(__ENV.OWNERS || 2000);
const LETTERS = Number(__ENV.LETTERS || 4);
const J = { 'Content-Type': 'application/json' };
const SG = ['11440', '26350', '27110', '30110', '31110', '41135', '47111', '48121', '50110'];
const ok = new Counter('owners_ok');

export const options = {
  scenarios: { seed: { executor: 'shared-iterations', vus: Math.min(40, OWNERS), iterations: OWNERS, maxDuration: '40m' } },
  thresholds: { owners_ok: [`count>=${OWNERS}`] },
};

const jar = () => http.cookieJar();
function fresh() {
  jar().clear(BASE);
  return http.post(`${BASE}/api/sessions`, null, { tags: { name: 'session' } });
}

export default function () {
  fresh();
  const m = http.post(`${BASE}/api/milemaps`, JSON.stringify({ name: `주인${__VU}-${__ITER}`, sigunguCode: '11440' }), { headers: J, tags: { name: 'map' } });
  if (!check(m, { 'map 201': (r) => r.status === 201 })) return;
  const mapId = m.json('milemapId');
  const sess = (jar().cookiesForURL(BASE).session || [])[0];
  const ids = [];
  for (let i = 0; i < LETTERS; i++) {
    fresh();
    const d = http.post(`${BASE}/api/letters`, JSON.stringify({ milemapId: mapId }), { headers: J, tags: { name: 'draft' } });
    if (d.status !== 200 && d.status !== 201) continue;
    const id = d.json('letterId');
    http.patch(`${BASE}/api/letters/${id}`, JSON.stringify({ content: `시험 편지 ${i}`, envelopeDesign: 'SOCK', sigunguCode: SG[(__ITER + i) % SG.length] }), { headers: J, tags: { name: 'patch' } });
    const s = http.post(`${BASE}/api/letters/${id}/seal`, null, { tags: { name: 'seal' } });
    if (s.status === 200) ids.push(id);
  }
  jar().clear(BASE);
  if (sess && ids.length === LETTERS) { ok.add(1); console.log(`OWNER ${sess} ${mapId} ${ids.join(',')}`); }
}
