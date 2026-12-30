export const providers = {
  Google:"https://www.google.com/search?q=", Bing:"https://www.bing.com/search?q=",
  DuckDuckGo:"https://duckduckgo.com/?q="
};

export function destination(raw, provider="Google", search=true) {
  let s=raw.trim();
  if (!s || /[\u0000-\u001f\\]/.test(s)) return null;
  const explicit = /^https?:\/\//i.test(s);
  const local = /^(localhost|127(?:\.\d+){3}|\[::1\])(:\d+)?(\/|$)/i.test(s);
  const looksLikeSite = /^[^\s/?#]+\.[^\s/?#]+(?:[/?#]|$)/u.test(s) || /^\[[\da-f:]+\]/i.test(s);
  if (!explicit && !local && /^[a-z][a-z+.-]*:/i.test(s) && !/^[\w.-]+:\d+(?:\/|$)/.test(s)) return null;
  if (explicit || local || looksLikeSite) {
    try {
      const url = new URL(explicit ? s : (local ? "http://" : "https://")+s);
      if (url.username || url.password || !["http:","https:"].includes(url.protocol) || url.hostname==="bai-ui.invalid") return null;
      return {url:url.href,query:""};
    } catch { return null; }
  }
  return search ? {url:(providers[provider]||providers.Google)+encodeURIComponent(s),query:s} : null;
}

const stop=new Set("the a an or to my of in is can for from best how this with and that what where on near at i your about find search buy more are me new do you".split(" "));
export function terms(text) {
  return [...new Set((text.toLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]{2,36}/gu)||[])
    .filter(x=>!stop.has(x) && !/^\d+$/.test(x))
    .map(x=>x.length>4 && /[^s]s$/.test(x) ? x.slice(0,-1) : x))].slice(0,16);
}
// Compact term identifiers only. They are not an encryption or anonymity mechanism.
function key(word) {
  let h=2166136261;
  for (let i=0;i<word.length;i++) h=Math.imul(h^word.charCodeAt(i),16777619);
  return (h>>>0).toString(36);
}
const week=7*86400000;
const decay=(age)=>2**(-Math.max(0,age)/week);
export function learn(profile, label, kind, now=Date.now()) {
  const words=terms(label);
  if (!words.length) return profile;
  const weights = new Map();
  for (const [id,score] of profile.weights || []) {
    const next=score*decay(now-profile.time)*.94;
    if (next>.025) weights.set(id,next);
  }
  for (const term of words) {
    const id=key(term);
    weights.set(id,(weights.get(id)||0)+(kind==="click"?1:.25));
  }
  return {time:now,count:(profile.count||0)+1,weights:[...weights].sort((a,b)=>b[1]-a[1]).slice(0,160)};
}
export function rank(profile,labels,group,query,now=Date.now()) {
  const want=terms(query), weights=new Map(profile.weights||[]);
  const results=labels.map((label,i)=>{
    const words=terms(label);
    const direct=words.filter(w=>want.includes(w)).length;
    const weight=words.reduce((sum,w)=>sum+(weights.get(key(w))||0),0)*decay(now-(profile.time||now));
    const learned=(profile.count||0)>=2 ? Math.min(3,weight/Math.sqrt(words.length||1)) : 0;
    return {i,label,direct,score:direct*5+(learned>.14?learned:0)};
  }).sort((a,b)=>b.score-a.score || a.i-b.i);
  const hits=results.filter(r=>r.score>0);
  const order=results.filter(r=>group.includes(r.i)).map(r=>r.i);
  return {hits,order,pick:hits.length?hits[0].i:-1,moved:order.some((n,i)=>group[i]!==n)};
}
