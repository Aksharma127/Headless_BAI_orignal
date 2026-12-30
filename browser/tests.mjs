import test from "node:test";
import assert from "node:assert/strict";
import { destination, rank, learn, terms } from "./ui/model.js";
import {readFileSync,existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {join} from "node:path";

const labels=["Recent articles","Phone accessories","Headphones","Delivery options"];
const cards=[1,2,3];
const fresh={weights:[],count:0};
test("load sites and loopback URLs directly",()=>{
  assert.equal(destination("example.com/a").url,"https://example.com/a");
  assert.equal(destination("127.0.0.1:8010").url,"http://127.0.0.1:8010/");
  assert.equal(destination("localhost:4000/?q=cases").url,"http://localhost:4000/?q=cases");
});
test("untrusted schemes and credentials do not become navigation targets",()=>{
  for(const bad of ["javascript:alert(1)","file:///C:/notes","data:text/plain,x","https://user:pass@example.org","https://bai-ui.invalid","ftp://example.com","vbscript:foo",""]) assert.equal(destination(bad),null,bad);
});
test("search provider and query encoding",()=>{
  assert.deepEqual(destination("cases & covers","DuckDuckGo"),{url:"https://duckduckgo.com/?q=cases%20%26%20covers",query:"cases & covers"});
  assert.equal(destination("words only","Google",false),null);
});
test("no signal leaves the publisher's order alone",()=>{
  assert.deepEqual(rank(fresh,labels,cards,"").order,cards);
  assert.equal(rank(fresh,labels,cards,"missing").pick,-1);
});
test("current search promotes only eligible cards, with deterministic ties",()=>{
  const r=rank(fresh,labels,cards,"headphones");
  assert.equal(r.pick,2);
  assert.deepEqual(r.order,[2,1,3]);
  assert.deepEqual(rank(fresh,labels,cards,"articles").order,cards);
  assert.equal(rank(fresh,labels,[],"articles").pick,0);
});
test("partial terms, simple plurals and Unicode",()=>{
  assert.ok(terms("Downloads").includes("download"));
  assert.equal(rank(fresh,["Новости","Книги"],[0,1],"книги").pick,1);
  assert.equal(rank(fresh,labels,cards,"head").pick,-1);
});
test("learning requires repeated evidence and uses no raw heading in storage",()=>{
  const p=learn(fresh,"Delivery options","click");
  assert.equal(rank(p,labels,cards,"").pick,-1);
  const learned=learn(p,"Delivery options","read");
  assert.equal(rank(learned,labels,cards,"").pick,3);
  assert.equal(rank(fresh,labels,cards,"").pick,-1);
  assert.ok(!JSON.stringify(learned).includes("Delivery"));
});
test("direct intent overrides older interests and weight fades",()=>{
  let p=fresh;
  for(let i=0;i<12;i++)p=learn(p,"Headphones","click",1000+i);
  assert.equal(rank(p,labels,cards,"",2000).pick,2);
  assert.equal(rank(p,labels,cards,"delivery",2000).pick,3);
  assert.equal(rank(p,labels,cards,"",90*86400000).pick,-1);
});
test("a click has more weight than dwell and later interests can take over",()=>{
  let p=learn(fresh,"Delivery options","click");
  p=learn(p,"Headphones","read");
  assert.equal(rank(p,labels,cards,"").pick,3);
  for(let i=0;i<3;i++)p=learn(p,"Headphones","click");
  assert.equal(rank(p,labels,cards,"").pick,2);
});
test("local UI references are packaged and IDs unique",()=>{
  const root=fileURLToPath(new URL("./ui/",import.meta.url));
  const html=readFileSync(join(root,"browser.html"),"utf8");
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const [,path] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
    assert.ok(path.startsWith("#")?ids.includes(path.slice(1)):existsSync(join(root,path)),path);
  }
  for(const name of ["site.js","model.js","summit.webp","dm-sans-latin-wght-normal.woff2","gmail.svg","youtube.svg","maps.svg","github.svg"]) assert.ok(existsSync(join(root,name)),name);
});
