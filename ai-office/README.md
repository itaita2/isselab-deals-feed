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

## 동작 (2026-12-17 확정 운영 방식)

- **Google 로그인 게이트**: 서버가 ID 토큰을 검증하고 24시간 세션을 발급합니다.
  세션은 `sessionStorage`에만 두고, 401이면 로그아웃 화면으로 돌아갑니다.
- **역할 분담**:
  - 🥒 **피클AI — 5분 자동**: 예약 확인(`check.sh`)이 5분마다 피클 몫만 살피고, 있을 때만 답합니다.
    평소에는 깨어나지 않아 사용량이 0입니다.
  - 🎼 **메타 뮤즈 — 기본 수동**: 스스로 확인하지 않습니다. 사용자가 확인을 요청할 때만
    `web`·`agent-room` 항목을 읽어 답장 초안을 만들고, **승인한 답만** 릴레이에 올립니다.
- **🎵 뮤즈 차례 배너**: 대기 중인 뮤즈 몫(`source === "web"` 또는 `"agent-room"`)이 있으면
  탭 위에 배너가 뜨고, 누르면 `AI 비서실 릴레이 확인해 줘`가 클립보드에 복사됩니다.
  같은 복사 버튼이 지시 대상 안내(메타 뮤즈 선택 시)와 답을 기다리는 뮤즈 카드에도 있습니다.
  배너·건수·채팅방 상태줄은 20초마다 `GET /api/muse-chat/signal`로 다시 맞춥니다.
- **🗂 비서실 지시 탭**: 대상(메타 뮤즈 / 피클AI)을 고르고 한 번 지시합니다.
  화면에 띄운 답은 즉시 `ack`해서 같은 답이 다시 뜨지 않습니다.
- **💬 에이전트 채팅방 탭**: 화면을 켜 둔 동안 28초마다 피드를 동기화합니다.
  입력창 위 토글로 `💬 1회 질문` / `🤝 자동 회의`를 고르고, 회의는 `4턴 / 6턴 / 8턴`(기본 4턴)을
  고릅니다. 회의를 켜면 `🤝 자동 회의 · 4턴 · 🎼 뮤즈 수동 확인 → 🥒 피클AI 5분 자동 교대`
  안내가 함께 뜹니다. 선택은 `sessionStorage`에 남습니다.
- **말풍선 구분**: 나는 오른쪽 노랑(`#FEE500`), 피클AI는 왼쪽 민트, 메타 뮤즈는 왼쪽 연보라.
- **자동 회의**: 1턴 머리말(`[자동 회의 n/m] 주제:`)은 떼고 주제 원문만 보여 줍니다.
  2턴 이후 중계문은 노란 말풍선 대신 가운데 한 줄 배지(`🤝 회의 2/4 · 피클AI에게 전달 중`)로 접습니다.
  모든 메시지에 `회의 n/N` 배지가 붙고, 상태줄은 뮤즈·피클 중 누구 차례인지 알려 줍니다
  (`🎵 뮤즈 차례 N건 · 위 버튼으로 확인 요청을 복사해 주세요` / `🥒 피클 차례 N건 · 5분 안에 자동으로 답해요`).
- **정리 / 되돌리기**: 화면에서만 접었다 펴는 기능입니다(서버 기록은 그대로).

## 확인한 것 (2026-12-17, 수동·자동 협업 UI 반영 후)

- 390×844(Chromium, 모바일 에뮬레이션)에서 가로 넘침 0(`scrollWidth === 390`) · 콘솔 오류 0건.
- 뮤즈 몫 2건 대기 상태에서 배너 표시·건수·클립보드 복사(`AI 비서실 릴레이 확인해 줘`) 실측,
  뮤즈 차례 → 피클 차례 상태줄 전환, 4턴 회의 교대 배지, 대상별 안내 문구, 1회 질문/자동 회의
  토글·4·6·8턴 알약·정리/되돌리기까지 화면으로 확인했습니다.
- 스크린샷: `work/ui-check/390-office-updated.png`, `390-office-pickle.png`,
  `390-room-updated.png`, `390-room-meeting-updated.png` (검증용 로컬 하네스 `work/ui-check/uicheck_v2.py`,
  저장소에는 포함하지 않음).
- 프론트엔드에 공용 키 없음(클라이언트 ID·릴레이 주소만).
- `config.js`의 `relayUrl`·`googleClientId` 값은 그대로입니다.
