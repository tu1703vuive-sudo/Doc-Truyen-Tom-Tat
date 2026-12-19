// Stable identity and reading-state migration for a GitHub DB replacement.
import {pairKey,validEntry} from "./catalog.js?v=4.1";
export const bookKind=b=>b?.kind==="original"?"original":"summary";
export const bookPair=b=>b?.pair||pairKey(b?.filename||b?.remotePath||"");
export function remoteKey(b){
  const p=String(b?.remotePath||"").replace(/^\.\//,"");
  if(!p)return null;
  const path=p.includes("/")?p:"db/"+p;
  return validEntry({file:path.split("/").pop(),path,kind:bookKind(b)})?.key||null;
}
const norm=s=>String(s??"").normalize("NFC").trim().toLocaleLowerCase("vi");
const num=s=>{const n=norm(s);return n!==""&&Number.isFinite(Number(n))?String(Number(n)):n};
export function chapterMapper(book){
  function index(key){
    const m=new Map();
    for(const c of book.chapters){const k=key(c);if(k)m.set(k,m.has(k)?null:c)}
    return m;
  }
  const ids=index(c=>String(c.id)),sources=index(c=>c.source||""),numbers=index(c=>num(c.number));
  return old=>{
    if(!old)return null;
    const bySource=old.source&&sources.get(old.source);if(bySource)return bySource;
    const byId=ids.get(String(old.id));
    if(byId&&num(old.number)===num(byId.number))return byId;
    return numbers.get(num(old.number))||null;
  };
}
// A local import can alias a public DB only when title, type, filename and actual
// chapter identities agree. Never use title alone, nor merge distinct live paths.
export function sameEdition(a,b){
  if(!a||!b||bookKind(a)!==bookKind(b))return false;
  if(a.hash&&a.hash===b.hash)return true;
  if(!bookPair(a)||bookPair(a)!==bookPair(b))return false;
  if(norm(a.originalTitle||a.title)!==norm(b.originalTitle||b.title))return false;
  const map=chapterMapper(b);
  let good=0,strong=0;
  const needed=Math.min(3,a.chapters.length,b.chapters.length);
  for(const c of a.chapters){
    const d=map(c);if(!d)continue;
    if(c.source&&d.source){if(c.source===d.source){strong++;good++}}
    else if(String(c.id)===String(d.id)&&num(c.number)===num(d.number))good++;
    if(strong>=1||good>=needed&&needed>0)return true;
  }
  return false;
}
export function directBooks(books,entry){return books.filter(b=>remoteKey(b)===entry.key&&bookKind(b)===entry.kind)}
export function isAliasCandidate(b,entry,catalog){
  const key=remoteKey(b);
  if(key===entry.key)return bookKind(b)===entry.kind;
  if(key&&catalog.some(x=>x.key===key))return false;
  return bookKind(b)===entry.kind&&bookPair(b)===entry.pair&&
    catalog.filter(x=>x.kind===entry.kind&&x.pair===entry.pair).length===1;
}
export function matchingBooks(books,entry,catalog,parsed=null){
  const direct=directBooks(books,entry);
  const anchor=parsed||direct[0];
  const aliases=books.filter(b=>{
    if(direct.includes(b)||bookKind(b)!==entry.kind)return false;
    const key=remoteKey(b);if(key&&catalog.some(x=>x.key===key))return false;
    // Byte-identical files remain safe to link even if the local file had a
    // generic name, preserving the v4 import-to-GitHub migration behavior.
    if(anchor?.hash&&anchor.hash===b.hash)return true;
    return isAliasCandidate(b,entry,catalog)&&(anchor?sameEdition(b,anchor):!!entry.version&&b.remoteVersion===entry.version);
  });
  return [...direct,...aliases];
}
// Map bookmarks, last chapter, opened list and scroll positions to the new
// chapter IDs. Fail closed when any meaningful reading progress cannot migrate.
export function migrateReading(newBook,sources,reading,activeId=null){
  const map=chapterMapper(newBook);
  const out={last:null,lastOpened:0,saved:[],opened:[],positions:{}},missing=new Set();
  const ordered=[...sources].sort((a,b)=>((reading[a.id]?.lastOpened||0)-(reading[b.id]?.lastOpened||0))||(a.id===activeId?1:b.id===activeId?-1:0));
  for(const source of ordered){
    const state=reading[source.id]||{},old=new Map(source.chapters.map(c=>[String(c.id),c]));
    const lookup=(id,required=false)=>{
      if(id==null)return null;
      const dest=map(old.get(String(id)));
      if(!dest&&required)missing.add(old.get(String(id))?.number||String(id));
      return dest?.id??null;
    };
    for(const id of state.saved||[]){const to=lookup(id,true);if(to!=null)out.saved.push(to)}
    for(const id of state.opened||[]){const to=lookup(id,true);if(to!=null)out.opened.push(to)}
    for(const [id,pos] of Object.entries(state.positions||{})){const to=lookup(id);if(to!=null&&pos){delete out.positions[to];out.positions[to]=pos}}
    const last=lookup(state.last,true);if(last!=null){out.last=last;out.lastOpened=state.lastOpened||0}
  }
  // Preserve an actively displayed chapter even if another alias was used more recently.
  const active=sources.find(b=>b.id===activeId);
  if(active){const s=reading[active.id]||{};const c=active.chapters.find(c=>c.id===s.last);const dest=map(c);if(dest){out.last=dest.id;out.lastOpened=Math.max(out.lastOpened,s.lastOpened||0)}}
  out.saved=[...new Set(out.saved)];out.opened=[...new Set(out.opened)];
  out.positions=Object.fromEntries(Object.entries(out.positions).slice(-40));
  return {state:out,missing:[...missing],map};
}
