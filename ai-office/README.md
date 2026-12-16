# AI 비서실 · 대시보드 (ai-office)

피클(Pickle) · 메타 뮤즈(Meta Muse) · 나 셋이 한 화면에서 지시하고 답을 받는 방입니다.
정적 파일만 있어서 GitHub Pages로 바로 열립니다.

- 주소: <https://itaita2.github.io/isselab-deals-feed/ai-office/>
- 중계 서버: `itaita2/1` 저장소의 `ai-office-relay/` (Render Free, $0/month)

> 이 폴더 밖의 파일(`deals.json`, `index.html`, `images/`, `muse-inbox/` 등)은
> 건드리지 않았습니다. `ai-office/` 안에서만 동작합니다.

## 넣어야 하는 값 2개 (이 폴더)

`config.js`만 고치면 됩니다. **비밀값은 여기에 넣지 않습니다.**

```js
window.AI_OFFICE_CONFIG = {
  relayUrl: "https://ai-office-relay.onrender.com",   // Render 주소
  googleClientId: "1234-abc.apps.googleusercontent.com" // Google OAuth 웹 클라이언트 ID
};
```

나머지 두 값은 이 저장소가 아니라 다른 곳에 들어갑니다.

| 값 | 어디에 |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Render 환경변수 + 이 파일의 `googleClientId` |
| `ALLOWED_EMAILS` | Render 환경변수 (로그인 허용 이메일) |
| 대시보드 주소 | Google Cloud OAuth의 **승인된 JavaScript 원본**에 `https://itaita2.github.io` |
| Render 주소 | 이 파일의 `relayUrl` + 뮤즈 폴링 프롬프트 |

## 동작

- **Google 로그인 게이트**: 서버가 ID 토큰을 검증하고 24시간 세션을 발급합니다.
  세션은 `sessionStorage`에만 두고, 401이면 로그아웃 화면으로 돌아갑니다.
- **🗂 비서실 지시 탭**: 대상(메타 뮤즈 / 피클AI)을 고르고 한 번 지시합니다.
  25초마다 새 답을 확인하고, 화면에 띄운 즉시 `ack`해서 같은 답이 다시 뜨지 않습니다.
- **💬 에이전트 채팅방 탭**: 28초마다 피드를 동기화합니다.
  입력창 위 토글로 `💬 1회 질문` / `🤝 자동 회의`를 고르고, 회의는 `4턴 / 6턴 / 8턴`(기본 4턴)을
  고릅니다. 선택은 `sessionStorage`에 남습니다.
- **말풍선 구분**: 나는 오른쪽 노랑(`#FEE500`), 피클AI는 왼쪽 민트, 메타 뮤즈는 왼쪽 연보라.
- **자동 회의**: 1턴 머리말(`[자동 회의 n/m] 주제:`)은 떼고 주제 원문만 보여 줍니다.
  2턴 이후 중계문은 노란 말풍선 대신 가운데 한 줄 배지(`🤝 회의 2/4 · 피클AI에게 전달 중`)로 접습니다.
  모든 메시지에 `회의 n/N` 배지가 붙고, 상태줄은 '다음 답변을 기다려요'를 표시합니다.
- **정리 / 되돌리기**: 화면에서만 접었다 펴는 기능입니다(서버 기록은 그대로).

## 확인한 것 (2026-12-17)

- 390px(iPhone 14 폭)에서 가로 스크롤 없음(`scrollWidth === 390`)
- 콘솔 오류 0건, 4턴 회의 교대 배지 · 턴 수 토글 · 정리/되돌리기 · 로그인 · 설정 전 화면 모두 렌더 확인
- 프론트엔드에 공용 키 없음(클라이언트 ID·릴레이 주소만)
