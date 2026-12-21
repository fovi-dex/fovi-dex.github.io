"use strict";

(() => {
  const $=id=>document.getElementById(id);
  const {camera,paperFraction,center,fov,project,nativeDirection}=window.FoviCameraGeometry;
  const {colors,lattice}=window.FoviSamplingSphere;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
  const fovDegrees=fov*180/Math.PI,slider=$("foveation");
  const annotations=!document.documentElement.classList.contains("sampling-capture");
  const imagesOnly=document.documentElement.classList.contains("sampling-images");
  const handFixation=[675,305];
  const keyframes=[[0,center],[.75,center],[4.25,handFixation],[6,handFixation]];
  const state={mode:"foveated",fraction:paperFraction,side:128,fixation:[...center],samples:[],fov:fovDegrees,visible:0,selected:[40,114],showGrid:!imagesOnly,duration:keyframes.at(-1)[0],playing:false};
  window.foviSampling=state;
  // UI values use angular degrees; the shared sampler retains its normalized API.
  slider.min=Math.floor((-4.2+Math.log10(fovDegrees))*1000)/1000;
  slider.max=Math.ceil((1.8+Math.log10(fovDegrees))*1000)/1000;
  slider.value=Math.log10(paperFraction*fovDegrees);
  const image=new Image(),scratch=document.createElement("canvas"),highres=document.createElement("canvas");
  highres.width=$("sample-camera").width;highres.height=$("sample-camera").height;
  let sampler,pooled,sphere,grid,boundary,pending=false,sweepFrame=0;
  image.addEventListener("load",()=>{
    scratch.width=image.naturalWidth;scratch.height=image.naturalHeight;
    const ctx=scratch.getContext("2d",{willReadFrequently:true});ctx.drawImage(image,0,0);
    const source=ctx.getImageData(0,0,scratch.width,scratch.height);
    sampler=window.FoviRetinalSampler.create(source);
    if($("lens-lab"))window.FoviLensComparison.init(sampler,scratch);
    sphere=window.FoviSamplingSphere.create($("sample-sphere"),source,annotations);
    const baseline=highres.getContext("2d");baseline.imageSmoothingQuality="high";
    baseline.drawImage(image,0,0,highres.width,highres.height);update();
  });
  image.addEventListener("error",()=>{throw new Error("Sampling scene could not be loaded");});
  image.src=window.FoviLoading.asset("assets/grasp-scene.png");
  function build(){
    const fraction=state.mode==="foveated"?state.fraction:1000;
    pooled=sampler.render(state.side,fraction,state.fixation);
    state.samples=pooled.samples;state.visible=pooled.visible;
    grid=lattice(pooled.samples,state.side);
    boundary=Array.from({length:241},(_,i)=>{
      const angle=i*Math.PI/120,d=nativeDirection(Math.cos(angle),Math.sin(angle),fraction);
      return pooled.matrix.map(row=>dot(row,[d[0],-d[1],-d[2]]));
    });
  }
  function selectedSample(){return grid.slots[state.selected[0]*state.side+state.selected[1]];}
  function drawCamera(){
    const canvas=$("sample-camera"),ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
    const xy=p=>[(p.x+.5)/camera.width*w,(p.y+.5)/camera.height*h];
    ctx.drawImage(highres,0,0);
    if(state.showGrid){
      ctx.lineWidth=.65;ctx.strokeStyle=colors.grid;ctx.beginPath();
      for(const [a,b] of grid.lines){
        if(!a.pixel.valid||!b.pixel.valid)continue;
        ctx.moveTo(...xy(a.pixel));ctx.lineTo(...xy(b.pixel));
      }
      ctx.stroke();
    }
    if(!imagesOnly){
      ctx.lineWidth=1.4;ctx.strokeStyle="#92b8ff";ctx.beginPath();let started=false;
      for(const ray of boundary){
        const p=project(ray);if(!p.valid){started=false;continue;}
        if(started)ctx.lineTo(...xy(p));else ctx.moveTo(...xy(p));started=true;
      }
      ctx.stroke();
    }
    const [x,y]=xy({x:state.fixation[0],y:state.fixation[1]});
    ctx.strokeStyle="#fff";ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,6,0,2*Math.PI);ctx.moveTo(x-11,y);ctx.lineTo(x+11,y);ctx.moveTo(x,y-11);ctx.lineTo(x,y+11);ctx.stroke();
    const selected=selectedSample();
    if(annotations&&selected?.pixel.valid){
      const p=xy(selected.pixel);ctx.beginPath();ctx.arc(...p,4,0,2*Math.PI);
      ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle=colors.selected;ctx.lineWidth=1.7;ctx.stroke();
    }
  }
  function drawSelection(){
    const canvas=$("sample-selection"),ctx=canvas.getContext("2d"),scale=canvas.width/state.side;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if(!annotations)return;
    const [row,col]=state.selected,x=(col+.5)*scale,y=(row+.5)*scale;
    ctx.strokeStyle=colors.selected;ctx.lineWidth=2;ctx.strokeRect(x-5,y-5,10,10);
    const sample=selectedSample();
    const status=!sample?"Outside circular field":sample.pixel.valid?"Inside camera":"Outside camera → black";
    $("sampling-selected").textContent=`Pixel (${col}, ${row}) · ${status}`;
  }
  function drawViews(){
    if(!pooled)return;
    drawCamera();drawSelection();
    if(!imagesOnly)sphere.draw(pooled,grid,boundary,annotations?selectedSample():null);
  }
  function update(){
    if(!sampler)return;
    build();drawViews();
    $("sample-native").getContext("2d").putImageData(new ImageData(pooled.data,state.side,state.side),0,0);
    $("foveation-value").textContent=((state.mode==="foveated"?state.fraction:1000)*fovDegrees).toPrecision(4);
    $("active-view-label").textContent=state.mode==="foveated"?"Foveated active":"Uniform active";
    $("sampling-visible").textContent=`${(100*state.visible/state.samples.length).toFixed(1)}% of sample centers inside camera`;
    state.ready=true;window.FoviLoading.done("sampling");
  }
  function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;update();});}
  function stopSweep(){
    cancelAnimationFrame(sweepFrame);state.playing=false;$("sampling-sweep").textContent="Play gaze sweep";
    $("sampling-stage").textContent="One grid, three views";
  }
  function syncControls(){
    slider.value=Math.log10(state.fraction*fovDegrees);slider.disabled=state.mode==="uniform";
    $("sampling-grid").checked=state.showGrid;
    document.querySelectorAll("[data-sampling]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.sampling===state.mode));
  }
  slider.addEventListener("input",()=>{stopSweep();state.fraction=10**Number(slider.value)/fovDegrees;schedule();});
  document.querySelectorAll("[data-sampling]").forEach(button=>button.addEventListener("click",()=>{
    stopSweep();state.mode=button.dataset.sampling;syncControls();schedule();
  }));
  $("sampling-reset").addEventListener("click",()=>{
    stopSweep();state.mode="foveated";state.fraction=paperFraction;state.fixation=[...center];state.selected=[40,114];state.showGrid=!imagesOnly;
    sphere.reset();syncControls();schedule();
  });
  $("sampling-grid").addEventListener("change",()=>{state.showGrid=$("sampling-grid").checked;drawCamera();});
  function bindDrag(canvas,move){
    let last=null;
    canvas.addEventListener("pointerdown",e=>{stopSweep();last=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);move(e,0,0);});
    canvas.addEventListener("pointermove",e=>{if(!last)return;move(e,e.clientX-last[0],e.clientY-last[1]);last=[e.clientX,e.clientY];});
    for(const name of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(name,()=>{last=null;});
  }
  const steps={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  bindDrag($("sample-camera"),e=>{
    const box=$("sample-camera").getBoundingClientRect();
    state.fixation=[clamp((e.clientX-box.x)/box.width,.001,.999)*camera.width-.5,clamp((e.clientY-box.y)/box.height,.001,.999)*camera.height-.5];schedule();
  });
  $("sample-camera").addEventListener("keydown",e=>{
    if(e.key==="Home")state.fixation=[...center];
    else if(steps[e.key])state.fixation=state.fixation.map((x,i)=>clamp(x+20*steps[e.key][i],0,(i===0?camera.width:camera.height)-1));
    else return;
    e.preventDefault();stopSweep();schedule();
  });
  bindDrag($("sample-sphere"),(e,dx,dy)=>{
    sphere.view.yaw=clamp(sphere.view.yaw+dx*.006,-.9,.9);sphere.view.pitch=clamp(sphere.view.pitch+dy*.006,-.65,.65);drawViews();
  });
  $("sphere-reset").addEventListener("click",()=>{sphere.reset();drawViews();});
  $("sample-sphere").addEventListener("keydown",e=>{
    if(e.key==="Home")sphere.reset();
    else if(steps[e.key]){sphere.view.yaw=clamp(sphere.view.yaw+steps[e.key][0]*.08,-.9,.9);sphere.view.pitch=clamp(sphere.view.pitch+steps[e.key][1]*.08,-.65,.65);}
    else return;
    e.preventDefault();stopSweep();drawViews();
  });
  $("sample-native").addEventListener("pointermove",e=>{
    if(state.playing)return;
    const box=$("sample-native").getBoundingClientRect();
    state.selected=[clamp(Math.floor((e.clientY-box.y)/box.height*state.side),0,state.side-1),clamp(Math.floor((e.clientX-box.x)/box.width*state.side),0,state.side-1)];drawViews();
  });
  $("sample-native").addEventListener("keydown",e=>{
    if(!steps[e.key])return;
    e.preventDefault();stopSweep();state.selected=state.selected.map((x,i)=>clamp(x+steps[e.key][1-i],0,state.side-1));drawViews();
  });
  // Deterministic frames use the same live rendering path as manual gaze changes.
  state.renderFrame=time=>{
    if(!sampler)throw new Error("Sampling viewer is not ready");
    if(!Number.isFinite(time))throw new Error("Frame time must be finite seconds");
    const t=clamp(time,0,state.duration);
    let index=1;while(index<keyframes.length-1&&t>keyframes[index][0])index++;
    const [ta,a]=keyframes[index-1],[tb,b]=keyframes[index],p=(t-ta)/(tb-ta),ease=p*p*(3-2*p);
    state.mode="foveated";state.fraction=paperFraction;state.showGrid=!imagesOnly;state.selected=[40,114];sphere.reset();
    state.fixation=a.map((value,i)=>value+(b[i]-value)*ease);syncControls();update();
    $("sampling-stage").textContent=t<.75?"Start at image center":t<4.25?"Move gaze to the hand":"Fixate the grasp";
  };
  $("sampling-sweep").addEventListener("click",()=>{
    if(state.playing){stopSweep();return;}
    state.playing=true;$("sampling-sweep").textContent="Stop gaze sweep";
    const start=performance.now();
    function tick(now){
      const t=(now-start)/1000;state.renderFrame(t);
      if(t<state.duration)sweepFrame=requestAnimationFrame(tick);
      else{state.playing=false;$("sampling-sweep").textContent="Play gaze sweep";}
    }
    sweepFrame=requestAnimationFrame(tick);
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&state.playing)stopSweep();});
  new IntersectionObserver(entries=>{if(!entries[0].isIntersecting&&state.playing)stopSweep();}).observe($("sample-camera"));
})();
