/* A read-only adapter for Novel Intelligence chapter databases. Shared by the worker and tests. */
(function (global) {
  const getText = v => v == null ? "" : String(v);
  const arrayJSON = v => { try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
  function readNovelDatabase(db, filename = "Truyện.db") {
    const rows = (sql) => { const results = db.exec(sql); if (!results.length) return []; const {columns,values}=results[0]; return values.map(row=>Object.fromEntries(columns.map((key,i)=>[key,row[i]]))); };
    const tables = new Set(rows("SELECT name FROM sqlite_master WHERE type='table'").map(r=>r.name));
    if (!tables.has("chapter_info") || !tables.has("chapter_summaries")) throw Error("Không đúng DB tóm tắt truyện: cần hai bảng chapter_info và chapter_summaries.");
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
    return {title:title||filename.replace(/\.(db|sqlite3?)$/i,"").replace(/[_-]+/g," "),filename,chapters,total:chapters.length,readyCount:chapters.filter(c=>c.ready).length};
  }
  global.readNovelDatabase=readNovelDatabase;
  if(typeof module!=="undefined"&&module.exports)module.exports={readNovelDatabase};
})(typeof self!=="undefined"?self:globalThis);
