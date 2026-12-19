importScripts("./vendor/sql-wasm.js","./vendor/fflate.js","./db-reader.js?v=4");
let engine;
self.onmessage = async ({data}) => {
  let db;
  try {
    const {buffer,filename}=data;
    const header=new TextDecoder().decode(new Uint8Array(buffer,0,Math.min(16,buffer.byteLength)));
    if (header !== "SQLite format 3\0") throw Error("File không phải cơ sở dữ liệu SQLite hợp lệ hoặc đã bị mã hóa.");
    engine ||= initSqlJs({locateFile:file=>new URL("./vendor/"+file,self.location.href).href});
    const SQL=await engine;
    db=new SQL.Database(new Uint8Array(buffer));
    db.run("PRAGMA query_only=ON");
    const book=readNovelDatabase(db,filename);
    self.postMessage({ok:true,book});
  } catch(error) { self.postMessage({ok:false,error:error?.message||String(error)}); }
  finally { try{db?.close()}catch{} }
};
