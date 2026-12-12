(() => {
  "use strict";

  const modes = {
    players: {
      subject: "người chơi",
      instruction: "Chạm lá bài để xem ai được gọi tên.",
      edit: "Sửa danh sách",
      empty: "Thêm người chơi để bắt đầu rút bài.",
    },
    penalties: {
      subject: "hình phạt",
      instruction: "Chạm lá bài để lật mở thử thách của bạn.",
      edit: "Sửa hình phạt",
      empty: "Thêm hình phạt để bắt đầu rút bài.",
    },
    rules: {
      subject: "cách phạt",
      instruction: "Chạm lá bài để xem ai cùng nhận thử thách.",
      edit: "Sửa quy tắc",
      empty: "Thêm quy tắc và dữ liệu người chơi để bắt đầu rút bài.",
    },
  };
  const groupRuleTypes = new Set(["group", "eachGroup", "teamMvp"]);
  const countRuleTypes = new Set(["group", "eachGroup", "mvp", "random"]);
  const rankedRuleTypes = new Set(["mvp", "teamMvp"]);
  const legacyKey = "vong-quay-settings-v1";
  const revisionHeader = "X-Wheel-Revision";

  const cardGrid = document.querySelector("#card-grid");
  const cardTemplate = document.querySelector("#deck-card");
  const shuffleButton = document.querySelector("#shuffle-deck");
  const randomDrawButton = document.querySelector("#random-draw");
  const deckProgress = document.querySelector("#deck-progress");
  const revealDialog = document.querySelector("#card-reveal");
  const revealLabel = document.querySelector("#reveal-label");
  const revealDetail = document.querySelector("#reveal-detail");
  const revealCategory = document.querySelector("#reveal-category");
  const result = document.querySelector("#result");
  const resultDetail = document.querySelector("#result-detail");
  const resultCard = result.closest(".result");
  const modeButtons = [...document.querySelectorAll("[data-mode]")];
  const optionCount = document.querySelector("#option-count");
  const headingSubject = document.querySelector("#title-subject");
  const instruction = document.querySelector("#mode-instruction");
  const modeNote = document.querySelector("#mode-note");
  const skipNote = document.querySelector("#skip-note");
  const cardLegend = document.querySelector("#card-legend");
  const legendItems = document.querySelector("#legend-items");
  const editButton = document.querySelector("#edit-settings");
  const signInLinks = [...document.querySelectorAll("[data-sign-in]")];
  const dialog = document.querySelector("#settings");
  const form = document.querySelector("#settings-form");
  const saveButton = form.querySelector('button[type="submit"]');
  const settingsTitle = document.querySelector("#settings-title");
  const settingsError = document.querySelector("#settings-error");
  const listEditor = document.querySelector("#list-editor");
  const items = document.querySelector("#items");
  const itemsLabel = document.querySelector("#items-label");
  const itemsHelp = document.querySelector("#items-help");
  const rulesEditor = document.querySelector("#rules-editor");
  const ruleList = document.querySelector("#rule-list");
  const ruleRow = document.querySelector("#rule-row");
  const ruleType = document.querySelector("#rule-type");
  const orderField = document.querySelector("#order-field");
  const ruleOrder = document.querySelector("#rule-order");
  const rankField = document.querySelector("#rank-field");
  const countField = document.querySelector("#count-field");
  const countLabel = document.querySelector("#count-label");
  const ruleRank = document.querySelector("#rule-rank");
  const ruleCount = document.querySelector("#rule-count");
  const addRuleButton = document.querySelector("#add-rule");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const outcomes = new Map();
  const decks = new Map();
  let settings;
  let revision;
  let mode = "players";
  let choices = [];
  let draftRules = [];
  let drawing = false;
  let saving = false;

  function readLegacySettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(legacyKey));
      if (["players", "penalties", "rules"].every(list => Array.isArray(saved?.[list]))) return saved;
    } catch {
      // An unavailable browser store leaves the default file in use.
    }
    return null;
  }

  async function requestSettings(data, expectedRevision) {
    const options = data === undefined ? { cache: "no-store" } : {
      method: "PUT",
      headers: { "Content-Type": "application/json", [revisionHeader]: expectedRevision },
      body: JSON.stringify(data),
    };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch("./api/settings", { ...options, signal: controller.signal });
      const contentType = response.headers.get("content-type") || "";
      const needsSignIn = response.status === 401 || response.status === 403
        || response.redirected || contentType.includes("text/html");
      if (needsSignIn) {
        signInLinks.forEach(link => { link.hidden = false; });
        throw new Error("Phiên đăng nhập đã hết hoặc chưa có quyền truy cập dữ liệu. Bấm Đăng nhập lại để tiếp tục.");
      }
      if (!contentType.includes("application/json")) {
        throw new Error("Máy chủ chưa trả về dữ liệu. Bấm Tải lại dữ liệu để thử lại.");
      }
      const payload = await response.json();
      if (!response.ok) {
        const error = new Error(payload.error || "Chưa thể cập nhật tệp dữ liệu.");
        error.status = response.status;
        throw error;
      }
      const version = response.headers.get(revisionHeader);
      if (!version || !["players", "penalties", "rules"].every(list => Array.isArray(payload?.[list]))) {
        throw new Error("Trang chưa đọc được tệp dữ liệu hợp lệ.");
      }
      signInLinks.forEach(link => { link.hidden = true; });
      return {
        data: payload,
        revision: version,
        allowLegacyImport: response.headers.get("X-Wheel-Storage") !== "netlify-blobs",
      };
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error("Kết nối đang chậm. Bấm Tải lại dữ liệu hoặc thử lưu lại.");
      }
      if (error instanceof Error && error.name !== "TypeError" && error.name !== "SyntaxError") throw error;
      throw new Error("Chưa kết nối được với tệp dữ liệu. Vui lòng thử lại.");
    } finally {
      clearTimeout(timeout);
    }
  }

  async function initialize() {
    showResult("Đang đọc tệp dữ liệu…");
    modeButtons.forEach(control => { control.disabled = true; });
    editButton.disabled = true;
    modeNote.hidden = true;
    try {
      if (location.protocol === "file:") {
        throw new Error("Chạy node server.mjs rồi mở địa chỉ máy chủ để dùng tệp JSON.");
      }
      let current = await requestSettings();
      const legacy = current.revision === "missing" && current.allowLegacyImport ? readLegacySettings() : null;
      if (legacy) {
        try {
          current = await requestSettings(legacy, current.revision);
        } catch (error) {
          if (error.status !== 412) throw error;
          current = await requestSettings();
        }
      }
      settings = current.data;
      revision = current.revision;
      modeButtons.forEach(control => { control.disabled = false; });
      renderMode();
    } catch (error) {
      showResult("Chưa tải được dữ liệu");
      modeNote.textContent = error.message;
      modeNote.hidden = false;
      editButton.textContent = "Tải lại dữ liệu";
    } finally {
      editButton.disabled = false;
    }
  }

  function scoreLabel(score) {
    return `${String(score).replace(".", ",")} điểm MVP`;
  }

  function sample(items, count) {
    const pool = [...items];
    const picked = [];
    for (let index = 0; index < count; index += 1) {
      const selected = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(selected, 1)[0]);
    }
    return picked;
  }

  function playerNames(people) {
    return people.map(player => player.name).join(", ");
  }

  function collectGroups(players) {
    const groups = new Map();
    for (const player of players) {
      if (!player.group) continue;
      const key = player.group.toLocaleLowerCase("vi");
      if (!groups.has(key)) groups.set(key, { name: player.group, members: [] });
      groups.get(key).members.push(player);
    }
    return [...groups.values()];
  }

  function groupDetails(groups, memberCount) {
    return groups.map(group => {
      const members = memberCount === undefined ? group.members : sample(group.members, memberCount);
      return `${group.name} · ${playerNames(members)}`;
    }).join(" / ");
  }

  function describeGroupRule(type, count, ascending) {
    const groups = collectGroups(settings.players);
    if (type === "group") {
      return {
        label: `Phạt ${count} nhóm ngẫu nhiên`,
        wheelLabel: `${count} nhóm ngẫu nhiên`,
        unavailable: groups.length < count ? `Có ${groups.length}/${count} nhóm.` : "",
        getDetail: () => groupDetails(sample(groups, count)),
      };
    }
    if (type === "eachGroup") {
      const needMoreGroups = groups.length < 2;
      const needMoreMembers = groups.some(group => group.members.length < count);
      return {
        label: `Phạt ${count} người ngẫu nhiên từ mỗi nhóm`,
        wheelLabel: `${count} người mỗi nhóm`,
        unavailable: needMoreGroups ? "Cần ít nhất hai nhóm." : (needMoreMembers ? `Mỗi nhóm cần ${count} người trở lên.` : ""),
        getDetail: () => groupDetails(groups, count),
      };
    }

    const ranked = groups.filter(group => group.members.every(player => player.score !== null))
      .map(group => ({
        ...group,
        average: group.members.reduce((total, player) => total + player.score / group.members.length, 0),
      }));
    ranked.sort((first, second) => ascending ? first.average - second.average : second.average - first.average);
    const direction = ascending ? "thấp nhất" : "cao nhất";
    return {
      label: `Phạt nhóm có điểm MVP trung bình ${direction}`,
      wheelLabel: `Nhóm MVP ${direction}`,
      unavailable: ranked.length < 2 ? "Cần ít nhất hai nhóm có đủ điểm MVP cho mọi thành viên." : "",
      getDetail() {
        const [top] = ranked;
        const [group] = sample(ranked.filter(item => item.average === top.average), 1);
        const average = group.average.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
        return `${groupDetails([group])} · MVP trung bình ${average}`;
      },
    };
  }

  function describeRule({ type, count = 1, rank, order }) {
    const ascending = order === "asc";
    if (groupRuleTypes.has(type)) return describeGroupRule(type, count, ascending);

    if (type === "mvp") {
      const scores = [...new Set(settings.players.map(player => player.score).filter(score => score !== null))];
      scores.sort((first, second) => ascending ? first - second : second - first);
      const score = scores[rank - 1];
      const candidates = settings.players.filter(player => player.score === score);
      const position = ascending ? (rank === 1 ? "thấp nhất" : `thấp thứ ${rank}`) : `hạng ${rank}`;
      return {
        label: `Phạt ${count} người có điểm MVP ${position}`,
        wheelLabel: ascending ? `${count} người · MVP ${position}` : `${count} người · MVP #${rank}`,
        unavailable: candidates.length < count ? `Có ${candidates.length}/${count} người ở mức điểm này.` : "",
        getDetail: () => `${playerNames(sample(candidates, count))} · ${scoreLabel(score)}`,
      };
    }

    if (type === "selected" || type === "others") {
      const selected = outcomes.get("players")?.playerIndex;
      const people = type === "selected"
        ? settings.players.filter((player, index) => index === selected)
        : settings.players.filter((player, index) => index !== selected);
      return {
        label: type === "selected" ? "Phạt người vừa rút trúng ở chế độ Người chơi" : "Phạt những người còn lại sau lượt rút bài Người chơi",
        wheelLabel: type === "selected" ? "Người vừa trúng" : "Người còn lại",
        unavailable: selected === undefined ? "Rút ở chế độ Người chơi trước." : (people.length ? "" : "Cần có người chơi còn lại."),
        getDetail: () => playerNames(people),
      };
    }

    if (type === "all") {
      return {
        label: "Phạt tất cả người chơi",
        wheelLabel: "Tất cả người chơi",
        unavailable: settings.players.length ? "" : "Thêm ít nhất một người chơi.",
        getDetail: () => playerNames(settings.players),
      };
    }

    return {
      label: `Phạt ${count} người ngẫu nhiên`,
      wheelLabel: `${count} người ngẫu nhiên`,
      unavailable: settings.players.length < count ? `Có ${settings.players.length}/${count} người chơi.` : "",
      getDetail: () => playerNames(sample(settings.players, count)),
    };
  }

  function showResult(label, detail = "", hasWinner = false) {
    result.textContent = label;
    resultDetail.textContent = detail;
    resultDetail.hidden = !detail;
    resultCard.toggleAttribute("data-winner", hasWinner);
  }

  function renderMode() {
    const current = modes[mode];
    let note = "";
    if (mode === "players") {
      choices = settings.players.map(({ name, group, score }, playerIndex) => ({
        label: name,
        detail: [group, score === null ? "" : scoreLabel(score)].filter(Boolean).join(" · "),
        playerIndex,
      }));
    } else if (mode === "penalties") {
      choices = settings.penalties.map(label => ({ label }));
    } else {
      const rules = settings.rules.map(describeRule);
      choices = rules.filter(rule => !rule.unavailable);
      const excluded = rules.length - choices.length;
      if (excluded) note = `${excluded} quy tắc chưa đủ điều kiện. Xem trong Sửa quy tắc.`;
    }

    modeButtons.forEach(control => control.setAttribute("aria-pressed", String(control.dataset.mode === mode)));
    headingSubject.textContent = current.subject;
    instruction.textContent = current.instruction;
    skipNote.hidden = mode !== "penalties";
    editButton.textContent = current.edit;
    optionCount.textContent = `${choices.length} lá bài`;
    modeNote.textContent = note || (choices.length === 0 ? current.empty : "");
    modeNote.hidden = !modeNote.textContent;
    cardLegend.hidden = choices.length === 0;
    cardLegend.open = false;
    const rows = document.createDocumentFragment();
    if (!cardLegend.hidden) {
      for (const choice of choices) {
        const item = document.createElement("li");
        item.textContent = choice.label;
        rows.append(item);
      }
    }
    legendItems.replaceChildren(rows);
    shuffleButton.disabled = choices.length === 0;
    if (!decks.has(mode)) decks.set(mode, sample(choices, choices.length).map(choice => ({ choice })));
    renderDeck();
    const outcome = outcomes.get(mode);
    showResult(outcome?.label ?? (choices.length ? "Chưa rút bài" : "Bộ bài đang trống"), outcome?.detail, Boolean(outcome));
  }

  function updateDeckProgress() {
    const deck = decks.get(mode) ?? [];
    const opened = deck.filter(card => card.outcome).length;
    randomDrawButton.disabled = drawing || opened === deck.length;
    randomDrawButton.title = deck.length && opened === deck.length
      ? "Đã bốc hết bài. Bấm Xào lại bài để bắt đầu lượt mới."
      : "Bốc một lá chưa lật trong chế độ hiện tại";
    deckProgress.textContent = deck.length
      ? `Đã lật ${opened}/${deck.length} thẻ`
      : "Bộ bài đang trống";
  }

  function renderDeck() {
    const cards = decks.get(mode).map((card, index) => {
      const button = cardTemplate.content.firstElementChild.cloneNode(true);
      button.setAttribute("aria-label", card.outcome ? `Xem lại thẻ ${index + 1}` : `Lật thẻ ${index + 1}`);
      button.classList.toggle("is-revealed", Boolean(card.outcome));
      button.querySelector(".card-label").textContent = card.outcome?.label ?? "";
      button.addEventListener("click", () => drawCard(button, card, index));
      return button;
    });
    cardGrid.replaceChildren(...cards);
    updateDeckProgress();
  }

  function showRevealedCard(outcome) {
    revealCategory.textContent = modeButtons.find(control => control.dataset.mode === mode).textContent;
    revealLabel.textContent = outcome.label;
    revealDetail.textContent = outcome.detail ?? "";
    revealDetail.hidden = !outcome.detail;
    revealDialog.showModal();
  }

  async function drawCard(button, card, index) {
    if (drawing || button.disabled) return;
    if (card.outcome) {
      showRevealedCard(card.outcome);
      return;
    }
    drawing = true;
    randomDrawButton.disabled = true;
    button.setAttribute("aria-disabled", "true");
    modeButtons.forEach(control => { control.disabled = true; });
    editButton.disabled = true;
    shuffleButton.disabled = true;
    showResult("Đang rút bài…");

    try {
      const cardInner = button.querySelector(".card-inner");
      if (!reducedMotion.matches && typeof cardInner.animate === "function") {
        const animation = cardInner.animate(
          [{ opacity: 1 }, { opacity: .65, transform: "rotateY(90deg) translateY(-10px)" }],
          { duration: 300, easing: "ease-in" },
        );
        let timer;
        try {
          await Promise.race([
            animation.finished.catch(() => {}),
            new Promise(resolve => { timer = setTimeout(resolve, 500); }),
          ]);
        } finally {
          clearTimeout(timer);
          animation.cancel();
        }
      }
      const choice = card.choice;
      const detail = choice.getDetail ? choice.getDetail() : choice.detail;
      if (mode === "players") {
        outcomes.delete("rules");
        decks.delete("rules");
      }
      card.outcome = { label: choice.label, detail, playerIndex: choice.playerIndex };
      outcomes.set(mode, card.outcome);
      button.querySelector(".card-label").textContent = choice.label;
      button.classList.add("is-revealed");
      button.setAttribute("aria-label", `Xem lại thẻ ${index + 1}`);
      showResult(choice.label, detail, true);
      updateDeckProgress();
      showRevealedCard(card.outcome);
    } catch {
      button.classList.remove("is-revealed");
      button.setAttribute("aria-label", `Lật thẻ ${index + 1}`);
      showResult("Chưa rút được bài", "Chạm lá bài để thử lại.");
    } finally {
      button.removeAttribute("aria-disabled");
      modeButtons.forEach(control => { control.disabled = false; });
      editButton.disabled = false;
      shuffleButton.disabled = choices.length === 0;
      drawing = false;
      updateDeckProgress();
    }
  }

  function drawRandomCard() {
    if (!settings || drawing || randomDrawButton.disabled) return;
    const deck = decks.get(mode) ?? [];
    const remaining = deck.flatMap((card, index) => card.outcome ? [] : [index]);
    if (remaining.length === 0) return;
    const index = remaining[Math.floor(Math.random() * remaining.length)];
    return drawCard(cardGrid.children[index], deck[index], index);
  }

  function readPlayers(value) {
    return value.split(/\r?\n/).flatMap((line, index) => {
      if (!line.trim()) return [];
      const fields = line.split("|").map(field => field.trim());
      const [name, group = "", points = ""] = fields;
      if (!name || fields.length > 3) {
        throw new Error(`Dòng ${index + 1} cần theo mẫu Tên | Nhóm | Điểm MVP.`);
      }
      const score = points ? Number(points.replace(",", ".")) : null;
      if (points && (!/^[+-]?\d+(?:[.,]\d+)?(?:e[+-]?\d+)?$/i.test(points) || !Number.isFinite(score))) {
        throw new Error(`Điểm MVP ở dòng ${index + 1} cần là một số.`);
      }
      return [{ name, group, score }];
    });
  }

  function showSettingsError(message = "") {
    settingsError.textContent = message;
    settingsError.hidden = !message;
  }

  function renderRuleList() {
    const rows = draftRules.map((rule, index) => {
      const { label, unavailable } = describeRule(rule);
      const row = ruleRow.content.firstElementChild.cloneNode(true);
      const reason = row.querySelector("small");
      const remove = row.querySelector("button");
      row.querySelector("strong").textContent = label;
      reason.textContent = unavailable;
      reason.hidden = !unavailable;
      remove.setAttribute("aria-label", `Xóa quy tắc ${label}`);
      remove.addEventListener("click", () => {
        draftRules.splice(index, 1);
        showSettingsError();
        renderRuleList();
        addRuleButton.focus();
      });
      return row;
    });
    ruleList.replaceChildren(...rows);
  }

  function updateRuleFields() {
    const type = ruleType.value;
    rankField.hidden = type !== "mvp";
    countField.hidden = !countRuleTypes.has(type);
    orderField.hidden = !rankedRuleTypes.has(type);
    countLabel.textContent = type === "group" ? "Số nhóm" : "Số người";
    ruleCount.value = type === "group" ? "1" : "2";
    showSettingsError();
  }

  function addRule() {
    const type = ruleType.value;
    const count = Number(ruleCount.value);
    const rank = Number(ruleRank.value);
    if (countRuleTypes.has(type) && (!Number.isSafeInteger(count) || count < 1)) {
      showSettingsError(`${countLabel.textContent} cần là số nguyên từ 1 trở lên.`);
      ruleCount.focus();
      return;
    }
    if (type === "mvp" && (!Number.isSafeInteger(rank) || rank < 1)) {
      showSettingsError("Hạng MVP cần là số nguyên từ 1 trở lên.");
      ruleRank.focus();
      return;
    }
    const rule = { type };
    if (countRuleTypes.has(type)) rule.count = count;
    if (type === "mvp") rule.rank = rank;
    if (rankedRuleTypes.has(type) && ruleOrder.value === "asc") rule.order = "asc";
    if (draftRules.some(item => item.type === type
      && (item.count ?? 1) === (rule.count ?? 1) && item.rank === rule.rank
      && (item.order ?? "desc") === (rule.order ?? "desc"))) {
      showSettingsError("Quy tắc này đã có trong danh sách.");
      return;
    }
    draftRules.push(rule);
    showSettingsError();
    renderRuleList();
  }

  function openSettings() {
    settingsTitle.textContent = modes[mode].edit;
    listEditor.hidden = mode === "rules";
    rulesEditor.hidden = mode !== "rules";
    showSettingsError();
    if (mode === "rules") {
      draftRules = [...settings.rules];
      ruleType.value = "group";
      ruleOrder.value = "desc";
      ruleRank.value = "2";
      updateRuleFields();
      renderRuleList();
    } else if (mode === "players") {
      itemsLabel.textContent = "Danh sách người chơi";
      itemsHelp.textContent = "Mỗi dòng một người. Nhập Tên | Nhóm | Điểm MVP. Có thể bỏ trống nhóm và điểm.";
      items.value = settings.players.map(({ name, group, score }) => {
        if (!group && score === null) return name;
        return `${name} | ${group} | ${score ?? ""}`;
      }).join("\n");
    } else {
      itemsLabel.textContent = "Danh sách hình phạt";
      itemsHelp.textContent = "Mỗi dòng một hình phạt.";
      items.value = settings.penalties.join("\n");
    }
    dialog.showModal();
    (mode === "rules" ? ruleType : items).focus();
  }

  async function saveSettings(event) {
    event.preventDefault();
    if (saving) return;
    const next = { ...settings };
    try {
      if (mode === "players") {
        next.players = readPlayers(items.value);
      } else if (mode === "penalties") {
        next.penalties = items.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      } else {
        next.rules = [...draftRules];
      }
    } catch (error) {
      showSettingsError(error.message);
      items.focus();
      return;
    }

    saving = true;
    saveButton.disabled = true;
    saveButton.textContent = "Đang lưu…";
    showSettingsError();
    try {
      const saved = await requestSettings(next, revision);
      settings = saved.data;
      revision = saved.revision;
      if (mode === "players") {
        outcomes.delete("rules");
        decks.delete("rules");
      }
      outcomes.delete(mode);
      decks.delete(mode);
      dialog.close();
      renderMode();
    } catch (error) {
      showSettingsError(error.message);
    } finally {
      saving = false;
      saveButton.disabled = false;
      saveButton.textContent = "Lưu";
    }
  }

  modeButtons.forEach(control => control.addEventListener("click", () => {
    if (!settings || drawing || mode === control.dataset.mode) return;
    mode = control.dataset.mode;
    renderMode();
  }));
  randomDrawButton.addEventListener("click", drawRandomCard);
  shuffleButton.addEventListener("click", () => {
    if (drawing || !settings) return;
    decks.delete(mode);
    outcomes.delete(mode);
    if (mode === "players") {
      outcomes.delete("rules");
      decks.delete("rules");
    }
    renderMode();
  });
  document.querySelector("#close-reveal").addEventListener("click", () => revealDialog.close());
  editButton.addEventListener("click", () => {
    if (settings) openSettings();
    else initialize();
  });
  form.addEventListener("submit", saveSettings);
  ruleType.addEventListener("change", updateRuleFields);
  addRuleButton.addEventListener("click", addRule);
  document.querySelectorAll("[data-close-settings]").forEach(control => {
    control.addEventListener("click", () => {
      if (!saving) dialog.close();
    });
  });
  dialog.addEventListener("cancel", event => {
    if (saving) event.preventDefault();
  });
  initialize();
})();
