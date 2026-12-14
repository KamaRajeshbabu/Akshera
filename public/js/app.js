(function(){
  const C=window.AKCore;
  const state={view:"overview",data:null,interventions:[],audit:[],loading:true,error:"",auditError:"",drawer:null,toast:null,
    selection:{language:"te",scenario:"te_decoding",learnerId:""},assessmentResult:null,assessmentBusy:false,
    learnerQuery:"",gradeFilter:"all",contentLanguage:"all",sidebarOpen:false};
  const nav=[
    {id:"overview",label:"Overview",group:"Workspace",icon:"grid"},
    {id:"learners",label:"Learners & Passports",group:"Workspace",icon:"users"},
    {id:"assessment",label:"Assessment Studio",group:"Workspace",icon:"mic"},
    {id:"teacher",label:"Teacher Workbench",group:"Workspace",icon:"clipboard",count:true},
    {id:"curriculum",label:"Curriculum & Content",group:"Learning",icon:"book"},
    {id:"operations",label:"School Operations",group:"Learning",icon:"devices"},
    {id:"impact",label:"Learning Impact",group:"Governance",icon:"chart"},
    {id:"governance",label:"Trust & Governance",group:"Governance",icon:"shield"}
  ];
  const $=(q,root=document)=>root.querySelector(q);
  async function loadWorkspace(){
    state.error="";
    try{
      const [d,i]=await Promise.all([C.request("/bootstrap"),C.request("/interventions")]);
      state.data=d;state.interventions=i.interventions||[];
      if(!state.selection.learnerId&&d.learners?.length)state.selection.learnerId=d.learners[0].id;
    }catch(e){state.error=e.message||"Workspace unavailable";}
    state.loading=false;render();
  }
  async function loadAudit(){
    state.auditError="";
    try{
      const data=await C.request("/audit");
      state.audit=data.events||[];
    }catch(e){state.auditError=e.message||"Audit activity unavailable.";}
    render();
  }
  function notify(message,isError=false){
    state.toast={message,isError};renderToast();
    clearTimeout(window.__akToastTimer);
    window.__akToastTimer=setTimeout(()=>{state.toast=null;renderToast();},3600);
  }
  function renderToast(){
    const old=$(".toast-wrap");if(old)old.remove();
    if(state.toast)C.appendHTML(document.body,'<div class="toast-wrap"><div class="toast" style="background:'+(state.toast.isError?"#7C2723":"#2F170F")+'">'+C.esc(state.toast.message)+'</div></div>');
  }
  function activeNav(){return nav.find(x=>x.id===state.view)||nav[0];}
  function shell(){
    const active=activeNav(),count=(state.data?.metrics?.reviewQueue||0)+state.interventions.filter(x=>x.status==="proposed").length;
    const side=["Workspace","Learning","Governance"].map(group=>'<div class="nav-caption">'+group+'</div><nav class="nav-list">'+nav.filter(n=>n.group===group).map(n=>'<button class="nav-item '+(state.view===n.id?"active":"")+'" data-action="nav" data-view="'+n.id+'">'+C.icon(n.icon)+'<span>'+n.label+'</span>'+(n.id==="teacher"&&count?'<span class="nav-count">'+count+'</span>':"")+'</button>').join("")+'</nav>').join("");
    const databaseStatus=state.loading?"Checking demo data":state.error?"Demo data unavailable":"Demo database connected";
    C.setHTML($("#root"),'<div class="app-shell"><aside class="sidebar '+(state.sidebarOpen?"open":"")+'">'+C.brand()+side+'<div class="sidebar-bottom"><div class="sidebar-system"><div class="sidebar-system-title">System status</div><div class="sidebar-system-line"><i class="status-dot" style="background:'+(state.error?"#B66C42":"#2E6B4E")+'"></i> '+databaseStatus+'</div><div class="sidebar-system-line"><i class="status-dot" style="background:#D9A441"></i> Speech AI not connected</div></div><div class="sidebar-footer">AKSHARA · AKSH ERA<br>A new era for learning · v0.1 demo</div></div></aside><div class="main-shell"><header class="topbar"><div class="topbar-left"><button class="btn-icon mobile-toggle" data-action="toggle-sidebar">'+C.icon("grid")+'</button><div><div class="eyebrow">AKSHARA / '+active.group+'</div><div class="topbar-title">'+active.label+'</div></div></div><div class="topbar-right"><div class="top-search">'+C.icon("search",14)+'<input id="global-search" placeholder="Search workspace"></div><div class="demo-pill"><i class="status-dot" style="background:#C08B2C"></i><span>SYNTHETIC DATA</span></div><button class="btn btn-secondary" data-action="sign-out">Sign out</button></div></header><main class="content-wrap"><div id="page-content">'+(state.error?'<div class="warning-box">'+C.esc(state.error)+'</div>':view())+'</div><div class="footer-note">AKSHARA is an education-specific product prototype. Future languages, grades, syllabus and subjects require independent validation and approval.</div></main></div></div>');
    renderDrawer();renderToast();
  }
  function view(){
    if(!state.data)return '<div class="loading-card">Preparing AKSHARA workspace…</div>';
    switch(state.view){
      case "learners":return window.AKLearning.learners(state.data,state.learnerQuery,state.gradeFilter);
      case "assessment":return window.AKLearning.assessment(state.data,state.selection,state.assessmentResult,state.assessmentBusy);
      case "teacher":return window.AKLearning.teacher(state.data,state.interventions);
      case "curriculum":return window.AKAdmin.content(state.data,state.contentLanguage);
      case "operations":return window.AKAdmin.operations(state.data);
      case "impact":return window.AKAdmin.impact(state.data);
      case "governance":return state.auditError?'<div class="warning-box">'+C.esc(state.auditError)+'</div>':window.AKAdmin.governance(state.data,state.audit);
      default:return window.AKOverview.render(state.data);
    }
  }
  function render(){if(state.loading){C.setHTML($("#root"),'<div class="loading-shell"><div class="loading-card"><div class="loading-mark">AKSHARA</div><div style="font-size:11px;color:#786D64;margin-top:6px">A new era for learning</div><div class="spinner"></div></div></div>');return;}shell();}
  async function openPassport(id){
    state.drawer={id,loading:true,data:null,error:""};renderDrawer();
    try{state.drawer.data=await C.request("/learners/"+encodeURIComponent(id));}
    catch(e){state.drawer.error=e.message||"Could not load learner passport.";}
    state.drawer.loading=false;renderDrawer();
  }
  function renderDrawer(){
    const old=$(".drawer-backdrop");if(old)old.remove();
    if(!state.drawer)return;
    const d=state.drawer.data,learner=d?.learner;
    const body=state.drawer.loading?'<div class="spinner"></div>':state.drawer.error?'<div class="warning-box">'+C.esc(state.drawer.error)+'</div>':window.AKLearning.passport(d);
    const header='<div class="drawer-head"><div><div class="eyebrow">Student Learning Passport</div><div class="drawer-title">'+C.esc(learner?.display_label||"Loading learner…")+'</div><div class="cell-sub">'+C.esc(learner?.learner_code||"")+' · Grade '+C.esc(learner?.grade||"")+'</div></div><button class="btn-icon" data-action="close-drawer">'+C.icon("x",16)+'</button></div>';
    C.appendHTML(document.body,'<div class="drawer-backdrop" data-action="backdrop-close"><aside class="drawer" id="passport-drawer">'+header+body+'</aside></div>');
  }
  async function createPlan(assessmentId){
    try{const d=await C.request("/interventions",{method:"POST",body:JSON.stringify({assessment_id:assessmentId})});notify(d.message||"Teacher review plan created.");await loadWorkspace();}
    catch(e){notify(e.message||"Could not create the intervention.",true);}
  }
  async function changeStatus(id,status){
    try{const d=await C.request("/interventions",{method:"PUT",body:JSON.stringify({id,status})});notify(d.message||"Teacher action recorded.");await loadWorkspace();}
    catch(e){notify(e.message||"Could not update intervention.",true);}
  }
  async function recordPractice(id){
    try{const d=await C.request("/practice",{method:"POST",body:JSON.stringify({intervention_id:id,event_status:"completed",minutes_spent:8,teacher_observation:"Recorded from the AKSHARA demo workbench."})});notify(d.message||"Practice event saved.");await loadWorkspace();}
    catch(e){notify(e.message||"Could not save practice.",true);}
  }
  async function runAssessment(form){
    const fd=new FormData(form);
    const learnerId=String(fd.get("learner_id")||"");
    const language=String(fd.get("language")||state.selection.language);
    const scenario=String(fd.get("scenario")||state.selection.scenario);
    state.selection={learnerId,language,scenario};state.assessmentBusy=true;render();
    try{
      state.assessmentResult=await C.request("/assessments",{method:"POST",body:JSON.stringify({learner_id:learnerId,language,scenario})});
      notify("Demo assessment saved to the evidence ledger.");
      await loadWorkspace();
      state.view="assessment";render();
    }catch(e){state.assessmentBusy=false;render();notify(e.message||"Could not run demo assessment.",true);}
    finally{state.assessmentBusy=false;render();}
  }
  function navigate(id){state.view=id;state.sidebarOpen=false;render();if(id==="governance")loadAudit();}
  document.addEventListener("click",async e=>{
    const trigger=e.target.closest("[data-action]");if(!trigger)return;
    const action=trigger.dataset.action,id=trigger.dataset.id;
    if(action==="nav"){navigate(trigger.dataset.view);return;}
    if(action.startsWith("nav-")){navigate(action.slice(4));return;}
    if(action==="toggle-sidebar"){state.sidebarOpen=!state.sidebarOpen;render();return;}
    if(action==="sign-out"){
      const { error } = await window.AKAuth.signOut();
      if(error){notify("Could not sign out. Please retry.",true);return;}
      window.location.replace("/signin");
      return;
    }
    if(action==="refresh-workspace"){await loadWorkspace();if(state.view==="governance")await loadAudit();notify("Workspace refreshed.");return;}
    if(action==="open-passport"){if(id)openPassport(id);return;}
    if(action==="close-drawer"){state.drawer=null;renderDrawer();return;}
    if(action==="backdrop-close"&&e.target===trigger){state.drawer=null;renderDrawer();return;}
    if(action==="language-te"||action==="language-en"){
      state.selection.language=action==="language-te"?"te":"en";
      state.selection.scenario=window.AKLearning.scenarios[state.selection.language][0][0];
      state.assessmentResult=null;render();return;
    }
    if(action==="content-filter"){state.contentLanguage=trigger.dataset.value;render();return;}
    if(action==="create-plan"){await createPlan(id);return;}
    if(action==="approve-intervention"){await changeStatus(id,"assigned");return;}
    if(action==="reject-intervention"){await changeStatus(id,"rejected");return;}
    if(action==="start-intervention"){await changeStatus(id,"in_progress");return;}
    if(action==="complete-intervention"){await recordPractice(id);return;}
    if(action==="print-view"){window.print();return;}
  });
  document.addEventListener("change",e=>{
    if(e.target.name==="scenario"){state.selection.scenario=e.target.value;return;}
    if(e.target.name==="learner_id"){state.selection.learnerId=e.target.value;return;}
    if(e.target.id==="grade-filter"){state.gradeFilter=e.target.value;render();return;}
  });
  document.addEventListener("input",e=>{
    if(e.target.id==="learner-search"){const cursor=e.target.selectionStart;state.learnerQuery=e.target.value;const content=$("#page-content");if(content){C.setHTML(content,window.AKLearning.learners(state.data,state.learnerQuery,state.gradeFilter));const next=$("#learner-search");next?.focus();next?.setSelectionRange(cursor,cursor);}}
  });
  document.addEventListener("submit",e=>{
    if(e.target.id==="assessment-form"){e.preventDefault();runAssessment(e.target);}
  });
  window.addEventListener("online",()=>notify("Network restored. Demo workspace is online."));
  (async()=>{
    try{
      await window.AKAuth.ready;
      if(!await window.AKAuth.getSession()){window.location.replace("/signin");return;}
      await loadWorkspace();
    }catch{
      state.loading=false;
      state.error="Sign-in is unavailable. Please contact your administrator.";
      render();
    }
  })();
})();