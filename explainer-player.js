"use strict";

(() => {
  const video=document.getElementById("explainer-video");
  const play=document.getElementById("explainer-play");
  const status=document.getElementById("explainer-status");
  const film=video.closest("figure");
  const intro=film.querySelector(".film-intro");
  // Let visitors read Figure 1 until they choose to start the movie.
  async function start(){
    status.hidden=true;
    video.muted=false;
    try{if(video.ended)video.currentTime=0;await video.play();}
    catch(error){if(error.name==="AbortError")return;status.textContent="The film could not start. Use the download link or reload to retry.";status.hidden=false;}
  }
  play.addEventListener("click",start);
  intro.addEventListener("click",start);
  const chapters = [...film.querySelectorAll("[data-seek]")];
  // Simple static preview servers may not implement byte ranges. Use a local
  // object URL only when a visitor actually requests a non-seekable chapter.
  let localFilm, requested;
  async function seekChapter(){
    const target=requested;
    if(target==null)return;
    if(target>0 && (!video.seekable.length || video.seekable.end(video.seekable.length-1)<target)){
      if(video.src.startsWith("blob:"))return;
      try {
        localFilm ??= fetch(video.currentSrc).then(response=>{
          if(!response.ok)throw Error(response.status);
          return response.blob();
        }).then(blob=>URL.createObjectURL(blob));
        const url=await localFilm;
        if(target!==requested||video.src===url)return;
        if(document.hidden || film.getBoundingClientRect().bottom <= 0) {
          requested=null;
          return;
        }
        video.src=url;
        video.currentTime=target;
        start();
      }catch{
        localFilm=null;
        status.textContent="Chapter unavailable. Try again or download the film.";
        status.hidden=false;
      }
    }else {
      video.currentTime=target;
      requested=null;
    }
  }
  video.addEventListener("loadedmetadata",seekChapter);
  chapters.forEach(button=>button.addEventListener("click",()=>{
    requested=Number(button.dataset.seek);
    if(video.readyState)seekChapter();
    else video.currentTime=requested;
    start();
    film.scrollIntoView({block:"start",behavior:"instant"});
  }));
  video.addEventListener("timeupdate",()=>{
    const current=chapters.filter(b=>Number(b.dataset.seek)<=video.currentTime).at(-1);
    for(const button of chapters) {
      if(button===current) button.setAttribute("aria-current","time");
      else button.removeAttribute("aria-current");
    }
  });
  document.querySelector('.hero-actions a[href="#opening"]').addEventListener("click",start);
  video.addEventListener("play",()=>{
    const opening=film.classList.contains("awaiting-play");
    film.classList.remove("awaiting-play");
    if(opening) film.scrollIntoView({block:"start",behavior:"instant"});
    play.hidden=true;
    play.textContent="▷ Resume the film";
  });
  video.addEventListener("pause",()=>{play.hidden=false;});
  video.addEventListener("ended",()=>{play.hidden=false;play.textContent="Replay the film ↺";});
  video.addEventListener("error",()=>{status.textContent="The film could not load. Reload or use the download link.";status.hidden=false;});
  const scale=document.getElementById("scale-video");
  const reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
  let inView=false;
  let userPaused=false;
  function updateScale(){
    scale.loop=!reducedMotion.matches;
    if(!inView||document.hidden){
      scale.pause();
    }else if(!userPaused&&scale.muted&&!reducedMotion.matches&&video.paused){
      // Native controls remain available if the browser blocks autoplay.
      scale.play().catch(()=>{});
    }
  }
  scale.addEventListener("play",()=>{
    userPaused=false;
    video.pause();
  });
  scale.addEventListener("pause",()=>{
    if(inView&&!document.hidden)userPaused=true;
  });
  video.addEventListener("play",()=>scale.pause());
  new IntersectionObserver(entries=>{
    inView=entries.at(-1).intersectionRatio>=.35;
    updateScale();
  },{threshold:.35}).observe(scale);
  reducedMotion.addEventListener("change",updateScale);
  new IntersectionObserver(entries=>{
    if(entries.at(-1).intersectionRatio<.12)video.pause();
  },{threshold:.12}).observe(video);
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden)video.pause();
    updateScale();
  });
  addEventListener("pagehide",()=>{video.pause();scale.pause();});
})();
