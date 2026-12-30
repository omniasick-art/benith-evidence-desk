# BENITH Evidence Room / AI가 많이 말한 코인, 정말 많이 거래됐을까?

GenRank.com 개발 공모전용 독립 팩트체크 실험실입니다. 기존 BENITH의 시세 자료, 계정, 관리자, 차트, 음원 및 다른 기능의 소스를 공개하지 않고 **완전히 신규 제작한 이 모듈만** 포함합니다. 순위를 다시 그리는 것이 아니라 사람이 예상한 두 사실을 서로 다른 공식 자료로 검증하고 출처가 있는 영수증을 만드는 작은 실험입니다.

## 사용자 흐름

1. 첫 화면에서 BTC·ETH·XRP·SOL 중 2개 이상 선택.
2. 하나의 실제 질문 내 AI 포함 횟수 최대 자산과 같은 날짜 업비트 원화 일봉 거래대금 최대 자산을 각각 예상. 버튼 한 번으로 실제 자료 요청.
3. GenRank 최신 완료 에디션의 정상 응답 수, 정확한 공식 엔티티 총 포함과 확인 가능한 첫 언급 수, Upbit의 완결 일봉 거래대금/종가를 구분해 공개. 선택 표본 중 공동 우위도 함께 표시. 두 우위가 일치한다고 AI 답변의 정확성이나 거래 성과가 보장되지 않음.
4. 근거 원본 및 자산별 페이지 확인 → 관측 날짜·예상·관측값·출처·한계가 함께 담긴 Markdown 검증 영수증 다운로드. 최신 근거 링크는 열 때 새 에디션을 조회할 수 있으므로 특정 날짜의 영수증과 구분.

가상 체험은 명시적으로 /genrank-lab/demo에서만 사용. API 누락/오류에 가상값을 대신 표시하지 않습니다.

## 사용 API 및 정확한 공개 원본

**데이터 출처: GenRank.com**

- 공식 API: https://www.genrank.com/data/api
- GET https://www.genrank.com/api/v2/questions/digital-crypto-best-general-2/results?language=ko (최신 완료 에디션, 서버-only Bearer)
- 질문 원본: https://www.genrank.com/ko-kr/q/digital-crypto-best-general-2
- 분야 원본: https://www.genrank.com/ko-kr/c/digital-crypto
- 공식 브랜드 매핑: BTC https://www.genrank.com/ko-kr/e/%EB%B9%84%ED%8A%B8%EC%BD%94%EC%9D%B8 , ETH https://www.genrank.com/ko-kr/e/%EC%9D%B4%EB%8D%94%EB%A6%AC%EC%9B%80 , XRP https://www.genrank.com/ko-kr/e/xrp-2 , SOL https://www.genrank.com/ko-kr/e/solana-2
- Upbit 공식 일봉: https://docs.upbit.com/kr/reference/list-candles-days
- GET https://api.upbit.com/v1/candles/days?market=KRW-BTC&to=YYYY-MM-DDT00:00:00Z&count=1 — 각 선택 가능 종목의 업비트 원화 일봉. YYYY-MM-DD는 GenRank 기준일의 **그 다음 날**이며 실제 응답 캔들 시작일을 엄격히 확인.
- 시각: GenRank week_start는 한국 기준 에디션 날짜이고 업비트는 같은 날짜 UTC 00:00~다음날 UTC 00:00 (KST 09:00~다음날 09:00)의 일봉입니다. **동일 날짜 앵커이지 같은 관측 기간이 아님**. 시장 값은 국내 전 거래소가 아니라 Upbit KRW 4개 선택 후보에 한정.
- 거래대금은 candle_acc_trade_price, 종가는 trade_price. 일봉 날짜/마켓 불일치, 미마감, 누락, API 실패는 측정 불가. 하나라도 선택 시장 자료가 없으면 거래대금 우위와 해당 비교를 보류.
- 정상 AI 응답(상태 ok이며 entities 배열 존재) 중 정확한 공식 slug/식별자 포함 횟수를 계산. 동일 응답 중 중복은 1회. 첫 언급은 모든 양의 정수 순위가 있고 최솟값이 하나인 답변만 별도 분모에 포함. 다른 alias 엔티티를 임의 합산하지 않음. 표본의 포함 횟수가 모두 0이면 공동 1등을 만들지 않음.

## 실행

Node.js 20 이상, 외부 npm 의존성 없음.

```sh
npm test
npm start
# http://127.0.0.1:8787/
# /genrank-lab/demo (실제 API 키가 없어도 가상 체험 가능)
npm run build
```

실제 데이터는 서버 환경 Secret GENRANK_API_KEY를 설정해야 합니다. 키를 브라우저 소스, URL, 저장소, 이미지/동영상, 터미널 출력에 넣지 않습니다.

## 독립 배포 가이드

실제 운영 중인 BENITH 프로젝트를 바꾸지 말고 새 프로젝트만 생성하는 것을 전제로 합니다. 기존 API 키/개인정보/legacy 폴더는 이 소스에 포함되지 않습니다. 공개 배포 또는 공개 저장소는 소유자 승인 이후에만 진행.

- Cloudflare Worker: 별도 신규 Worker에서 dist/worker.mjs를 ES module로 업로드 또는 wrangler.toml 기준 빌드. 무료 한도 내 사용, 새 결제 없음. Secrets에 GENRANK_API_KEY만 설정.
- ChatGPT Sites: 별도 신규 Worker ESM Site를 생성하고 이 번들의 default export fetch를 진입점으로 사용. 기존 D1/secret staging의 키 접근 방식을 재사용할 경우 사이트 ID·DB 정보·설정용 경로와 비밀값은 공개 소스에서 분리. 서버-only 키 주입 후 실제 데이터 검증; 사용자 승인 전 공개하지 않음.
- 등록된 공식 API가 실제로 연결된 환경에서 공개 URL의 질문→자산 선택→영수증 다운→원본 링크 및 사용자 화면을 검증해야 합니다.
- GenRank 제출 필요물: 실제 사용 가능한 공개 URL, 신규 모듈만 있는 GitHub 공개 저장소 정확한 커밋 URL, 실제 앱 직접 사용 시연 공개 영상, 작품 이름·설명. 기존 출품작을 교체할지 별도 확인.

## 보안·운영

고정된 질문/4개 코드만 서버에서 호출하며 임의 upstream proxy 없음. GenRank 응답 원문은 저장하지 않고 요약 수치만 캐시. GenRank TTL 6시간, 닫힌 Upbit 일봉 TTL 7일(누락은 10분), 메모리 32개 상한·동일 요청 병합, Worker Cache API 저장. GenRank 429엔 30~300초 isolate별 cooldown 및 추가 시장 호출을 하지 않음. API 한도를 전역 제어한다는 보장은 없지만 고정 질문/4개 과거 candle만 조회하므로 불필요한 요청을 최소화합니다. 로그인·사용자 개인정보·주문·매매·자산 지갑 접근 없음. GET-only 서버와 외부 스크립트 없음. 사용자 선택을 저장하지 않습니다.

## SEO / 독창성 / 검증 체크

- SSR 첫 화면 선택과 제출 가능, 실제 질문 또는 근거 확인/다운로드까지 독립 흐름
- /genrank-lab/question/digital-crypto-best-general-2, /genrank-lab/category/digital-crypto, /genrank-lab/asset/btc 등 고유 URL, 페이지별 title/description, 원본 자체 제작 OG 이미지 제공, robots.txt 허용
- 출처: GenRank.com 및 측정일 표시, 질문/브랜드/카테고리/Upbit 원본 링크
- 단일 질문+거래소 수치+예상 결과+재사용 가능한 영수증, 일반 순위표/AI 모델 비교/투자 예측 아님
- 모바일 CSS 및 접근성 있는 native form; 모의 API/실제 SSR 통합 테스트 8개 통과

## 테스트 및 확인 범위

공식 웹 페이지에서 2026-12-27 에디션 질문 및 BTC·ETH·XRP·SOL 공식 엔티티 URL을 확인했습니다. 최신 순위 페이지의 4주 수치를 이 앱의 최신 개별 응답 데이터로 재구성하지 않았습니다. API 키는 제공되지 않았으며 실제 GenRank API 및 Upbit 4개 일봉값은 배포 후 검증해야 합니다. Upbit 단일 공식 조회는 작업 환경에서 연결 시간 초과되었으므로 값을 만들지 않았습니다. 테스트 데이터는 모두 모의 또는 가상 체험으로 표시됩니다. 별도 로컬 preview 서버의 CUA 접근은 연결 거부되어 실제 브라우저 시각 검증은 아직 불가; desktop/mobile HTML/CSS와 Worker 진입점 HTTP 테스트를 완료했습니다.

## 제작 고지

AI 코딩 도구로 구현·검증을 보조했습니다. 신규 코드, UI, 프로그램으로 제작한 OG 이미지 외에는 기존 사용자 사이트의 디자인 파일, 음원, 사진, 제3자 JavaScript, 개인 데이터 또는 API 키를 포함하지 않았습니다. 데이터와 외부 서비스의 권리는 각 제공자에게 있습니다. 교육적 검증 도구이며 투자 조언이나 금융 거래 수단이 아닙니다.

## 공개 연구실 확장판 — BENITH ONE MARKET DESK

공모전 한정용으로 별도 공개할 수 있는 안전하게 재구현된 공개 연구실입니다. 기존 운영 BENITH 전체를 그대로 공개하는 것이 아닙니다. 메인 첫 화면에서 GenRank 검증을 직접 시작할 수 있고, 다음 보조 메뉴는 실제 공개 데이터 요청과 원본 확인을 지원합니다.

| 경로 | 기능 | API 및 한계 |
|---|---|---|
| / 또는 /showroom/ | GenRank 예측과 세계 시장 데이터 핵심 메뉴 | 개인정보/로그인 없음 |
| /showroom/market | Upbit 4개 KRW 페어 스냅샷 가격·전일대비·24h 거래금액 | GET /v1/ticker?markets=KRW-BTC,KRW-ETH,KRW-XRP,KRW-SOL,KRW-USDT (공식 https://docs.upbit.com/kr/reference/list-tickers), 제공처 스냅샷 및 최근 체결시각, 최대 60초 캐시 |
| /showroom/premium | Upbit KRW와 Binance USDT 현물 조회값의 USDT 참조 원화 가격차 | Upbit ticker, Binance public data GET https://data-api.binance.vision/api/v3/ticker/price?symbols=... (공식 https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints). Upbit KRW-USDT를 참조, 법정환율 기반 김치프리미엄/체결 차익 아님. Binance price ticker 제공 시각 미포함, 수집 시간만 표시. 원본 지연 및 시간차·누락이면 계산 보류 |
| /showroom/world | 서울, 뉴욕, 런던, 도쿄 동일 요청시각의 현지 시간 | Intl.DateTimeFormat, 공식 거래소 링크. 휴장/개장/폐장을 추정하지 않음 |
| /showroom/sources | 공식 데이터·경제지표 발표 일정 연결 | BLS, BEA, Federal Reserve, KRX 등 공식 링크. 타사 기사 및 PDF 전문 복제 없음 |
| /genrank-lab/... | 실제 질문·자산별 근거·방법론·영수증 | 기존 핵심 기능 동일 |

시장 API는 fixed allowlist 5개 KRW 페어 및 4개 USDT symbol만 호출하며 조회마다 1개 또는 2개 공개 API 요청, 60초 캐시·동일 요청 병합·429 backoff를 적용합니다. 외부 응답 오류는 화면에 표시하고 샘플로 자동 대체하지 않습니다. 계정 생성, 소셜 로그인, 관리자, 대출·예치, 지갑 연결, 온체인 쓰기, 원본 보관/복원, 주문·거래, 실시간 매매, 파일 업로드·연구자료 다운로드, 과거 자산관리 개인 기록은 **포함하지 않습니다**. 기존 미디어·폰트·원본 자산 파일도 포함하지 않았습니다.

최종 회귀 테스트 12개로 신규 메뉴/시간 검증/누락 및 429/경로 404·POST 405를 추가 확인. 기존 원본과 개인 보관 ZIP의 정적 검증 결과는 별도 개인 감사 보고서에 있습니다. 신규 공개 후보는 직접 만든 파일만 포함하며 공개 전 실제 API/화면 QA를 별도로 해야 합니다.

## Contest deployment / 공개 체험

https://locale-sprint-genrank.jeonggook-ki-9067.chatgpt.site/showroom/

공모전용 BENITH 공개 연구실 전체의 소스입니다. 동일 소유자의 기존 공모전용 서버에서 이 Worker를 별도 /showroom 및 /genrank-lab 경로로 실행합니다. GenRank API 키는 서버 내부에서만 관리되며, 본 저장소와 공개 페이지에 포함하지 않습니다. 기존 운영 BENITH 원본은 공개하지 않았으며, 이 저장소의 17개 파일에 새로 제작한 공개 연구실의 기능을 모두 제공합니다.
