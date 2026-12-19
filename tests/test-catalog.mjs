import assert from "node:assert/strict";
import {validEntry,githubRepo,githubCatalog,dbURL,staticCatalog,pairKey} from "../catalog.js";
globalThis.location=new URL("https://tu1703vuive-sudo.github.io/Doc-Truyen-Tom-Tat/");
assert.deepEqual(githubRepo(),{owner:"tu1703vuive-sudo",repo:"Doc-Truyen-Tom-Tat"});
for(const x of [{file:"../private.db"},{file:"folder/book.db"},{file:"book.exe"},{file:"x.db",path:"db/../x.db"},{file:"x.db",path:"another/x.db"}])assert.equal(validEntry(x),null);
const legacy=validEntry({file:"Truyện mới.db",title:"Truyện mới",size:123,version:"a".repeat(40),ready:1,total:2});
assert.equal(legacy.key,"Truyện mới.db");assert.equal(legacy.kind,"summary");
assert.equal(dbURL(legacy).href,"https://tu1703vuive-sudo.github.io/Doc-Truyen-Tom-Tat/db/Truy%E1%BB%87n%20m%E1%BB%9Bi.db?v="+"a".repeat(40));
assert.equal(pairKey("Truyện mới_TOMTAT.DB"),pairKey("TRUYỆN MỚI.db".normalize("NFD")));
const file=(name,sha="b")=>({type:"file",name,sha:sha.repeat(40),size:456});
const dir=name=>({type:"dir",name});
const listing={
 "":[dir("db"),dir("truyen-goc")],
 "db":[file("Truyện mới.db","a"),dir("truyen-goc"),dir("truyen-tom-tat")],
 "db/truyen-goc":[file("Truyện mới.db")],
 "db/truyen-tom-tat":[file("Truyện mới_tomtat.db","c")],
 "truyen-goc":[file("truyen-02.db","d")]
};
globalThis.fetch=async url=>{
 const u=String(url);
 if(u.includes("api.github.com")){
   const suffix=decodeURI(u.split("/contents")[1]).replace(/^\//,"");
   assert(Object.hasOwn(listing,suffix),suffix);
   return new Response(JSON.stringify(listing[suffix]),{status:200});
 }
 assert.match(u,/\/db\/catalog\.json$/);
 return new Response(JSON.stringify({books:[legacy,legacy,{file:"../private.db"}]}),{status:200});
};
const catalog=await staticCatalog();assert.equal(catalog.length,1);
const discovered=await githubCatalog(catalog);assert.equal(discovered.length,4);
assert.equal(discovered.find(e=>e.key===legacy.key).ready,1);
const a=discovered.find(e=>e.path==="db/truyen-goc/Truyện mới.db"),b=discovered.find(e=>e.path==="db/truyen-tom-tat/Truyện mới_tomtat.db");
assert.equal(a.kind,"original");assert.equal(b.kind,"summary");assert.equal(a.pair,b.pair);assert.notEqual(a.key,b.key);
assert(dbURL(a).pathname.includes("/db/truyen-goc/"));assert.equal(discovered.find(e=>e.file==="truyen-02.db").kind,"original");
console.log("PASS: legacy catalog, nested folders, root alias, safe paths, edition pairing, GitHub discovery");
