const STATE_KEY = "honor_picker_state_v2";
const USER_KEY = "honor_picker_user_v2";
const HOST_NAME = "彤彤";
const DEBUG = true;
const PICK_PATTERN = [1, 2, 2, 1, 1, 1];
const TOTAL_PICKS = PICK_PATTERN.reduce((sum, count) => sum + count, 0);

const elements = {
  welcome: document.getElementById("welcome"),
  main: document.getElementById("main"),
  nameInput: document.getElementById("nameInput"),
  enterBtn: document.getElementById("enterBtn"),
  welcomeError: document.getElementById("welcomeError"),
  userRole: document.getElementById("userRole"),
  roundInfo: document.getElementById("roundInfo"),
  roundText: document.getElementById("roundText"),
  roundCountdown: document.getElementById("roundCountdown"),
  resetCountdownBtn: document.getElementById("resetCountdownBtn"),
  logoutBtn: document.getElementById("logoutBtn"),
  firstPick: document.getElementById("firstPick"),
  redTeam: document.getElementById("redTeam"),
  blueTeam: document.getElementById("blueTeam"),
  redStatus: document.getElementById("redStatus"),
  blueStatus: document.getElementById("blueStatus"),
  redList: document.getElementById("redList"),
  blueList: document.getElementById("blueList"),
  available: document.getElementById("available"),
  pickHint: document.getElementById("pickHint"),
  resetBtn: document.getElementById("resetBtn"),
};

let currentState = loadState();
let currentUser = loadUser();
let lastSeenUpdate = currentState.lastUpdated;

function defaultState() {
  return {
    players: [],
    firstPickTeam: null,
    pickIndex: 0,
    countdownStart: null,
    countdownDuration: 120,
    lastUpdated: 0,
  };
}

function normalizeState(parsed) {
  if (!parsed || !Array.isArray(parsed.players)) return null;
  return {
    ...defaultState(),
    ...parsed,
    players: parsed.players,
  };
}

function logDebug(label, payload) {
  if (!DEBUG) return;
  if (payload === undefined) {
    console.log(`[honor-picker] ${label}`);
  } else {
    console.log(`[honor-picker] ${label}`, payload);
  }
}

function getRoundData(pickIndex) {
  let remaining = Math.max(0, pickIndex);
  for (let i = 0; i < PICK_PATTERN.length; i += 1) {
    const picksInRound = PICK_PATTERN[i];
    if (remaining < picksInRound) {
      return {
        roundIndex: i,
        picksInRound,
        pickedInRound: remaining,
      };
    }
    remaining -= picksInRound;
  }
  const lastIndex = PICK_PATTERN.length - 1;
  return {
    roundIndex: lastIndex,
    picksInRound: PICK_PATTERN[lastIndex],
    pickedInRound: PICK_PATTERN[lastIndex],
  };
}

function hasPickQuota(state) {
  return state.pickIndex < TOTAL_PICKS;
}

function loadState() {
  const raw = localStorage.getItem(STATE_KEY);
  if (!raw) {
    logDebug("loadState: empty storage");
    return defaultState();
  }

  try {
    const parsed = JSON.parse(raw);
    const normalized = normalizeState(parsed);
    if (normalized) {
      logDebug("loadState: parsed", normalized);
      return normalized;
    }
  } catch (err) {
    // Fall through to return a safe empty state without overwriting storage.
    logDebug("loadState: parse error", err);
  }

  logDebug("loadState: invalid payload", raw);
  return defaultState();
}

function applyState(nextState) {
  currentState = nextState;
  lastSeenUpdate = nextState.lastUpdated || 0;
}

function saveState(nextState) {
  const withMeta = {
    ...nextState,
    lastUpdated: Date.now(),
  };
  logDebug("saveState", withMeta);
  localStorage.setItem(STATE_KEY, JSON.stringify(withMeta));
  applyState(withMeta);
  render();
}

function updateState(mutator) {
  const base = loadState();
  const next = mutator(base);
  logDebug("updateState: base", base);
  logDebug("updateState: next", next);
  if (!next) return;

  const latest = loadState();
  const baseStamp = base.lastUpdated || 0;
  const latestStamp = latest.lastUpdated || 0;
  if (latestStamp > baseStamp) {
    logDebug("updateState: stale base detected, retrying", {
      baseStamp,
      latestStamp,
    });
    const retry = mutator(latest);
    logDebug("updateState: retry", retry);
    if (!retry) return;
    saveState(retry);
    return;
  }

  if (next === base) {
    // Allow saving if mutator changed the object in-place.
    const unchanged = JSON.stringify(next) === JSON.stringify(base);
    if (unchanged) return;
  }
  saveState(next);
}

function loadUser() {
  try {
    const raw = sessionStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function saveUser(user) {
  currentUser = user;
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearUser() {
  currentUser = null;
  sessionStorage.removeItem(USER_KEY);
  elements.nameInput.value = "";
  const captainRadio = document.querySelector("input[name=\"role\"][value=\"captain\"]");
  if (captainRadio) captainRadio.checked = true;
  document.querySelectorAll("input[name=\"positions\"]:checked").forEach((item) => {
    item.checked = false;
  });
  elements.welcomeError.textContent = "";
  render();
}

function getCurrentTeam(state) {
  if (!state.firstPickTeam) return null;
  if (!hasPickQuota(state)) return null;
  const data = getRoundData(state.pickIndex);
  const other = state.firstPickTeam === "red" ? "blue" : "red";
  const isFirstTeamTurn = data.roundIndex % 2 === 0;
  return isFirstTeamTurn ? state.firstPickTeam : other;
}

function getRoundInfo(state) {
  if (!state.firstPickTeam) return "等待主持人设置先手";
  const available = getAvailablePlayers(state);
  if (available.length === 0 || !hasPickQuota(state)) return "选人完成";
  const data = getRoundData(state.pickIndex);
  return `第 ${data.roundIndex + 1} 轮 / 本轮 ${data.picksInRound} 选（已选 ${data.pickedInRound}）`;
}

function isCountdownActive(state) {
  return !!state.firstPickTeam && getAvailablePlayers(state).length > 0 && hasPickQuota(state);
}

function ensureCountdownStart(state) {
  if (!isCountdownActive(state)) return;
  if (typeof state.countdownStart === "number") return;
  updateState((latest) => {
    if (!isCountdownActive(latest)) return latest;
    if (typeof latest.countdownStart === "number") return latest;
    return {
      ...latest,
      countdownStart: Date.now(),
      countdownDuration: latest.countdownDuration || 120,
    };
  });
}

function getCountdownData(state) {
  if (!isCountdownActive(state)) return null;
  if (typeof state.countdownStart !== "number") return null;
  const duration = state.countdownDuration || 120;
  const elapsed = Math.max(0, Math.floor((Date.now() - state.countdownStart) / 1000));
  const remaining = Math.max(0, duration - elapsed);
  return {
    duration,
    elapsed,
    remaining,
  };
}

function formatCountdown(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getCountdownTone(elapsed) {
  if (elapsed >= 110) return "danger";
  if (elapsed >= 90) return "urgent";
  if (elapsed >= 60) return "warn";
  return "normal";
}

function updateCountdownDisplay(state) {
  if (!elements.roundCountdown) return;

  const data = getCountdownData(state);
  if (!data) {
    elements.roundCountdown.textContent = "--:--";
    elements.roundCountdown.classList.remove(
      "countdown--normal",
      "countdown--warn",
      "countdown--urgent",
      "countdown--danger",
      "countdown--blink"
    );
    return;
  }

  const tone = getCountdownTone(data.elapsed);
  elements.roundCountdown.textContent = formatCountdown(data.remaining);
  elements.roundCountdown.classList.remove(
    "countdown--normal",
    "countdown--warn",
    "countdown--urgent",
    "countdown--danger",
    "countdown--blink"
  );
  elements.roundCountdown.classList.add(`countdown--${tone}`);
  if (tone === "danger") {
    elements.roundCountdown.classList.add("countdown--blink");
  }
}

function isHost(user) {
  return !!user && user.name === HOST_NAME;
}

function getUserRole(user, state) {
  if (!user) return "未验证";
  if (isHost(user)) {
    const player = state.players.find((item) => item.name === user.name);
    if (!player) return "主持人（未在系统）";
    if (player.team) return `主持人 · ${player.team === "red" ? "红队队员" : "蓝队队员"}`;
    return "主持人 · 队员（待选）";
  }
  const player = state.players.find((item) => item.name === user.name);
  if (!player) return "未在系统";
  if (player.captain) return `${player.team === "red" ? "红队" : "蓝队"}队长`;
  if (player.team) return `${player.team === "red" ? "红队" : "蓝队"}队员`;
  return "队员（待选）";
}

function canPick(user, state) {
  if (!isHost(user)) return false;
  if (!state.firstPickTeam) return false;
  if (getAvailablePlayers(state).length === 0) return false;
  if (!hasPickQuota(state)) return false;
  return true;
}

function renderTeams(state) {
  const redTeam = state.players.filter((p) => p.team === "red");
  const blueTeam = state.players.filter((p) => p.team === "blue");

  elements.redList.innerHTML = redTeam
    .map(
      (p) =>
        `<li class="team__item"><span>${p.name}${p.captain ? "（队长）" : ""}</span><span class="player__meta">${formatPositions(
          p.positions
        )}</span></li>`
    )
    .join("");
  elements.blueList.innerHTML = blueTeam
    .map(
      (p) =>
        `<li class="team__item"><span>${p.name}${p.captain ? "（队长）" : ""}</span><span class="player__meta">${formatPositions(
          p.positions
        )}</span></li>`
    )
    .join("");

  elements.redStatus.textContent = `${redTeam.length}人`;
  elements.blueStatus.textContent = `${blueTeam.length}人`;

  const currentTeam = getCurrentTeam(state);
  elements.redTeam.classList.toggle("active", currentTeam === "red");
  elements.blueTeam.classList.toggle("active", currentTeam === "blue");
}

function renderAvailable(state) {
  const available = getAvailablePlayers(state);
  if (available.length === 0) {
    elements.available.innerHTML = "<div class=\"panel__hint\">全部选完啦，准备开黑！</div>";
    return;
  }

  const hostView = isHost(currentUser);
  const canPickNow = canPick(currentUser, state);

  elements.available.innerHTML = available
    .map((player) => {
      const buttonLabel = canPickNow ? "选择" : "等待";
      const disabled = canPickNow ? "" : "disabled";
      const buttonClass = canPickNow ? "btn btn--primary player__btn" : "btn btn--ghost player__btn";
      return `
        <div class="player" data-name="${player.name}">
          <div>
            <div class="player__name">${player.name}<span class="player__tag">${formatPositions(
              player.positions
            )}</span></div>
            <div class="player__meta">${player.captain ? "队长" : "队员"}</div>
          </div>
          ${hostView ? `<button class="${buttonClass}" ${disabled}>${buttonLabel}</button>` : ""}
        </div>
      `;
    })
    .join("");
}

function render() {
  logDebug("render: currentState", currentState);
  if (!currentUser) {
    elements.welcome.classList.remove("hidden");
    elements.main.classList.add("hidden");
    return;
  }

  elements.welcome.classList.add("hidden");
  elements.main.classList.remove("hidden");

  elements.userRole.textContent = getUserRole(currentUser, currentState);
  if (elements.roundText) {
    elements.roundText.textContent = getRoundInfo(currentState);
  } else {
    elements.roundInfo.textContent = getRoundInfo(currentState);
  }

  ensureCountdownStart(currentState);

  const hostView = isHost(currentUser);

  elements.firstPick.classList.toggle(
    "hidden",
    !(hostView && !currentState.firstPickTeam && currentState.pickIndex === 0)
  );

  const pickTeam = getCurrentTeam(currentState);
  let pickStatus = "";
  if (!currentState.firstPickTeam) {
    pickStatus = "等待主持人设置先手";
  } else if (getAvailablePlayers(currentState).length === 0 || !hasPickQuota(currentState)) {
    pickStatus = "选人完成！";
  } else {
    pickStatus = `当前由${pickTeam === "red" ? "红队" : "蓝队"}选人`;
  }
  elements.pickHint.textContent = hostView ? pickStatus : `选人由主持人操作 · ${pickStatus}`;

  elements.resetBtn.classList.toggle("hidden", !hostView);
  elements.resetBtn.disabled = !hostView;
  elements.resetBtn.textContent = "重置选人";

  const canResetCountdown = hostView && isCountdownActive(currentState);
  if (elements.resetCountdownBtn) {
    elements.resetCountdownBtn.classList.toggle("hidden", !canResetCountdown);
    elements.resetCountdownBtn.disabled = !canResetCountdown;
  }

  renderTeams(currentState);
  renderAvailable(currentState);
  updateCountdownDisplay(currentState);
}

function formatPositions(positions) {
  if (!positions || positions.length === 0) return "未选位置";
  return positions.join(" / ");
}

function getAvailablePlayers(state) {
  const available = state.players.filter((p) => !p.captain && p.team !== "red" && p.team !== "blue");
  logDebug("getAvailablePlayers", available);
  return available;
}

function getCaptainTeams(state) {
  return state.players.filter((p) => p.captain).map((p) => p.team);
}

function assignCaptainTeam(state) {
  const teams = getCaptainTeams(state);
  if (!teams.includes("red")) return "red";
  if (!teams.includes("blue")) return "blue";
  return null;
}

function handleEnter() {
  const name = elements.nameInput.value.trim();
  if (!name) {
    elements.welcomeError.textContent = "请填写姓名";
    return;
  }

  const roleValue = document.querySelector("input[name=\"role\"]:checked")?.value || "member";
  const positions = Array.from(document.querySelectorAll("input[name=\"positions\"]:checked")).map(
    (item) => item.value
  );

  let notice = "";

  updateState((state) => {
    const existing = state.players.find((player) => player.name === name);
    if (existing) return state;

    let isCaptain = roleValue === "captain";
    let team = null;

    if (name === HOST_NAME && isCaptain) {
      isCaptain = false;
      notice = "主持人为固定队员，可在选人时被选中";
    }

    if (isCaptain) {
      const assignedTeam = assignCaptainTeam(state);
      if (!assignedTeam) {
        isCaptain = false;
        notice = "队长已满，已自动转为队员";
      } else {
        team = assignedTeam;
      }
    }

    const nextPlayers = [
      ...state.players,
      {
        name,
        captain: isCaptain,
        team,
        positions,
        joinedAt: Date.now(),
      },
    ];

    return {
      ...state,
      players: nextPlayers,
    };
  });

  elements.welcomeError.textContent = notice;
  saveUser({ name });
  render();
}

function handlePick(targetName) {
  updateState((state) => {
    const playerIndex = state.players.findIndex((p) => p.name === targetName);
    if (playerIndex === -1) return state;

    const player = state.players[playerIndex];
    if (player.captain || player.team) return state;
    if (!canPick(currentUser, state)) return state;

    const currentTeam = getCurrentTeam(state);
    const nextPlayers = state.players.map((p) => ({ ...p }));
    nextPlayers[playerIndex].team = currentTeam;

    const nextPickIndex = state.pickIndex + 1;
    logDebug("handlePick: pick", {
      targetName,
      currentTeam,
      pickIndex: state.pickIndex,
      nextPickIndex,
    });

    return {
      ...state,
      players: nextPlayers,
      pickIndex: nextPickIndex,
      countdownStart: Date.now(),
    };
  });
}

function handleFirstPick(team) {
  if (!isHost(currentUser)) return;
  updateState((state) => {
    if (state.firstPickTeam) return state;
    return {
      ...state,
      firstPickTeam: team,
      countdownStart: Date.now(),
    };
  });
}

function handleResetCountdown() {
  if (!isHost(currentUser)) return;
  updateState((state) => {
    if (!isCountdownActive(state)) return state;
    return {
      ...state,
      countdownStart: Date.now(),
    };
  });
}

function handleSkipRound() {
  if (!isHost(currentUser)) return;
  updateState((state) => {
    if (!isCountdownActive(state)) return state;
    const data = getRoundData(state.pickIndex);
    const roundStart = state.pickIndex - data.pickedInRound;
    const nextPickIndex = roundStart + data.picksInRound;
    logDebug("handleSkipRound: skip", {
      pickIndex: state.pickIndex,
      nextPickIndex,
    });
    return {
      ...state,
      pickIndex: nextPickIndex,
      countdownStart: Date.now(),
    };
  });
}

function handleReset() {
  if (!isHost(currentUser)) return;
  const confirmed = window.confirm("确认要重置选人吗？");
  if (!confirmed) return;
  updateState((state) => {
    const nextPlayers = state.players.map((p) => ({
      ...p,
      team: p.captain ? p.team : null,
    }));
    return {
      ...state,
      players: nextPlayers,
      firstPickTeam: null,
      pickIndex: 0,
      countdownStart: null,
    };
  });
}

function bindEvents() {
  elements.enterBtn.addEventListener("click", handleEnter);
  elements.nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") handleEnter();
  });

  elements.available.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const container = event.target.closest(".player");
    if (!container) return;
    if (button.disabled) return;
    handlePick(container.dataset.name);
  });

  elements.firstPick.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const team = button.dataset.first;
    handleFirstPick(team);
  });

  elements.resetBtn.addEventListener("click", handleReset);
  elements.logoutBtn.addEventListener("click", clearUser);
  if (elements.resetCountdownBtn) {
    elements.resetCountdownBtn.addEventListener("click", handleResetCountdown);
  }

  window.addEventListener("storage", (event) => {
    if (event.key !== STATE_KEY) return;
    const latest = loadState();
    applyState(latest);
    render();
  });

  setInterval(() => {
    const latest = loadState();
    if (latest.lastUpdated !== lastSeenUpdate) {
      applyState(latest);
      render();
    }
  }, 2000);

  setInterval(() => {
    if (!currentUser) return;
    ensureCountdownStart(currentState);
    updateCountdownDisplay(currentState);
    const data = getCountdownData(currentState);
    if (data && data.remaining <= 0) {
      handleSkipRound();
    }
  }, 1000);
}

bindEvents();
render();
