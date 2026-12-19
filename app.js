(function(){
  var G=(typeof window!=='undefined'&&window.Glasshouse)?window.Glasshouse:null;
  var IS_DEMO=!G;
  var settings={waveCalmness:0.85,dotGlow:1.0,clock24:false,uiSounds:true};
  var state={zone:'apps',appIndex:3,iptvIndex:0,apps:[],iptvFavs:[],studioOpen:false,covered:false,hidden:false,launching:false};
  var audioCtx=null,toastTimer=null,cursorTimer=null,launchTimer=null;

  var elCanvas=document.getElementById('fluid-dots-canvas');
  var elClockHr=document.getElementById('clock-hr');
  var elClockMin=document.getElementById('clock-min');
  var elClockAmpm=document.getElementById('clock-ampm');
  var elClockDate=document.getElementById('clock-date');
  var elClockBar=document.getElementById('clock-accent-bar');
  var elHeroName=document.getElementById('hero-name');
  var elHeroSub=document.getElementById('hero-sub');
  var elAppsRow=document.getElementById('apps-row');
  var elIptvSection=document.getElementById('iptv-section');
  var elIptvRow=document.getElementById('iptv-row');
  var elStudioFab=document.getElementById('studio-fab');
  var elStClose=document.getElementById('st-close');
  var elStSpeed=document.getElementById('st-speed');
  var elStGlow=document.getElementById('st-glow');
  var elStClock24=document.getElementById('st-clock24');
  var elStSfx=document.getElementById('st-sfx');
  var elToast=document.getElementById('toast');

  function chime(f1,f2,dur,vol){
    if(!settings.uiSounds)return;
    try{
      if(!audioCtx){var AC=window.AudioContext||window.webkitAudioContext;if(AC)audioCtx=new AC();}
      if(!audioCtx)return;
      if(audioCtx.state==='suspended')audioCtx.resume();
      var osc=audioCtx.createOscillator(),gain=audioCtx.createGain();
      osc.type='sine';osc.frequency.setValueAtTime(f1,audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(f2,audioCtx.currentTime+dur);
      gain.gain.setValueAtTime(vol||0.045,audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0008,audioCtx.currentTime+dur);
      osc.connect(gain);gain.connect(audioCtx.destination);
      osc.start();osc.stop(audioCtx.currentTime+dur);
    }catch(e){}
  }

  function showToast(msg){
    elToast.textContent=msg;elToast.className='show';
    if(toastTimer)clearTimeout(toastTimer);
    toastTimer=setTimeout(function(){elToast.className='';},1800);
  }

  function updateBodyClasses(){
    var cls=[];
    if(state.zone==='iptv')cls.push('zone-iptv');
    if(state.studioOpen)cls.push('studio-open');
    if(state.launching)cls.push('launching');
    if(state.covered||state.hidden)cls.push('paused');
    document.body.className=cls.join(' ');
  }

  function inferAppMeta(app){
    var s=String((app.id||'')+' '+(app.title||'')).toLowerCase();
    if(s.indexOf('youtube')!==-1)return{kind:'youtube',color:[255,59,78],glyph:'YT',sub:'4K HDR Streaming'};
    if(s.indexOf('stremio')!==-1)return{kind:'stremio',color:[155,107,255],glyph:'SO',sub:'Native C Player & Addons'};
    if(s.indexOf('netflix')!==-1)return{kind:'netflix',color:[229,25,38],glyph:'NF',sub:'Cinema & Series'};
    if(s.indexOf('amazon')!==-1||s.indexOf('prime')!==-1)return{kind:'prime',color:[0,180,230],glyph:'PV',sub:'4K HDR10 Library'};
    if(s.indexOf('spotify')!==-1)return{kind:'spotify',color:[30,215,96],glyph:'SP',sub:'Music & Podcasts'};
    if(s.indexOf('homebrew')!==-1||s.indexOf('hbchannel')!==-1)return{kind:'homebrew',color:[56,189,248],glyph:'HB',sub:'Rooted webOS Services'};
    return{kind:'media',color:[245,158,11],glyph:String(app.title||'?').substring(0,2).toUpperCase(),sub:'Press OK to launch'};
  }

  function updateClock(){
    var d=new Date(),h=d.getHours(),m=d.getMinutes();
    if(settings.clock24){elClockHr.textContent=(h<10?'0':'')+h;elClockAmpm.textContent='';}
    else{var ap=h>=12?'PM':'AM',h12=h%12||12;elClockHr.textContent=(h12<10?'0':'')+h12;elClockAmpm.textContent=ap;}
    elClockMin.textContent=(m<10?'0':'')+m;
    var days=['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];
    var months=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    elClockDate.textContent=days[d.getDay()]+' \u00B7 '+d.getDate()+' '+months[d.getMonth()];
  }

  function applyAccent(rgb){
    elClockBar.style.background='rgb('+rgb[0]+','+rgb[1]+','+rgb[2]+')';
    elClockBar.style.boxShadow='0 0 14px rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0.8)';
  }

  function renderApps(){
    while(elAppsRow.firstChild)elAppsRow.removeChild(elAppsRow.firstChild);
    for(var i=0;i<state.apps.length;i++){
      var a=state.apps[i],tile=document.createElement('div');
      var isFocused=(state.zone==='apps'&&i===state.appIndex);
      tile.className='app-tile'+(isFocused?' focused':'');
      var d=i-state.appIndex,arcY=Math.min(24,d*d*4.2);
      var sc=isFocused?1.15:Math.max(0.86,1.0-Math.abs(d)*0.045);
      var tf='translate3d(0,'+(isFocused?-10:arcY).toFixed(1)+'px,0) scale('+sc.toFixed(3)+')';
      tile.style.webkitTransform=tf;tile.style.transform=tf;

      var ico=document.createElement('div');ico.className='app-icon';
      var c=a.color;
      if(isFocused){
        ico.style.borderColor='rgba('+c[0]+','+c[1]+','+c[2]+',0.92)';
        ico.style.boxShadow='inset 0 1.5px 1px rgba(255,255,255,0.44), 0 0 28px rgba('+c[0]+','+c[1]+','+c[2]+',0.45), 0 12px 26px rgba(0,0,0,0.65)';
      }
      if(a.icon){var img=document.createElement('img');img.src=a.icon;img.alt='';ico.appendChild(img);}
      else{ico.style.background='linear-gradient(155deg, rgba('+c[0]+','+c[1]+','+c[2]+',0.36) 0%, rgba(12,17,28,0.84) 100%)';ico.textContent=a.glyph;}

      var lbl=document.createElement('div');lbl.className='app-label';lbl.textContent=a.title;
      tile.appendChild(ico);tile.appendChild(lbl);
      (function(idx){
        tile.addEventListener('mouseenter',function(){if(state.zone!=='apps'||state.appIndex!==idx)focusApp(idx,idx>=state.appIndex?1:-1,true);});
        tile.addEventListener('click',function(){focusApp(idx,0,false);activateCurrent();});
      })(i);
      elAppsRow.appendChild(tile);
    }
  }

  function renderIptv(){
    while(elIptvRow.firstChild)elIptvRow.removeChild(elIptvRow.firstChild);
    if(!state.iptvFavs.length){elIptvSection.style.display='none';return;}
    elIptvSection.style.display='flex';
    for(var i=0;i<state.iptvFavs.length;i++){
      var ch=state.iptvFavs[i],card=document.createElement('div');
      var isFocused=(state.zone==='iptv'&&i===state.iptvIndex);
      card.className='iptv-card'+(isFocused?' focused':'');
      var dot=document.createElement('span');dot.className='live-dot';
      var txt=document.createElement('span');txt.textContent=ch.title;
      card.appendChild(dot);card.appendChild(txt);
      (function(idx){
        card.addEventListener('mouseenter',function(){if(state.zone!=='iptv'||state.iptvIndex!==idx)focusIptv(idx,idx>=state.iptvIndex?1:-1,true);});
        card.addEventListener('click',function(){focusIptv(idx,0,false);activateCurrent();});
      })(i);
      elIptvRow.appendChild(card);
    }
  }

  function focusApp(idx,dir,playSfx){
    if(!state.apps.length)return;
    state.zone='apps';state.appIndex=(idx+state.apps.length)%state.apps.length;
    updateBodyClasses();
    var app=state.apps[state.appIndex];
    elHeroName.textContent=app.title;elHeroSub.textContent=app.sub;
    applyAccent(app.color);
    window.FluidDots.setFocus(app.iconKind,app.color,dir||1);
    renderApps();renderIptv();
    if(playSfx)chime(390,560,0.08,0.04);
  }

  function focusIptv(idx,dir,playSfx){
    if(!state.iptvFavs.length)return;
    state.zone='iptv';state.iptvIndex=(idx+state.iptvFavs.length)%state.iptvFavs.length;
    updateBodyClasses();
    var ch=state.iptvFavs[state.iptvIndex];
    elHeroName.textContent=ch.title;elHeroSub.textContent=ch.sub||'Favourite IPTV Live Stream';
    var camColor=[56,189,248];applyAccent(camColor);
    window.FluidDots.setFocus('camera',camColor,dir||1);
    renderApps();renderIptv();
    if(playSfx)chime(450,640,0.08,0.04);
  }

  function cancelLaunch(){
    state.launching=false;
    if(launchTimer){clearTimeout(launchTimer);launchTimer=null;}
    updateBodyClasses();
  }

  function activateCurrent(){
    var item=state.zone==='apps'?state.apps[state.appIndex]:state.iptvFavs[state.iptvIndex];
    if(!item)return;
    window.FluidDots.launchBurst();chime(310,740,0.16,0.055);
    if(IS_DEMO){
      state.launching=true;updateBodyClasses();
      showToast('Launching '+item.title+' (Preview)');
      if(launchTimer)clearTimeout(launchTimer);
      launchTimer=setTimeout(cancelLaunch,1100);
      return;
    }
    if(state.zone==='apps'){
      state.launching=true;updateBodyClasses();
      var usedBridge=false;
      if(typeof window.PalmServiceBridge!=='undefined'&&String(item.id).indexOf('page:')!==0){
        try{
          var b=new window.PalmServiceBridge();b.onservicecallback=function(){};
          b.call('luna://com.webos.applicationManager/launch',JSON.stringify({id:item.id,noSplash:true,spinner:false}));
          usedBridge=true;
        }catch(e){}
      }
      if(!usedBridge&&G.open)G.open('app',item.id,function(err){if(err){cancelLaunch();showToast('Could not open '+item.title);}});
      launchTimer=setTimeout(function(){if(state.launching&&!state.covered)cancelLaunch();},10000);
    }else if(G&&G.open){
      G.open('iptv',item.id,function(err){if(err)showToast('Could not open '+item.title);});
    }
  }

  function syncStudioUI(){
    elStSpeed.value=String(settings.waveCalmness);
    elStGlow.value=String(settings.dotGlow);
    elStClock24.textContent=settings.clock24?'On':'Off';
    elStClock24.className='st-btn'+(settings.clock24?' on':'');
    elStSfx.textContent=settings.uiSounds?'On':'Off';
    elStSfx.className='st-btn'+(settings.uiSounds?' on':'');
    window.FluidDots.setParams(settings.waveCalmness,settings.dotGlow);
    updateClock();updateBodyClasses();
  }

  function toggleStudio(force){
    state.studioOpen=(typeof force==='boolean')?force:!state.studioOpen;
    syncStudioUI();chime(460,620,0.07,0.035);
  }

  elStudioFab.addEventListener('click',function(){toggleStudio();});
  elStClose.addEventListener('click',function(){toggleStudio(false);});
  elStSpeed.addEventListener('input',function(){settings.waveCalmness=parseFloat(elStSpeed.value);syncStudioUI();});
  elStGlow.addEventListener('input',function(){settings.dotGlow=parseFloat(elStGlow.value);syncStudioUI();});
  elStClock24.addEventListener('click',function(){settings.clock24=!settings.clock24;syncStudioUI();});
  elStSfx.addEventListener('click',function(){settings.uiSounds=!settings.uiSounds;syncStudioUI();});

  elCanvas.addEventListener('click',function(e){
    window.FluidDots.rippleAt(e.clientX/(window.innerWidth||1),e.clientY/(window.innerHeight||1),1.5);
    chime(360,520,0.08,0.035);
  });

  document.addEventListener('mousemove',function(){
    document.body.className=document.body.className.replace(/\s*cursor-idle/g,'');
    if(cursorTimer)clearTimeout(cursorTimer);
    cursorTimer=setTimeout(function(){if(document.body.className.indexOf('cursor-idle')===-1)document.body.className+=' cursor-idle';},4000);
  });

  document.addEventListener('keydown',function(e){
    var code=e.keyCode||e.which;
    if(code===37){e.preventDefault();if(state.zone==='apps')focusApp(state.appIndex-1,-1,true);else focusIptv(state.iptvIndex-1,-1,true);}
    else if(code===39){e.preventDefault();if(state.zone==='apps')focusApp(state.appIndex+1,1,true);else focusIptv(state.iptvIndex+1,1,true);}
    else if(code===40){e.preventDefault();if(state.zone==='apps'&&state.iptvFavs.length)focusIptv(state.iptvIndex,1,true);}
    else if(code===38){e.preventDefault();if(state.zone==='iptv')focusApp(state.appIndex,-1,true);}
    else if(code===13||code===32){e.preventDefault();activateCurrent();}
    else if(code===83){e.preventDefault();toggleStudio();}
    else if(code===77){e.preventDefault();settings.uiSounds=!settings.uiSounds;syncStudioUI();showToast('UI Sounds '+(settings.uiSounds?'On':'Off'));}
    else if(code===27||code===461){
      if(state.studioOpen){e.preventDefault();toggleStudio(false);}
      else if(state.launching){e.preventDefault();cancelLaunch();}
      else if(state.zone==='iptv'){e.preventDefault();focusApp(state.appIndex,-1,true);}
    }
  });

  function loadData(){
    if(IS_DEMO){
      state.apps=[
        {id:'netflix',title:'Netflix',iconKind:'netflix',glyph:'NF',sub:'Cinema & Series',color:[229,25,38]},
        {id:'org.webosbrew.hbchannel',title:'Homebrew',iconKind:'homebrew',glyph:'HB',sub:'Rooted webOS Services',color:[56,189,248]},
        {id:'tv.stremioorigin.app',title:'Stremio Origin',iconKind:'stremio',glyph:'SO',sub:'Native C Player & Addons',color:[155,107,255]},
        {id:'youtube.leanback.v4',title:'YouTube AdFree',iconKind:'youtube',glyph:'YT',sub:'4K HDR Streaming',color:[255,59,78]},
        {id:'amazon',title:'Prime Video',iconKind:'prime',glyph:'PV',sub:'4K HDR10 Library',color:[0,180,230]},
        {id:'spotify-beehive',title:'Spotify',iconKind:'spotify',glyph:'SP',sub:'Music & Podcasts',color:[30,215,96]},
        {id:'com.webos.app.photovideo',title:'Media Player',iconKind:'media',glyph:'MP',sub:'USB 500 GB Local 4K',color:[245,158,11]}
      ];
      state.iptvFavs=[
        {id:'outdoor1',title:'Tapo Outdoor 1',sub:'Favourite IPTV \u00B7 192.168.1.55'},
        {id:'outdoor2',title:'Tapo Outdoor 2',sub:'Favourite IPTV \u00B7 192.168.1.56'},
        {id:'indoor',title:'Tapo Indoor C220',sub:'Favourite IPTV \u00B7 192.168.1.57'}
      ];
      focusApp(3,1,false);
      return;
    }
    G.catalogue(function(err,cat){
      if(!err&&cat&&cat.apps){
        state.apps=[];
        for(var i=0;i<cat.apps.length;i++){
          var a=cat.apps[i],meta=inferAppMeta(a);
          state.apps.push({id:a.id,title:a.title||a.id,icon:(G.iconUrl?G.iconUrl(a.id):null),iconKind:meta.kind,glyph:meta.glyph,sub:meta.sub,color:meta.color});
        }
        focusApp(0,1,false);
      }
    });
    if(G.iptv&&G.iptv.favourites){
      G.iptv.favourites(function(err,favs){
        if(!err&&favs&&favs.length){
          state.iptvFavs=[];
          for(var j=0;j<favs.length;j++){
            state.iptvFavs.push({id:favs[j].id,title:favs[j].name||favs[j].title||('Camera '+(j+1)),sub:'Favourite IPTV Live Stream'});
          }
          renderIptv();
        }
      });
    }
  }

  function syncLifecycle(){
    updateBodyClasses();
    if(state.covered||state.hidden){cancelLaunch();window.FluidDots.stop();}
    else{window.FluidDots.start();}
  }

  document.addEventListener('visibilitychange',function(){state.hidden=Boolean(document.hidden);syncLifecycle();});
  if(G&&G.onCovered)G.onCovered(function(c){state.covered=Boolean(c);syncLifecycle();});
  if(G&&G.onChanged)G.onChanged(function(){loadData();});

  window.FluidDots.init(elCanvas);
  updateClock();setInterval(updateClock,15000);
  syncStudioUI();loadData();syncLifecycle();
})();
