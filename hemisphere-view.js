"use strict";

window.FoviHemisphereView = (() => {
  // Positive camera z points into the scene. The observer is on negative z,
  // outside the open rim, so ray endpoints recede behind the camera at the origin.
  const defaultView={yaw:-.45,pitch:.30};
  function perspective(view,width,height){
    const cy=Math.cos(view.yaw),sy=Math.sin(view.yaw),cp=Math.cos(view.pitch),sp=Math.sin(view.pitch);
    const focal=width*.36*3;
    const inverse=([x,y,z])=>[cy*x+sy*sp*y-sy*cp*z,cp*y+sp*z,sy*x-cy*sp*y+cy*cp*z];
    const eye=inverse([0,0,-3]);eye[2]+=.4;
    function project(v){
      const z0=v[2]-.4,x=v[0]*cy+z0*sy,z=-v[0]*sy+z0*cy,y=v[1]*cp-z*sp;
      const depth=3+v[1]*sp+z*cp,scale=focal/depth;
      return [width*.5+scale*x,height*.5+scale*y,depth];
    }
    function ray(x,y){return inverse([(x-width*.5)/focal,(y-height*.5)/focal,1]);}
    return {project,eye,ray};
  }
  function projector(view,width,height){return perspective(view,width,height).project;}
  function draw(ctx,width,height,view,samples,boundary,matrix,side){
    const screen=projector(view,width,height);
    const point=(radius,angle)=>[Math.sin(radius)*Math.cos(angle),Math.sin(radius)*Math.sin(angle),Math.cos(radius)];
    const path=points=>{ctx.beginPath();points.forEach((p,i)=>{const q=screen(p);if(i===0)ctx.moveTo(q[0],q[1]);else ctx.lineTo(q[0],q[1]);});};
    function line(points,color,lineWidth=1){path(points);ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.stroke();}
    ctx.fillStyle="#f3f6fb";ctx.fillRect(0,0,width,height);
    const faces=[];
    for(let ring=0;ring<18;ring++)for(let segment=0;segment<72;segment++){
      const a=ring*Math.PI/36,b=(ring+1)*Math.PI/36,u=segment*Math.PI/36,v=(segment+1)*Math.PI/36;
      const vertices=[point(a,u),point(b,u),point(b,v),point(a,v)];
      faces.push({vertices,depth:vertices.reduce((sum,p)=>sum+screen(p)[2],0)/4,ring});
    }
    faces.sort((a,b)=>b.depth-a.depth);
    for(const face of faces){
      path(face.vertices);ctx.closePath();
      ctx.fillStyle=`hsl(216 25% ${88+face.ring/18*8}%)`;ctx.fill();
    }
    for(let ring=1;ring<=6;ring++)line(Array.from({length:145},(_,i)=>point(ring*Math.PI/12,i*Math.PI/72)),ring===6?"#afbed2":"#d0dbea",ring===6?1.7:.65);
    for(let k=0;k<12;k++)line(Array.from({length:73},(_,i)=>point(i*Math.PI/144,k*Math.PI/6)),"#d0dbea",.65);
    line(boundary,"#2458d3",1.2);
    const projected=samples.map(sample=>({sample,p:screen(sample.ray)})).sort((a,b)=>b.p[2]-a.p[2]);
    for(const {sample,p} of projected){
      ctx.fillStyle=sample.pixel.valid?"#2458d3":"#aebace";ctx.globalAlpha=sample.pixel.valid?.55:.25;
      const size=(side===128?.8:1.25)*3/p[2];ctx.fillRect(p[0]-size/2,p[1]-size/2,size,size);
    }
    ctx.globalAlpha=1;
    for(const index of [0,30,60,90])line([[0,0,0],boundary[index]],"#89a9dd88",.8);
    // Solid camera housing gives the foreground an unambiguous depth cue.
    const body=[[-.075,-.05,-.13],[.075,-.05,-.13],[.075,.05,-.13],[-.075,.05,-.13],[-.075,-.05,.015],[.075,-.05,.015],[.075,.05,.015],[-.075,.05,.015]];
    const transformed=body.map(p=>matrix.map(a=>a[0]*p[0]+a[1]*p[1]+a[2]*p[2]));
    const housing=[[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].map(indices=>indices.map(i=>transformed[i]));
    housing.sort((a,b)=>b.reduce((sum,p)=>sum+screen(p)[2],0)-a.reduce((sum,p)=>sum+screen(p)[2],0));
    for(const face of housing){path(face);ctx.closePath();ctx.fillStyle="#29364b";ctx.fill();ctx.strokeStyle="#8fa5c7";ctx.lineWidth=.8;ctx.stroke();}
    const lens=Array.from({length:33},(_,i)=>{const p=[.045*Math.cos(i*Math.PI/16),.045*Math.sin(i*Math.PI/16),.055];return matrix.map(a=>a[0]*p[0]+a[1]*p[1]+a[2]*p[2]);});
    line(lens,"#5d95ed",1.6);
    const camera=screen([0,0,0]);ctx.font="10px Arial";ctx.fillStyle="#4a5c78";ctx.textAlign="center";ctx.fillText("camera",camera[0],camera[1]+25);ctx.textAlign="start";
    ctx.font="9px Arial";ctx.fillStyle="#617188";ctx.fillText("Inside the viewing hemisphere",12,18);
  }
  return {defaultView,perspective,projector,draw};
})();
