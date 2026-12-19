/* Public catalog discovery. DBs are downloaded only from explicitly supported folders. */
const DB_EXT=/\.(db|sqlite|sqlite3)$/i;
const SAFE_HASH=/^[a-f0-9]{40}$/i;
const FOLDERS=new Set(["db","db/truyen-goc","db/truyen-tom-tat","truyen-goc","truyen-tom-tat"]);
const safeName=s=>typeof s==="string"&&DB_EXT.test(s)&&!/[\\/\u0000-\u001f]/.test(s)&&!s.startsWith(".");
export function pairKey(filename){
  const name=String(filename||"").split(/[\\/]/).pop();
  return name.replace(DB_EXT,"").replace(/_tomtat$/i,"").normalize("NFC").trim().toLocaleLowerCase("vi");
}
export function fileKind(file,path="",declared=null){
  if(/_tomtat\.(db|sqlite|sqlite3)$/i.test(file))return "summary";
  if(path.startsWith("db/truyen-goc/")||path.startsWith("truyen-goc/"))return "original";
  if(path.startsWith("db/truyen-tom-tat/")||path.startsWith("truyen-tom-tat/"))return "summary";
  // Legacy root db entries are summaries unless an explicitly generated catalog says otherwise.
  return declared==="original"?"original":"summary";
}
export function validEntry(x){
  if(!x||typeof x.file!=="string")return null;
  const path=typeof x.path==="string"?x.path:"db/"+x.file;
  const segments=path.split("/"),name=segments.pop(),folder=segments.join("/");
  if(!FOLDERS.has(folder)||!safeName(name)||x.file!==name)return null;
  const kind=fileKind(name,path,x.kind);
  // Root names remain unchanged for v3 IndexedDB records.
  const key=folder==="db"?name:path;
  const fallback=name.replace(DB_EXT,"").replace(/_tomtat$/i,"").replace(/[_-]+/g," ");
  return {file:name,path,key,kind,pair:pairKey(name),title:typeof x.title==="string"&&x.title.trim()?x.title.trim().slice(0,180):fallback,
    size:Number.isFinite(x.size)&&x.size>=0?x.size:null,version:typeof x.version==="string"&&SAFE_HASH.test(x.version)?x.version.toLowerCase():null,
    total:Number.isInteger(x.total)&&x.total>=0?x.total:null,ready:Number.isInteger(x.ready)&&x.ready>=0?x.ready:null};
}
export async function fetchWithTimeout(url,options={},timeout=12000){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeout);
  try {return await fetch(url,{...options,signal:ctrl.signal});}finally{clearTimeout(timer)}
}
export async function staticCatalog(){
  const r=await fetchWithTimeout(new URL("./db/catalog.json",location.href),{cache:"no-store",credentials:"same-origin"},8000);
  if(!r.ok)throw Error("Không tải được catalog.json");
  const json=await r.json();if(!Array.isArray(json.books))throw Error("catalog.json không hợp lệ");
  return [...new Map(json.books.map(validEntry).filter(Boolean).map(e=>[e.key,e])).values()];
}
export function githubRepo(){
  const owner=location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];if(!owner)return null;
  const repo=location.pathname.split("/").filter(Boolean)[0];
  if(!repo||repo==="index.html")return {owner,repo:owner+".github.io"};
  return {owner,repo:decodeURIComponent(repo)};
}
/* GitHub API is optional. Discover both new subfolders and the old flat db directory. */
export async function githubCatalog(existing){
  const repo=githubRepo();if(!repo)return null;
  const prefix="https://api.github.com/repos/"+encodeURIComponent(repo.owner)+"/"+encodeURIComponent(repo.repo)+"/contents";
  const options={cache:"no-store",credentials:"omit",headers:{Accept:"application/vnd.github+json"}};
  const read=async path=>{
    const r=await fetchWithTimeout(prefix+(path?"/"+path.split("/").map(encodeURIComponent).join("/"):""),options,6500);
    if(r.status===404)return [];
    if(!r.ok)throw Error("GitHub API chưa phản hồi");
    const list=await r.json();if(!Array.isArray(list))throw Error("Danh sách GitHub không hợp lệ");
    return list;
  };
  const [base,root]=await Promise.allSettled([read("db"),read("")]);
  if(base.status==="rejected"&&root.status==="rejected")throw Error("GitHub API chưa phản hồi");
  const map=new Map(existing.map(x=>[x.path||"db/"+x.file,x]));
  const files=[],seenFolders=new Set();
  function collect(dir,list){seenFolders.add(dir);for(const x of list)if(x.type==="file"&&safeName(x.name)){
    const path=dir+"/"+x.name,previous=map.get(path);
    const entry=validEntry({file:x.name,path,title:previous?.title,kind:previous?.kind,size:x.size,version:x.sha,total:previous&&previous.version===x.sha?previous.total:null,ready:previous&&previous.version===x.sha?previous.ready:null});
    if(entry)files.push({...entry,live:!!entry.version});
  }}
  if(base.status==="fulfilled")collect("db",base.value);
  const wanted=new Set();
  if(base.status==="fulfilled")for(const x of base.value)if(x.type==="dir"&&["truyen-goc","truyen-tom-tat"].includes(x.name))wanted.add("db/"+x.name);
  if(root.status==="fulfilled")for(const x of root.value)if(x.type==="dir"&&["truyen-goc","truyen-tom-tat"].includes(x.name))wanted.add(x.name);
  for(const dir of FOLDERS)if(dir!=="db"&&existing.some(e=>e.path?.startsWith(dir+"/")))wanted.add(dir);
  await Promise.all([...wanted].map(async dir=>{try{collect(dir,await read(dir))}catch{/* preserve cached entries for temporarily inaccessible folders */}}));
  for(const e of existing){const dir=e.path?.split("/").slice(0,-1).join("/")||"db";
    if(!seenFolders.has(dir)&&((dir.startsWith("db/")&&base.status==="rejected")||(!dir.startsWith("db")&&root.status==="rejected")||wanted.has(dir)||dir==="db"))files.push(validEntry(e));
  }
  return [...new Map(files.filter(Boolean).map(e=>[e.key,e])).values()].sort((a,b)=>a.title.localeCompare(b.title,"vi"));
}
export function dbURL(e){
  const clean=validEntry(e);if(!clean)throw Error("Đường dẫn DB không hợp lệ.");
  const url=new URL("./"+clean.path.split("/").map(encodeURIComponent).join("/"),location.href);
  if(clean.version)url.searchParams.set("v",clean.version);
  return url;
}
