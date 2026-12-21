"use strict";

window.FoviLensComparison = (() => {
  const {camera,project,paperFraction} = window.FoviCameraGeometry;
  function fixedGrid(fixation) {
    // Project the unrotated rays and translate the pattern in image space.
    const shifted = {...camera, cx:fixation[0], cy:fixation[1]};
    return (_,local)=>project(local,shifted);
  }
  function init(sampler,source) {
    const $ = id=>document.getElementById(id);
    const trigger=$("calibration"), panel=$("lens-lab"), image=$("lens-source");
    const ctx=image.getContext("2d"), side=$("lens-measured").width;
    const opticalAxis=[camera.cx,camera.cy];
    let gaze=[675,305], pending=false;
    function drawGrid(view,color,dashed) {
      const {lines}=window.FoviSamplingSphere.lattice(view.samples,side);
      ctx.save();
      ctx.beginPath();
      let last=null;
      for (const [{pixel:a},{pixel:b}] of lines) {
        if (!a.valid || !b.valid) continue;
        if(a!==last)ctx.moveTo(a.x+.5,a.y+.5);
        ctx.lineTo(b.x+.5,b.y+.5);last=b;
      }
      if (dashed) ctx.setLineDash([22,13]);
      ctx.strokeStyle="#07142999";ctx.lineWidth=7;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=4.2;ctx.stroke();
      ctx.restore();
    }
    function render() {
      pending=false;
      if(panel.hidden)return;
      const measured=sampler.render(side,paperFraction,gaze);
      const fixed=sampler.render(side,paperFraction,gaze,fixedGrid(gaze));
      for(const [id,view] of [["lens-measured",measured],["lens-fixed",fixed]]) {
        $(id).getContext("2d").putImageData(new ImageData(view.data,side,side),0,0);
      }
      ctx.drawImage(source,0,0);
      ctx.fillStyle="#05101f3d";
      ctx.fillRect(0,0,image.width,image.height);
      drawGrid(measured,"#64ffe1",false);
      drawGrid(fixed,"#ffba61",true);
      ctx.beginPath();
      ctx.arc(gaze[0]+.5,gaze[1]+.5,20,0,Math.PI*2);
      ctx.strokeStyle="#05101f";ctx.lineWidth=12;ctx.stroke();
      ctx.strokeStyle="#fff";ctx.lineWidth=6;ctx.stroke();
      let largest=0;
      for(let i=0;i<measured.samples.length;i++) {
        const a=measured.samples[i].pixel,b=fixed.samples[i].pixel;
        if(a.valid && b.valid)largest=Math.max(largest,Math.hypot(a.x-b.x,a.y-b.y));
      }
      $("lens-error").textContent=Math.round(largest)+" px";
    }
    function schedule(){
      if(!pending){pending=true;requestAnimationFrame(render);}
    }
    function move(x,y){
      gaze=[Math.min(camera.width-1,Math.max(0,x)),Math.min(camera.height-1,Math.max(0,y))];
      schedule();
    }
    function drag(e){
      const bounds=image.getBoundingClientRect();
      move((e.clientX-bounds.left)*camera.width/bounds.width-.5,(e.clientY-bounds.top)*camera.height/bounds.height-.5);
    }
    image.addEventListener("pointerdown",e=>{image.setPointerCapture(e.pointerId);drag(e);});
    image.addEventListener("pointermove",e=>{if(image.hasPointerCapture(e.pointerId))drag(e);});
    image.addEventListener("keydown",e=>{
      const step={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
      if(e.key==="Home")move(...opticalAxis);
      else if(step)move(gaze[0]+20*step[0],gaze[1]+20*step[1]);
      else return;
      e.preventDefault();
    });
    $("lens-center").onclick=()=>move(...opticalAxis);
    const {width,height,fx,fy,cx,cy,k}=camera;
    const specs=[
      ["Source resolution",width+" × "+height],
      ["Focal lengths (x, y)",fx.toFixed(1)+", "+fy.toFixed(1)+" px"],
      ["Principal point (x, y)",cx.toFixed(1)+", "+cy.toFixed(1)+" px"],
      ["Radial coefficients (k₁–k₄)",k.map(v=>v.toFixed(7)).join(", ")]
    ];
    for(const [term,value] of specs){
      const dt=document.createElement("dt"),dd=document.createElement("dd");
      dt.textContent=term;dd.textContent=value;
      $("lens-values").querySelector("dl").append(dt,dd);
    }
    $("lens-more").onclick=()=>{
      const section=$("lens-values");
      section.hidden=!section.hidden;
      $("lens-more").setAttribute("aria-expanded",String(!section.hidden));
    };
    trigger?.addEventListener("click",schedule);
    schedule();
  }
  return {init,fixedGrid};
})();

// Activate the same view for links from Methods and for bookmarked URLs.
document.addEventListener("DOMContentLoaded",()=>{
  const open=()=>{if(location.hash==="#calibration")document.getElementById("calibration").click();};
  addEventListener("hashchange",open);
  document.querySelectorAll('a[href="#calibration"]').forEach(a=>a.addEventListener("click",open));
  open();
});
