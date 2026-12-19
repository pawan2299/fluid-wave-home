window.FluidDots=(function(){
  var COLS=68,ROWS=38,TOTAL=COLS*ROWS;
  var canvas=null,ctx=null,w=1280,h=720,dpr=1,rafId=null,running=false;
  var curH=new Float32Array(TOTAL),prevH=new Float32Array(TOTAL),nextH=new Float32Array(TOTAL);
  var pixCur=new Float32Array(TOTAL),pixPrev=new Float32Array(TOTAL),pixTarget=new Float32Array(TOTAL);
  var colCur=[255,59,78],colTarget=[255,59,78];
  var morphProgress=1.0,morphDir=1,simTime=0,waveCalmness=0.85,dotGlow=1.0;

  function sampleIconMask(kind,nx,ny){
    if(kind==='youtube'){
      var rx=Math.abs(nx)-0.52,ry=Math.abs(ny)-0.30;
      var dBox=Math.sqrt(Math.max(rx,0)*Math.max(rx,0)+Math.max(ry,0)*Math.max(ry,0))+Math.min(Math.max(rx,ry),0)-0.24;
      if(dBox>0.0)return 0.0;
      var tx=nx+0.12;
      if(tx>0.0&&tx<0.38&&Math.abs(ny)<(0.38-tx)*0.64)return 0.0;
      return dBox<-0.05?1.0:0.65;
    }
    if(kind==='stremio'){
      var dDia=Math.abs(nx)*0.88+Math.abs(ny)*1.08-0.72;
      if(dDia>0.0)return 0.0;
      var cx=nx+0.10;
      if(cx>0.0&&cx<0.34&&Math.abs(ny)<(0.34-cx)*0.72)return 0.0;
      return dDia<-0.06?1.0:0.7;
    }
    if(kind==='netflix'){
      if(Math.abs(nx)>0.44||Math.abs(ny)>0.56)return 0.0;
      if((nx>=-0.42&&nx<=-0.18)||(nx>=0.18&&nx<=0.42)||Math.abs(ny-nx*1.32)<0.16)return 1.0;
      return 0.0;
    }
    if(kind==='prime'){
      var ay=ny-(nx*nx*0.48-0.12);
      var onArc=(nx>-0.62&&nx<0.56&&Math.abs(ay)<0.11);
      var head=(nx>0.36&&nx<0.66&&Math.abs(ny-0.02)<0.24&&(nx+Math.abs(ny-0.02)*0.9)<0.72);
      var topDot=(nx>-0.22&&nx<0.22&&ny<-0.18&&ny>-0.44&&Math.abs(nx)<(-0.18-ny)*1.1);
      return(onArc||head||topDot)?1.0:0.0;
    }
    if(kind==='spotify'){
      var r=Math.sqrt(nx*nx+ny*ny);
      if(r>0.62)return 0.0;
      var w1=Math.abs((ny+0.18)-nx*nx*0.28)<0.055&&Math.abs(nx)<0.38;
      var w2=Math.abs((ny-0.02)-nx*nx*0.26)<0.05&&Math.abs(nx)<0.32;
      var w3=Math.abs((ny-0.21)-nx*nx*0.24)<0.045&&Math.abs(nx)<0.24;
      if(w1||w2||w3)return 0.0;
      return r<0.56?1.0:0.65;
    }
    if(kind==='homebrew'){
      var dHex=Math.max(Math.abs(nx)*0.92,Math.abs(ny)*0.92,(Math.abs(nx)+Math.abs(ny))*0.68)-0.56;
      if(dHex>0.0)return 0.0;
      return(Math.abs(nx)<0.18&&Math.abs(ny)<0.18)?0.0:1.0;
    }
    if(kind==='media'){
      var r2=Math.sqrt(nx*nx+ny*ny);
      var px=nx+0.10;
      return((r2>0.44&&r2<0.60)||(px>0.0&&px<0.34&&Math.abs(ny)<(0.34-px)*0.72))?1.0:0.0;
    }
    var rc=Math.sqrt(nx*nx+ny*ny);
    var recDot=Math.sqrt((nx-0.52)*(nx-0.52)+(ny+0.44)*(ny+0.44))<0.10;
    return((rc>0.48&&rc<0.62)||(rc>0.22&&rc<0.34)||rc<0.11||recDot)?1.0:0.0;
  }

  function buildTargetGrid(kind){
    for(var y=0;y<ROWS;y++){
      for(var x=0;x<COLS;x++){
        var nx=((x+0.5)/COLS-0.5)*2.55;
        var ny=((y+0.5)/ROWS-0.40)*2.55;
        var idx=y*COLS+x;
        pixPrev[idx]=pixCur[idx];
        pixTarget[idx]=sampleIconMask(kind,nx,ny);
      }
    }
  }

  function dropRipple(normX,normY,strength,radiusCells){
    var cx=normX*COLS,cy=normY*ROWS,rad=radiusCells||3.4,rad2=rad*rad;
    var x0=Math.max(1,Math.floor(cx-rad-1)),x1=Math.min(COLS-2,Math.ceil(cx+rad+1));
    var y0=Math.max(1,Math.floor(cy-rad-1)),y1=Math.min(ROWS-2,Math.ceil(cy+rad+1));
    for(var y=y0;y<=y1;y++){
      for(var x=x0;x<=x1;x++){
        var dx=x-cx,dy=y-cy,d2=dx*dx+dy*dy;
        if(d2<rad2){
          var falloff=Math.cos((Math.sqrt(d2)/rad)*Math.PI*0.5);
          curH[y*COLS+x]+=strength*falloff*falloff;
        }
      }
    }
  }

  function stepWaterPhysics(){
    var c2=0.068*waveCalmness;
    if(c2>0.14)c2=0.14;
    var damp=0.986;
    for(var y=1;y<ROWS-1;y++){
      var row=y*COLS;
      for(var x=1;x<COLS-1;x++){
        var i=row+x;
        var lap=curH[i-1]+curH[i+1]+curH[i-COLS]+curH[i+COLS]-4.0*curH[i];
        var v=(2.0*curH[i]-prevH[i]+c2*lap)*damp;
        if(v>2.2)v=2.2;if(v<-2.2)v=-2.2;
        nextH[i]=v;
      }
    }
    var tmp=prevH;prevH=curH;curH=nextH;nextH=tmp;
  }

  function resize(){
    if(!canvas)return;
    dpr=Math.min(window.devicePixelRatio||1,1.5);
    w=window.innerWidth||1280;h=window.innerHeight||720;
    canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);
  }

  function renderFrame(){
    if(!running)return;
    rafId=window.requestAnimationFrame(renderFrame);
    simTime+=0.014*waveCalmness;
    stepWaterPhysics();
    for(var c=0;c<3;c++)colCur[c]+=(colTarget[c]-colCur[c])*0.065;
    if(morphProgress<1.0)morphProgress=Math.min(1.0,morphProgress+0.022*Math.max(0.65,waveCalmness));

    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle='#020307';ctx.fillRect(0,0,w,h);

    var cellW=w/COLS,cellH=h/ROWS,baseDotR=Math.min(cellW,cellH)*0.30;
    var rBase=Math.round(colCur[0]),gBase=Math.round(colCur[1]),bBase=Math.round(colCur[2]);

    var ambGrad=ctx.createRadialGradient(w*0.5,h*0.40,12,w*0.5,h*0.40,Math.min(w,h)*0.46);
    ambGrad.addColorStop(0,'rgba('+rBase+','+gBase+','+bBase+','+(0.14*dotGlow).toFixed(3)+')');
    ambGrad.addColorStop(0.55,'rgba('+rBase+','+gBase+','+bBase+','+(0.04*dotGlow).toFixed(3)+')');
    ambGrad.addColorStop(1,'rgba(2,3,7,0)');
    ctx.fillStyle=ambGrad;ctx.fillRect(0,0,w,h);

    var sweepPos=morphDir>=0?(morphProgress*1.45-0.22):(1.22-morphProgress*1.45);
    for(var y=0;y<ROWS;y++){
      var row=y*COLS,pyBase=(y+0.5)*cellH,ny=y/ROWS;
      for(var x=0;x<COLS;x++){
        var i=row+x,nx=x/COLS;
        var distFromFront=morphDir>=0?(sweepPos-nx):(nx-sweepPos);
        var localT=Math.max(0.0,Math.min(1.0,(distFromFront+0.24)/0.48));
        var easeT=localT*localT*(3.0-2.0*localT);
        var iconVal=pixPrev[i]+(pixTarget[i]-pixPrev[i])*easeT;
        pixCur[i]=iconVal;

        var swell=Math.sin(nx*5.2+simTime*0.85)*Math.cos(ny*4.1-simTime*0.62)*0.22+Math.sin((nx*3.1-ny*2.7)+simTime*0.55)*0.14;
        var hVal=curH[i]+swell;
        var hL=x>0?curH[i-1]:curH[i],hR=x<COLS-1?curH[i+1]:curH[i];
        var hU=y>0?curH[i-COLS]:curH[i],hD=y<ROWS-1?curH[i+COLS]:curH[i];
        var gradX=hR-hL,gradY=hD-hU;

        var px=(x+0.5)*cellW-gradX*4.5;
        var py=pyBase-gradY*4.5-hVal*2.2;
        var crestClamped=Math.min(1.0,Math.max(0.0,hVal*0.52+(gradX*-0.45+gradY*-0.45)));

        if(iconVal>0.04){
          var lum=Math.min(1.0,(0.58+iconVal*0.42+crestClamped*0.32)*dotGlow);
          var rDot=baseDotR*(0.88+iconVal*0.34+crestClamped*0.18);
          ctx.beginPath();ctx.arc(px,py,rDot*2.1,0,6.28318);
          ctx.fillStyle='rgba('+rBase+','+gBase+','+bBase+','+(0.16*lum).toFixed(3)+')';ctx.fill();
          var rr=Math.min(255,Math.round(rBase+(255-rBase)*(0.28+crestClamped*0.35)));
          var gg=Math.min(255,Math.round(gBase+(255-gBase)*(0.28+crestClamped*0.35)));
          var bb=Math.min(255,Math.round(bBase+(255-bBase)*(0.28+crestClamped*0.35)));
          ctx.beginPath();ctx.arc(px,py,rDot,0,6.28318);
          ctx.fillStyle='rgba('+rr+','+gg+','+bb+','+Math.min(0.98,0.78+crestClamped*0.2).toFixed(3)+')';ctx.fill();
        }else{
          var waterAlpha=0.11+crestClamped*0.44*dotGlow;
          var wRad=baseDotR*(0.58+crestClamped*0.36);
          var wr=Math.round(58+(rBase-58)*Math.min(1.0,crestClamped*1.4));
          var wg=Math.round(74+(gBase-74)*Math.min(1.0,crestClamped*1.4));
          var wb=Math.round(102+(bBase-102)*Math.min(1.0,crestClamped*1.4));
          ctx.beginPath();ctx.arc(px,py,wRad,0,6.28318);
          ctx.fillStyle='rgba('+wr+','+wg+','+wb+','+Math.min(0.68,waterAlpha).toFixed(3)+')';ctx.fill();
        }
      }
    }
  }

  return{
    init:function(el){canvas=el;ctx=canvas.getContext('2d');resize();window.addEventListener('resize',resize,false);},
    setFocus:function(iconKind,rgb,dir){colTarget=[rgb[0],rgb[1],rgb[2]];morphDir=dir||1;morphProgress=0.0;buildTargetGrid(iconKind);dropRipple(morphDir>=0?0.16:0.84,0.44,1.35,4.8);},
    rippleAt:function(nx,ny,st){dropRipple(nx,ny,st||1.4,3.8);},
    launchBurst:function(){dropRipple(0.5,0.42,2.1,6.0);},
    setParams:function(calm,glow){waveCalmness=calm;dotGlow=glow;},
    start:function(){if(running)return;running=true;renderFrame();},
    stop:function(){running=false;if(rafId){window.cancelAnimationFrame(rafId);rafId=null;}}
  };
})();
