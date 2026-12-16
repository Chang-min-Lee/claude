# SMART Edu — Cloudflare Workers + D1 이식판

이 브랜치(`cloudflare-d1`)는 SMART Edu(구 jinro-ai)를 **Cloudflare Workers + D1 + Static Assets** 로 옮긴 버전입니다.
API 경로·요청/응답 JSON·역할/권한 규칙은 기존 `server.js` 와 동일하고, 저장소만 `node:sqlite`/JSON 파일에서 D1 로 바뀌었습니다.
기존 Node 서버(`server.js`, `lib/`, Docker/Render 설정)는 그대로 남아 있어 두 방식 모두 쓸 수 있습니다.

- 프론트엔드: `public/` 24개 파일 그대로 (Workers Static Assets 가 서빙)
- 백엔드: `src/worker.js` (기존 `server.js` 의 라우트 40여 개를 Fetch 핸들러로 이식)
- 저장소: `src/lib/store.js` (D1) + `schema.sql`
- `src/lib/sanitize.js`, `src/lib/ai.js`: `lib/` 의 같은 파일을 ESM(`import`/`export`)으로만 바꾼 복사본입니다.
  검증 규칙이나 AI 프롬프트를 고칠 때는 `lib/` 와 `src/lib/` 를 함께 맞춰 주세요.
- 학습 트랙(학생/성인/한국어) 규칙은 `lib/track.js` 하나를 Node 서버와 Worker 가 함께 import 합니다(양쪽 동작이 갈라지지 않게).
  트랙은 `users.body` JSON 안(`user.track`, `data.korean`, `data.learner`)에 저장되므로 schema.sql 변경·마이그레이션이 필요 없습니다.
- 비밀번호: Web Crypto PBKDF2-SHA256 (`src/lib/crypto.js`)

```
├─ src/
│  ├─ worker.js          # 라우터 + 비즈니스 로직 (server.js 이식)
│  └─ lib/
│     ├─ store.js        # D1 저장소 (users / sessions / kv / hits)
│     ├─ crypto.js       # sha256, PBKDF2 해시·검증, 랜덤 코드
│     ├─ sanitize.js     # lib/sanitize.js 의 ESM 사본
│     └─ ai.js           # lib/ai.js 의 ESM 사본
├─ public/               # 기존 정적 파일 24개 그대로
├─ schema.sql            # D1 스키마 (여러 번 실행해도 안전)
├─ wrangler.jsonc        # D1 바인딩 DB, Assets 바인딩 ASSETS
└─ test/smoke.mjs        # API 스모크 테스트 120개 항목
```

## 1. 처음 배포하기

```bash
npm install
npx wrangler login                     # 브라우저에서 Cloudflare 계정 승인

npx wrangler d1 create smart-edu       # 출력된 database_id 를 wrangler.jsonc 에 붙여넣기
npx wrangler d1 execute smart-edu --file=./schema.sql --remote   # 스키마 생성

# 관리자 계정(최초 1회 만들어짐)과 AI 키
npx wrangler secret put ADMIN_EMAIL      # 예: lee@example.com
npx wrangler secret put ADMIN_PASSWORD   # 8자 이상
npx wrangler secret put ANTHROPIC_API_KEY  # 없으면 AI 코치·퀴즈·진단서만 꺼짐

npx wrangler deploy
```

배포하면 `https://smart-edu.<계정>.workers.dev` 주소가 나옵니다. 커스텀 도메인은 Cloudflare 대시보드의
Workers → smart-edu → Settings → Domains & Routes 에서 붙일 수 있습니다.

`ADMIN_EMAIL`/`ADMIN_PASSWORD` 는 **첫 요청 때** 계정이 없으면 만들고, 이미 있으면 역할만 admin 으로 맞춥니다
(비밀번호는 바꾸지 않음). 로그인 후 [계정] 화면에서 비밀번호를 바꾸고, 환경변수는 지워도 됩니다.

## 2. 로컬에서 돌려보기

```bash
npm install
cp .dev.vars.example .dev.vars        # ADMIN_EMAIL / ADMIN_PASSWORD 채우기
npm run db:init:local                 # 로컬 D1(.wrangler/state)에 스키마 생성
npm run dev                           # http://127.0.0.1:8787
```

로컬 D1 은 `.wrangler/state/` 에 남습니다. 초기화하려면 `rm -rf .wrangler/state` 후 스키마를 다시 넣으세요.

## 3. 테스트

```bash
# 로컬 개발 서버가 떠 있는 상태에서
TEST_RATE_LIMIT=1 npm run test:cf

# 배포본에 대해서
BASE_URL=https://smart-edu.<계정>.workers.dev ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run test:cf
```

가입·로그인·세션·데이터 동기화·역할 권한·출결/입퇴실·메시지·상담일지·학부모 링크·강의 카탈로그·
계통 진단고사(세션 시작·응시·결과 저장·조회, 정답 비노출)·베타 의견·설정·백업·재설정 코드·비밀번호 변경·
계정 삭제·정적 파일·보안 헤더까지 확인합니다.
`TEST_RATE_LIMIT=1` 은 같은 IP 로 20회 넘게 인증을 시도해 429 를 확인하는 검사라, 배포본에서는
15분간 그 IP 의 로그인이 막히므로 필요할 때만 켜세요.

기존 Node 서버 테스트(`npm test`)는 그대로 동작합니다(server.js 대상).

## 4. 기존 Node 판과 다른 점

| 항목 | `server.js` | 이 버전 |
|---|---|---|
| 저장소 | `node:sqlite` 우선, 없으면 `db.json` | D1 (`env.DB`), `schema.sql` |
| 요청 처리 | 프로세스 메모리의 `db` 공유 | 요청마다 `users`·`kv` 를 D1 에서 읽어 메모리에서 처리하고 바뀐 행만 저장 |
| 세션 | 메모리 + sessions 테이블 | 요청마다 `hash` 로 세션 1건 조회 |
| 속도 제한 | 프로세스 메모리 Map | D1 `hits` 테이블 (isolate 가 여러 개여도 같은 한도) |
| 계통 진단고사 | SQLite `diag` 테이블 | D1 `diag_sessions` 테이블 (`schema.sql`, `npm run db:init` 로 생성) |
| 비밀번호 | `crypto.scryptSync` (salt+hash) | PBKDF2-SHA256 100,000회, `hash = "pbkdf2-sha256$<iter>$<hex>"` |
| 백업 | SQLite `VACUUM INTO` 파일 | JSON 덤프(`users`+`kv`, 세션 토큰 해시 제외) |
| 클라이언트 IP | `x-forwarded-for`(TRUST_PROXY=1) | `cf-connecting-ip` 우선(위조 불가) |
| HSTS | TRUST_PROXY + `x-forwarded-proto: https` | 요청 URL 이 https 이면 항상 |
| 정적 파일 | `fs.readFile` | Workers Static Assets (`env.ASSETS`), 보안 헤더는 Worker 가 부착 |
| 파일 시스템 | `DATA_DIR`, `os.tmpdir()` | 없음 (D1 로 대체) |

기존 Node 배포의 **scrypt 비밀번호 해시는 Workers 에서 검증할 수 없습니다**(Node 전용 API).
기존 데이터를 옮겼다면 해당 계정은 로그인이 안 되므로, 관리자로 로그인해
`POST /api/users/:id/reset-code`(앱의 [강사/관리자 → 계정] 화면)로 재설정 코드를 발급해 주면 됩니다.
새로 만드는 계정은 모두 PBKDF2 로 저장됩니다.

날짜: Workers 는 UTC 로 동작합니다. 원본도 서버 시간대를 따랐으므로 동작은 같지만, 한국 시간 기준
자정~오전 9시 사이에는 서버가 만드는 날짜(상담일지·메시지·재설정 만료 등)가 하루 전으로 찍힙니다.
대시보드·출결처럼 화면이 `today` 를 보내는 기능은 영향이 없습니다.

## 5. 운영 메모

- **무료 플랜 CPU 10ms**: PBKDF2 100,000회 검증은 약 20ms 라, 무료 플랜에서 로그인·가입이
  간헐적으로 `Error 1102 (exceeded CPU)` 가 될 수 있습니다. 실제로는 대부분 통과하지만 보장되지 않습니다.
  - 완화: `wrangler secret put PW_ITERATIONS` 로 10000~50000 사이 값을 넣으면 CPU 를 줄일 수 있습니다
    (해시에 반복 횟수가 함께 저장되므로 기존 계정도 그대로 검증됩니다).
  - 권장: 안정 운영은 Workers Paid(요청당 CPU 30초)로 두는 편이 안전합니다.
- **D1 무료 플랜은 요청당 쿼리 50개**입니다. 출결·입퇴실 일괄 저장은 학생 수와 무관하게 batch 1회로
  묶어 두었습니다. 새 기능을 추가할 때 반복문 안에서 개별 쿼리를 날리지 마세요.
- 요청마다 전체 `users` 를 읽습니다(원본과 같은 메모리 모델). 학생이 수백 명 규모가 되면
  `/api/dashboard` 응답과 D1 읽기 사용량이 커지므로, 그때는 사용자 조회를 필요한 id 만으로 좁히는 최적화가 필요합니다.
- 백업: `GET /api/backup`(관리자)이 JSON 을 내려줍니다. D1 자체 백업은 `npx wrangler d1 time-travel` 또는
  대시보드의 Time Travel(무료 7일)을 쓰세요.
- 베타 모드(`wrangler.jsonc` 의 `"BETA": "1"`)는 화면 배너와 `X-Robots-Tag: noindex` 를 켭니다. 정식 오픈 때 지우세요.
- 배포 확인: `npx wrangler tail` 로 실시간 로그, `npx wrangler deployments list` 로 이력.

## 6. 문제 해결

| 증상 | 확인 |
|---|---|
| 첫 요청이 500 / `no such table` | `schema.sql` 을 --remote 로 넣지 않음 → `npm run db:init` |
| `D1_ERROR: no such table: users` | `wrangler.jsonc` 의 `database_id` 가 실제 D1 과 다름 |
| 로그인만 1102 | 무료 플랜 CPU 한도 → `PW_ITERATIONS` 낮추기 또는 Paid |
| 관리자 로그인 실패 | `ADMIN_EMAIL`/`ADMIN_PASSWORD` 시크릿이 없거나 8자 미만 |
| AI 기능 503/`ANTHROPIC_API_KEY` 안내 | 시크릿 미설정 (검사·학습관리는 키 없이 동작) |
| 정적 파일 404 | `assets.directory` 가 `./public` 인지, `npm run deploy` 가 저장소 루트에서 실행됐는지 |
