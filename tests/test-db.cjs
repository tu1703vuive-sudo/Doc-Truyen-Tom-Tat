const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const init=require("../vendor/sql-wasm.js");
const {readNovelDatabase}=require("../db-reader.js");
(async()=>{
const SQL=await init({locateFile:f=>path.join(__dirname,"../vendor",f)});
const name=process.argv[2];
if(!name){console.log("Cách chạy: node tests/test-db.cjs /path/to/01_chapter_knowledge.db");process.exit(1)}
const db=new SQL.Database(fs.readFileSync(name));
const b=readNovelDatabase(db,path.basename(name));
assert.equal(b.title,"Người khác luyện cấp ta tu tiên");
assert.equal(b.total,1009);
assert.equal(b.readyCount,129);
const c=b.chapters.find(c=>c.number==="1");
assert.equal(c.main.length,3033);
assert.equal(c.ready,true);
assert(c.characters.includes("Tô Tỉnh"));
assert(b.chapters.some(c=>!c.ready));
console.log("PASS file mẫu:",b.title,b.total,b.readyCount,c.main.length);
db.close();
const synthetic=new SQL.Database();
synthetic.run("CREATE TABLE chapter_info(chapter_id TEXT,chapter_number TEXT,title TEXT,chapter_order INTEGER,status TEXT);CREATE TABLE chapter_summaries(chapter_id TEXT,main_content TEXT,revision INTEGER,is_current INTEGER);CREATE TABLE project_meta(key TEXT,value TEXT);INSERT INTO project_meta VALUES('book_title','Truyện thử');INSERT INTO chapter_info VALUES('x','1','Chương 1',1,'done'),('y','2','Chương 2',2,'pending');INSERT INTO chapter_summaries VALUES('x','cũ',1,0),('x','mới',2,1),('y','cũ không hiện hành',1,0);");
const s=readNovelDatabase(synthetic,"test.db");
assert.equal(s.readyCount,1);assert.equal(s.chapters[0].main,"mới");assert.equal(s.chapters[1].ready,false);
synthetic.close();console.log("PASS bản hiện hành, chương chờ, DB thứ hai");
})();
