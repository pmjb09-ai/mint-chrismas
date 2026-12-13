"use strict";

(() => {
  const button = document.getElementById("music");
  if (!button) return;
  const audio = new Audio("./assets/light-again.mp3");
  audio.preload = "none";
  audio.loop = true;
  const key = "mint-site-music";
  let state = { playing: false, volume: .25, position: 0 };
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved) {
      state.playing = saved.playing === true;
      if (Number.isFinite(saved.volume)) state.volume = Math.max(0, Math.min(1, saved.volume));
      if (Number.isFinite(saved.position)) state.position = Math.max(0, saved.position);
    }
  } catch { /* The controls remain usable without browser storage. */ }

  let audioContext;
  let gain;
  const label = document.createElement("label");
  label.className = "music-volume";
  const caption = document.createElement("span");
  caption.textContent = "음량";
  const volume = document.createElement("input");
  Object.assign(volume, { type: "range", min: "0", max: "100", step: "1", value: String(Math.round(state.volume * 100)) });
  label.append(caption, volume);
  button.after(label);

  const notice = document.createElement("span");
  notice.className = "music-notice";
  notice.setAttribute("role", "status");
  label.after(notice);

  function save() {
    try { sessionStorage.setItem(key, JSON.stringify(state)); }
    catch { /* Browser storage is optional. */ }
  }

  function updateButton() {
    const playing = !audio.paused;
    button.setAttribute("aria-pressed", String(playing));
    button.setAttribute("aria-label", playing ? "배경음악 일시정지" : "배경음악 재생");
    button.textContent = playing ? "❚❚" : "♫";
  }

  function setVolume() {
    if (gain) gain.gain.value = state.volume;
    else {
      try { audio.volume = state.volume; }
      catch { /* Some devices use hardware controls until playback starts. */ }
    }
    audio.muted = state.volume === 0;
  }

  async function play(fromButton) {
    notice.textContent = "";
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!audioContext && AudioContext) {
        const context = new AudioContext();
        const node = context.createGain();
        const source = context.createMediaElementSource(audio);
        source.connect(node);
        node.connect(context.destination);
        audioContext = context;
        gain = node;
        try { audio.volume = 1; } catch {}
        setVolume();
      }
      const resume = audioContext?.resume();
      if (!fromButton && audioContext?.state !== "running") {
        resume?.catch(() => {});
        await audio.play();
        if (audioContext && audioContext.state !== "running") {
          audio.pause();
          return;
        }
      } else {
        await Promise.all([audio.play(), resume]);
      }
      state.playing = true;
      save();
    } catch {
      if (fromButton) notice.textContent = "음악을 재생하지 못했어요.";
    } finally {
      updateButton();
    }
  }

  setVolume();
  audio.addEventListener("loadedmetadata", () => {
    if (state.position && Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = state.position % audio.duration;
    }
  }, { once: true });
  audio.addEventListener("playing", updateButton);
  audio.addEventListener("pause", updateButton);
  volume.addEventListener("input", () => {
    state.volume = Number(volume.value) / 100;
    setVolume();
    save();
  });
  button.addEventListener("click", () => {
    if (audio.paused) {
      play(true);
    } else {
      audio.pause();
      state.playing = false;
      state.position = audio.currentTime;
      save();
    }
  });
  window.addEventListener("pagehide", () => {
    if (audio.readyState > 0) state.position = audio.currentTime;
    save();
  });

  if (state.playing) play(false);
})();
