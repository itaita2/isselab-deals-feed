/* AI 비서실 대시보드
 * - 로그인: Google ID 토큰 → 서버가 24시간 세션 발급. 세션은 sessionStorage에만 둡니다.
 * - 탭 1 비서실 지시: 대상(뮤즈/피클) 선택 → 1회 질문, 25초 폴링, 화면에 띄우면 즉시 ack.
 * - 탭 2 에이전트 채팅방: 28초마다 피드 동기화, 말풍선 대화, '정리·되돌리기'는 화면에서만.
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
  var OFFICE_POLL_MS = 25000;
  var ROOM_POLL_MS = 28000;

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
    officeTimer: null,
    roomTimer: null,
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
    clearSession();
    stopTimers();
    $('whoami').textContent = '';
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
    if (tab === 'office') {
      pollOffice();
      state.officeTimer = window.setInterval(pollOffice, OFFICE_POLL_MS);
    } else {
      pollRoom();
      state.roomTimer = window.setInterval(pollRoom, ROOM_POLL_MS);
    }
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
    return target === 'pickle' ? '피클AI' : '메타 뮤즈';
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
      if (card.reply) {
        box.appendChild(el('p', 'answer', card.reply));
      } else {
        box.appendChild(el('p', 'empty', '아직 답이 없어요 · 25초마다 확인해요'));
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
          target: item.source === 'pickle' ? 'pickle' : 'muse',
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
      });
  }

  function sendOffice(event) {
    event.preventDefault();
    var input = $('office-input');
    var text = (input.value || '').trim();
    if (!text || state.busy) return;
    state.busy = true;
    setOfficeNote('');
    api('/api/muse-chat/send', {
      method: 'POST',
      body: {
        message: text,
        target: state.target,
        channel: 'office',
        meeting_turns: 1,
      },
    })
      .then(function (data) {
        input.value = '';
        state.office.unshift({
          id: data.item.id,
          target: state.target,
          message: text,
          createdAt: data.item.created_at,
          status: 'pending',
        });
        saveOffice();
        renderOffice();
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
    return source === 'pickle' ? 'pickle' : 'muse';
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
      empty.appendChild(el('div', 'tiny', '아래에 적어 보내면 메타 뮤즈가 60초 안에 답해요.'));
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
          : item.source === 'web'
            ? '비서실 지시'
            : '1회 질문';
        feedBox.appendChild(bubble('me', '나', parsed.text, badge, item.created_at));
      } else {
        feedBox.appendChild(relayBadge(item));
      }

      if (item.reply) {
        var side = sideOfSource(item.source);
        feedBox.appendChild(
          bubble(
            side,
            side === 'pickle' ? '피클AI' : '메타 뮤즈',
            item.reply,
            item.meeting_id ? '회의 ' + item.turn_index + '/' + item.max_turns : '답변',
            item.replied_at
          )
        );
      }
    });

    feedBox.scrollTop = feedBox.scrollHeight;
    updateStatus();
  }

  function bubble(side, name, text, badgeText, stamp) {
    var wrap = el('div', 'msg msg--' + side);
    var who = el('div', 'who');
    who.appendChild(el('span', 'avatar', side === 'me' ? '나' : side === 'pickle' ? '🥒' : '🎼'));
    if (side !== 'me') who.appendChild(el('span', 'name', name));
    if (badgeText) who.appendChild(el('span', 'chip', badgeText));
    wrap.appendChild(who);
    wrap.appendChild(el('div', 'bubble', text));
    var time = formatTime(stamp);
    if (time) wrap.appendChild(el('div', 'meta', time));
    return wrap;
  }

  function relayBadge(item) {
    var to = item.source === 'pickle' ? '피클AI' : '메타 뮤즈';
    var stateText = item.status === 'done' ? '전달 완료' : '전달 중';
    var line = el(
      'div',
      'relay-badge',
      '🤝 회의 ' + item.turn_index + '/' + item.max_turns + ' · ' + to + '에게 ' + stateText
    );
    return line;
  }

  function updateStatus() {
    var status = $('room-status');
    var items = visibleFeed();
    var waiting = items.some(function (item) {
      return item.status === 'pending';
    });
    var stamp = formatTime(new Date().toISOString());
    status.textContent = waiting
      ? '다음 답변을 기다려요 · 마지막 확인 ' + stamp
      : '모두 답을 받았어요 · 마지막 확인 ' + stamp;
  }

  function pollRoom() {
    if (!state.token || state.tab !== 'room') return;
    return api('/api/agent-chat/feed?limit=80')
      .then(function (data) {
        state.feed = (data && data.items) || [];
        renderRoom();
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
    api('/api/muse-chat/send', {
      method: 'POST',
      body: {
        message: text,
        target: 'muse',
        channel: 'room',
        meeting_turns: meeting ? state.turns : 1,
        topic: meeting ? text.split('\n')[0].slice(0, 120) : null,
      },
    })
      .then(function () {
        input.value = '';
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

    var meeting = state.mode === 'meeting';
    $('room-input').placeholder = meeting
      ? '회의 주제를 적어 주세요 (' + state.turns + '턴)'
      : '메타 뮤즈에게 한 번 물어볼 내용을 적어 주세요';
    $('room-hint').textContent = meeting
      ? '🤝 자동 회의 ' + state.turns + '턴 · 뮤즈 → 피클 → 뮤즈 → 피클 순서로 이어서 답해요. 4·6·8턴 중에 고를 수 있어요.'
      : '💬 1회 질문 · 뮤즈가 60초 안에 한 번 답합니다. 회의로 돌리면 두 AI가 번갈아 답해요.';
    try {
      sessionStorage.setItem(KEY_MODE, state.mode);
      sessionStorage.setItem(KEY_TURNS, String(state.turns));
    } catch (error) {
      /* 무시 */
    }
  }

  /* ---------------------------------------------------------------- 시작 */
  function wire() {
    $('logout').addEventListener('click', function () {
      signOut('로그아웃했어요.');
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
        $('office-input').placeholder =
          state.target === 'pickle'
            ? '피클AI에게 지시할 내용을 적어 주세요'
            : '메타 뮤즈에게 지시할 내용을 적어 주세요';
        pollOffice();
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
    } catch (error) {
      /* 무시 */
    }
  }

  function enterApp() {
    showScreen('app');
    $('whoami').textContent = state.email || '';
    loadOffice();
    restorePrefs();
    applyMode();
    renderOffice();
    switchTab('office');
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
