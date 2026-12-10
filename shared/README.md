# shared/ — 편람 사이트 공통 엔진

"화면은 셋, 엔진은 하나." 세 사이트가 같은 부품을 쓰고, 다른 점은 각 폴더의 `site.config.json` 한 장으로만 구분합니다.

| 사이트 | 폴더 | 데이터 | 설정 |
|---|---|---|---|
| 전공심화 운영진단 편람 | `advanced/` | `advanced/data/` | 검색형 도우미 켬 |
| 기관평가인증 편람(보급용) | `accreditation/` | `accreditation/data/` | 검색형 도우미 켬 |
| 기관평가인증 편람(내부용) | `accreditation-internal/` | **보급용 데이터를 그대로** (`dataRoot: "../accreditation/"`) | 검색형 + AI 답변 선택, 담당자 기능 |

## 3층 구조

1. **공통 엔진 (`shared/`)** — 한 번 고치면 세 사이트에 함께 반영됩니다.
   - `style.css` 디자인 전체(전공심화 편람 디자인 기준, 맨 위 디자인 토큰)
   - `core.js` 사이트 설정 읽기, 설정창, 팝업·확대축소, 화면 바탕(흰/검은), 팝업 Tab 가둠, 암호화 도우미, 참고자료 화면(#/refs)과 관리자 설정
   - `helper.js` · `helper.css` 편람 도우미(오른쪽 아래 버튼): 검색형 + (켜면) AI 답변
   - `ai-worker/` AI 답변용 Cloudflare Worker 코드와 설치 안내(관리자가 Cloudflare에 올림)
2. **데이터 (각 사이트 `data/`)** — 편람 내용만. 수정은 해당 사이트 이름표 스레드([전공심화]/[인증])에서.
3. **사이트 설정 (각 사이트 `site.config.json`)** — 제목, 사이트 주소, 담당자 연락처, 데이터 폴더, GitHub 위치, 기능 켜기/끄기.

각 사이트의 `assets/app.js` 는 그 사이트만의 화면(목차·지표/평가요소 화면·계산기 등)을 그리고, 편람 도우미가 찾아볼 문서 목록을 `HBCore.corpus()` 로 넘깁니다.

## 읽는 순서 (index.html)

```
<link href="../shared/style.css"> <link href="../shared/helper.css"> (+ 사이트 전용 css)
<script src="../shared/core.js">  →  <script src="../shared/helper.js">  →  (내부용: assets/internal.js)  →  assets/app.js
```

## 담당자 연락처 (`site.config.json` 의 `contact`)

```json
"contact": { "org": "충청대학교", "dept": "교수학습지원실", "phone": "000-000-0000", "email": "" }
```

설정창의 '담당자 연락처'(전화·메일)와 맨 아래 '웹페이지'(대학명 부서)가 이 값으로 표시됩니다. 메일은 비워 두면 보이지 않습니다.
다른 대학은 이 값만 고치면 됩니다. 운영 중에는 설정 → 관리자 설정(GitHub 토큰 저장 기기)의 '담당자 연락처'에서 고쳐 저장하면 저장소의 이 파일이 바뀌어 1~2분 뒤 모든 이용자에게 반영됩니다.
내부용(`accreditation-internal/`)은 `contact`를 두지 않고 보급용(`dataRoot`) 설정의 연락처를 함께 씁니다.

## 기능 켜기/끄기 (`site.config.json` 의 `features`)

| 이름 | 뜻 |
|---|---|
| `helper` | 서버 없는 검색형 도우미. 편람·백문백답에서 관련 대목을 찾아 원문 그대로, 출처와 함께 보여 줌(비용 없음) |
| `aiChat` | AI 답변. 검색으로 찾은 대목을 Worker 로 보내 Claude 가 정리. `aiChat.endpoint` 에 Worker 주소가 있어야 작동. 도우미 위쪽에 "검색형 / AI 답변" 전환 버튼이 생김 |

이용자는 설정창 '내 기기 설정 → 편람 도우미'에서 이 기기에만 켜고 끌 수 있습니다(localStorage `hb-feat-helper`·`hb-feat-ai`). `features` 는 처음 값입니다. 내부용(`aiChat` 설정이 있는 곳)은 **AI 챗봇이 메인**입니다. 버튼은 'AI 챗봇'으로 시작하고, AI 챗봇을 끄거나 답하지 못하면 '편람 도우미'(검색형)로 바뀌어 답합니다. AI 챗봇은 버튼 표시가 켜져 있을 때만 고를 수 있습니다.

## 작업 규칙

- 엔진(`shared/`) 수정은 **[공통] 스레드**에서 하고, 반영 전 세 사이트 미리보기를 모두 확인합니다.
- 데이터 수정은 해당 사이트 이름표 스레드에서 합니다.
- 바뀐 내용은 저장소 맨 위 `CHANGELOG.md` 에 한 줄씩 남깁니다.
- API 키 등 비밀 값은 저장소에 절대 넣지 않습니다(공개 저장소).
