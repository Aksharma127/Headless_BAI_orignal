// Installed only in a site's main document on opt-in. Never read form fields,
// input events, cookies, message bodies or frame contents.
(() => {
  if (window.top !== window) return;
  if (typeof window.__baiPage === "function") window.__baiPage({op:"detach"});
  const page = location.href;
  const guarded = 'header,footer,nav,aside,dialog,[contenteditable],[role=dialog],[role=navigation],[role=banner],[role=toolbar],[aria-modal=true]';
  const heading = 'h1,h2,h3,h4,[role=heading],article[data-section] .name,[data-bai-title],[itemprop=name]:not(meta)';
  const sensitive = /(?:^|[\/_-])(checkout|billing|payment|password|signin|login|register|auth|account|inbox|messages)(?:[\/_.-]|$)/i;
  const changes = [];
  let gone = false, rev = 0, items = [], group = [], timer, monitor;
  const clean = s => s.replace(/\s+/g," ").trim().slice(0,108);
  const send = data => {
    if (!gone && location.href === page && document.visibilityState === "visible")
      window.chrome.webview.postMessage({bai:1, revision:rev, ...data});
  };
  function style(el, prop, value) {
    const before = el.style.getPropertyValue(prop), priority = el.style.getPropertyPriority(prop);
    el.style.setProperty(prop,value,"important");
    const after = el.style.getPropertyValue(prop);
    changes.push(() => {
      if (el.style.getPropertyValue(prop) === after) {
        if (before) el.style.setProperty(prop,before,priority);
        else el.style.removeProperty(prop);
      }
    });
  }
  function restore() {
    while (changes.length) changes.pop()();
  }
  const forbidden = () => sensitive.test(location.pathname) ||
    !!document.querySelector('input[type=password]:not([hidden]),input[autocomplete^="cc-"]');
  function safeGroup(parent, entries) {
    if (entries.length < 2 || parent === document.body || parent.children.length > 90) return false;
    const st = getComputedStyle(parent);
    if (!["grid","flex","block"].includes(st.display) || st.flexDirection.includes("reverse") ||
        parent.closest("ol,table,[role=tablist],[role=grid],[aria-live]")) return false;
    const visible = Array.from(parent.children).filter(n=>n.getClientRects().length);
    const positions = entries.map(entry => visible.indexOf(entry.el));
    if (positions.some((pos,i)=>pos < 0 || pos !== positions[0]+i)) return false;
    if (st.display === "block" && (visible.length > entries.length + 2 ||
        Array.from(parent.childNodes).some(n=>n.nodeType===3 && n.textContent.trim()))) return false;
    // A uniform row of floated, same-sized cards can wrap as a flex row.
    // Avoid changing layouts with mixed floats or unrelated neighboring boxes.
    const floats = st.display==="block" && visible.length===entries.length &&
      visible.every(el=>getComputedStyle(el).float==="left" &&
        Math.abs(el.offsetWidth-visible[0].offsetWidth)<3);
    return visible.every(el => {
      const css = getComputedStyle(el);
      return !el.matches("header,nav,form,aside,iframe,dialog") && !el.querySelector("form,textarea,input,select,[contenteditable]") &&
        ["relative","static"].includes(css.position) && (css.float === "none" || floats) &&
        css.order === "0" && css.gridRowStart === "auto" && css.gridColumnStart === "auto";
    });
  }
  function scan(force=false) {
    if (gone || document.hidden) return;
    if (location.href !== page) return stop();
    const blocked = forbidden(), found = [], seen = new Set();
    if (!blocked) {
      for (const h of document.querySelectorAll(heading)) {
        if (found.length >= 72) break;
        if (h.closest(guarded) || !h.getClientRects().length ||
            h.matches("input,textarea,select") || h.querySelector("input,textarea,select,[contenteditable]")) continue;
        // Some publishers put their entire result list in a search form. Only
        // consider linked result cards there, never the form controls.
        const result = h.closest('li,article,[role=listitem]');
        if (h.closest("form") && (!result || !result.querySelector("a[href]") ||
            result.querySelector("input,select,textarea,[contenteditable]"))) continue;
        const label = clean(h.innerText || "");
        if (!label || label.length < 2) continue;
        let el = h.closest('article,li,section,[data-bai-section],[data-section],[role=listitem]');
        if (!el || el.querySelector(heading) !== h) {
          el = h;
          for (let node=h.parentElement, i=0; node && i<4; i++,node=node.parentElement) {
            if (node.matches('body,main,section,article') || node.querySelectorAll(heading).length > 1) break;
            if (node.matches("div") && node.parentElement.children.length >= 2 &&
                Array.from(node.parentElement.children).some(other=>other!==node && other.tagName===node.tagName && other.querySelector(heading))) el=node;
          }
        }
        if (seen.has(el)) continue;
        seen.add(el);
        found.push({h,el,label});
      }
    }
    if (!force && found.length === items.length && found.every((a,i)=>a.h === items[i].h && a.label===items[i].label)) return;
    restore();
    items = found;
    group = [];
    const groups = new Map();
    for (const item of items) {
      if (item.el === item.h || !item.el.parentElement || item.el.matches("li") && item.el.closest("ol")) continue;
      const p = item.el.parentElement;
      if (!groups.has(p)) groups.set(p,[]);
      groups.get(p).push(item);
    }
    for (const [p,entries] of groups) {
      if (entries.length > group.length && safeGroup(p,entries)) group=entries;
    }
    rev++;
    send({kind:"scan",blocked,labels:items.map(x=>x.label),group:group.map(x=>items.indexOf(x))});
  }
  function apply(msg) {
    restore();
    if (msg.pick < 0 || !items[msg.pick] || forbidden()) return;
    const list = msg.order || [];
    if (group.length && list.length===group.length && new Set(list).size===list.length &&
        list.every(i=>group.includes(items[i])) && group.some((it,i)=>it!==items[list[i]])) {
      const p = group[0].el.parentElement;
      if (p && safeGroup(p,group)) {
        const all = Array.from(p.children);
        const slots = group.map(x=>all.indexOf(x.el));
        if (getComputedStyle(p).display==="block") {
          const row = getComputedStyle(group[0].el).float==="left";
          style(p,"display","flex");
          style(p,"flex-direction",row?"row":"column");
          if(row)style(p,"flex-wrap","wrap");
        }
        for (const [i,n] of all.entries()) {
          const j = list.findIndex(idx=>items[idx].el===n);
          style(n,"order",String(j===-1 ? i : slots[j]));
        }
      }
    }
    const best = items[msg.pick].h;
    style(best,"box-shadow","inset 3px 0 #ff713a");
    style(best,"background-color","rgba(255,153,68,.16)");
    style(best,"padding-inline-start","10px");
  }
  function click(event) {
    if (!event.isTrusted || !event.target.closest || event.target.closest(guarded+",input,textarea,select,label") || forbidden()) return;
    let index = items.findIndex(x=>x.h.contains(event.target));
    if (index < 0) index = items.findIndex(x=>x.el.contains(event.target));
    if (index>=0) send({kind:"click",index});
  }
  let last = -1, since = 0;
  const counted = new Set();
  function attention() {
    if (gone || !document.hasFocus() || document.hidden || forbidden()) { last=-1; return; }
    const target = innerHeight*.37;
    let distance=innerHeight, index=-1;
    items.forEach(({h},i)=>{
      const r=h.getBoundingClientRect();
      if (r.top>=0 && r.bottom<=innerHeight && r.width && Math.abs(r.top-target)<distance) {
        distance = Math.abs(r.top-target); index=i;
      }
    });
    if (last!==index) { last=index; since=Date.now(); }
    if (index>=0 && Date.now()-since>=7000 && !counted.has(items[index].label)) {
      counted.add(items[index].label);
      send({kind:"read",index});
    }
  }
  function visible() {if (!document.hidden) scan(true);}
  function stop() {
    gone=true;
    clearTimeout(timer);clearInterval(monitor);
    changesObserver.disconnect();
    document.removeEventListener("click",click,true);
    document.removeEventListener("visibilitychange",visible);
    window.removeEventListener("pagehide",stop);
    restore();
    delete window.__baiPage;
  }
  const changesObserver = new MutationObserver(() => {
    if (timer) return;
    timer=setTimeout(()=>{timer=0;scan();},700);
  });
  window.__baiPage = msg=>{
    if (msg.op==="detach" || page!==location.href) return stop();
    if (msg.revision!==rev) return;
    if (msg.op==="adapt") apply(msg);
    if (msg.op==="jump" && items[msg.pick]) items[msg.pick].h.scrollIntoView({block:"center",behavior:"smooth"});
  };
  window.addEventListener("pagehide",stop);
  document.addEventListener("click",click,true);
  document.addEventListener("visibilitychange",visible);
  changesObserver.observe(document.documentElement,{subtree:true,childList:true,characterData:true});
  monitor=setInterval(attention,1200);
  scan(true);
})();
