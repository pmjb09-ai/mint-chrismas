"use strict";

const episode = window.christmasStory;
const get = (id) => document.getElementById(id);
const destination = "../tree.html";
const frames = episode.scenes.flatMap((scene) => scene.frames.map((frame) => ({
  background: scene.background, light: scene.light, speaker: "", ...frame
})));
const portraits = { "슬룡이": "slyong-cutout", "초코님": "choco", "마법사 초코": "choco", "슬룡이와 주민들": "slyong-open" };
const stage = get("stage");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let position = 0;
let paused = false;
let remaining = 0;
let deadline = 0;
let timer;
let finishFrame;
let pausedAnimations = [];
const imageCache = new Map();

function hasRabbit(frame) {
  return Boolean(frame.rabbit || ["토끼", "주민들", "슬룡이와 주민들"].includes(frame.speaker));
}

function framePortrait(frame) {
  if (frame.illustration) return "";
  if (frame.movement) return "slyong-box";
  return frame.pose || portraits[frame.speaker] || (hasRabbit(frame) ? "slyong-cutout" : "");
}

function loadImage(name) {
  const source = "./assets/" + name + ".png";
  if (!imageCache.has(source)) {
    const image = new Image();
    const pending = new Promise((resolve, reject) => {
      image.onload = async () => {
        if (image.decode) await image.decode().catch(() => {});
        resolve(image);
      };
      image.onerror = () => {
        imageCache.delete(source);
        reject(new Error("이미지를 불러오지 못했어요."));
      };
      image.src = source;
    });
    imageCache.set(source, pending);
  }
  return imageCache.get(source);
}

function prepareFrame(frame) {
  const assets = [frame.background, framePortrait(frame)];
  if (!frame.illustration && hasRabbit(frame)) assets.push("rabbit-comic");
  return Promise.all(assets.filter(Boolean).map(loadImage));
}

get("skip").href = destination;
get("destination").href = destination;
get("destination").textContent = "공동 트리 보기";
get("replay").href = "./index.html";

function openTree(event) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  clearTimeout(timer);
  paused = true;
  get("story-player").hidden = true;
  get("tree-frame").src = destination;
  const view = get("tree-view");
  view.hidden = false;
  view.querySelector("a").focus();
  window.scrollTo(0, 0);
}

get("skip").addEventListener("click", openTree);
get("destination").addEventListener("click", openTree);

function animate(target, keyframes, duration) {
  if (reducedMotion.matches) return;
  const animation = target.animate(keyframes, { duration, easing: "ease-in-out" });
  if (paused) {
    animation.pause();
    pausedAnimations.push(animation);
  }
  return animation;
}

function schedule(duration, complete) {
  remaining = duration;
  finishFrame = complete;
  deadline = performance.now() + remaining;
  if (!paused) timer = setTimeout(complete, remaining);
}

async function showFrame() {
  clearTimeout(timer);
  finishFrame = undefined;
  remaining = 0;
  stage.getAnimations({ subtree: true }).forEach((animation) => {
    if (!(animation instanceof CSSAnimation)) animation.cancel();
  });

  const frame = frames[position];
  // Start nearby downloads early, but wait for this frame before changing its dialogue.
  const ready = prepareFrame(frame);
  frames.slice(position + 1, position + 5).forEach(next => prepareFrame(next).catch(() => {}));
  try {
    await ready;
  } catch {
    try {
      await prepareFrame(frame);
    } catch {
      get("dialogue").hidden = false;
      get("speaker").textContent = "";
      get("line").textContent = "장면을 불러오지 못했어요. 연결을 확인하고 새로고침해 주세요.";
      return;
    }
  }
  const moving = Boolean(frame.movement);
  const title = get("story-title-card");
  const titleVisible = frame.center || !frame.background;
  title.hidden = !titleVisible;
  title.textContent = titleVisible ? frame.line || "" : "";
  stage.classList.toggle("black-stage", !frame.background);
  stage.classList.toggle("walking-stage", moving);
  stage.classList.toggle("letter-stage", Boolean(frame.letter));
  stage.dataset.light = frame.light || "";
  stage.dataset.decorations = frame.decorations || (frame.light === "second" ? "ready" : "");

  const background = get("background");
  if (frame.background) {
    const source = "./assets/" + frame.background + ".png";
    const oldSource = background.getAttribute("src");
    if (oldSource !== source) {
      if (oldSource) get("background-previous").src = oldSource;
      background.src = source;
      if (oldSource) animate(background, [{ opacity: 0 }, { opacity: 1 }], 620);
    }
  }
  if (frame.motion === "pan" || frame.motion === "zoom-out") {
    animate(background, [{ scale: 1.14, translate: "-2% 0" }, { scale: 1, translate: "0 0" }], frame.duration);
  } else if (frame.motion === "light") {
    animate(background, [{ filter: "brightness(.35)" }, { filter: "brightness(1.12)", offset: .8 }, { filter: "none" }], frame.duration);
  }

  const rabbitSpeaking = frame.speaker === "토끼";
  const rabbitPresent = hasRabbit(frame);
  const portrait = framePortrait(frame);
  const character = get("character");
  character.hidden = !portrait;
  character.dataset.side = frame.speaker === "슬룡이" || rabbitPresent ? "left" : "right";
  if (portrait) {
    const source = "./assets/" + portrait + ".png";
    if (character.getAttribute("src") !== source) {
      character.src = source;
      if (!moving && !frame.motion) animate(character, [{ opacity: .35 }, { opacity: 1 }], 350);
    }
  }
  const rabbit = get("rabbit-actor");
  rabbit.hidden = frame.illustration || !rabbitPresent;
  rabbit.classList.toggle("walking-companion", moving);
  const arrow = get("speaker-arrow");
  arrow.hidden = frame.illustration || moving || Boolean(frame.duration) || !(rabbitSpeaking || portraits[frame.speaker]);
  arrow.dataset.actor = rabbitSpeaking ? "rabbit" : character.dataset.side;

  if (moving) {
    const duration = frame.duration || 3300;
    const walk = (from, to) => [
      { left: from, translate: "0 0" },
      { left: "36%", translate: "0 -5px", offset: .35 },
      { left: "58%", translate: "0 0", offset: .7 },
      { left: to, translate: "0 -3px" }
    ];
    character.style.setProperty("--walk-x", "79%");
    animate(character, walk("18%", "79%"), duration);
    if (rabbitPresent) {
      animate(rabbit, [{ left: "6%" }, { left: "11%", offset: .12 }, { left: "60%" }], duration);
    }
  } else if (frame.enterCharacter || frame.motion === "enter" || frame.motion === "approach") {
    animate(character, [{ translate: "-50% 4px", opacity: .3 }, { translate: "0 0", opacity: 1 }], frame.duration);
  }

  if (frame.motion === "resident-enter" && rabbitPresent) {
    animate(rabbit, [{ translate: "80% 0", opacity: 0 }, { translate: "0 0", opacity: 1 }], frame.duration);
  }

  const dialogue = get("dialogue");
  dialogue.hidden = titleVisible || !frame.line;
  dialogue.classList.toggle("letter-sheet", Boolean(frame.letter));
  get("speaker").textContent = frame.letter ? "민트의 모든 친구들에게" : frame.speaker === "나레이션" ? "" : frame.speaker;
  get("line").textContent = dialogue.hidden ? "" : frame.line;
  const letterButton = get("read-letter");
  letterButton.hidden = !frame.letter;
  if (frame.letter) {
    get("speaker").textContent = "민트의 모든 친구들에게 (" + frame.letterPage + "/" + frame.letterPages + ")";
    letterButton.textContent = frame.letterPage < frame.letterPages ? "다음 장" : "편지 읽기 완료";
  }
  get("destination").hidden = !frame.ending;
  get("replay").hidden = !frame.ending;
  get("pause").hidden = Boolean(frame.letter || frame.ending);

  if (!frame.letter && !frame.ending) {
    const readingTime = Math.max(1700, 850 + [...(frame.line || "")].length * 78);
    const illustrationTime = frame.illustration ? Math.max(5500, readingTime + 620) : readingTime;
    schedule(frame.duration || illustrationTime, advance);
  }
}

function advance() {
  if (position + 1 >= frames.length) return;
  position += 1;
  get("read-letter").hidden = true;
  showFrame();
}

get("read-letter").addEventListener("click", advance);
get("pause").addEventListener("click", () => {
  paused = !paused;
  get("pause").textContent = paused ? "계속 재생" : "일시정지";
  if (paused) {
    clearTimeout(timer);
    remaining = Math.max(0, deadline - performance.now());
    pausedAnimations = stage.getAnimations({ subtree: true }).filter((animation) => animation.playState === "running");
    pausedAnimations.forEach((animation) => animation.pause());
  } else {
    pausedAnimations.forEach((animation) => animation.play());
    if (finishFrame) schedule(remaining, finishFrame);
  }
});
showFrame();