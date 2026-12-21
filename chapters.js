"use strict";

// Each short film is independent of the main player. Keep explicit pauses
// when a viewer switches panels or leaves the page and comes back.
(() => {
  const main = document.getElementById("explainer-video");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const refresh = [];
  for (const video of document.querySelectorAll("[data-loop]")) {
    const toggle = document.querySelector('.motion[aria-controls="' + video.id + '"]');
    const playLabel = toggle?.getAttribute("aria-label");
    let visible = false, pausedByUser = false, autoPause = false;
    function sync() {
      video.loop = !motion.matches;
      if (!visible || document.hidden || video.hidden || !main.paused) {
        if (!video.paused) {
          autoPause = true;
          video.pause();
        }
      } else if (!motion.matches && !pausedByUser && video.muted && window.FoviLoading.ready) {
        video.play().catch(() => {});
      }
    }
    function label() {
      if (toggle) toggle.setAttribute("aria-label", video.paused ? playLabel : playLabel.replace(/^Play/, "Pause"));
    }
    video.addEventListener("pause", () => {
      if (!autoPause) pausedByUser = true;
      autoPause = false;
      label();
    });
    video.addEventListener("play", () => {
      main.pause();
      pausedByUser = false;
      label();
    });
    toggle?.addEventListener("click", () => {
      if (video.paused) video.play().catch(label);
      else video.pause();
    });
    new IntersectionObserver(entries => {
      visible = entries.at(-1).intersectionRatio >= .28;
      sync();
    }, { threshold: .28 }).observe(video);
    motion.addEventListener("change", () => {
      if (motion.matches && !video.paused) {
        autoPause = true;
        video.pause();
      }
      sync();
    });
    refresh.push(sync);
  }
  const syncAll = () => refresh.forEach(sync => sync());
  addEventListener("fovi:ready", syncAll);
  document.addEventListener("visibilitychange", syncAll);
  main.addEventListener("play", syncAll);
  main.addEventListener("pause", syncAll);
  for (const group of document.querySelectorAll(".view-switch")) {
    const buttons = group.querySelectorAll("button");
    for (const button of buttons) {
      button.setAttribute("aria-controls", button.dataset.swap);
      button.addEventListener("click", () => {
        for (const item of buttons) {
          item.setAttribute("aria-pressed", String(item === button));
          document.getElementById(item.dataset.swap).hidden = item !== button;
        }
        syncAll();
      });
    }
  }
})();

// The camera sweeps in log CMF a. Track its position continuously, but
// mark a measured mean only at a stop, never between experiments.
(() => {
  const cursor = document.querySelector(".sweep-cursor");
  if (!cursor) return;
  const video = document.querySelector(".sweep-copy video");
  // Native controls cover both the dial and the score on small screens.
  const slider = document.querySelector(".sweep-film input");
  video.controls = false;
  document.querySelector(".sweep-film button").hidden = false;
  video.addEventListener("loadedmetadata", () => {
    slider.max = video.duration;
    slider.hidden = false;
  });
  slider.addEventListener("input", () => {
    video.pause();
    video.currentTime = slider.valueAsNumber;
  });
  const stops = JSON.parse(cursor.dataset.stops);
  const travel = Number(cursor.dataset.travel);
  const marker = cursor.querySelector("g");
  const line = marker.querySelector("line");
  const ring = marker.querySelector("circle");
  function draw(seconds) {
    slider.value = seconds;
    const frame = Math.floor(seconds * 30 + 0.0001);
    const i = stops.findLastIndex(stop => frame >= stop.start);
    const stop = stops[i];
    const next = stops[(i + 1) % stops.length];
    const hold = frame < stop.end;
    const t = Math.max(0, Math.min(1, (frame - stop.end) / travel));
    const x = stop.x + (next.x - stop.x) * t * t * (3 - 2 * t);
    marker.setAttribute("transform", `translate(${x} 0)`);
    line.setAttribute("y1", hold ? stop.y + 11 : 62);
    ring.setAttribute("cy", stop.y);
    ring.style.display = hold ? "" : "none";
    cursor.dataset.stop = hold ? i : "";
    cursor.classList.toggle("best", hold && i === stops.length - 1);
  }
  // The poster shows the return to the best observed mean.
  draw(stops.at(-1).start / 30);
  video.addEventListener("seeked", () => draw(video.currentTime));
  if (video.requestVideoFrameCallback) {
    const sync = (_, frame) => {
      draw(frame.mediaTime);
      video.requestVideoFrameCallback(sync);
    };
    video.requestVideoFrameCallback(sync);
  } else {
    video.addEventListener("timeupdate", () => draw(video.currentTime));
  }
})();
