"use strict";

const config = window.MINT_CONFIG;
const opening = Date.parse("2026-12-25T00:00:00+09:00");
const demoKey = "mint-christmas-demo-v1";
const $ = (id) => document.getElementById(id);
const element = (tag, value, className) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
};
const status = (message = "") => { $("status").textContent = message; };

const basicOrnaments = [
  { id: "star", name: "별", symbol: "⭐" },
  { id: "bell", name: "종", symbol: "🔔" },
  { id: "gift", name: "선물", symbol: "🎁" },
  { id: "snowman", name: "눈사람", symbol: "⛄" },
  { id: "ribbon", name: "리본", symbol: "🎀" },
  { id: "cookie", name: "쿠키", symbol: "🍪" }
];
const rows = [[50], [43,57], [36,50,64], [32,50,68], [27,50,73], [23,50,77], [17,50,83], [31,69]];
const slotHeights = [12, 22, 31, 40, 49, 59, 68, 76];
const slots = rows.flatMap((columns, row) => columns.map((x) => ({ x, y: slotHeights[row] })));
slots.push(
  { x: 40, y: 45 }, { x: 60, y: 45 }, { x: 37, y: 64 }, { x: 63, y: 64 }, { x: 50, y: 76 }
);
const sampleNames = ["슬룡이", "민트", "초코", "다람", "구름", "별이", "소금", "하루", "모카"];

function readDemo() {
  const stored = localStorage.getItem(demoKey);
  if (stored) return JSON.parse(stored);
  return sampleNames.map((recipient, slot) => ({
    id: "sample-" + slot, tree: 1, slot, ornament: basicOrnaments[slot % basicOrnaments.length],
    recipient, anonymous: false, sender: "민트", visibility: "public", message: "메리 크리스마스!"
  }));
}

async function demo(action, data) {
  if (action === "catalog") return basicOrnaments;
  const letters = readDemo();
  const open = Date.now() >= opening;
  if (action === "tree") {
    return {
      open,
      count: Math.max(1, ...letters.map((letter) => letter.tree)),
      letters: letters.map(({ id, tree, slot, ornament, recipient, visibility }) =>
        ({ id, tree, slot, ornament, recipient, visibility }))
    };
  }
  if (action === "write") {
    const existing = letters.find((letter) => letter.id === data.requestId);
    if (existing) return { tree: existing.tree };
    let tree = 1;
    let slot;
    while (slot === undefined) {
      const occupied = new Set(letters.filter((entry) => entry.tree === tree).map((entry) => entry.slot));
      slot = slots.findIndex((_, index) => !occupied.has(index));
      if (slot < 0) { tree += 1; slot = undefined; }
    }
    const ornament = basicOrnaments.find((item) => item.id === data.ornamentId);
    // The local preview deliberately does not retain private letters or credentials.
    if (data.visibility === "private") throw new Error("비공개 편지 등록은 공유 서버 연결 후 사용할 수 있어요.");
    const { requestId, recipient, sender, anonymous, visibility, message } = data;
    letters.push({ requestId, recipient, sender, anonymous, visibility, message, tree, slot, id: requestId, ornament });
    localStorage.setItem(demoKey, JSON.stringify(letters));
    return { tree };
  }
  if (action === "read") {
    if (!open) throw new Error("12월 25일 00:00부터 열 수 있어요.");
    const item = letters.find((letter) => letter.id === data.id);
    if (!item) throw new Error("이 편지는 찾을 수 없어요.");
    return { recipient: item.recipient, sender: item.anonymous ? "익명" : item.sender, message: item.message };
  }
  throw new Error("운영자 모드는 Apps Script를 연결한 후 사용할 수 있어요.");
}

async function request(action, data = {}) {
  if (!config.endpoint) return demo(action, data);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(config.endpoint, {
      method: "POST", body: JSON.stringify({ action, ...data }), signal: controller.signal
    });
    if (!response.ok) throw new Error("서버에 연결할 수 없어요.");
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || "요청을 처리하지 못했어요.");
    return result.data;
  } finally {
    clearTimeout(timeout);
  }
}

function token(ornament) {
  const node = element("span", undefined, "token");
  if (ornament.image) {
    const image = new Image();
    image.src = ornament.image;
    image.alt = "";
    node.append(image);
  } else {
    node.classList.add("painted", "painted-" + ornament.id);
  }
  node.setAttribute("aria-hidden", "true");
  return node;
}

function setupSound() {
  const button = $("music");
  const music = config.music ? new Audio(config.music) : null;
  let context, notes;
  let playing = false;
  const melody = [64, 67, 69, 67, 62, 64, 60, null, 64, 67, 72, 71, 69, 67, 64, null];
  if (music) { music.loop = true; music.volume = .25; }
  button.addEventListener("click", async () => {
    try {
      if (playing) {
        music?.pause();
        clearInterval(notes);
        await context?.suspend();
      } else if (music) {
        await music.play();
      } else {
        context ||= new AudioContext();
        await context.resume();
        let beat = 0;
        const playNote = () => {
          const note = melody[beat++ % melody.length];
          if (note === null) return;
          const tone = context.createOscillator();
          const volume = context.createGain();
          const time = context.currentTime;
          tone.type = "sine";
          tone.frequency.value = 440 * 2 ** ((note - 69) / 12);
          volume.gain.setValueAtTime(.001, time);
          volume.gain.exponentialRampToValueAtTime(.09, time + .03);
          volume.gain.exponentialRampToValueAtTime(.001, time + .7);
          tone.connect(volume).connect(context.destination);
          tone.start(time);
          tone.stop(time + .71);
        };
        playNote();
        notes = setInterval(playNote, 570);
      }
      playing = !playing;
      button.setAttribute("aria-pressed", String(playing));
      button.setAttribute("aria-label", playing ? "배경음악 음소거" : "배경음악 재생");
    } catch {
      button.setAttribute("aria-label", "배경음악을 재생할 수 없음");
    }
  });
}

async function setupWrite() {
  const form = $("write-form");
  const submit = $("submit");
  const visibility = $("visibility");
  let requestId;
  let lastPayload;
  const updateVisibility = () => {
    const privateLetter = visibility.value === "private";
    $("password-field").hidden = !privateLetter;
    $("password").required = privateLetter;
  };
  visibility.addEventListener("change", updateVisibility);
  $("anonymous").addEventListener("change", (event) => {
    $("sender").disabled = event.target.checked;
    $("sender").required = !event.target.checked;
  });
  $("message").addEventListener("input", (event) => {
    $("counter").value = event.target.value.length.toLocaleString("ko-KR") + " / 1,000자";
  });
  updateVisibility();
  if (!config.endpoint) status("미리보기 · 공개 편지는 이 브라우저에만 저장돼요.");
  const ornaments = await request("catalog");
  ornaments.forEach((ornament, index) => {
    const choice = element("label", undefined, "choice");
    const radio = element("input");
    Object.assign(radio, { type: "radio", name: "ornamentId", value: ornament.id, required: true, checked: index === 0 });
    const card = element("span", undefined, "choice-card");
    card.append(token(ornament), element("span", ornament.name));
    choice.append(radio, card);
    $("choices").append(choice);
  });
  submit.disabled = !ornaments.length;
  if (!ornaments.length) status("등록된 장식이 아직 없어요.");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.anonymous = Boolean(data.anonymous);
    data.sender = (data.sender || "").trim();
    data.recipient = data.recipient.trim();
    data.message = data.message.trim();
    if (!data.recipient || !data.message || (!data.anonymous && !data.sender)) {
      status("닉네임과 편지 내용을 확인해 주세요.");
      return;
    }
    const serialized = JSON.stringify(data);
    if (lastPayload !== serialized) {
      requestId = globalThis.crypto?.randomUUID?.() || String(Date.now()) + "-" + Math.random().toString(36).slice(2);
      lastPayload = serialized;
    }
    submit.disabled = true;
    status("편지를 등록하고 있어요.");
    try {
      const result = await request("write", { ...data, requestId });
      location.href = "./tree.html?tree=" + result.tree;
    } catch (error) {
      status(error.message);
      submit.disabled = false;
    }
  });
}

function setupTree() {
  if (config.treeImage) {
    const art = document.querySelector(".tree-picture");
    const image = new Image();
    image.onload = () => {
      art.parentElement.style.aspectRatio = image.naturalWidth + " / " + image.naturalHeight;
      art.classList.add("custom");
      art.style.backgroundImage = 'url("' + image.src + '")';
    };
    image.src = config.treeImage;
  }
  const dialog = $("letter");
  const body = $("letter-body");
  let selected;
  let current = Number(new URLSearchParams(location.search).get("tree")) || 1;
  let data;
  let refreshBusy = false;
  dialog.addEventListener("close", () => {
    selected = undefined;
    body.replaceChildren();
  });

  async function openLetter(entry) {
    selected = entry.id;
    body.replaceChildren(element("h2", entry.recipient + "에게"));
    if (!dialog.open) dialog.showModal();
    if (!data.open) {
      body.append(element("p", "12월 25일 00:00부터 열 수 있어요."));
      return;
    }
    async function reveal(password = "") {
      const item = await request("read", { id: entry.id, password });
      if (selected !== entry.id) return;
      body.replaceChildren(element("h2", item.recipient + "에게"),
        element("p", item.message, "message"), element("p", "보낸 사람 · " + item.sender));
    }
    if (entry.visibility === "public") {
      body.append(element("p", "편지를 불러오고 있어요."));
      try { await reveal(); }
      catch (error) {
        if (selected === entry.id) body.replaceChildren(element("h2", "편지를 열 수 없어요"), element("p", error.message));
      }
      return;
    }
    const form = element("form");
    const label = element("label", "편지 비밀번호");
    const input = element("input");
    Object.assign(input, { type: "password", autocomplete: "off", required: true, maxLength: 128 });
    label.append(input);
    const button = element("button", "편지 열기", "button primary");
    const note = element("p");
    note.setAttribute("role", "status");
    form.append(label, button, note);
    body.append(form);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      button.disabled = true;
      try { await reveal(input.value); }
      catch (error) { note.textContent = error.message; }
      finally { button.disabled = false; }
    });
  }

  function render() {
    current = Math.max(1, Math.min(current, data.count));
    $("tree-number").textContent = current + " / " + data.count;
    $("prev").disabled = current <= 1;
    $("next").disabled = current >= data.count;
    $("opening").textContent = data.open ? "크리스마스 편지 공개" : "12월 25일 00:00 편지 공개";
    const buttons = data.letters.filter((entry) => entry.tree === current).map((entry) => {
      const point = slots[entry.slot];
      const button = element("button", undefined, "ornament");
      button.type = "button";
      button.setAttribute("aria-label", entry.recipient + "에게 온 편지 열기");
      button.style.left = (entry.x ?? point.x) + "%";
      button.style.top = (entry.y ?? point.y) + "%";
      button.style.setProperty("--scale", entry.scale ?? 1);
      button.style.setProperty("--rotation", (entry.rotation ?? 0) + "deg");
      button.style.zIndex = entry.z ?? 0;
      button.append(token(entry.ornament), element("small", entry.recipient));
      button.addEventListener("click", () => openLetter(entry));
      return button;
    });
    $("ornaments").replaceChildren(...buttons);
    status(buttons.length ? (config.endpoint ? "" : "미리보기 · 예시 장식이 포함되어 있어요.") : "첫 장식을 달아 보세요.");
  }

  async function refresh(forceRender = false) {
    if (refreshBusy) return;
    refreshBusy = true;
    try {
      const updated = await request("tree");
      if (forceRender || !data || data.open !== updated.open || JSON.stringify(data.letters) !== JSON.stringify(updated.letters)) {
        data = updated;
        if (!dialog.open) render();
        else dialog.addEventListener("close", render, { once: true });
      }
    } catch (error) { status(error.message); }
    finally { refreshBusy = false; }
  }
  $("prev").addEventListener("click", () => { if (data && current > 1) { current -= 1; render(); } });
  $("next").addEventListener("click", () => { if (data && current < data.count) { current += 1; render(); } });
  refresh(true);
  setInterval(() => { if (!document.hidden) refresh(); }, 30000);
}

async function resizeOrnamentPng(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
    if (longestSide <= 512) return file;

    const scale = 512 / longestSide;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("이미지를 줄일 수 없어요.");

    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((png) => {
        if (png) resolve(png);
        else reject(new Error("PNG를 만들지 못했어요."));
      }, "image/png");
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}


function setupAdmin() {
  const login = $("admin-login");
  const panel = $("admin-panel");
  let session = "";
  $("admin-layout-menu").addEventListener("click", loadLayout);
  const layoutTree = $("layout-tree");
  const layoutArt = $("layout-art");
  const layoutForm = $("layout-form");
  const layoutNote = $("layout-status");
  const layoutKeys = ["x", "y", "scale", "rotation", "z"];
  let layoutLetters = [];
  let selectedId = "";

  function placementFor(letter) {
    return { ...slots[letter.slot], scale: 1, rotation: 0, z: 0, ...letter.placement };
  }

  function draftPlacement() {
    return Object.fromEntries(layoutKeys.map((key) => [key, layoutForm.elements[key].valueAsNumber]));
  }

  function selectLayoutLetter(letter, point) {
    selectedId = letter.id;
    for (const key of layoutKeys) layoutForm.elements[key].value = point[key];
    layoutForm.hidden = false;
    layoutNote.textContent = letter.recipient + " 장식을 선택했어요. 옮긴 뒤 배치 저장을 눌러 주세요.";
  }


  function renderLayout() {
    layoutArt.replaceChildren();
    for (const letter of layoutLetters.filter((entry) => entry.tree === Number(layoutTree.value))) {
      if (!slots[letter.slot]) continue;
      const active = letter.id === selectedId;
      const point = active && layoutForm.checkValidity() ? draftPlacement() : placementFor(letter);
      const button = element("button", undefined, "ornament");
      button.type = "button";
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", letter.recipient + " 장식 편집");
      button.style.left = point.x + "%";
      button.style.top = point.y + "%";
      button.style.setProperty("--scale", point.scale);
      button.style.setProperty("--rotation", point.rotation + "deg");
      button.style.zIndex = point.z;
      const image = new Image(32, 32);
      image.alt = "";
      if (letter.ornament.image || letter.ornament.uploaded) MintOrnaments.show(image, letter.ornament);
      const label = element("small", letter.recipient);
      if (image.src || letter.ornament.uploaded) button.append(image);
      button.append(label);
      button.style.touchAction = "none";
      button.style.cursor = "grab";
      image.draggable = false;
      let drag = null;
      let moved = false;
      button.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || layoutForm.querySelector("fieldset").disabled) return;
        const bounds = layoutArt.getBoundingClientRect();
        const origin = selectedId === letter.id && layoutForm.checkValidity() ? draftPlacement() : placementFor(letter);
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, point: origin, bounds };
        moved = false;
        button.setPointerCapture(event.pointerId);
      });
      button.addEventListener("pointermove", (event) => {
        if (!drag || drag.id !== event.pointerId) return;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (!moved && Math.hypot(dx, dy) < 4) return;
        if (!moved) {
          moved = true;
          selectLayoutLetter(letter, drag.point);
          layoutArt.querySelectorAll("button").forEach((item) => {
            item.setAttribute("aria-pressed", String(item === button));
          });
          button.style.cursor = "grabbing";
        }
        const clamp = (value) => Math.max(0, Math.min(100, Math.round(value)));
        const x = clamp(drag.point.x + dx * 100 / drag.bounds.width);
        const y = clamp(drag.point.y + dy * 100 / drag.bounds.height);
        layoutForm.elements.x.value = x;
        layoutForm.elements.y.value = y;
        button.style.left = x + "%";
        button.style.top = y + "%";
      });
      function stopDragging() {
        drag = null;
        button.style.cursor = "grab";
      }
      button.addEventListener("pointerup", stopDragging);
      button.addEventListener("pointercancel", stopDragging);
      button.addEventListener("lostpointercapture", stopDragging);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        if (moved && event.detail > 0) {
          moved = false;
          renderLayout();
          return;
        }
        selectLayoutLetter(letter, point);
        renderLayout();
        layoutForm.elements.x.focus();
      });

      layoutArt.append(button);
    }
  }

  async function loadLayout() {
    const activeSession = session;
    layoutTree.disabled = true;
    layoutForm.hidden = true;
    selectedId = "";
    layoutArt.replaceChildren();
    layoutNote.textContent = "트리 배치를 불러오고 있어요.";
    try {
      const data = await request("tree");
      if (activeSession !== session) return;
      layoutLetters = data.letters;
      const current = layoutTree.value;
      layoutTree.replaceChildren();
      for (let tree = 1; tree <= data.count; tree++) {
        const option = element("option", tree + "번 트리");
        option.value = String(tree);
        layoutTree.append(option);
      }
      if (Number(current) >= 1 && Number(current) <= data.count) layoutTree.value = current;
      layoutTree.disabled = false;
      layoutNote.textContent = layoutLetters.length ? "장식을 끌어서 옮기거나, 장식을 고른 뒤 새 위치를 눌러 주세요." : "달린 장식이 없어요.";
      renderLayout();
    } catch (error) {
      layoutNote.textContent = error.message;
    }
  }

  layoutTree.addEventListener("change", () => {
    selectedId = "";
    layoutForm.hidden = true;
    renderLayout();
  });

  layoutArt.addEventListener("click", (event) => {
    if (!selectedId || layoutForm.querySelector("fieldset").disabled) return;
    const rect = layoutArt.getBoundingClientRect();
    layoutForm.elements.x.value = Math.round((event.clientX - rect.left) * 100 / rect.width);
    layoutForm.elements.y.value = Math.round((event.clientY - rect.top) * 100 / rect.height);
    renderLayout();
  });
  layoutForm.addEventListener("input", renderLayout);
  $("layout-cancel").addEventListener("click", () => {
    selectedId = "";
    layoutForm.hidden = true;
    layoutNote.textContent = "편집을 취소했어요.";
    renderLayout();
  });
  layoutForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!selectedId) return;
    const id = selectedId;
    const letter = layoutLetters.find((entry) => entry.id === id);
    if (!letter) return;
    const restoring = event.submitter?.id === "layout-reset";
    const placement = restoring
      ? { ...placementFor(letter), ...slots[letter.slot] }
      : draftPlacement();
    const fields = layoutForm.querySelector("fieldset");
    fields.disabled = true;
    try {
      await request("adminSavePlacement", { session, id, placement });

      const savedTree = await request("tree");
      const savedLetter = savedTree.letters.find((entry) => entry.id === id);
      if (!savedLetter?.placement || layoutKeys.some((key) => savedLetter.placement[key] !== placement[key])) {
        throw new Error("서버에서 저장된 좌표를 다시 읽지 못했어요. 새로고침 전에 Letters의 placement 값을 확인해 주세요.");
      }
      letter.placement = savedLetter.placement;
      selectedId = "";
      layoutForm.hidden = true;
      layoutNote.textContent = restoring ? "장식을 원래 자리에 돌려놓았어요." : "장식 배치를 저장했어요.";
      renderLayout();
    } catch (error) {
      layoutNote.textContent = error.message;
    } finally {
      fields.disabled = false;
    }
  });

  const catalogMenu = $("admin-ornament-menu");
  let catalogLoad = 0;
  catalogMenu.addEventListener("click", async () => {
    const load = ++catalogLoad;
    const activeSession = session;
    const list = $("admin-ornament-list");
    const note = $("admin-ornament-status");
    list.replaceChildren();
    note.textContent = "등록한 장식을 불러오고 있어요.";

    try {
      const items = (await request("catalog")).filter((ornament) => ornament.uploaded);
      if (load !== catalogLoad || activeSession !== session) return;

      for (const ornament of items) {
        const row = element("li", undefined, "admin-row");
        const image = new Image(56, 56);
        image.alt = "";
        image.style.objectFit = "contain";
        MintOrnaments.show(image, ornament);
        row.append(image, element("span", ornament.name));
        list.append(row);
      }
      note.textContent = items.length ? "" : "아직 등록한 장식이 없어요.";
    } catch (error) {
      if (load === catalogLoad && activeSession === session) note.textContent = error.message;
    }
  });


  const uploadForm = $("ornament-upload-form");
  const uploadButton = uploadForm.querySelector("button");
  const imageField = uploadForm.elements.image;
  let uploadId, previousFile, previousName;
  uploadButton.disabled = false;
  uploadForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = uploadForm.elements.name.value.trim();
    const file = imageField.files[0];
    if (!name || !file || !/\.png$/i.test(file.name)) {
      status("이름과 PNG 파일을 확인해 주세요.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      status("PNG는 최대 5MB까지 올릴 수 있어요.");
      return;
    }
    uploadButton.disabled = true;
    status("장식을 올리고 있어요.");
    try {
      if (previousFile !== file || previousName !== name) {
        uploadId = "upload-" + crypto.randomUUID();
        previousFile = file;
        previousName = name;
      }
      const png = await resizeOrnamentPng(file);
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("파일을 읽지 못했어요."));
        reader.readAsDataURL(png);
      });
      await request("adminUploadOrnament", { session, id: uploadId, name, png: dataUrl.split(",")[1] });
      uploadForm.reset();
      status("장식을 올렸어요.");
      catalogMenu.click();
    } catch (error) {
      status(error.message);
    } finally {
      uploadButton.disabled = false;
    }
  });

  if (!config.endpoint) status("운영자 모드는 Apps Script를 연결한 후 사용할 수 있어요.");
  async function list() {
    const letters = await request("adminList", { session });
    $("admin-letters").replaceChildren(...letters.map((item) => {
      const row = element("div", undefined, "admin-row");
      const button = element("button", "삭제", "button secondary");
      button.type = "button";
      button.addEventListener("click", async () => {
        if (!confirm(item.recipient + "에게 온 편지를 삭제할까요?")) return;
        try {
          await request("adminDelete", { session, id: item.id });
          await list();
          status("편지를 삭제했어요.");
        } catch (error) { status(error.message); }
      });
      row.append(element("span", item.recipient + " · " + (item.visibility === "private" ? "비공개" : "공개")), button);
      return row;
    }));
  }
  login.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      session = (await request("adminLogin", Object.fromEntries(new FormData(login)))).session;
      await list();
      login.reset();
      login.hidden = true;
      panel.hidden = false;
      status();
    } catch (error) { status(error.message); }
  });
  $("logout").addEventListener("click", async () => {
    try { await request("adminLogout", { session }); status(); }
    catch (error) { status(error.message); }
    finally {
      session = "";
      panel.hidden = true;
      login.hidden = false;
      $("admin-letters").replaceChildren();
    }
  });
}

if (config.background) document.body.style.setProperty("--winter", 'url("' + config.background + '")');
setupSound();
const page = document.body.dataset.page;
if (page === "tree") setupTree();
if (page === "write") setupWrite().catch((error) => status(error.message));
if (page === "admin") setupAdmin();
