/* YUCH Analytics 1.0: no telemetry or identifier before explicit opt-in. */
(function(global){'use strict';
 function init(config){
  const items=new Set(['section_open','poem_open','game_start','game_finish','tool_open','book_open','audio_play']),plain=new Set(['launch','table_create','table_join']);
  const key='yuch.analytics.v1.'+config.app, read=()=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}},save=s=>{try{localStorage.setItem(key,JSON.stringify(s));return true}catch{return false}};
  if(!/^[a-zA-Z0-9_-]{1,64}$/.test(config.app)||!/^https:\/\//.test(config.endpoint))throw new Error('Invalid analytics configuration');
  let busy=false,lastLaunch=0,abort=null,closed=false;
  const mode=()=>global.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true?'pwa':'browser';
  const status=()=>read().consent===true;
  function record(event,item=''){
   const s=read();if(!s.consent||!s.visitor||closed)return false;
   if(typeof item!=='string'||(items.has(event)?!/^[\p{L}\p{N} ._(),:!?«»'’+–—-]{1,120}$/u.test(item):!plain.has(event)||item!==''))return false;
   const now=Date.now();s.queue=(s.queue||[]).filter(e=>e.at>=now-30*86400000).slice(-199);
   s.queue.push({id:crypto.randomUUID(),event,item,at:now,mode:mode(),version:String(config.version||'').slice(0,32)});
   if(!save(s))return false;void flush();return true;
  }
  async function flush(){
   if(busy||closed||navigator.onLine===false)return;let s=read();if(!s.consent||!s.visitor)return;
   s.queue=(s.queue||[]).filter(e=>e.at>=Date.now()-30*86400000);save(s);if(!s.queue.length)return;
   busy=true;abort=new AbortController();const timer=setTimeout(()=>abort?.abort(),10000);
   try{const events=s.queue.slice(0,20);const res=await fetch(config.endpoint,{method:'POST',mode:'cors',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({app:config.app,visitor:s.visitor,events}),signal:abort.signal,cache:'no-store'});if(res.ok){const b=await res.json();if(b.ok&&Array.isArray(b.accepted)){const current=read();if(current.consent&&current.visitor===s.visitor){const ids=new Set(b.accepted);current.queue=(current.queue||[]).filter(e=>!ids.has(e.id));save(current)}}}}catch{}finally{clearTimeout(timer);busy=false;abort=null}
  }
  function launch(){if(!status()||document.visibilityState==='hidden')return;const now=Date.now();if(now-lastLaunch>=30*60000){if(record('launch'))lastLaunch=now}else void flush()}
  function setConsent(value){if(value===true){const s=read();if(!s.consent){if(!save({consent:true,visitor:crypto.randomUUID(),queue:[]}))return false;lastLaunch=0;}launch();}else{abort?.abort();save({consent:false});lastLaunch=0;}return status()}
  function onVisible(){if(document.visibilityState==='visible')launch()}
  global.addEventListener('online',flush);global.addEventListener('pageshow',launch);document.addEventListener('visibilitychange',onVisible);const interval=setInterval(()=>{if(document.visibilityState==='visible')void flush()},30000);
  launch();
  return {track:record,flush,setConsent,hasConsent:status,needsConsent:()=>typeof read().consent!=='boolean',dispose(){closed=true;abort?.abort();clearInterval(interval);global.removeEventListener('online',flush);global.removeEventListener('pageshow',launch);document.removeEventListener('visibilitychange',onVisible)}};
 }
 global.YuchAnalytics={init};
})(window);
