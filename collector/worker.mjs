const allowedEvents={launch:false,section_open:true,poem_open:true,game_start:true,game_finish:true,table_create:false,table_join:false,tool_open:true,book_open:true,audio_play:true};
const token=/^[a-zA-Z0-9_-]{1,64}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const itemPattern=/^[\p{L}\p{N} ._(),:!?«»'’+–—-]{1,120}$/u;
function json(body,status=200,origin=''){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin',...(origin?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}:{})}})}
export default {
 async fetch(req,env){
  const url=new URL(req.url),origin=req.headers.get('Origin')||'';
  if(url.pathname!=='/collect')return json({error:'not found'},404);
  let apps;try{apps=JSON.parse(env.APP_ORIGINS||'{}')}catch{return json({error:'configuration'},503)}
  const originAllowed=Object.values(apps).some(v=>Array.isArray(v)&&v.includes(origin));
  if(!originAllowed)return json({error:'origin not allowed'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600','Vary':'Origin'}});
  if(req.method!=='POST')return json({error:'method'},405,origin);
  try{
   if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'content type'},415,origin);
   if(Number(req.headers.get('Content-Length')||0)>20000)return json({error:'size'},413,origin);
   const reader=req.body?.getReader();if(!reader)return json({error:'body'},400,origin);
   let size=0,parts=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>20000){await reader.cancel();return json({error:'size'},413,origin)}parts.push(value)}
   const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length}
   let b;try{b=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'json'},400,origin)}
   if(!b||!token.test(b.app||'')||!Object.hasOwn(apps,b.app)||!apps[b.app].includes(origin)||!uuid.test(b.visitor||'')||!Array.isArray(b.events)||b.events.length<1||b.events.length>20)return json({error:'invalid batch'},400,origin);
   if(env.INGEST_LIMIT){const r=await env.INGEST_LIMIT.limit({key:b.app+':'+(req.headers.get('CF-Connecting-IP')||b.visitor)});if(!r.success)return json({error:'rate limited'},429,origin)}
   const now=Date.now(),country=/^[A-Z]{2}$/.test(req.cf?.country||'')?req.cf.country:'ZZ';
   const rows=[];for(const e of b.events){
    if(!e||!uuid.test(e.id||'')||!Object.hasOwn(allowedEvents,e.event)||!['browser','pwa'].includes(e.mode)||!Number.isSafeInteger(e.at)||e.at<now-30*86400000||e.at>now+300000||typeof e.version!=='string'||! /^[a-zA-Z0-9._-]{0,32}$/.test(e.version))return json({error:'invalid event'},400,origin);
    const item=e.item||'';if(typeof item!=='string'||(allowedEvents[e.event]?!itemPattern.test(item):item!==''))return json({error:'invalid item'},400,origin);
    rows.push(env.DB.prepare('INSERT OR IGNORE INTO events(app,event_id,visitor,event,item,version,mode,occurred,received,country) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(b.app,e.id,b.visitor,e.event,item,e.version,e.mode,Math.min(e.at,now),now,country));
   }
   await env.DB.batch(rows);return json({ok:true,accepted:b.events.map(e=>e.id)},200,origin);
  }catch(e){return json({error:'temporarily unavailable'},503,origin)}
 },
 async scheduled(event,env,ctx){ctx.waitUntil(env.DB.prepare('DELETE FROM events WHERE occurred < ?').bind(Date.now()-365*86400000).run())}
};
