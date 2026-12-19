/* A read-only adapter for Novel Intelligence chapter databases. Shared by the worker and tests. */
(function (global) {
  const getText = v => v == null ? "" : String(v);
  const arrayJSON = v => { try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
  const LIMIT_CHAPTER=8*1024*1024, LIMIT_BOOK=180*1024*1024;
  const fallbackTitle=filename=>filename.replace(/\.(db|sqlite3?)$/i,"").replace(/_tomtat$/i,"").replace(/[_-]+/g," ");
  function decompressText(value,expected,remaining){
    if(value==null)return "";
    const decoder=new TextDecoder("utf-8",{fatal:true});
    if(typeof value==="string"){
      if(value.length*3>remaining||value.length*3>LIMIT_CHAPTER)throw Error("Nội dung chương hoặc truyện quá lớn cho trình duyệt.");
      return value;
    }
    if(!(value instanceof Uint8Array))throw Error("Cột nội dung chương không phải TEXT hoặc BLOB.");
    if(!value.length)return "";
    if(expected!=null&&Number(expected)>Math.min(remaining,LIMIT_CHAPTER))throw Error("Nội dung chương hoặc truyện quá lớn cho trình duyệt.");
    // Actual Novel Intelligence Source/novel.db stores UTF-8 text as a zlib stream.
    if((value[0]&15)!==8||((value[0]<<8)+value[1])%31!==0)throw Error("Định dạng BLOB chương không phải zlib đã xác minh.");
    const engine=global.fflate||(typeof require!=="undefined"?require("./vendor/fflate.js"):null);
    if(!engine)throw Error("Thiếu bộ giải nén zlib.");
    let total=0;const chunks=[];
    const stream=new engine.Unzlib((chunk)=>{total+=chunk.length;if(total>Math.min(LIMIT_CHAPTER,remaining))throw Error("Nội dung giải nén vượt giới hạn an toàn.");chunks.push(chunk)});
    for(let off=0;off<value.length;off+=16384)stream.push(value.subarray(off,Math.min(value.length,off+16384)),off+16384>=value.length);
    if(expected!=null&&Number.isFinite(Number(expected))&&Number(expected)>0&&total!==Number(expected))throw Error("Kích thước chương sau giải nén không khớp DB.");
    const raw=new Uint8Array(total);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length}
    return decoder.decode(raw);
  }
  function readOriginal(db,filename,rows,tables){
    if(!tables.has("chapters"))throw Error("Không tìm thấy bảng chapters của DB truyện gốc hoặc hai bảng tóm tắt.");
    const cols=new Set(rows("PRAGMA table_info(chapters)").map(r=>r.name));
    const bodyCol=cols.has("text")?"text":cols.has("content")?"content":null;
    const numberCol=cols.has("num")?"num":cols.has("chapter_number")?"chapter_number":null;
    if(!bodyCol||!numberCol)throw Error("DB gốc chưa hỗ trợ: cần chapters.num + text (zlib) hoặc chapter_number + content (TEXT).");
    const select=["id","book","title","url","source_url","raw_bytes","chapter_order",numberCol,bodyCol].filter(c=>cols.has(c));
    const data=rows("SELECT "+select.map(c=>'"'+c+'"').join(",")+" FROM chapters");
    if(!data.length)throw Error("DB gốc chưa có chương.");
    const bookIds=new Set(data.map(r=>r.book).filter(x=>x!=null));
    if(bookIds.size>1)throw Error("DB chứa nhiều truyện; hãy xuất riêng từng truyện thành một DB.");
    let title="";
    if(tables.has("books")){
      const bcols=new Set(rows("PRAGMA table_info(books)").map(r=>r.name));
      if(bcols.has("title")){
        const bks=rows("SELECT "+(bcols.has("id")?"id,":"")+"title FROM books");
        const one=bookIds.size===1?bks.find(b=>b.id===Array.from(bookIds)[0]):bks.length===1?bks[0]:null;
        if(one)title=getText(one.title).trim();
        else if(bks.length>1)throw Error("Không xác định được truyện duy nhất trong DB gốc.");
      }
    }
    if(!title&&tables.has("project_meta")){const c=new Set(rows("PRAGMA table_info(project_meta)").map(x=>x.name));if(c.has("key")&&c.has("value"))title=getText(rows("SELECT value FROM project_meta WHERE key='book_title' LIMIT 1")[0]?.value).trim()}
    let remaining=LIMIT_BOOK;const ids=new Set();
    const chapters=data.map((r,i)=>{
      const num=getText(r[numberCol]).trim();
      if(!num)throw Error("DB gốc có chương thiếu số chương.");
      const id=r.id!=null?"original_"+getText(r.id):"original_row_"+(i+1);
      if(ids.has(id))throw Error("DB gốc có ID chương trùng.");ids.add(id);
      let main="";try{main=decompressText(r[bodyCol],r.raw_bytes,remaining).trim()}catch(e){throw Error("Chương "+num+": "+e.message)}
      remaining-=new TextEncoder().encode(main).length;if(remaining<0)throw Error("Tổng nội dung truyện vượt giới hạn giải nén.");
      const order=r.chapter_order!=null&&Number.isFinite(+r.chapter_order)?+r.chapter_order:Number.isFinite(+num)?+num:i+1;
      return {id,order,number:num,title:getText(r.title),type:"chapter",role:"",characters:[],source:getText(r.url||r.source_url),status:main?"ready":"missing",contexts:[],main,short:"",ready:!!main};
    }).sort((a,b)=>a.order-b.order||a.number.localeCompare(b.number,"vi",{numeric:true}));
    return {kind:"original",title:title||fallbackTitle(filename),filename,chapters,total:chapters.length,readyCount:chapters.filter(c=>c.ready).length};
  }
  function readNovelDatabase(db, filename = "Truyện.db") {
    const rows = (sql) => { const results = db.exec(sql); if (!results.length) return []; const {columns,values}=results[0]; return values.map(row=>Object.fromEntries(columns.map((key,i)=>[key,row[i]]))); };
    const tables = new Set(rows("SELECT name FROM sqlite_master WHERE type='table'").map(r=>r.name));
    if (!tables.has("chapter_info") || !tables.has("chapter_summaries")) return readOriginal(db,filename,rows,tables);
    const columns = name => new Set(rows("PRAGMA table_info("+name+")").map(r=>r.name));
    const ci = columns("chapter_info"), cs = columns("chapter_summaries");
    for (const c of ["chapter_id"]) if (!ci.has(c)) throw Error("Bảng chapter_info thiếu cột "+c);
    for (const c of ["chapter_id","main_content"]) if (!cs.has(c)) throw Error("Bảng chapter_summaries thiếu cột "+c);
    const select = (list, set) => list.filter(c=>set.has(c)).map(c=>'"'+c+'"').join(",");
    const info = rows("SELECT "+select(["chapter_id","chapter_order","chapter_number","title","chapter_type","role","central_characters_json","source_url","status","contexts_present_json"],ci)+" FROM chapter_info");
    if (!info.length) throw Error("File DB chưa có chương nào.");
    const summaries = rows("SELECT "+select(["chapter_id","main_content","short_summary","revision","is_current","updated_at"],cs)+" FROM chapter_summaries"+(cs.has("is_current")?" WHERE is_current=1":""));
    const summaryMap = new Map();
    for (const r of summaries) {
      const id = getText(r.chapter_id), prev = summaryMap.get(id);
      if (!prev || Number(r.revision || 0)>Number(prev.revision || 0) || (Number(r.revision||0)===Number(prev.revision||0)&&getText(r.updated_at)>getText(prev.updated_at))) summaryMap.set(id,r);
    }
    let title = "";
    if (tables.has("project_meta") && columns("project_meta").has("value") && columns("project_meta").has("key")) title = getText(rows("SELECT value FROM project_meta WHERE key='book_title' LIMIT 1")[0]?.value).trim();
    const chapters = info.map((r,i)=>{
      const id=getText(r.chapter_id), s=summaryMap.get(id), main=getText(s?.main_content).trim(), short=getText(s?.short_summary).trim();
      return {id,order:Number.isFinite(Number(r.chapter_order))&&r.chapter_order!=null?Number(r.chapter_order):i+1,number:getText(r.chapter_number)||getText(r.chapter_order)||String(i+1),title:getText(r.title),type:getText(r.chapter_type),role:getText(r.role),characters:arrayJSON(r.central_characters_json).map(x=>typeof x==="string"?x:getText(x?.name)).filter(Boolean),source:getText(r.source_url),status:getText(r.status),contexts:arrayJSON(r.contexts_present_json).filter(x=>x&&typeof x==="object").map(x=>({type:getText(x.context_type),label:getText(x.context_label),notes:getText(x.notes)})),main,short,ready:!!(main||short)};
    }).sort((a,b)=>a.order-b.order||a.number.localeCompare(b.number,"vi",{numeric:true}));
    return {kind:"summary",title:title||fallbackTitle(filename),filename,chapters,total:chapters.length,readyCount:chapters.filter(c=>c.ready).length};
  }
  global.readNovelDatabase=readNovelDatabase;
  if(typeof module!=="undefined"&&module.exports)module.exports={readNovelDatabase};
})(typeof self!=="undefined"?self:globalThis);
