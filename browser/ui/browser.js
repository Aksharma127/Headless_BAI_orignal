import {destination,providers,learn,rank} from "./model.js";
const $ = s => document.querySelector(s);
const host = window.chrome.webview;
const send = (cmd, values={})=>host.postMessage({cmd,...values});
const control = act=>document.querySelector('[data-act="'+act+'"]');
const el=(tag,cls="",text="")=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  node.textContent=text;
  return node;
};
function icon(name){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  const use=document.createElementNS(svg.namespaceURI,"use");
  use.setAttribute("href","#"+name);svg.append(use);return svg;
}
function button(label,click,cls=""){
  const b=el("button",cls,label);b.type="button"; b.onclick=click; return b;
}
function removeButton(name,onRemove){
  const b=button("",onRemove,"mini");b.title=name;b.append(icon("x"));return b;
}
let noticeTimer;
function note(text){
  $("#notice").textContent=text;$("#notice").hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$("#notice").hidden=true,2400);
}
const seed=[
  ["YouTube","https://www.youtube.com/","youtube"],
  ["Gmail","https://mail.google.com/","gmail"],
  ["GitHub","https://github.com/","github"],
  ["Wikipedia","https://www.wikipedia.org/","wiki"],
  ["Maps","https://maps.google.com/","maps"]
].map(([title,url,mark])=>({title,url,mark}));
let prefs={provider:"Google",theme:"Light",wallpaper:"Summit",pins:seed,saved:[],sites:{}};
try {Object.assign(prefs,JSON.parse(localStorage.getItem("bai-desktop-v1")));}catch{}
function save(){
  try {localStorage.setItem("bai-desktop-v1",JSON.stringify(prefs));}
  catch {note("Could not save changes on this device.");}
}
function appearance(){
  document.documentElement.classList.toggle("dark",prefs.theme==="Dark");
  $("#scene").className=prefs.wallpaper.toLowerCase();
  $("#query").placeholder="Search "+prefs.provider+" or enter an address";
}
const contexts=new Map(), history=[];
let tabs=[],current,panel="",lastBounds="",editing=false;
const context=()=>contexts.get(current.id);
function bounds(){
  const top=Math.round($("#chrome").getBoundingClientRect().height*devicePixelRatio);
  const side=Math.round($("#side").getBoundingClientRect().width*devicePixelRatio);
  if(lastBounds!==top+":"+side){send("layout",{top,side});lastBounds=top+":"+side;}
}
const resize=new ResizeObserver(bounds);
resize.observe($("#chrome"));resize.observe($("#side"));
function showPanel(next){
  panel=next;
  $("#side").hidden=!panel;
  if(panel)drawPanel();
  bounds();
}
function origin(url){try{return new URL(url).origin;} catch{return "";}}
function siteName(url){try{return new URL(url).host;}catch{return "";}}
function searchFrom(url){
  try {
    const params=new URL(url).searchParams;
    for(const key of ["q","query","search","search_query","keywords","k","s"]) {
      const raw=params.get(key);
      if(raw && raw.length<220 && !raw.includes("@") && !raw.includes("://"))return raw;
    }
  } catch{}
  return "";
}
function go(value,newTab=false){
  const dest=destination(value,prefs.provider);
  if(!dest){note("Use a website address or a search phrase.");return;}
  editing=false;document.activeElement?.blur();
  if(!newTab){
    const c=context();
    c.query=dest.query;c.custom=false;c.at=Date.now();
    c.watching="";
  }
  showPanel("");
  send(newTab?"open":"go",{url:dest.url});
}
function time(){
  const now=new Date();
  $("#clock").textContent=now.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",hour12:false});
  $("#date").textContent=now.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});
}
function shortcuts(){
  const list=$("#shortcuts");list.replaceChildren();
  for(const pin of prefs.pins){
    const item=el("div","shortcut"), tile=el("div","tile");
    if(pin.mark==="wiki")tile.append(el("span","wiki","W"));
    else if(["youtube","gmail","maps","github"].includes(pin.mark)){
      const logo=el("img");logo.alt="";logo.width=26;logo.height=26;logo.src=pin.mark+".svg";tile.append(logo);
    }else tile.textContent=pin.title.slice(0,1).toUpperCase();
    const b=button("",e=>go(pin.url,e.ctrlKey)); b.title=pin.url;
    b.append(tile,el("span","caption",pin.title));
    const remove=removeButton("Remove "+pin.title,()=>{prefs.pins=prefs.pins.filter(x=>x!==pin);save();shortcuts();});
    remove.className="remove";item.append(b,remove);list.append(item);
  }
  if(prefs.pins.length>=8)return;
  const item=el("div","shortcut"), tile=el("span","tile more");tile.append(icon("plus"));
  const b=button("",()=>{$("#pin").reset();$("#pinError").textContent="";$("#add").showModal();});
  b.append(tile,el("span","caption","Add shortcut"));item.append(b);list.append(item);
}
$("#pin").onsubmit=e=>{
  e.preventDefault();
  const dest=destination($("#pinUrl").value,prefs.provider,false),title=$("#pinName").value.trim();
  if(!dest||!title){$("#pinError").textContent="Enter a name and a full website address.";return;}
  prefs.pins.push({title,url:dest.url});save();shortcuts();$("#add").close();
};
$("#search").onsubmit=e=>{e.preventDefault();go($("#query").value);};
$("#addressbar").onsubmit=e=>{e.preventDefault();go($("#address").value);};
$("#address").onfocus=e=>{editing=true;e.target.select();};
$("#address").onblur=()=>{editing=false;$("#address").value=current?.url||"";};
function drawTabs(){
  const strip=$("#tabs"),scroll=strip.scrollLeft;
  strip.replaceChildren();
  for(const tab of tabs){
    const box=el("div","tab");box.setAttribute("role","tab");
    box.setAttribute("aria-selected",tab.id===current.id);
    let mark=icon("web");
    if(tab.home){mark=el("img");mark.src="mark.svg";mark.alt="";}
    if(tab.loading)mark=el("i","spin");
    const txt=el("span","",tab.title);txt.dir="auto";
    const close=removeButton("Close tab",e=>{e.stopPropagation();send("closeTab",{id:tab.id});});
    box.onclick=()=>send("select",{id:tab.id});
    box.onauxclick=e=>{if(e.button===1)send("closeTab",{id:tab.id});};
    box.title=tab.title;box.append(mark,txt,close);strip.append(box);
  }
  strip.scrollLeft=scroll;
}
function paintStar(){
  const b=control("bookmark");b.disabled=current.home;
  b.classList.toggle("pinned",prefs.saved.some(s=>s.url===current.url));
}
function bookmark(){
  if(current.home)return;
  const pos=prefs.saved.findIndex(s=>s.url===current.url);
  if(pos<0){prefs.saved.unshift({url:current.url,title:current.title});note("Bookmark saved");}
  else {prefs.saved.splice(pos,1);note("Bookmark removed");}
  save();paintStar();if(panel==="bookmarks")drawPanel();
}
function update(state){
  const last=current;tabs=state.tabs;current=tabs.find(t=>t.id===state.active);
  for(const t of tabs)if(!contexts.has(t.id))contexts.set(t.id,{query:"",at:0,custom:false,watching:"",result:null,original:false});
  for(const id of contexts.keys())if(!tabs.some(t=>t.id===id))contexts.delete(id);
  const switched=last?.id!==current.id;
  if(switched || current.home!==last?.home) {
    editing=false;
    $("#query").value="";
    if(document.activeElement?.tagName==="INPUT")document.activeElement.blur();
  }
  if(switched || JSON.stringify(state.tabs)!==JSON.stringify(update.last)){
    drawTabs();update.last=tabs;
    if(switched)$("#tabs [aria-selected=true]")?.scrollIntoView({inline:"nearest"});
  }
  if(!editing)$("#address").value=current.url;
  $("#scene").hidden=!current.home;
  $("#loading").hidden=current.home;
  $("#protocol use").setAttribute("href",current.home?"#find":"#web");
  control("back").disabled=!current.back;
  control("forward").disabled=!current.forward;
  control("reload").querySelector("use").setAttribute("href",current.loading?"#x":"#refresh");
  control("reload").title=current.loading?"Stop loading":"Reload (Ctrl+R)";
  paintStar();
  const c=context();
  const changed=switched||last?.url!==current.url||last?.loading!==current.loading;
  if(changed){
    c.result=null;c.watching="";c.data=null;
    if(!switched && origin(last.url)!==origin(current.url))c.original=false;
    if(current.home){c.query="";c.custom=false;}
    if(!current.home && !current.loading){
      const search=searchFrom(current.url);
      if(search && (!c.custom || c.custom!==current.url) && (prefs.sites[origin(current.url)] || c.query===search)){c.query=search;c.at=Date.now();c.custom=false;}
      if(Date.now()-c.at>1800000){c.query="";c.custom=false;}
      watch();
    }
    if(panel)drawPanel();
  }
  $("#adapt").classList.toggle("on",!!prefs.sites[origin(current.url)]);
  if(panel==="tabs")drawPanel();
}

function siteMsg(cmd,extra={}){
  send(cmd,{id:current.id,url:current.url,...extra});
}
function watch(){
  const c=context();
  if(current.home || current.loading || !prefs.sites[origin(current.url)] || c.watching===current.url)return;
  c.watching=current.url;
  siteMsg("watch");
}
function detachAll(site){
  for(const t of tabs){
    if(origin(t.url)!==site)continue;
    send("detach",{id:t.id,url:t.url});
    const c=contexts.get(t.id);
    c.data=null;c.result=null;c.watching="";c.original=false;
  }
}
function rerank(){
  const c=context(),data=c.data,profile=prefs.sites[origin(current.url)];
  if(!profile || !data)return;
  if(Date.now()-c.at>1800000)c.query="";
  const result=rank(profile,data.labels,data.group,c.query);
  c.result=result;
  siteMsg("adapt",{revision:data.revision,order:c.original?[]:result.order,pick:c.original?-1:result.pick});
}
function sample(m){
  if(m.id!==current.id || m.url!==current.url || context().watching!==m.url)return;
  const site=origin(m.url),profile=prefs.sites[site];
  if(!profile)return;
  let data;
  try {data=JSON.parse(m.raw);} catch{return;}
  if(!data || data.bai!==1 || !Number.isSafeInteger(data.revision) || data.revision>1e8 || data.revision<1)return;
  const c=context();
  if(data.kind==="scan"){
    if(!Array.isArray(data.labels)||data.labels.length>72||!data.labels.every(t=>typeof t==="string"&&t.length<=108)||
      !Array.isArray(data.group)||data.group.length>72||new Set(data.group).size!==data.group.length||
      !data.group.every(i=>Number.isInteger(i)&&i>=0&&i<data.labels.length))return;
    c.data=data;rerank();
    if(panel==="adapt"&&!$("#panel input:focus"))drawPanel();
  }else if(["click","read"].includes(data.kind) && !c.original && c.data?.revision===data.revision &&
           Number.isInteger(data.index) && c.data.labels[data.index] && Date.now()-(c.lastHit||0)>650){
    c.lastHit=Date.now();
    prefs.sites[site]=learn(profile,c.data.labels[data.index],data.kind);
    save();
    // Hold the order steady until the next page, explicit refresh or change of focus.
    if($("#observed"))$("#observed").textContent=observed(prefs.sites[site]);
  }
}
function observed(p){const count=p.count||0;return count+" reading or click signals saved locally. Changes apply on the next page.";}

function drawPanel(){
  $("#paneltitle").textContent={adapt:"Adapt this site",settings:"Customize BAI",history:"History",bookmarks:"Bookmarks",tabs:"All tabs"}[panel];
  const box=$("#panel");box.replaceChildren();
  function text(t,tag="p"){const n=el(tag,"",t);box.append(n);return n;}
  function btn(t,fn,cls="quiet"){box.append(button(t,fn,cls));}
  function row(title,detail,fn,remove,best=false){
    const item=el("div","lineitem"), b=button("",fn,"entry"+(best?" best":""));
    b.append(el("span","",title),el("small","",detail));b.title=title;
    item.append(b);if(remove)item.append(removeButton("Remove "+title,remove));box.append(item);
  }
  if(panel==="adapt"){
    const site=origin(current.url);
    if(!site){
      text("Follow your search","h3");
      text("Search from this tab, open a result, then choose Adapt on that website. You can also enter a focus directly.");
      text("BAI promotes relevant cards on compatible pages and highlights matching headings on other pages. You choose which sites can learn.");
      btn("Search the web",()=>{showPanel("");$("#query").focus();},"primary");
      const sites=Object.keys(prefs.sites);
      if(sites.length)text("Sites with learning on","h4");
      for(const s of sites)row(siteName(s),"Visit site",()=>go(s),()=>{detachAll(s);delete prefs.sites[s];save();drawPanel();});
      return;
    }
    text(site,"h3");
    if(current.loading){text("Waiting for this page to load…");return;}
    const c=context(),p=prefs.sites[site];
    if(!p){
      text("Use your current search and this site’s section headings to bring relevant content forward.");
      text("BAI learns from clicks and reading time. It saves topic weights on this PC for this site. Search focus stays in this tab for up to 30 minutes.");
      text("Avoid enabling on private pages. A site can see layout changes and infer what interests you.");
      btn("Enable for this site",()=>{
        prefs.sites[site]={count:0,weights:[],time:Date.now()};save();
        const search=searchFrom(current.url);
        if(search){c.query=search;c.at=Date.now();}
        $("#adapt").classList.add("on");watch();drawPanel();
      },"primary");
      return;
    }
    const group=el("div","segment");
    for(const [name,original] of [["Adapted",false],["Original",true]]){
      group.append(button(name,()=>{c.original=original;rerank();drawPanel();},c.original===original?"picked":""));
    }
    box.append(group);
    text("Search focus","h4");
    const form=el("form","focus"),input=el("input"),apply=el("button","mini");
    input.placeholder="Topics to prioritize";input.value=c.query;input.maxLength=180;input.autocomplete="off";input.setAttribute("aria-label","Search focus");
    apply.title="Apply focus";apply.append(icon("right"));form.append(input,apply);box.append(form);
    form.onsubmit=e=>{e.preventDefault();c.query=input.value.trim();c.at=Date.now();c.custom=current.url;c.original=false;rerank();drawPanel();};
    if(c.original)text("Original layout restored. Learning is paused in this tab.");
    else if(!c.data)text("Looking for sections on this page…");
    else if(c.data.blocked)text("Adaptation is paused on this sensitive page.");
    else if(!c.data.labels.length)text("No supported headings found here. This layout is unchanged.");
    else {
      const r=c.result;
      text(r.moved?"Matched cards moved up. Select a section below to jump to it.":r.pick>=0?"The strongest match is highlighted. Select a heading to jump to it.":"No strong match yet. Add a focus above or read a few sections.");
      text("On this page","h4");
      const all=[...r.hits,...c.data.labels.map((label,i)=>({label,i})).filter(x=>!r.hits.some(h=>h.i===x.i))];
      for(const entry of all.slice(0,8)){
        const why=entry.direct?"Matches your search":entry.score?"Based on past reading":"Page heading";
        row(entry.label,why,()=>siteMsg("jump",{revision:c.data.revision,pick:entry.i}),null,r.pick===entry.i);
      }
    }
    box.append(el("hr"));text(observed(p)).id="observed";
    btn("Apply latest learning",()=>{c.original=false;rerank();drawPanel();});
    btn("Turn off and forget this site",()=>{
      detachAll(site);delete prefs.sites[site];save();$("#adapt").classList.remove("on");drawPanel();
    });
  }else if(panel==="settings"){
    for(const [field,name,options] of [["provider","Search engine",Object.keys(providers)],["theme","Browser theme",["Light","Dark"]],["wallpaper","Wallpaper",["Summit","Dusk","Solid"]]]){
      const label=el("label","option",name),select=el("select");
      for(const t of options)select.append(new Option(t,t,false,prefs[field]===t));
      select.onchange=()=>{prefs[field]=select.value;save();appearance();};
      label.append(select);box.append(label);
    }
    box.append(el("hr"));
    btn("New tab",()=>action("new"));btn("Reopen closed tab",()=>action("reopen"));
    btn("Downloads",()=>action("downloads"));
    btn("Restore standard shortcuts",()=>{prefs.pins=seed;shortcuts();save();note("Shortcuts reset");});
    text("Website adaptation","h4");
    text("Use Adapt to enable learning on individual websites. The website gets the new layout, while your topic weights stay on this PC.");
    const sites=Object.keys(prefs.sites);
    if(!sites.length)text("No sites enabled.");
    for(const s of sites)row(siteName(s),"Learning enabled · × to forget",()=>go(s),()=>{
      detachAll(s);delete prefs.sites[s];save();$("#adapt").classList.toggle("on",!!prefs.sites[origin(current.url)]);drawPanel();
    });
  }else if(panel==="tabs"){
    for(const t of tabs)row(t.title,siteName(t.url)||"New tab",()=>{showPanel("");send("select",{id:t.id});},()=>send("closeTab",{id:t.id}),t.id===current.id);
  }else{
    const list=panel==="history"?history:prefs.saved;
    if(panel==="history")text("Pages opened in this window. This list clears when you close BAI.");
    if(!list.length)text(panel==="history"?"No visits yet.":"Press Ctrl+D on a page to bookmark it.");
    else{
      if(panel==="history")btn("Clear this list",()=>{history.length=0;drawPanel();});
      list.forEach((t,i)=>row(t.title,siteName(t.url),()=>go(t.url),()=>{list.splice(i,1);save();drawPanel();paintStar();}));
    }
  }
}
function action(name){
  if(!current)return;
  if(["tabs","history","bookmarks","settings","adapt"].includes(name))return showPanel(panel===name?"":name);
  if(name==="address"){$("#address").focus();$("#address").select();return;}
  if(name==="dismiss")return showPanel("");
  if(name==="bookmark")return bookmark();
  if(name==="cancel")return $("#add").close();
  if(name==="closeTab")return send("closeTab",{id:current.id});
  if(name==="reload"&&current.loading)return send("stop");
  if(["next","previous"].includes(name)||/^tab\d$/.test(name)){
    const n=name.startsWith("tab")?(name==="tab9"?tabs.length-1:Number(name[3])-1):
      (tabs.indexOf(current)+tabs.length+(name==="next"?1:-1))%tabs.length;
    if(tabs[n])send("select",{id:tabs[n].id});
    return;
  }
  if(["new","home","reopen","downloads"].includes(name))showPanel("");
  send(name);
}
document.addEventListener("click",e=>{
  const item=e.target.closest("[data-act]");
  if(item)action(item.dataset.act);
});
$("#drag").onmousedown=e=>{if(e.button===0)send("drag");};
$("#drag").ondblclick=()=>send("maximize");
$("#tabs").onwheel=e=>{$("#tabs").scrollLeft+=e.deltaY;};
document.addEventListener("keydown",e=>{
  if($("#add").open)return;
  const k=e.key.toLowerCase();
  let act;
  if(e.ctrlKey){
    act=(e.shiftKey?{t:"reopen",o:"bookmarks",tab:"previous"}:
      {l:"address",k:"address",t:"new",w:"closeTab",r:"reload",d:"bookmark",h:"history",j:"downloads",tab:"next"})[k];
    if(/^[1-9]$/.test(k))act="tab"+k;
  }else if(e.altKey)act={d:"address",arrowleft:"back",arrowright:"forward",home:"home"}[k];
  else if(k==="f5")act="reload";
  else if(k==="f6")act="address";
  else if(k==="escape"){
    if(editing){$("#address").blur();return;}
    showPanel("");return;
  }
  if(act){e.preventDefault();action(act);}
});
host.addEventListener("message",({data:m})=>{
  if(m.type==="state")update(m);
  if(m.type==="action")action(m.action);
  if(m.type==="sample")sample(m);
  if(m.type==="error")note(m.message);
  if(m.type==="visit" && history[0]?.url!==m.url){
    history.unshift({title:m.title,url:m.url});history.splice(150);
    if(panel==="history")drawPanel();
  }
  if(m.type==="window"||m.type==="state")control("maximize").title=m.maximized?"Restore":"Maximize";
});
appearance();shortcuts();time();setInterval(time,15000);
setInterval(()=>{
  for(const c of contexts.values())if(c.query && Date.now()-c.at>1800000){
    c.query="";if(c===context()){rerank();if(panel==="adapt")drawPanel();}
  }
},10000);
send("ready");bounds();
