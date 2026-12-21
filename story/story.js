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

get("skip").href = destination;
get("destination").href = destination;
get("destination").textContent = "공동 트리 보기";
get("replay").href = "./index.html";

function animate(target, keyframes, duration) {
  if (!reducedMotion.matches) return target.animate(keyframes, { duration, easing: "ease-in-out" });
}

function schedule(duration, complete) {
  remaining = duration;
  finishFrame = complete;
  deadline = performance.now() + remaining;
  timer = setTimeout(complete, remaining);
}

function showFrame() {
  clearTimeout(timer);
  finishFrame = undefined;
  remaining = 0;
  stage.getAnimations({ subtree: true }).forEach((animation) => {
    if (!(animation instanceof CSSAnimation)) animation.cancel();
  });

  const frame = frames[position];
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
  const rabbitPresent = Boolean(frame.rabbit || rabbitSpeaking || ["주민들", "슬룡이와 주민들"].includes(frame.speaker));
  const portrait = frame.illustration ? "" : moving ? "slyong-box" : frame.pose || portraits[frame.speaker] || (rabbitPresent ? "slyong-cutout" : "");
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
    schedule(frame.duration || readingTime, advance);
  }
}

function advance() {
  if (position + 1 >= frames.length) return;
  position += 1;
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