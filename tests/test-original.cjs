const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),zlib=require("node:zlib");
const init=require("../vendor/sql-wasm.js");
const {readNovelDatabase}=require("../db-reader.js");
(async()=>{
 const SQL=await init({locateFile:f=>path.join(__dirname,"../vendor",f)});
 const file=process.argv[2];
 if(file){
   const db=new SQL.Database(fs.readFileSync(file));
   const b=readNovelDatabase(db,path.basename(file));
   assert.equal(b.kind,"original");assert.equal(b.title,"Người khác luyện cấp ta tu tiên");assert.equal(b.total,1009);assert.equal(b.readyCount,1009);
   const lookup=new Map(b.chapters.map(c=>[c.id,c]));
   const rows=db.exec("SELECT id,text,raw_bytes FROM chapters")[0].values;
   for(const [id,text,rawBytes] of rows){const raw=zlib.inflateSync(text);assert.equal(raw.length,rawBytes);assert.equal(lookup.get("original_"+id).main,raw.toString("utf8").trim())}
   db.close();console.log("PASS original real DB: all 1009 compressed chapters match reference zlib");
 }
 const db=new SQL.Database();
 db.run("CREATE TABLE chapters(id INTEGER,chapter_number INTEGER,title TEXT,content TEXT);INSERT INTO chapters VALUES(1,1,'Test','Plain chapter'),(2,2,'Missing','')");
 const b=readNovelDatabase(db,"test.db");assert.equal(b.kind,"original");assert.equal(b.readyCount,1);assert.equal(b.chapters[0].main,"Plain chapter");
 db.close();console.log("PASS plain text original schema");
})().catch(e=>{console.error(e);process.exit(1)});
