"use strict";

// The observer looks through the open rim, past the fixed camera, into the image.
// Sampling geometry comes from the same rays as the policy image.
window.FoviSamplingSphere = (() => {
  const {camera,project,unproject}=window.FoviCameraGeometry;
  const dark=typeof document!=="undefined" && document.documentElement.classList.contains("night");
  const colors=dark?{grid:"#88cdff",camera:"#62f5cb",masked:"#9ba6b5",selected:"#ffb250"}:{grid:"#2458d3",camera:"#167d72",masked:"#9ba6b5",selected:"#d47b00"};
  const {perspective,projector}=window.FoviHemisphereView;
  const defaultView={yaw:-.55,pitch:.35};
  const rimZ=Math.cos(camera.limit);
  function lattice(samples,side){
    const slots=new Array(side*side);
    for(const sample of samples)slots[sample.row*side+sample.col]=sample;
    const lines=[],step=side/8;
    for(let fixed=step/2;fixed<side;fixed+=step){
      for(const transpose of [false,true]){
        let previous=null;
        for(let moving=0;moving<side;moving++){
          const sample=slots[transpose?moving*side+fixed:fixed*side+moving];
          if(previous&&sample)lines.push([previous,sample]);
          previous=sample;
        }
      }
    }
    return {slots,lines,nodes:samples.filter(s=>s.row%step===step/2&&s.col%step===step/2)};
  }
  function intersectHemisphere(eye,ray){
    const a=ray.reduce((sum,v)=>sum+v*v,0),b=eye.reduce((sum,v,i)=>sum+v*ray[i],0);
    const c=eye.reduce((sum,v)=>sum+v*v,0)-1,discriminant=b*b-a*c;
    if(discriminant<0)return null;
    const root=Math.sqrt(discriminant),depths=[(-b-root)/a,(-b+root)/a];
    for(let index=0;index<depths.length;index++){
      const depth=depths[index],point=eye.map((v,i)=>v+depth*ray[i]);
      // The small extension beyond a hemisphere retains the calibrated corner rays.
      if(depth>0&&point[2]>=rimZ)return {point,depth,inside:index===1};
    }
    return null;
  }
  function create(canvas,source,showLabels=true){
    const ctx=canvas.getContext("2d"),view={...defaultView};
    const background=document.createElement("canvas");
    background.width=canvas.width;background.height=canvas.height;
    function direction(longitude,latitude){
      return [Math.sin(longitude)*Math.cos(latitude),Math.sin(latitude),Math.cos(longitude)*Math.cos(latitude)];
    }
    // Fixed camera texture and footprint; gaze never changes this surface.
    const footprint=[];
    for(const [a,b] of [
      [[-.5,-.5],[camera.width-.500001,-.5]],
      [[camera.width-.500001,-.5],[camera.width-.500001,camera.height-.500001]],
      [[camera.width-.500001,camera.height-.500001],[-.5,camera.height-.500001]],
      [[-.5,camera.height-.500001],[-.5,-.5]],
    ])for(let i=0;i<=80;i++)footprint.push(unproject(a[0]+(b[0]-a[0])*i/80,a[1]+(b[1]-a[1])*i/80));
    let screen,depths,cacheKey=null;
    function visible(ray){
      const p=screen(ray),col=Math.round(p[0]),row=Math.round(p[1]);
      return col>=0&&col<canvas.width&&row>=0&&row<canvas.height&&p[2]<=depths[row*canvas.width+col]+.035;
    }
    function path(context,points){
      context.beginPath();points.forEach((point,i)=>{const p=screen(point);if(i)context.lineTo(p[0],p[1]);else context.moveTo(p[0],p[1]);});
    }
    function curve(context,points,color,width,dash=[]){
      for(let i=1;i<points.length;i++){
        const front=visible(points[i-1])&&visible(points[i]);
        context.globalAlpha=front?1:.20;context.setLineDash(front?dash:[3,4]);
        path(context,[points[i-1],points[i]]);context.strokeStyle=color;context.lineWidth=width;context.stroke();
      }
      context.globalAlpha=1;context.setLineDash([]);
    }
    function backdrop(){
      const key=`${view.yaw}/${view.pitch}`;
      if(key===cacheKey)return;
      cacheKey=key;
      const projection=perspective(view,canvas.width,canvas.height);screen=projection.project;
      const b=background.getContext("2d"),raster=b.createImageData(canvas.width,canvas.height);
      depths=new Float32Array(canvas.width*canvas.height);depths.fill(Infinity);
      if(!dark)raster.data.fill(255);
      // Paint the inner surface reached through the opening. A retained near-side
      // intersection is the bowl's exterior and correctly occludes the interior.
      for(let row=0;row<canvas.height;row++)for(let col=0;col<canvas.width;col++){
        const hit=intersectHemisphere(projection.eye,projection.ray(col+.5,row+.5));
        if(!hit)continue;
        depths[row*canvas.width+col]=hit.depth;
        const pixel=project(hit.point);
        const offset=4*(row*canvas.width+col);
        raster.data[offset+3]=255;
        if(hit.inside&&pixel.valid){
          const x=Math.min(source.width-1,Math.floor((pixel.x+.5)/camera.width*source.width));
          const y=Math.min(source.height-1,Math.floor((pixel.y+.5)/camera.height*source.height));
          const sourceOffset=4*(y*source.width+x);
          const opacity=source.data[sourceOffset+3]/255;
          for(let k=0;k<3;k++)raster.data[offset+k]=dark?source.data[sourceOffset+k]*.68:opacity*(source.data[sourceOffset+k]*.48+255*.52)+(1-opacity)*[236,240,245][k];
        }else{
          const shade=hit.inside?1-.09*Math.max(0,hit.point[2]):.91;
          for(let k=0;k<3;k++)raster.data[offset+k]=(dark?[22,46,77]:[236,240,245])[k]*shade;
        }
      }
      b.putImageData(raster,0,0);
      for(let lat=-60;lat<=60;lat+=30)curve(b,Array.from({length:65},(_,i)=>direction(-Math.PI/2+i*Math.PI/64,lat*Math.PI/180)),dark?"#86bfee66":"#c0cbd7",.7);
      for(let lon=-60;lon<=60;lon+=30)curve(b,Array.from({length:61},(_,i)=>direction(lon*Math.PI/180,-Math.PI/2+i*Math.PI/60)),dark?"#86bfee66":"#c0cbd7",.7);
      const rim=Array.from({length:241},(_,i)=>[Math.sin(camera.limit)*Math.cos(i*Math.PI/120),Math.sin(camera.limit)*Math.sin(i*Math.PI/120),rimZ]);
      curve(b,rim,"#a8b6c8",2.2);
      curve(b,footprint,colors.camera,2.4);
    }
    function drawCamera(){
      // Fixed housing: software gaze rotates the sample grid, never this camera.
      const body=[[-.12,-.085,-.30],[.12,-.085,-.30],[.12,.085,-.30],[-.12,.085,-.30],[-.12,-.085,-.14],[.12,-.085,-.14],[.12,.085,-.14],[-.12,.085,-.14]];
      const faces=[[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].map((indices,index)=>({points:indices.map(i=>body[i]),color:["#263b50","#243b4f","#506c80","#344e63","#20364b","#466276"][index]}));
      const ring=(z,radius)=>Array.from({length:33},(_,i)=>[radius*Math.cos(i*Math.PI/16),radius*Math.sin(i*Math.PI/16),z]);
      const rear=ring(-.14,.066),front=ring(.015,.066);
      for(let i=0;i<32;i++)faces.push({points:[rear[i],rear[i+1],front[i+1],front[i]],color:"#3b6570"});
      faces.push({points:front,color:"#1e8893"});
      faces.sort((a,b)=>b.points.reduce((sum,p)=>sum+screen(p)[2],0)/b.points.length-a.points.reduce((sum,p)=>sum+screen(p)[2],0)/a.points.length);
      for(const face of faces){
        path(ctx,face.points);ctx.closePath();ctx.fillStyle=face.color;ctx.fill();ctx.strokeStyle="#bed1dc";ctx.lineWidth=.65;ctx.stroke();
      }
      if(!showLabels)return;
      const p=screen([0,.085,-.30]);
      ctx.font="600 16px Arial";ctx.textAlign="center";
      ctx.fillStyle=dark?"#071522f2":"#fffffff2";ctx.beginPath();ctx.roundRect(p[0]-61,p[1]+9,122,27,5);ctx.fill();
      ctx.fillStyle=dark?"#daeaff":"#243b4f";ctx.fillText("Fixed camera",p[0],p[1]+28);ctx.textAlign="start";
    }
    function draw(result,grid,boundary,selected){
      backdrop();ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(background,0,0);
      for(const [a,b] of grid.lines){
        const valid=a.pixel.valid&&b.pixel.valid;
        curve(ctx,[a.ray,b.ray],valid?colors.grid:colors.masked,valid?1.05:.9,valid?[]:[3,3]);
      }
      curve(ctx,boundary,colors.grid,2.2);
      for(const sample of grid.nodes){
        const p=screen(sample.ray);ctx.globalAlpha=visible(sample.ray)?1:.24;
        ctx.fillStyle=sample.pixel.valid?colors.grid:colors.masked;ctx.beginPath();ctx.arc(p[0],p[1],1.8,0,Math.PI*2);ctx.fill();
      }
      ctx.globalAlpha=1;
      const gaze=result.matrix.map(row=>row[2]),g=screen(gaze);
      ctx.beginPath();ctx.arc(g[0],g[1],5,0,Math.PI*2);ctx.fillStyle="#fff";ctx.fill();ctx.strokeStyle=colors.grid;ctx.lineWidth=2.4;ctx.stroke();
      if(selected){
        const p=screen(selected.ray);
        ctx.beginPath();ctx.arc(p[0],p[1],6,0,Math.PI*2);ctx.strokeStyle=colors.selected;ctx.lineWidth=2.6;ctx.stroke();
      }
      drawCamera();
    }
    function reset(){Object.assign(view,defaultView);}
    return {view,draw,reset,projector:ray=>screen(ray)};
  }
  return {create,lattice,projector,intersectHemisphere,defaultView,colors};
})();
