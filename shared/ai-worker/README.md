# 내부용 편람 'AI 챗봇' 설치 안내 (Cloudflare Worker)

내부용 편람(accreditation-internal/)의 **AI 챗봇**을 쓰려면, Claude API를 대신 불러 주는 작은 중계 서버가 하나 필요합니다.
GitHub Pages는 정적 사이트라 API 키를 숨길 곳이 없기 때문입니다. 이 폴더의 `worker.js`가 그 서버이고, Cloudflare Workers(무료 요금제로 충분)에 올립니다.

- **API 키는 GitHub 저장소에 절대 올리지 않습니다.** Cloudflare 대시보드의 '비밀(Secret)'에만 넣습니다.
- 사이트는 질문과 함께 **편람에서 찾은 대목만** 보냅니다. AI는 그 대목 범위 안에서만 답하고 [번호]로 출처를 답니다.
- 설치 전에는 AI 챗봇이 답하지 못하고 자동으로 편람 도우미(검색형)로 답합니다.

소요 시간: 약 20분. 아래 1~5단계는 관리자가 직접 해야 합니다(계정·결제·키는 본인 확인이 필요해 대신할 수 없습니다).

---

## 1. Anthropic API 키 만들기

1. https://console.anthropic.com 에 가입하고 로그인합니다(학교 업무용 이메일 권장).
2. **Billing(결제)** 에서 결제 수단을 등록하고 크레딧을 충전합니다. 시범 운영은 소액(예: 10달러)으로 충분합니다.
3. **Limits(한도)** 에서 **월 사용 한도(spend limit)** 를 정해 둡니다(예: 월 20달러). 한도를 넘으면 AI 챗봇만 멈추고 사이트는 그대로 작동합니다.
4. **API Keys** 에서 **Create Key** 를 눌러 키를 만듭니다. 이름은 `ccu-handbook-worker` 처럼 알아보기 쉽게 짓습니다.
5. 화면에 한 번만 보이는 키(`sk-ant-`로 시작)를 복사해 둡니다. **메신저·메일·문서에 붙여 넣지 말고** 바로 2단계에서 씁니다.

## 2. Cloudflare Worker 만들기

1. https://dash.cloudflare.com 에 가입하고 로그인합니다(무료).
2. 왼쪽 메뉴 **Workers & Pages** → **Create** → **Create Worker**(Hello World 견본)를 고릅니다.
3. 이름을 `ccu-handbook-ai` 로 정하고 **Deploy** 를 누릅니다.
4. **Edit code** 를 눌러 편집기를 열고, 들어 있는 견본 코드를 모두 지운 뒤 이 폴더의 `worker.js` 내용을 통째로 붙여 넣습니다.
   (GitHub에서 열 때: https://github.com/nightbird91/CCU-Jung/blob/main/shared/ai-worker/worker.js → 오른쪽 위 복사 버튼)
5. **Deploy** 를 누릅니다. 위쪽에 보이는 주소(예: `https://ccu-handbook-ai.<계정이름>.workers.dev`)를 복사해 둡니다.

## 3. 비밀 값 넣기

Worker 화면 → **Settings** → **Variables and Secrets** → **Add** 에서 아래를 넣고 **Deploy** 합니다.

| 이름 | 종류 | 값 |
|---|---|---|
| `ANTHROPIC_API_KEY` | **Secret** | 1단계에서 복사한 키 |
| `ACCESS_CODE` | **Secret** | 담당자에게 알려 줄 AI 이용 코드(예: 영문·숫자 8자 이상). 사이트에서 처음 한 번 넣으면 그 기기에 저장됩니다. |
| `ALLOWED_ORIGINS` | Text(선택) | 기본값 `https://nightbird91.github.io`. 다른 주소에서도 쓰려면 쉼표로 덧붙입니다. |
| `MODEL` | Text(선택) | 기본값 `claude-opus-5-5`. 비용을 더 줄이려면 `claude-sonnet-5-5` 또는 `claude-haiku-5-5`. |
| `EFFORT` | Text(선택) | 기본값 `low`. 답이 부족하면 `medium`. |

## 4. 사이트에 주소 연결하기

`accreditation-internal/site.config.json` 의 `aiChat.endpoint` 에 2단계 주소를 넣습니다.

```json
"aiChat": {
  "endpoint": "https://ccu-handbook-ai.<계정이름>.workers.dev",
  "accessCode": true
}
```

이 주소는 비밀이 아니므로 공개 저장소에 올려도 됩니다(코드·허용 사이트 확인으로 막혀 있음). 주소를 스레드에 알려 주시면 Claude가 넣어 GitHub에 반영합니다.

## 5. 확인하기

1. 내부용 편람 https://nightbird91.github.io/CCU-Jung/accreditation-internal/ 을 엽니다.
2. 오른쪽 아래 **AI 챗봇** 버튼 → AI 이용 코드 입력 → 질문(예: "전임교원 확보율 기준은?").
3. 답 아래에 근거 대목과 출처, "편람 원문이 우선합니다" 안내가 함께 나오면 완료입니다.
4. Anthropic Console 의 **Usage** 에서 사용량과 비용을 확인할 수 있습니다.

## 6. 토큰 관리 켜기 (사용량 집계·월 한도)

내부용 설정 → **토큰 관리** 에서 이번 달 사용 토큰, 남은 양(월 한도 − 사용량), 예상 비용을 보려면 Worker 에 저장소 하나와 관리자 코드를 더 넣습니다.

1. Cloudflare 왼쪽 메뉴 **Storage & Databases → Workers KV → Create instance** 에서 이름 `ccu-handbook-usage` 로 만듭니다.
2. Worker `ccu-handbook-ai` → **Bindings → Add binding → KV namespace** 를 고르고, 변수 이름 `USAGE`, 이름공간 `ccu-handbook-usage` 로 연결합니다.
3. **Settings → Variables and Secrets** 에 아래를 넣고 **Deploy** 합니다.

| 이름 | 종류 | 값 |
|---|---|---|
| `ADMIN_CODE` | **Secret** | 토큰 관리에서 월 한도를 바꿀 때 넣는 관리자 코드. AI 이용 코드와 다르게 정합니다. |
| `MONTHLY_TOKEN_LIMIT` | Text(선택) | 월 토큰 한도 처음 값(예: `2000000`). 사이트에서 바꾸면 그 값이 우선. 비우거나 0 이면 한도 없음. |
| `KRW_PER_USD` | Text(선택) | 예상 비용 계산 환율. 기본값 `1450`. |

4. `worker.js` 를 새 버전으로 다시 붙여 넣고 **Deploy** 합니다.

- 사용량은 한국 시간 기준 달마다 새로 셉니다. 한도에 닿으면 AI 챗봇은 다음 달 1일까지 쉬고, 사이트는 자동으로 편람 도우미(검색형)로 답합니다.
- **실제 충전 잔액**은 Anthropic 이 API 로 알려 주지 않으므로, 토큰 관리 화면의 '실제 충전 잔액 보기' 링크(Console 결제 화면)에서 확인합니다.
- 사용량 보기는 AI 이용 코드가 있는 담당자 누구나, 한도 바꾸기는 관리자 코드를 아는 사람만 할 수 있습니다.
- KV 를 연결하지 않아도 AI 챗봇은 그대로 작동하고, 토큰 관리 화면에 '저장소가 연결되지 않음'이라고 나옵니다.

## 7. AI 모델 고르기 (관리자 코드)

내부용 설정 → **토큰 관리 → 관리자 설정** 에서 AI 챗봇 모델을 고릅니다. 고른 모델은 Worker 저장소(KV `USAGE`)에 저장되어 **모든 담당자에게 함께 적용**됩니다.

| 모델 | 100만 토큰당 요금(입력 / 출력) | 쓰임 |
|---|---|---|
| Haiku 5.5 (`claude-haiku-5-5`) | $0.1 / $0.5 | 가장 빠르고 저렴. 간단한 조회 |
| Sonnet 5.5 (`claude-sonnet-5-5`) | $2 / $10 | 속도·품질 균형 |
| Opus 5.5 (`claude-opus-5-5`) | $4 / $20 | **기본값**. 근거 정리가 정확 |
| Fable 5.2 (`claude-fable-5-2`) | $8 / $40 | 가장 뛰어남. Opus 의 2배 요금 |

처음 한 번만 Cloudflare 에 새 `worker.js` 를 붙여 넣으면 됩니다(6단계를 마쳐 KV `USAGE`·`ADMIN_CODE` 가 있어야 함).

1. Cloudflare → **Workers & Pages** → `ccu-handbook-ai` → 오른쪽 위 **Edit code**
2. 편집기의 코드를 모두 지우고(Ctrl+A → Delete) 이 폴더의 `worker.js` 를 통째로 붙여 넣은 뒤 **Deploy**
3. 사이트 설정 → 토큰 관리를 열면 '관리자 설정'에 모델 네 개가 보입니다. 모델을 누르고 관리자 코드를 넣어 **저장**

- 화면의 '질문당 약 N원'은 이번 달 질문 1건의 평균 토큰 수로 어림한 값입니다(사용 기록이 없으면 입력 3,000·출력 400 토큰 가정). 같은 질문이라도 모델마다 답 길이가 달라 실제 비용은 조금 다를 수 있습니다.
- 사용량·예상 비용은 답한 모델의 요금으로 그때그때 계산해 쌓으므로, 달 중간에 모델을 바꿔도 비용 합계는 맞습니다.
- Cloudflare 변수 `MODEL` 은 사이트에서 한 번도 고르지 않았을 때의 처음 값입니다. 사이트에서 고르면 그 값이 우선합니다.
- Haiku 5.5 는 드물게 AI 가 답을 거절할 때 다른 모델로 자동 재시도하는 기능이 없어, 그런 경우 '검색형으로 찾아 주세요' 안내가 나옵니다.
- 새 `worker.js` 를 붙여 넣기 전에는 모델 칸 대신 '새 worker.js 를 붙여 넣어 주세요' 안내가 나오고, 월 한도 바꾸기는 그대로 됩니다.

---

## 비용 감(2026년 12월 기준 요금)

- 기본 모델 `claude-opus-5-5`: 입력 100만 토큰당 4달러, 출력 100만 토큰당 20달러.
- 질문 1건에 근거 대목 약 5천~8천 토큰 + 답 수백 토큰 → **1건당 약 30~60원**(환율·질문에 따라 다름).
- 담당자 30명이 하루 5건씩 한 달(20일) 쓰면 약 3,000건 → **월 10~20만 원 안팎**. Sonnet 5.5로 바꾸면 절반, Haiku 5.5면 훨씬 적고, Fable 5.2는 약 2배입니다(7단계).
- 1단계의 월 사용 한도가 안전장치입니다.

## 안전장치 요약

- API 키: Cloudflare 비밀에만 있음. 저장소·사이트·브라우저에는 없음.
- AI 이용 코드(`ACCESS_CODE`): 코드를 모르는 사람은 답을 받을 수 없음. 바꾸려면 3단계에서 값만 바꾸면 됨(담당자는 사이트에서 새 코드를 다시 넣음).
- 허용 사이트(`ALLOWED_ORIGINS`): 다른 웹사이트에서 이 Worker 를 몰래 쓰지 못하게 막음.
- 답의 범위: 편람에서 찾은 대목만 근거로 답하고, 근거가 없으면 "확인되지 않습니다"라고 답하도록 지시함. 평가 결과를 단정하지 않음.
- 개인정보: 사이트는 질문과 편람 대목만 보내고, 담당자 명단·이름은 보내지 않음. 질문 칸에 개인정보를 적지 않도록 안내해 주세요.

## 코드를 잊었을 때 (AI 이용 코드·관리자 코드)

두 코드 모두 Cloudflare 에 비밀(Secret)로만 보관되어 **Cloudflare 화면에서도 값을 다시 볼 수 없습니다.** 잊었으면 새 값을 정해 바꿉니다. 사이트 코드나 저장소는 고칠 필요가 없습니다.

1. [Cloudflare 대시보드](https://dash.cloudflare.com) 로그인 → **Workers & Pages** → AI 챗봇 Worker → **Settings → Variables and Secrets**
2. 잊은 항목(`ACCESS_CODE` = AI 이용 코드, `ADMIN_CODE` = 관리자 코드)의 편집(연필) → 새 값 입력 → **Deploy**
3. `ACCESS_CODE` 를 바꿨다면 담당자들에게 새 코드를 알립니다. 각 기기에 저장된 이전 코드는 다음 질문 때 "맞지 않습니다"로 지워지고 새 코드를 넣으라는 칸이 나옵니다.
4. Cloudflare 계정 비밀번호까지 잊었으면 로그인 화면의 비밀번호 재설정(계정 이메일)으로 먼저 계정을 되찾습니다. 계정 이메일·2단계 인증 수단은 담당 부서가 함께 알 수 있게 정해 두세요.

- 두 코드는 서로 다르게, 12자 이상으로 정하고, 정해 둔 보관 장소(봉인 문서·비밀번호 관리 앱 등)에 적어 둡니다. 저장소·Obsidian 노트·메신저에는 적지 않습니다.
- 사이트에서 AI 이용 코드를 넣으면 Worker 에 **코드만 보내 바로 맞는지 확인**합니다(`action: 'check'`, Claude 를 부르지 않아 토큰이 들지 않음). 맞으면 "✓ 코드가 맞습니다", 틀리면 "✕ 코드가 맞지 않습니다"가 나오고 틀린 코드는 저장하지 않습니다. 눈 모양 버튼으로 입력한 내용을 볼 수 있습니다.

## 문제가 생기면

| 화면 메시지 | 원인과 조치 |
|---|---|
| 서버 미연결 (편람 도우미로 답함) | `site.config.json` 의 `endpoint` 가 비어 있음 → 4단계 |
| AI 이용 코드가 맞지 않습니다 | 사이트에 넣은 코드와 `ACCESS_CODE` 가 다름 |
| 허용되지 않은 사이트에서 온 요청입니다 | `ALLOWED_ORIGINS` 에 사이트 주소가 없음 |
| AI 서버에 API 키가 아직 설정되지 않았습니다 / API 키가 맞지 않습니다 | 3단계 `ANTHROPIC_API_KEY` 확인 |
| 요청이 많아 잠시 쉬고 있습니다 | 사용량 한도 또는 순간 요청 제한. 잠시 뒤 다시 |
| 이번 달 AI 사용 한도를 다 썼습니다 | 토큰 관리의 월 한도에 닿음. 관리자 코드로 한도를 올리거나 다음 달까지 편람 도우미 사용 |
