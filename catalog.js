/* Public catalog discovery. DB downloads always use the website's own /db/ path. */
const DB_EXT=/\.(db|sqlite|sqlite3)$/i;
const SAFE_HASH=/^[a-f0-9]{40}$/i;
export function validEntry(x){
  if(!x||typeof x.file!=="string"||!DB_EXT.test(x.file)||/[\\/\u0000-\u001f]/.test(x.file)||x.file.startsWith("."))return null;
  const fallback=x.file.replace(DB_EXT,"").replace(/[_-]+/g," ");
  return {file:x.file,title:typeof x.title==="string"&&x.title.trim()?x.title.trim().slice(0,180):fallback,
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
  return [...new Map(json.books.map(validEntry).filter(Boolean).map(e=>[e.file,e])).values()];
}
export function githubRepo(){
  const owner=location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];if(!owner)return null;
  const repo=location.pathname.split("/").filter(Boolean)[0];
  if(!repo||repo==="index.html")return {owner,repo:owner+".github.io"};
  return {owner,repo:decodeURIComponent(repo)};
}
/* The public GitHub API is optional; static catalog works if API is unavailable. */
export async function githubCatalog(existing){
  const repo=githubRepo();if(!repo)return null;
  const uri="https://api.github.com/repos/"+encodeURIComponent(repo.owner)+"/"+encodeURIComponent(repo.repo)+"/contents/db";
  const r=await fetchWithTimeout(uri,{cache:"no-store",credentials:"omit",headers:{Accept:"application/vnd.github+json"}},6000);
  if(!r.ok)throw Error("GitHub API chưa phản hồi");
  const list=await r.json();if(!Array.isArray(list))throw Error("Danh sách GitHub không hợp lệ");
  const map=new Map(existing.map(x=>[x.file,x]));
  return list.filter(x=>x.type==="file"&&typeof x.name==="string"&&DB_EXT.test(x.name)).map(x=>{
    const base=map.get(x.name);return validEntry({file:x.name,title:base?.title,size:x.size,version:x.sha,total:base&&base.version===x.sha?base.total:null,ready:base&&base.version===x.sha?base.ready:null});
  }).filter(Boolean).sort((a,b)=>a.title.localeCompare(b.title,"vi"));
}
export function dbURL(e){
  const url=new URL("./db/"+encodeURIComponent(e.file),location.href);
  if(e.version)url.searchParams.set("v",e.version);
  return url;
}
