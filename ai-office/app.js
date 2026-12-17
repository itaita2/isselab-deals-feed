/* AI 비서실 대시보드
 * - 로그인: Google ID 토큰 → 서버가 24시간 세션 발급. 세션은 sessionStorage에만 둡니다.
 * - 운영 방식: 피클AI는 5분마다 자동 확인·응답, 제미나이는 서버가 무료 Gemini API로
 *   즉시(1~3초) 자동 응답, 메타 뮤즈는 기본 수동이라 사용자가 확인을 요청할 때만 답을 씁니다.
 *   그래서 뮤즈 몫이 대기 중이면 화면 위에 '뮤즈 차례' 배너를 띄워 '확인 요청' 문구를 복사하게 합니다.
 * - 탭 1 비서실 지시: 대상(피클AI / 제미나이 / 🤖 에이전트 / 메타 뮤즈) 선택 → 1회 질문, 화면에 띄우면 즉시 ack.
 *   제미나이는 답이 1~3초 만에 오므로 짧게 다시 확인(poll)합니다.
 * - 🤖 제미나이 에이전트는 수동 참여자입니다: 차례가 오면 질문을 복사해 제미나이 앱
 *   '에이전트' 탭에 붙여넣고, 받은 답을 화면에서 올리면 회의가 이어집니다.
 * - 탭 2 에이전트 채팅방: 화면을 켜 둔 동안 28초마다 피드 동기화, '정리·되돌리기'는 화면에서만.
 *   자동 회의 파트너로 ✨ 제미나이(완전 자동) 또는 🎼 뮤즈(수동)를 고릅니다(기본 제미나이).
 * 프론트엔드에는 비밀값이 없습니다. 공용 키는 서버와 뮤즈·피클 쪽에만 있습니다.
 */
(function () {
  'use strict';

  var CFG = window.AI_OFFICE_CONFIG || {};
  var RELAY = String(CFG.relayUrl || '').trim().replace(/\/+$/, '');
  var CLIENT_ID = String(CFG.googleClientId || '').trim();

  var KEY_SESSION = 'aiOffice.session';
  var KEY_OFFICE = 'aiOffice.office';
  var KEY_MODE = 'aiOffice.roomMode';
  var KEY_TURNS = 'aiOffice.roomTurns';
  var KEY_PARTNER = 'aiOffice.roomPartner';
  var OFFICE_POLL_MS = 25000;
  var ROOM_POLL_MS = 28000;
  var SIGNAL_POLL_MS = 20000;
  var QUICK_POLL_MS = 2500; // 제미나이 답을 기다리는 동안만 짧게 다시 확인
  var GEMINI_WAIT_LIMIT_MS = 60000; // 이보다 오래된 대기 항목은 빠른 확인을 멈춥니다
  // 메타 뮤즈는 기본 수동 모드라, 이 문구를 뮤즈에게 보내야 답을 씁니다.
  var MUSE_REQUEST_TEXT = 'AI 비서실 릴레이 확인해 줘';

  var state = {
    token: '',
    email: '',
    tab: 'office',
    target: 'muse',
    office: [],
    feed: [],
    hidden: {},
    mode: 'single',
    turns: 4,
    partner: 'gemini',
    musePending: 0,
    picklePending: 0,
    geminiPending: 0,
    agentPending: 0,
    agentTurn: null,
    agentHidden: false,
    officeTimer: null,
    roomTimer: null,
    signalTimer: null,
    feedbackTimer: null,
    officeQuickTimer: null,
    roomQuickTimer: null,
    busy: false,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  /* ------------------------------------------------------------- 화면 전환 */
  function showScreen(name) {
    ['setup', 'login', 'app'].forEach(function (key) {
      var section = $('screen-' + key);
      if (section) section.hidden = key !== name;
    });
  }

  function showLoginNote(text) {
    var note = $('login-note');
    if (!note) return;
    note.textContent = text || '';
    note.hidden = !text;
  }

  /* ---------------------------------------------------------------- 세션 */
  function readSession() {
    try {
      var raw = sessionStorage.getItem(KEY_SESSION);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.token) return null;
      if (parsed.exp && parsed.exp * 1000 <= Date.now()) return null;
      return parsed;
    } catch (error) {
      return null;
    }
  }

  function saveSession(token, email, exp) {
    try {
      sessionStorage.setItem(KEY_SESSION, JSON.stringify({ token: token, email: email, exp: exp }));
    } catch (error) {
      /* 저장이 막혀도 이번 화면은 그대로 씁니다 */
    }
  }

  function clearSession() {
    try {
      sessionStorage.removeItem(KEY_SESSION);
    } catch (error) {
      /* 무시 */
    }
  }

  /* ------------------------------------------------------------------ API */
  function api(path, options) {
    options = options || {};
    var headers = { Accept: 'application/json' };
    if (state.token) headers.Authorization = 'Bearer ' + state.token;
    var init = { method: options.method || 'GET', headers: headers, cache: 'no-store' };
    if (options.body) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    return fetch(RELAY + path, init).then(
      function (response) {
        if (response.status === 401) {
          signOut('세션이 끝났어요. 다시 로그인해 주세요.');
          var expired = new Error('unauthorized');
          expired.status = 401;
          throw expired;
        }
        return response
          .json()
          .catch(function () {
            return {};
          })
          .then(function (data) {
            if (!response.ok) {
              var detail = data && data.detail;
              var code = detail && detail.error ? detail.error : detail;
              var error = new Error(typeof code === 'string' ? code : 'HTTP ' + response.status);
              error.status = response.status;
              error.data = data;
              throw error;
            }
            return data;
          });
      },
      function (networkError) {
        var error = new Error('relay_unreachable');
        error.cause = networkError;
        throw error;
      }
    );
  }

  function describeError(error) {
    if (!error) return '알 수 없는 오류';
    if (error.status === 429) return '요청이 너무 잦아요. 잠시 뒤 다시 시도해 주세요.';
    if (error.status === 422) return '입력값을 확인해 주세요.';
    if (error.status === 403) return '이 계정으로는 할 수 없어요.';
    if (error.status === 404) return '항목을 찾지 못했어요.';
    if (error.status === 409) return '이미 답한 항목이에요.';
    if (error.message === 'relay_unreachable') return '중계 서버에 연결하지 못했어요(슬립 중일 수 있어요).';
    return error.message || '오류';
  }

  /* ------------------------------------------------- 복사 · 뮤즈 차례 표시 */
  // ① navigator.clipboard.writeText → ② 화면 밖 textarea + execCommand('copy')
  function copyText(text) {
    var value = String(text === undefined || text === null ? '' : text);
    if (!value) return Promise.reject(new Error('nothing_to_copy'));

    function legacyCopy() {
      var ok = false;
      var area = null;
      try {
        area = document.createElement('textarea');
        area.value = value;
        area.setAttribute('readonly', '');
        area.setAttribute('aria-hidden', 'true');
        area.style.position = 'fixed';
        area.style.top = '0';
        area.style.left = '-9999px';
        area.style.width = '1px';
        area.style.height = '1px';
        area.style.opacity = '0';
        area.style.fontSize = '16px';
        document.body.appendChild(area);
        area.focus();
        area.select();
        try { area.setSelectionRange(0, 99999); } catch (error) { /* 무시 */ }
        ok = document.execCommand ? document.execCommand('copy') : false;
      } catch (error) {
        ok = false;
      }
      if (area && area.parentNode) area.parentNode.removeChild(area);
      if (!ok) throw new Error('copy_failed');
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        return navigator.clipboard.writeText(value).catch(function () {
          return legacyCopy();
        });
      } catch (error) {
        /* 아래 폴백으로 내려갑니다 */
      }
    }
    return new Promise(function (resolve) {
      legacyCopy();
      resolve();
    });
  }

  function setCopyFeedback(text) {
    var note = $('copy-feedback');
    if (!note) return;
    note.textContent = text || '';
    note.hidden = !text;
    if (state.feedbackTimer) window.clearTimeout(state.feedbackTimer);
    state.feedbackTimer = null;
    if (!text) return;
    state.feedbackTimer = window.setTimeout(function () {
      note.hidden = true;
      note.textContent = '';
      state.feedbackTimer = null;
    }, 7000);
  }

  function flashCopied(button) {
    if (!button) return;
    if (!button.dataset.original) button.dataset.original = button.textContent;
    button.textContent = '✅ 복사했어요';
    button.classList.add('is-copied');
    window.setTimeout(function () {
      if (button.dataset.original) button.textContent = button.dataset.original;
      button.classList.remove('is-copied');
    }, 2600);
  }

  function copyMuseRequest(button) {
    return copyText(MUSE_REQUEST_TEXT)
      .then(function () {
        flashCopied(button);
        var banner = $('muse-banner');
        if (banner) {
          banner.classList.add('is-copied');
          window.setTimeout(function () {
            banner.classList.remove('is-copied');
          }, 2600);
        }
        setCopyFeedback(
          '“' +
            MUSE_REQUEST_TEXT +
            '” 복사했어요 · 메타 뮤즈에 붙여넣으면 답장 초안을 띄우고, 승인한 답만 릴레이로 보내요.'
        );
      })
      .catch(function () {
        setCopyFeedback(
          '복사하지 못했어요. 메타 뮤즈에게 “' + MUSE_REQUEST_TEXT + '”라고 직접 보내 주세요.'
        );
      });
  }

  // 누르면 바로 복사되는 버튼. 성공하면 '✅ 복사했어요'로 바뀝니다.
  function copyButton(textOrGetter, options) {
    var opts = options || {};
    var base = opts.label || '📋 복사';
    var btn = el('button', 'copy-btn copy-btn--inline' + (opts.className ? ' ' + opts.className : ''), base);
    btn.type = 'button';
    if (opts.aria) btn.setAttribute('aria-label', opts.aria);
    btn.addEventListener('click', function (event) {
      if (event && event.stopPropagation) event.stopPropagation();
      var value = typeof textOrGetter === 'function' ? textOrGetter() : textOrGetter;
      copyText(value)
        .then(function () {
          flashCopied(btn);
          setCopyFeedback(opts.okText || '복사했어요 · 붙여넣기만 하면 돼요');
        })
        .catch(function () {
          setCopyFeedback(opts.failText || '복사하지 못했어요 · 글자를 길게 눌러 직접 복사해 주세요.');
        });
    });
    return btn;
  }

  function renderSide() {
    var banner = $('muse-banner');
    var count = $('muse-banner-count');
    var waiting = state.musePending > 0;
    if (banner) banner.hidden = !waiting;
    if (count) count.textContent = waiting ? ' · ' + state.musePending + '건' : '';
    renderAgentPanel();
    updateStatus();
  }

  /* ------------------------------------------- 🤖 제미나이 에이전트 차례 칸 */
  function showAgentNote(text) {
    var note = $('agent-note');
    if (!note) return;
    note.textContent = text || '';
    note.hidden = !text;
  }

  function renderAgentPanel() {
    var panel = $('agent-panel');
    if (!panel) return;
    var item = state.agentTurn;
    var show = Boolean(state.agentPending || item) && !state.agentHidden;
    panel.hidden = !show;
    if (!show) return;
    var count = $('agent-count');
    if (count) count.textContent = state.agentPending ? ' · ' + state.agentPending + '건' : '';
    var turn = $('agent-turn');
    if (turn) turn.value = item ? item.message || '' : '';
    var meta = $('agent-turn-meta');
    if (meta) {
      meta.textContent = item
        ? (item.topic ? item.topic + ' · ' : '') +
          '회의 ' + (item.turn_index || 1) + '/' + (item.max_turns || 1) + '턴'
        : '';
    }
    var send = $('agent-send');
    if (send) {
      send.disabled = !item;
      send.textContent = '에이전트 답 올리기';
    }
  }

  // 대기 중인 에이전트 턴 하나를 받아 칸에 채웁니다(20초 신호 확인 때마다).
  function pollAgentTurn() {
    if (!state.token) return null;
    if (!state.agentPending) {
      if (state.agentTurn) {
        state.agentTurn = null;
        renderAgentPanel();
      }
      return null;
    }
    return api('/api/gemini-agent/pending')
      .then(function (data) {
        var items = (data && data.items) || [];
        var next = items[0] || null;
        if (next && (!state.agentTurn || state.agentTurn.id !== next.id)) {
          state.agentHidden = false; // 새 차례가 오면 접어 둔 칸을 다시 엽니다
          showAgentNote('');
        }
        state.agentTurn = next;
        renderAgentPanel();
      })
      .catch(function (error) {
        if (error.status === 401) return;
        /* 다음 확인에서 다시 시도합니다 */
      });
  }

  function sendAgentAnswer() {
    var item = state.agentTurn;
    var area = $('agent-answer');
    if (!item) {
      showAgentNote('지금은 에이전트 차례가 없어요.');
      return;
    }
    var text = ((area && area.value) || '').trim();
    if (!text) {
      showAgentNote('제미나이 에이전트의 답을 붙여넣어 주세요.');
      return;
    }
    var button = $('agent-send');
    if (button) {
      button.disabled = true;
      button.textContent = '올리는 중…';
    }
    api('/api/gemini-agent/reply', { method: 'POST', body: { id: item.id, reply: text } })
      .then(function () {
        if (area) area.value = '';
        state.agentHidden = false;
        showAgentNote('에이전트 답을 올렸어요 · 다음 턴(피클AI)이 이어집니다.');
        setCopyFeedback('🤖 에이전트 답을 릴레이에 올렸어요.');
        pollSignal();
        if (state.tab === 'room') return pollRoom();
        return pollOffice();
      })
      .catch(function (error) {
        if (error.status === 409) {
          showAgentNote('이미 답이 간 항목이에요 · 새 차례를 불러올게요.');
          pollSignal();
          return null;
        }
        if (error.status === 403) {
          showAgentNote('이 항목은 에이전트 차례가 아니에요.');
          return null;
        }
        showAgentNote('올리지 못했어요: ' + describeError(error));
        return null;
      })
      .then(function () {
        if (button) {
          button.disabled = false;
          button.textContent = '에이전트 답 올리기';
        }
      });
  }

  /* ---------------------------------------------------------------- 로그인 */
  function onCredential(response) {
    if (!response || !response.credential) {
      showLoginNote('Google 로그인 응답을 받지 못했어요. 다시 시도해 주세요.');
      return;
    }
    api('/api/auth/google', { method: 'POST', body: { credential: response.credential } })
      .then(function (data) {
        state.token = data.token;
        state.email = data.email;
        saveSession(data.token, data.email, data.expires_at);
        showLoginNote('');
        enterApp();
      })
      .catch(function (error) {
        showLoginNote(
          error && error.message === 'email_not_allowed'
            ? '허용 목록에 없는 계정이에요.'
            : '로그인하지 못했어요: ' + describeError(error)
        );
      });
  }

  function initGoogleButton(attempt) {
    attempt = attempt || 0;
    var box = $('gsi-button');
    if (!box) return;
    if (!(window.google && window.google.accounts && window.google.accounts.id)) {
      if (attempt < 25) {
        window.setTimeout(function () {
          initGoogleButton(attempt + 1);
        }, 400);
      } else {
        showLoginNote('Google 로그인 스크립트를 불러오지 못했어요. 새로고침해 주세요.');
      }
      return;
    }
    window.google.accounts.id.initialize({
      client_id: CLIENT_ID,
      callback: onCredential,
      auto_select: false,
      ux_mode: 'popup',
      cancel_on_tap_outside: true,
    });
    box.innerHTML = '';
    window.google.accounts.id.renderButton(box, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'signin_with',
      logo_alignment: 'center',
      locale: 'ko',
      width: 260,
    });
  }

  function signOut(message) {
    state.token = '';
    state.email = '';
    state.musePending = 0;
    state.picklePending = 0;
    state.geminiPending = 0;
    state.agentPending = 0;
    state.agentTurn = null;
    clearSession();
    stopTimers();
    if (state.signalTimer) {
      window.clearInterval(state.signalTimer);
      state.signalTimer = null;
    }
    $('whoami').textContent = '';
    renderSide();
    setCopyFeedback('');
    showScreen('login');
    showLoginNote(message || '');
    initGoogleButton(0);
  }

  /* ------------------------------------------------------------ 탭 · 폴링 */
  function switchTab(tab) {
    state.tab = tab;
    var buttons = document.querySelectorAll('.tab');
    for (var i = 0; i < buttons.length; i += 1) {
      var button = buttons[i];
      var active = button.getAttribute('data-tab') === tab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    $('tab-office').hidden = tab !== 'office';
    $('tab-room').hidden = tab !== 'room';
    stopTimers();
    pollSignal();
    if (tab === 'office') {
      pollOffice();
      state.officeTimer = window.setInterval(pollOffice, OFFICE_POLL_MS);
    } else {
      pollRoom();
      state.roomTimer = window.setInterval(pollRoom, ROOM_POLL_MS);
    }
  }

  // 뮤즈·피클 대기 건수를 읽어 '뮤즈 차례' 배너와 상태줄을 맞춥니다.
  function pollSignal() {
    if (!state.token) return null;
    return api('/api/muse-chat/signal?as=muse')
      .then(function (data) {
        var counts = (data && data.pending) || {};
        state.musePending = Number(counts.muse) || 0;
        state.picklePending = Number(counts.pickle) || 0;
        state.geminiPending = Number(counts.gemini) || 0;
        state.agentPending = Number(counts.gemini_agent) || 0;
        pollAgentTurn();
        renderSide();
      })
      .catch(function (error) {
        if (error.status === 401) return;
        /* 대기 표시는 조용히 지나갑니다. 다음 확인에서 다시 맞춰요. */
      });
  }

  function stopTimers() {
    if (state.officeTimer) {
      window.clearInterval(state.officeTimer);
      state.officeTimer = null;
    }
    if (state.roomTimer) {
      window.clearInterval(state.roomTimer);
      state.roomTimer = null;
    }
  }

  /* ------------------------------------------------------- 탭 1 · 비서실 지시 */
  function loadOffice() {
    try {
      var raw = sessionStorage.getItem(KEY_OFFICE);
      state.office = raw ? JSON.parse(raw) || [] : [];
    } catch (error) {
      state.office = [];
    }
    if (!Array.isArray(state.office)) state.office = [];
  }

  function saveOffice() {
    try {
      sessionStorage.setItem(KEY_OFFICE, JSON.stringify(state.office.slice(0, 40)));
    } catch (error) {
      /* 무시 */
    }
  }

  function formatTime(iso) {
    if (!iso) return '';
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    try {
      return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    } catch (error) {
      return '';
    }
  }

  function targetLabel(target) {
    if (target === 'pickle') return '피클AI';
    if (target === 'gemini') return '제미나이 · 웹검색';
    if (target === 'gemini_agent') return '제미나이 에이전트';
    return '메타 뮤즈';
  }

  function renderOffice() {
    var list = $('office-list');
    list.innerHTML = '';
    if (!state.office.length) {
      var empty = el('p', 'muted small', '아직 보낸 지시가 없어요. 위에 적어 보내면 답이 오는 대로 여기에 쌓여요.');
      list.appendChild(empty);
      return;
    }
    state.office.forEach(function (card) {
      var box = el('div', 'office-card');
      var row = el('div', 'row');
      row.appendChild(el('span', 'chip', '→ ' + targetLabel(card.target)));
      var chipClass = card.status === 'done' ? 'chip chip--done' : 'chip chip--wait';
      row.appendChild(el('span', chipClass, card.status === 'done' ? '답변 도착' : '답변 대기'));
      box.appendChild(row);
      box.appendChild(el('p', 'ask', card.message || ''));
      var askTools = el('div', 'card-tools');
      askTools.appendChild(
        copyButton(card.message || '', { label: '📋 질문 복사', aria: '보낸 지시 복사', okText: '지시한 질문을 복사했어요 · 붙여넣기만 하면 돼요' })
      );
      box.appendChild(askTools);
      if (card.reply) {
        box.appendChild(el('p', 'answer', card.reply));
        var answerTools = el('div', 'card-tools');
        answerTools.appendChild(
          copyButton(card.reply, { label: '📋 답변 복사', aria: '받은 답변 복사', okText: '답변을 복사했어요 · 붙여넣기만 하면 돼요' })
        );
        box.appendChild(answerTools);
      } else {
        box.appendChild(
          el(
            'p',
            'empty',
            card.target === 'pickle'
              ? '아직 답이 없어요 · 피클AI가 5분 안에 자동으로 답해요'
              : card.target === 'gemini'
                ? '아직 답이 없어요 · 제미나이가 1~3초 안에 자동으로 답해요'
                : card.target === 'gemini_agent'
                  ? '아직 답이 없어요 · 위 에이전트 차례 칸에서 질문을 복사해 전달하고 답을 올려 주세요'
                  : '아직 답이 없어요 · 뮤즈는 수동이라 확인 요청을 보내야 답해요'
          )
        );
        if (card.target === 'muse') {
          var copyBtn = el('button', 'copy-btn copy-btn--inline', '🎵 확인 요청 복사');
          copyBtn.type = 'button';
          copyBtn.addEventListener('click', function () {
            copyMuseRequest(copyBtn);
          });
          box.appendChild(copyBtn);
        }
      }
      var stamp = card.status === 'done' ? card.repliedAt : card.createdAt;
      if (stamp) box.appendChild(el('div', 'meta', formatTime(stamp) + ' · ' + (card.status === 'done' ? '받은 답' : '보낸 지시')));
      list.appendChild(box);
    });
  }

  function setOfficeNote(text) {
    var note = $('office-note');
    if (!note) return;
    note.textContent = text || '';
    note.hidden = !text;
  }

  function isOfficeItem(item) {
    // 채팅방·회의 항목은 채팅방에서만 보여 줍니다.
    return !item.meeting_id && item.source !== 'agent-room';
  }

  function mergeOffice(items, status) {
    var changed = false;
    items.slice(0, 20).forEach(function (item) {
      var found = null;
      for (var i = 0; i < state.office.length; i += 1) {
        if (state.office[i].id === item.id) {
          found = state.office[i];
          break;
        }
      }
      if (!found) {
        found = {
          id: item.id,
          target:
            item.source === 'pickle'
              ? 'pickle'
              : item.source === 'gemini'
                ? 'gemini'
                : item.source === 'gemini-agent'
                  ? 'gemini_agent'
                  : 'muse',
          message: item.message,
          createdAt: item.created_at,
          status: 'pending',
        };
        state.office.unshift(found);
        changed = true;
      }
      if (item.reply) {
        found.status = 'done';
        found.reply = item.reply;
        found.repliedAt = item.replied_at;
        changed = true;
      } else if (status === 'pending' && found.status !== 'done') {
        found.status = 'pending';
      }
    });
    return changed;
  }

  function pollOffice() {
    if (!state.token || state.tab !== 'office') return;
    var target = state.target;
    return api('/api/muse-chat/pending?as=' + target)
      .then(function (data) {
        mergeOffice(((data && data.items) || []).filter(isOfficeItem), 'pending');
        return api('/api/muse-chat/replies?as=' + target);
      })
      .then(function (data) {
        var fresh = ((data && data.items) || []).filter(isOfficeItem);
        mergeOffice(fresh, 'done');
        saveOffice();
        renderOffice();
        var ids = fresh.map(function (item) {
          return item.id;
        });
        if (!ids.length) return null;
        // 화면에 띄운 즉시 ack — 같은 답이 다시 뜨지 않게.
        return api('/api/muse-chat/ack', { method: 'POST', body: { ids: ids } }).catch(function () {
          /* ack 실패는 다음 폴링에서 다시 시도됩니다 */
        });
      })
      .catch(function (error) {
        if (error.status === 401) return;
        setOfficeNote('새 답을 확인하지 못했어요: ' + describeError(error));
      })
      .then(function () {
        maybeQuickOffice();
      });
  }

  // 제미나이 답은 1~3초면 오므로, 그 카드가 기다리는 동안만 짧게 다시 확인합니다.
  function officeWaitingGemini() {
    if (state.target !== 'gemini') return false;
    var now = Date.now();
    return state.office.some(function (card) {
      if (card.target !== 'gemini' || card.status === 'done') return false;
      var at = new Date(card.createdAt || 0).getTime();
      return !isNaN(at) && now - at < GEMINI_WAIT_LIMIT_MS;
    });
  }

  function scheduleOfficeQuick(delay) {
    if (state.officeQuickTimer) window.clearTimeout(state.officeQuickTimer);
    state.officeQuickTimer = window.setTimeout(function () {
      state.officeQuickTimer = null;
      if (state.token && state.tab === 'office') pollOffice();
    }, delay);
  }

  function maybeQuickOffice() {
    if (state.tab !== 'office' || !state.token) return;
    if (officeWaitingGemini()) scheduleOfficeQuick(QUICK_POLL_MS);
  }

  function sendOffice(event) {
    event.preventDefault();
    var input = $('office-input');
    var text = (input.value || '').trim();
    if (!text || state.busy) return;
    state.busy = true;
    var target = state.target;
    setOfficeNote('');
    api('/api/muse-chat/send', {
      method: 'POST',
      body: {
        message: text,
        target: target,
        channel: 'office',
        meeting_turns: 1,
      },
    })
      .then(function (data) {
        input.value = '';
        state.office.unshift({
          id: data.item.id,
          target: target,
          message: text,
          createdAt: data.item.created_at,
          status: 'pending',
        });
        saveOffice();
        renderOffice();
        pollSignal();
        setCopyFeedback(
          target === 'pickle'
            ? '지시를 보냈어요 · 피클AI가 5분 안에 자동으로 확인해 답해요.'
            : target === 'gemini'
              ? '질문을 보냈어요 · 제미나이가 1~3초 안에 무료 API로 자동 답해요(최근 웹 헤드라인을 함께 봐요).'
              : target === 'gemini_agent'
                ? '보냈어요 · 🤖 에이전트 차례가 되면 위 칸에서 질문을 복사해 제미나이 앱에 전달하세요.'
                : '지시를 보냈어요 · 메타 뮤즈는 수동이라 확인 요청을 복사해 뮤즈에게 붙여넣어야 답해요.'
        );
        if (target === 'gemini') scheduleOfficeQuick(1800);
      })
      .catch(function (error) {
        setOfficeNote('보내지 못했어요: ' + describeError(error));
      })
      .then(function () {
        state.busy = false;
      });
  }

  /* ---------------------------------------------------- 탭 2 · 에이전트 채팅방 */
  function stripHeader(message) {
    var text = String(message || '');
    var match = text.match(/^\[자동 회의 (\d+)\/(\d+)\]\s*([^\n]*)/);
    if (!match) return { text: text, turn: null, topic: '' };
    var rest = text.slice(match[0].length).replace(/^\s*\n/, '').trim();
    return {
      text: rest || match[3] || '',
      turn: { index: Number(match[1]), max: Number(match[2]) },
      topic: match[3] || '',
    };
  }

  function sideOfSource(source) {
    if (source === 'pickle') return 'pickle';
    if (source === 'gemini') return 'gemini';
    if (source === 'gemini-agent') return 'agent';
    return 'muse';
  }

  function sideName(side) {
    if (side === 'pickle') return '피클AI';
    if (side === 'gemini') return '제미나이';
    if (side === 'agent') return '제미나이 에이전트';
    return '메타 뮤즈';
  }

  function visibleFeed() {
    return state.feed.filter(function (item) {
      return !state.hidden[item.id];
    });
  }

  function renderRoom() {
    var feedBox = $('room-feed');
    feedBox.innerHTML = '';
    var items = visibleFeed();

    if (!items.length) {
      var empty = el('div', 'feed-empty');
      empty.appendChild(el('div', null, '아직 대화가 없어요.'));
      empty.appendChild(el('div', 'tiny', '아래에 적어 보내면 메타 뮤즈는 확인을 요청한 뒤에, 피클AI는 5분 안에 답해요.'));
      feedBox.appendChild(empty);
      updateStatus();
      return;
    }

    items.forEach(function (item) {
      var parsed = stripHeader(item.message);
      var isOpening = !item.meeting_id || item.turn_index <= 1;

      if (isOpening) {
        var badge = item.meeting_id
          ? '회의 1/' + item.max_turns
          : item.source === 'web' || item.source === 'pickle' || item.source === 'gemini' || item.source === 'gemini-agent'
            ? '비서실 지시'
            : '1회 질문';
        feedBox.appendChild(bubble('me', '나', parsed.text, badge, item.created_at));
      } else {
        feedBox.appendChild(relayBadge(item));
      }

      if (item.reply) {
        var side = sideOfSource(item.source);
        var badgeText = item.meeting_id ? '회의 ' + item.turn_index + '/' + item.max_turns : '답변';
        feedBox.appendChild(bubble(side, sideName(side), item.reply, badgeText, item.replied_at));
        if (item.reply_web && side === 'gemini') {
          feedBox.appendChild(el('div', 'bubble-note', '🌐 최근 웹 헤드라인을 참고한 답이에요'));
        }
      }
    });

    feedBox.scrollTop = feedBox.scrollHeight;
    updateStatus();
  }

  function bubble(side, name, text, badgeText, stamp) {
    var wrap = el('div', 'msg msg--' + side);
    var who = el('div', 'who');
    var marks = { me: '나', pickle: '🥒', gemini: '✨', agent: '🤖', muse: '🎼' };
    who.appendChild(el('span', 'avatar', marks[side] || '🎼'));
    if (side !== 'me') who.appendChild(el('span', 'name', name));
    if (badgeText) who.appendChild(el('span', 'chip', badgeText));
    wrap.appendChild(who);
    wrap.appendChild(el('div', 'bubble', text));
    var metaRow = el('div', 'meta meta--tools');
    var time = formatTime(stamp);
    if (time) metaRow.appendChild(el('span', null, time));
    metaRow.appendChild(
      copyButton(String(text || ''), {
        aria: (side === 'me' ? '보낸 말' : name + ' 답변') + ' 복사',
        okText: side === 'me' ? '보낸 말을 복사했어요 · 붙여넣기만 하면 돼요' : '답변을 복사했어요 · 붙여넣기만 하면 돼요',
      })
    );
    wrap.appendChild(metaRow);
    return wrap;
  }

  function relayBadge(item) {
    var side = sideOfSource(item.source);
    var to = sideName(side);
    var stateText = item.status === 'done' ? '전달 완료' : '전달 중';
    var gemini = item.source === 'gemini';
    var line = el(
      'div',
      'relay-badge' +
        (gemini ? ' relay-badge--gemini' : side === 'agent' ? ' relay-badge--agent' : ''),
      (gemini ? '✨' : side === 'agent' ? '🤖' : '🤝') +
        ' 회의 ' +
        item.turn_index +
        '/' +
        item.max_turns +
        ' · ' +
        to +
        '에게 ' +
        stateText
    );
    var row = el('div', 'relay-row');
    row.appendChild(line);
    row.appendChild(
      copyButton(
        function () {
          return stripHeader(item.message).text || item.message || '';
        },
        { label: '📋 본문', aria: '회의 본문 복사', okText: '회의 본문을 복사했어요 · 붙여넣기만 하면 돼요' }
      )
    );
    return row;
  }

  function updateStatus() {
    var status = $('room-status');
    if (!status) return;
    var stamp = formatTime(new Date().toISOString());
    var line;
    if (state.musePending > 0) {
      line = '🎵 뮤즈 차례 ' + state.musePending + '건 · 위 버튼으로 확인 요청을 복사해 주세요';
    } else if (state.agentPending > 0) {
      line = '🤖 에이전트 차례 ' + state.agentPending + '건 · 위 칸에서 질문을 복사해 전달해 주세요';
    } else if (state.geminiPending > 0) {
      line = '✨ 제미나이 차례 ' + state.geminiPending + '건 · 1~3초 안에 자동으로 답해요';
    } else if (state.picklePending > 0) {
      line = '🥒 피클 차례 ' + state.picklePending + '건 · 5분 안에 자동으로 답해요';
    } else if (
      visibleFeed().some(function (item) {
        return item.status === 'pending';
      })
    ) {
      line = '다음 답변을 기다려요';
    } else {
      line = '모두 답을 받았어요';
    }
    status.textContent = line + ' · 마지막 확인 ' + stamp;
  }

  // 제미나이가 답해야 할 턴이 대기 중이면(보통 1~3초) 짧게 다시 확인합니다.
  function roomWaitingGemini() {
    var now = Date.now();
    return state.feed.some(function (item) {
      if (item.source !== 'gemini' || item.status !== 'pending') return false;
      var at = new Date(item.created_at || 0).getTime();
      return !isNaN(at) && now - at < GEMINI_WAIT_LIMIT_MS;
    });
  }

  function scheduleRoomQuick(delay) {
    if (state.roomQuickTimer) window.clearTimeout(state.roomQuickTimer);
    state.roomQuickTimer = window.setTimeout(function () {
      state.roomQuickTimer = null;
      if (state.token && state.tab === 'room') pollRoom();
    }, delay);
  }

  function maybeQuickRoom() {
    if (state.tab !== 'room' || !state.token) return;
    if (roomWaitingGemini()) scheduleRoomQuick(QUICK_POLL_MS);
  }

  function pollRoom() {
    if (!state.token || state.tab !== 'room') return;
    return api('/api/agent-chat/feed?limit=80')
      .then(function (data) {
        state.feed = (data && data.items) || [];
        renderRoom();
        maybeQuickRoom();
      })
      .catch(function (error) {
        if (error.status === 401) return;
        $('room-status').textContent = '대화를 불러오지 못했어요: ' + describeError(error);
      });
  }

  function sendRoom(event) {
    event.preventDefault();
    var input = $('room-input');
    var text = (input.value || '').trim();
    if (!text || state.busy) return;
    state.busy = true;
    var meeting = state.mode === 'meeting';
    var partner = meeting ? state.partner : 'muse';
    api('/api/muse-chat/send', {
      method: 'POST',
      body: {
        message: text,
        target: meeting ? partner : 'muse',
        channel: 'room',
        meeting_turns: meeting ? state.turns : 1,
        topic: meeting ? text.split('\n')[0].slice(0, 120) : null,
        partner: meeting ? partner : null,
      },
    })
      .then(function () {
        input.value = '';
        pollSignal();
        setCopyFeedback(
          meeting
            ? partner === 'gemini'
              ? '회의를 시작했어요 · ✨ 제미나이가 1~3초 안에 먼저 답하고, 피클AI 차례는 5분 자동이에요.'
              : partner === 'gemini_agent'
                ? '회의를 시작했어요 · 🤖 제미나이 에이전트 차례가 오면 위 칸에서 질문을 복사해 전달하세요(피클 차례는 5분 자동).'
                : '회의를 시작했어요 · 뮤즈 차례가 오면 위 배너로 확인 요청을 복사해 주세요(피클 차례는 5분 자동).'
            : '보냈어요 · 메타 뮤즈는 수동이라 확인 요청을 보내야 답해요.'
        );
        return pollRoom();
      })
      .catch(function (error) {
        $('room-status').textContent = '보내지 못했어요: ' + describeError(error);
      })
      .then(function () {
        state.busy = false;
      });
  }

  /* --------------------------------------------------------- 모드 · 턴 선택 */
  function applyMode() {
    var modeButtons = document.querySelectorAll('#mode-picker .seg');
    for (var i = 0; i < modeButtons.length; i += 1) {
      modeButtons[i].classList.toggle('is-active', modeButtons[i].getAttribute('data-mode') === state.mode);
    }
    var pillButtons = document.querySelectorAll('#turn-picker .pill');
    for (var j = 0; j < pillButtons.length; j += 1) {
      pillButtons[j].classList.toggle(
        'is-active',
        Number(pillButtons[j].getAttribute('data-turns')) === state.turns
      );
    }
    $('turn-picker').hidden = state.mode !== 'meeting';

    var partnerButtons = document.querySelectorAll('#partner-picker .seg');
    for (var k = 0; k < partnerButtons.length; k += 1) {
      partnerButtons[k].classList.toggle(
        'is-active',
        partnerButtons[k].getAttribute('data-partner') === state.partner
      );
    }
    var partnerPicker = $('partner-picker');
    if (partnerPicker) partnerPicker.hidden = state.mode !== 'meeting';

    var meeting = state.mode === 'meeting';
    var partnerGemini = state.partner === 'gemini';
    var partnerAgent = state.partner === 'gemini_agent';
    $('room-input').placeholder = meeting
      ? '회의 주제를 적어 주세요 (' + state.turns + '턴)'
      : '메타 뮤즈에게 한 번 물어볼 내용을 적어 주세요';
    $('room-hint').textContent = meeting
      ? partnerGemini
        ? '✨ 제미나이가 1~3초 안에 먼저 답하고, 피클AI가 5분 안에 이어 답해요. 4·6·8턴 중에 고를 수 있어요.'
        : partnerAgent
          ? '🤖 에이전트 차례가 오면 위 칸에서 질문을 복사해 제미나이 앱에 전달하고, 받은 답을 올려 주세요. 피클AI는 5분 자동이에요.'
          : '🎼 뮤즈 수동 확인 → 🥒 피클AI 5분 자동 교대 · 4·6·8턴 중에 고를 수 있어요.'
      : '💬 1회 질문 · 뮤즈는 수동이라 확인 요청 뒤에 답하고, 피클AI는 5분 안에 자동으로 답해요.';
    var flow = $('meeting-flow');
    if (flow) {
      flow.hidden = !meeting;
      flow.classList.toggle('flow--gemini', partnerGemini);
      flow.classList.toggle('flow--agent', partnerAgent);
      flow.textContent = partnerGemini
        ? '🤝 자동 회의 · ' + state.turns + '턴 · ✨ 제미나이 1~3초 자동 → 🥒 피클AI 5분 자동 교대'
        : partnerAgent
          ? '🤝 자동 회의 · ' + state.turns + '턴 · 🤖 에이전트 수동 전달 → 🥒 피클AI 5분 자동 교대'
          : '🤝 자동 회의 · ' + state.turns + '턴 · 🎼 뮤즈 수동 확인 → 🥒 피클AI 5분 자동 교대';
    }
    try {
      sessionStorage.setItem(KEY_MODE, state.mode);
      sessionStorage.setItem(KEY_TURNS, String(state.turns));
      sessionStorage.setItem(KEY_PARTNER, state.partner);
    } catch (error) {
      /* 무시 */
    }
  }

  /* ------------------------------------------------------- 대상별 운영 안내 */
  function applyTargetNote() {
    var text = $('office-mode-text');
    var copy = $('office-copy');
    if (!text) return;
    if (state.target === 'pickle') {
      text.textContent =
        '🥒 피클AI는 5분마다 자동으로 확인해 답해요. 따로 부르지 않아도 되고, 평소 사용량은 0이에요.';
      if (copy) copy.hidden = true;
    } else if (state.target === 'gemini') {
      text.textContent =
        '✨ 제미나이는 즉시(1~4초) 무료 API로 자동 답변해요 · 실시간 웹검색 ON(최근 7일 헤드라인). 무료 한도가 막히면 검색 없이 자동으로 답해요.';
      if (copy) copy.hidden = true;
    } else if (state.target === 'gemini_agent') {
      text.textContent =
        '🤖 제미나이 앱의 에이전트는 수동이에요. 보낸 뒤 위 칸에서 질문을 복사해 에이전트 탭에 붙여넣고, 받은 답을 다시 올리면 돼요.';
      if (copy) copy.hidden = true;
    } else {
      text.textContent =
        '🎼 메타 뮤즈는 기본 수동이에요. 보낸 뒤 확인 요청을 복사해 뮤즈에게 붙여넣어야 답장 초안을 만들어요(전송은 승인 후).';
      if (copy) copy.hidden = false;
    }
  }

  /* ---------------------------------------------------------------- 시작 */
  function wire() {
    $('logout').addEventListener('click', function () {
      signOut('로그아웃했어요.');
    });

    $('muse-banner').addEventListener('click', function () {
      copyMuseRequest($('muse-banner-action'));
    });

    $('office-copy').addEventListener('click', function () {
      copyMuseRequest($('office-copy'));
    });

    $('agent-copy').addEventListener('click', function () {
      var turn = $('agent-turn');
      if (!turn || !turn.value) return;
      copyText(turn.value)
        .then(function () {
          flashCopied($('agent-copy'));
          setCopyFeedback('질문을 복사했어요 · 제미나이 앱의 에이전트 탭에 붙여넣고, 받은 답을 아래 칸에 붙여넣어 주세요.');
        })
        .catch(function () {
          turn.focus();
          turn.select();
          setCopyFeedback('복사하지 못했어요 · 질문 칸을 눌러 전체 선택한 뒤 복사해 주세요.');
        });
    });

    $('agent-send').addEventListener('click', sendAgentAnswer);

    $('agent-hide').addEventListener('click', function () {
      state.agentHidden = true;
      renderAgentPanel();
    });

    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i += 1) {
      tabs[i].addEventListener('click', function (event) {
        switchTab(event.currentTarget.getAttribute('data-tab'));
      });
    }

    var targets = document.querySelectorAll('#target-picker .seg');
    for (var j = 0; j < targets.length; j += 1) {
      targets[j].addEventListener('click', function (event) {
        state.target = event.currentTarget.getAttribute('data-target');
        for (var k = 0; k < targets.length; k += 1) {
          targets[k].classList.toggle('is-active', targets[k] === event.currentTarget);
        }
        $('office-input').placeholder = officePlaceholder(state.target);
        applyTargetNote();
        pollOffice();
        pollSignal();
      });
    }

    var partners = document.querySelectorAll('#partner-picker .seg');
    for (var q = 0; q < partners.length; q += 1) {
      partners[q].addEventListener('click', function (event) {
        state.partner = event.currentTarget.getAttribute('data-partner');
        applyMode();
      });
    }

    $('office-form').addEventListener('submit', sendOffice);
    $('room-form').addEventListener('submit', sendRoom);

    var modeButtons = document.querySelectorAll('#mode-picker .seg');
    for (var m = 0; m < modeButtons.length; m += 1) {
      modeButtons[m].addEventListener('click', function (event) {
        state.mode = event.currentTarget.getAttribute('data-mode');
        applyMode();
      });
    }

    var pills = document.querySelectorAll('#turn-picker .pill');
    for (var p = 0; p < pills.length; p += 1) {
      pills[p].addEventListener('click', function (event) {
        state.turns = Number(event.currentTarget.getAttribute('data-turns'));
        applyMode();
      });
    }

    $('room-clear').addEventListener('click', function () {
      state.hidden = {};
      state.feed.forEach(function (item) {
        state.hidden[item.id] = true;
      });
      renderRoom();
      $('room-undo').hidden = !state.feed.length;
    });

    $('room-undo').addEventListener('click', function () {
      state.hidden = {};
      renderRoom();
      $('room-undo').hidden = true;
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      pollSignal();
      if (state.tab === 'office') pollOffice();
      else pollRoom();
    });
  }

  function restorePrefs() {
    try {
      var mode = sessionStorage.getItem(KEY_MODE);
      if (mode === 'meeting' || mode === 'single') state.mode = mode;
      var turns = Number(sessionStorage.getItem(KEY_TURNS));
      if (turns === 4 || turns === 6 || turns === 8) state.turns = turns;
      var partner = sessionStorage.getItem(KEY_PARTNER);
      if (partner === 'gemini' || partner === 'muse' || partner === 'gemini_agent') state.partner = partner;
    } catch (error) {
      /* 무시 */
    }
  }

  function officePlaceholder(target) {
    if (target === 'pickle') return '피클AI에게 지시할 내용을 적어 주세요';
    if (target === 'gemini') return '제미나이에게 질문할 내용을 적어 주세요';
    if (target === 'gemini_agent') return '제미나이 에이전트에게 물어볼 내용을 적어 주세요';
    return '메타 뮤즈에게 지시할 내용을 적어 주세요';
  }

  function enterApp() {
    showScreen('app');
    $('whoami').textContent = state.email || '';
    loadOffice();
    restorePrefs();
    applyMode();
    applyTargetNote();
    $('office-input').placeholder = officePlaceholder(state.target);
    renderOffice();
    switchTab('office');
    if (state.signalTimer) window.clearInterval(state.signalTimer);
    pollSignal();
    state.signalTimer = window.setInterval(pollSignal, SIGNAL_POLL_MS);
  }

  function boot() {
    if (!RELAY || !CLIENT_ID) {
      showScreen('setup');
      return;
    }
    wire();
    var saved = readSession();
    if (saved) {
      state.token = saved.token;
      state.email = saved.email || '';
      enterApp();
      return;
    }
    showScreen('login');
    initGoogleButton(0);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
