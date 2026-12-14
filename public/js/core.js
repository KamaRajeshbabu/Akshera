(function(){
  const API="/api";
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt=(v,full=false)=>{if(!v)return"—";try{return new Intl.DateTimeFormat("en-IN",full?{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}:{day:"2-digit",month:"short"}).format(new Date(v));}catch{return"—";}};
  const langName=c=>c==="te"?"Telugu":c==="en"?"English":"—";
  const langTone=c=>c==="te"?"gold":"blue";
  const human=v=>String(v||"—").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
  const tone=s=>["completed","approved","online","accepted","synced"].includes(s)?"green":["proposed","assigned","in_progress","attention","queued","review_required","pending","adapted"].includes(s)?"amber":["rejected","failed","offline","recovery_required","invalid","abstained","overdue"].includes(s)?"red":"neutral";
  const paths={
    grid:"M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
    users:"M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
    mic:"M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z M19 10v1a7 7 0 0 1-14 0v-1 M12 18v4",
    clipboard:"M9 5h6 M9 3h6a2 2 0 0 1 2 2v1h2v15H5V6h2V5a2 2 0 0 1 2-2z M9 12h6 M9 16h6",
    book:"M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20",
    devices:"M3 5h18v12H3z M8 21h8 M12 17v4",
    chart:"M3 3v18h18 M7 14l4-4 3 3 6-7",
    shield:"M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4",
    search:"M21 21l-4.3-4.3 M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15z",
    plus:"M12 5v14 M5 12h14",arrow:"M5 12h14 M13 6l6 6-6 6",chevron:"M9 18l6-6-6-6",
    refresh:"M20 7v5h-5 M4 17v-5h5 M5.6 9a7 7 0 0 1 11.6-2L20 12 M4 12l2.8 5A7 7 0 0 0 18.4 15",
    clock:"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2",check:"M20 6L9 17l-5-5",
    alert:"M12 9v4 M12 17h.01 M10.3 3.8L1.9 18.2A2 2 0 0 0 3.6 21h16.8a2 2 0 0 0 1.7-2.8L13.7 3.8a2 2 0 0 0-3.4 0z",
    filter:"M4 5h16l-6 7v6l-4 2v-8z",x:"M18 6L6 18 M6 6l12 12",info:"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 11v6 M12 7h.01",
    download:"M12 3v12 M7 10l5 5 5-5 M4 21h16"
  };
  const icon=(name,size=16)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[name]||paths.info)+'"/></svg>';
  const badge=(text,kind="neutral")=>'<span class="badge badge-'+kind+'">'+esc(text)+'</span>';
  const button=(label,action,kind="secondary",extra="",ico="")=>'<button class="btn btn-'+kind+' '+extra+'" data-action="'+esc(action)+'">'+(ico?icon(ico,14):"")+esc(label)+'</button>';
  const pageHead=(eyebrow,title,subtitle,actions="")=>'<div class="page-head"><div><div class="eyebrow">'+esc(eyebrow)+'</div><h1 class="page-title">'+esc(title)+'</h1><p class="page-subtitle">'+esc(subtitle)+'</p></div><div class="page-actions">'+actions+'</div></div>';
  const demoBanner=(compact=false)=>'<div class="demo-banner">'+icon("info",17)+'<div><strong>Demonstration workspace · Synthetic data only</strong><p>'+(compact?"No real children, recordings or validated AI scores are used in this workspace.":"This prototype uses synthetic learner records and deterministic scenarios. No microphone audio is processed, no live ASR model is connected, and no child data should be entered.")+'</p></div></div>';
  const metric=(label,value,foot,ico)=>'<div class="metric-card"><div class="metric-top"><div class="metric-label">'+esc(label)+'</div><div class="metric-icon">'+icon(ico,15)+'</div></div><div class="metric-value">'+esc(value)+'</div><div class="metric-foot">'+esc(foot)+'</div></div>';
  const panel=(title,subtitle,body,action="")=>'<section class="panel"><div class="panel-head"><div><div class="panel-title">'+esc(title)+'</div><div class="panel-subtitle">'+esc(subtitle||"")+'</div></div>'+action+'</div><div class="panel-body">'+body+'</div></section>';
  const empty=(title,detail)=>'<div class="empty-state"><strong>'+esc(title)+'</strong><p>'+esc(detail)+'</p></div>';
  const setHTML=(element,markup)=>element.replaceChildren(window.AKSanitize(markup));
  const appendHTML=(element,markup)=>element.append(window.AKSanitize(markup));
  async function request(path,options={}){
    const token=await window.AKAuth?.getAccessToken();
    const headers={...(options.headers||{}),"Content-Type":"application/json"};
    if(token)headers.Authorization="Bearer "+token;
    const r=await fetch(API+path,{...options,headers});
    const responseUrl=new URL(r.url,window.location.href);
    if(r.status===401||(r.redirected&&responseUrl.pathname==="/signin")){
      window.location.assign("/signin");
      throw new Error("Sign in to continue.");
    }
    const contentType=r.headers?.get("content-type")||"";
    if(!contentType.toLowerCase().includes("json"))throw new Error("AKSHARA returned an unexpected API response.");
    let d;
    try{d=await r.json();}catch{throw new Error("AKSHARA returned an invalid API response.");}
    if(!r.ok)throw new Error(d.message||d.error||"Request to "+path+" failed ("+r.status+")");
    return d;
  }
  const brand=()=>'<div class="brand-lockup"><svg class="brand-emblem" viewBox="0 0 64 64" fill="none" aria-hidden="true"><g stroke="#D9A441" stroke-width="1.8" stroke-linecap="round"><path d="M32 3v8M16 8l4 7M48 8l-4 7M7 22l8 2M57 22l-8 2M12 37a20 20 0 0 1 40 0M7 43c8-9 17-11 25-3 8-8 17-6 25 3l-25 17L7 43zM32 40v20"/></g><path d="M22 33c-3-7 2-13 8-13s10 6 7 11c-2 3-5 4-7 4-3 0-6-1-8-2z" fill="#D9A441" opacity=".75"/><path d="M8 43c7-7 16-9 24-1 8-8 17-6 24 1" stroke="#F0D28A" stroke-width="2"/></svg><div><div class="brand-word">AKSHARA</div><div class="brand-tag">AKSH ERA · A NEW ERA FOR LEARNING</div></div></div>';
  window.AKCore={API,esc,fmt,langName,langTone,human,tone,icon,badge,button,pageHead,demoBanner,metric,panel,empty,setHTML,appendHTML,request,brand};
})();