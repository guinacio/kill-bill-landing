/* Original cinema score and Foley. Enabled initially, subject to browser autoplay rules. */
(() => {
  'use strict';
  const script=document.currentScript, base=new URL('.',script.src);
  const theme=script.dataset.theme||'gallery', slow=theme==='seam'||theme==='steps';
  const score=slow?'long-horizon':'paper-and-steel';
  const native=theme==='steps'||theme==='bleep';
  const PREF='kb-cinema-preferences-v2';
  let saved={};try{saved=JSON.parse(localStorage.getItem(PREF)||'{}')||{}}catch{}
  let musicWanted=saved.music!==false, effects=saved.effects!==false;
  let music=null, active=null, pendingEffect=null, musicStarting=false, status, musicBtn, soundBtn, ink, timer;
  let nativeBtn=null;
  const save=()=>{try{localStorage.setItem(PREF,JSON.stringify({music:musicWanted,effects}))}catch{}};
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const url=n=>new URL(n+'.ogg',base).href;
  const makeAudio=(name,volume,loop=false)=>{const a=new Audio();a.preload='none';a.volume=volume;a.loop=loop;a.src=url(name);return a};
  const pressed=(b,on,label)=>{if(b){b.setAttribute('aria-pressed',String(on));b.textContent=label+' '+(on?'on':'off')}};
  function playEffect(name, mark=true){
    if(mark&&ink&&!reduce.matches){ink.dataset.action=name;ink.classList.remove('hit');void ink.offsetWidth;ink.classList.add('hit');clearTimeout(timer);timer=setTimeout(()=>ink.classList.remove('hit'),710)}
    if(!effects||document.hidden)return;
    if(active){active.pause();active=null}
    const a=makeAudio(name,.64);active=a;
    // Store only the first blocked effect until the browser grants user activation.
    a.play().then(()=>{if(active===a)pendingEffect=null;}).catch(err=>{
      if(active!==a||!effects||document.hidden)return;
      if(err.name==='NotAllowedError')pendingEffect=name;
      else if(err.name!=='AbortError'&&status)status.textContent='Effect unavailable';
    });
  }
  window.KBCinema={cue:playEffect,get state(){return {music:!!music&&!music.paused,musicWanted,effects,track:score,musicTime:music?.currentTime||0,effectTime:active?.currentTime||0,effectDuration:active?.duration||0,musicReady:music?.readyState||0,musicVolume:music?.volume||0,musicLoop:!!music?.loop,effectReady:active?.readyState||0,effectPaused:active?.paused??true,musicError:music?.error?.message||null}}};
  function mount(){
    document.body.dataset.cinema=theme;
    const box=document.createElement('aside');box.className='kb-cinema';box.setAttribute('aria-label','Cinema audio');
    // Decorative silhouette, not an image of a film prop.
    box.innerHTML='<div class="kb-badge"><svg viewBox="0 0 144 44" aria-hidden="true"><path fill="#151310" d="M8 32 44 27 46 30 11 38Z"/><path fill="#bc291f" d="m14 32 6-1 1 3-6 2m10-4 6-2 1 4-6 2m10-5 4-1 2 3-5 2"/><path fill="#151310" d="m42 20 5-2 4 18-5 2z"/><path fill="#f7f1d8" stroke="#151310" stroke-width="1.4" d="M49 26C86 23 118 14 138 5c-6 15-42 25-88 28Z"/><path stroke="#b52b21" stroke-width="1.2" fill="none" d="M53 31c35-4 61-10 79-21"/></svg><span>ORIGINAL SCORE</span></div><div class="kb-audio-controls"><button type="button" data-kb-music aria-pressed="false">Music off</button><button type="button" data-kb-sfx aria-pressed="false">Effects off</button></div><span class="kb-status" role="status" aria-live="polite"></span>';
    document.body.append(box);
    ink=document.createElement('div');ink.className='kb-ink';ink.setAttribute('aria-hidden','true');ink.innerHTML='<svg viewBox="0 0 420 180"><path fill="#a71b19" d="M2 146 131 92 119 86 232 48 365 12 288 46 404 4 289 71 305 68 170 113 184 121 52 160 90 133Z"/><path fill="#f9e8c1" d="m34 141 362-137-208 87z"/><g fill="#b3211d"><circle cx="205" cy="43" r="6"/><circle cx="191" cy="28" r="2.2"/><circle cx="275" cy="92" r="5"/><circle cx="306" cy="106" r="2.3"/><circle cx="93" cy="72" r="4"/><circle cx="83" cy="59" r="1.9"/><circle cx="145" cy="155" r="5"/><circle cx="52" cy="166" r="3"/></g></svg>';document.body.append(ink);
    musicBtn=box.querySelector('[data-kb-music]');soundBtn=box.querySelector('[data-kb-sfx]');status=box.querySelector('.kb-status');
    nativeBtn=native?document.getElementById('sound'):null;
    const nativeOn=()=>nativeBtn&&(nativeBtn.getAttribute('aria-pressed')==='true'||nativeBtn.getAttribute('aria-checked')==='true');
    const syncNative=()=>{if(nativeBtn&&!!nativeOn()!==effects)nativeBtn.click()};
    const refresh=()=>{pressed(musicBtn,musicWanted,'Music');pressed(soundBtn,effects,'Effects')};
    async function startMusic(){
      if(!musicWanted||document.hidden||musicStarting||(music&&!music.paused))return;
      if(!music)music=makeAudio(score,.52,true);
      musicStarting=true;
      try{
        await music.play();
        if(!musicWanted||document.hidden)music.pause();
        else if(status)status.textContent='';
      }catch(err){
        if(musicWanted&&!document.hidden&&status&&err.name!=='AbortError')
          status.textContent=err.name==='NotAllowedError'?'Plays on first interaction.':'Music unavailable';
      }finally{musicStarting=false;}
    }
    function unlock(event){
      if(!event.isTrusted||document.hidden||event.target?.closest?.('.kb-cinema'))return;
      // Native heartbeat and censorship tone can only open their AudioContexts from a gesture.
      syncNative();
      startMusic();
      if(pendingEffect&&effects){const cue=pendingEffect;pendingEffect=null;playEffect(cue,false);}
    }
    // Capture before the original concept handles its cut, step, turn, or splice.
    for(const event of ['pointerdown','pointerup','keydown','click'])document.addEventListener(event,unlock,true);
    musicBtn.addEventListener('click',()=>{
      musicWanted=!musicWanted;save();refresh();
      if(musicWanted)startMusic();
      else{if(music)music.pause();if(status)status.textContent='';}
    });
    soundBtn.addEventListener('click',()=>{
      effects=!effects;save();refresh();syncNative();
      if(effects)playEffect(theme==='cut'?'slice':theme==='seam'?'turn':theme==='steps'?'stamp':theme==='bleep'?'uncover':'splice',false);
      else{pendingEffect=null;if(active){active.pause();active=null}}
      // This audio control is itself a valid gesture for music when still enabled.
      startMusic();
    });
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){if(music)music.pause();if(active)active.pause();pendingEffect=null}
      else startMusic();
    });
    refresh();
    startMusic(); // Normal autoplay attempt; policy denial retains the preference and waits for a trusted gesture.
    addEventListener('pagehide',()=>{if(music)music.pause();if(active)active.pause()});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
