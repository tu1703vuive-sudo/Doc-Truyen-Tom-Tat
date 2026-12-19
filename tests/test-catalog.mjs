import assert from "node:assert/strict";
import {validEntry,githubRepo,githubCatalog,dbURL,staticCatalog} from "../catalog.js";
globalThis.location=new URL("https://tu1703vuive-sudo.github.io/Doc-Truyen-Tom-Tat/");
assert.deepEqual(githubRepo(),{owner:"tu1703vuive-sudo",repo:"Doc-Truyen-Tom-Tat"});
assert.equal(validEntry({file:"../private.db"}),null);
assert.equal(validEntry({file:"folder/book.db"}),null);
assert.equal(validEntry({file:"book.exe"}),null);
const sample=validEntry({file:"Truyện mới.db",title:"Truyện mới",size:123,version:"a".repeat(40),ready:1,total:2});
assert.equal(dbURL(sample).href,"https://tu1703vuive-sudo.github.io/Doc-Truyen-Tom-Tat/db/Truy%E1%BB%87n%20m%E1%BB%9Bi.db?v="+"a".repeat(40));
globalThis.fetch=async(url)=>{
 const u=String(url);
 if(u.includes("api.github.com")){
   assert.match(u,/repos\/tu1703vuive-sudo\/Doc-Truyen-Tom-Tat\/contents\/db$/);
   return new Response(JSON.stringify([{type:"file",name:"Truyện mới.db",size:123,sha:"a".repeat(40)},{type:"file",name:"truyen-02.db",size:456,sha:"b".repeat(40)},{type:"dir",name:"sub.db"},{type:"file",name:"catalog.json"}]),{status:200});
 }
 assert.match(u,/\/db\/catalog.json$/);
 return new Response(JSON.stringify({books:[sample,sample,{file:"../private.db"}]}),{status:200});
};
const catalog=await staticCatalog();assert.equal(catalog.length,1);
const discovered=await githubCatalog(catalog);assert.equal(discovered.length,2);
assert.equal(discovered.find(e=>e.file===sample.file).ready,1);
assert.equal(discovered.find(e=>e.file==="truyen-02.db").title,"truyen 02");
console.log("PASS: static catalog validation, GitHub repo discovery, new DB discovery, per-file URL");
