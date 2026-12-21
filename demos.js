"use strict";
(() => {
  const demos = document.querySelectorAll("#code video");
  for (const video of demos) {
    const play = video.parentElement.querySelector("button");
    play.hidden = false;
    video.controls = false;
    play.addEventListener("click", async () => {
      try {
        await video.play();
        video.focus({preventScroll:true});
      } catch {
        video.controls = true;
        play.hidden = true;
      }
    });
    video.addEventListener("play", () => {
      video.controls = true;
      play.hidden = true;
      for (const other of demos) if (other !== video) other.pause();
    });
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (!entry.isIntersecting) entry.target.pause();
  });
  demos.forEach(video => observer.observe(video));

  function enableCopy(buttonId, sourceId, statusId, label) {
    const button = document.getElementById(buttonId);
    const source = document.getElementById(sourceId);
    const status = document.getElementById(statusId);
    const original = button.textContent;
    button.hidden = false;
    let reset;
    button.addEventListener("click", async () => {
      clearTimeout(reset);
      try {
        await navigator.clipboard.writeText(source.textContent);
        button.textContent = "Copied ✓";
        status.textContent = label + " copied.";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(source);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = "Text selected";
        status.textContent = label + " selected. Use your device’s copy action.";
      }
      reset = setTimeout(() => {
        button.textContent = original;
        status.textContent = "";
      }, 3000);
    });
  }
  enableCopy("copy-stereo", "stereo-command", "copy-status", "Command");
  enableCopy("copy-citation", "bibtex", "citation-status", "Citation");
})();
