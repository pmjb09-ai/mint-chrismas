"use strict";

window.MintOrnaments = (() => {
  async function call(action, fields = {}) {
    const response = await fetch(window.MINT_CONFIG.endpoint, {
      method: "POST",
      body: JSON.stringify({ action, ...fields })
    });
    if (!response.ok) throw new Error(`서버 응답 오류 (${response.status})`);
    const reply = await response.json();
    if (!reply.ok) throw new Error(reply.error || "장식 요청을 처리하지 못했어요.");
    return reply.data;
  }

  const pending = new Map();
  function show(image, ornament) {
    if (ornament.image) {
      image.src = ornament.image;
      return;
    }
    if (!pending.has(ornament.id)) {
      pending.set(ornament.id, call("ornamentImage", { id: ornament.id })
        .then((png) => "data:image/png;base64," + png)
        .catch((error) => { pending.delete(ornament.id); throw error; }));
    }
    pending.get(ornament.id).then((src) => { image.src = src; })
      .catch(() => { image.alt = ornament.name || "장식 이미지를 불러오지 못했어요"; });
  }

  async function catalog() {
    const [prepared, uploaded] = await Promise.allSettled([
      fetch("./ornament-catalog.json").then((response) => {
        if (!response.ok) throw new Error("준비한 장식 목록을 가져오지 못했어요.");
        return response.json();
      }),
      call("catalog")
    ]);
    if (prepared.status === "rejected" && uploaded.status === "rejected") throw uploaded.reason;
    const items = new Map();
    for (const result of [prepared, uploaded]) {
      if (result.status !== "fulfilled") continue;
      for (const item of result.value) items.set(item.id, item);
    }
    const byName = new Intl.Collator("ko", { numeric: true });
    return [...items.values()]
      .filter((item) => item.image || item.uploaded)
      .sort((first, second) => byName.compare(first.name, second.name));
  }

  return { call, show, catalog };
})();

document.addEventListener("DOMContentLoaded", async () => {
  const listing = document.getElementById("ornament-catalog");
  if (!listing) return;
  const status = document.getElementById("catalog-status");
  try {
    const catalog = await MintOrnaments.catalog();
    if (!catalog.length) {
      status.textContent = "아직 등록된 장식이 없어요.";
      return;
    }

    const more = document.createElement("button");
    more.type = "button";
    more.className = "button secondary";
    more.textContent = "장식 더 보기";
    status.after(more);

    let visible = 0;
    function showNext() {
    for (const ornament of catalog.slice(visible, visible + 24)) {
      const link = document.createElement("a");
      link.className = "button secondary";
      link.href = "./write.html?ornament=" + encodeURIComponent(ornament.id);
      const image = document.createElement("img");
      image.alt = "";
      image.width = 72;
      image.height = 72;
      image.style.objectFit = "contain";
      MintOrnaments.show(image, ornament);
      const label = document.createElement("span");
      label.textContent = ornament.name;
      link.append(image, label);
      listing.append(link);
    }
      visible = listing.children.length;
      more.hidden = visible >= catalog.length;
    }
    more.addEventListener("click", showNext);
    status.textContent = "";
    showNext();
  } catch (error) {
    status.textContent = error.message;
  }
});
