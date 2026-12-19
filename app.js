import {validEntry,staticCatalog,githubCatalog,dbURL,fetchWithTimeout,pairKey} from "./catalog.js?v=4.1";
import {remoteKey,directBooks,isAliasCandidate,matchingBooks,migrateReading,chapterMapper} from "./update.js?v=4.1";
const $ = id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};
const vi=n=>Number(n).toLocaleString("vi-VN");
const defaults={theme:"light",fontSize:20,lineHeight:1.9,fontFamily:"serif",showMeta:true,readerMargin:24,readerWidth:860};
function getLocal(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function setLocal(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
let settings={...defaults,...getLocal("nr.settings",{})},books=[],activeId=null,chapterId=null,filter="ready",search="",focus=false,dbPromise,importing=false,toastTimer,installEvent,updateId;
let reading=getLocal("nr.reading",{}), storageOK=true;
const requestedView=getLocal("nr.view","reader"),requestedKind=getLocal("nr.libraryKind","summary");
let jumpSelectedId=null;
let libraryKind=getLocal("nr.libraryKind","summary")==="original"?"original":"summary";
let view="library", librarySearch="",libraryFilter="all",librarySort=getLocal("nr.librarySort","recent"),libraryMode=getLocal("nr.libraryMode","grid"),searchContent=false,searchTimer,scrollTimer,restoring=false,restoreEpoch=0;
const systemTheme=matchMedia("(prefers-color-scheme: dark)");
let catalog=catalogUnique((getLocal("nr.catalog",[])||[]).map(validEntry).filter(Boolean)),catalogSyncing=false,downloading=false,downloadTarget=null,catalogNotice="";
const kindOf=b=>b?.kind==="original"?"original":"summary";
const isOriginal=b=>kindOf(b)==="original";
const kindLabel=k=>k==="original"?"Truyện gốc":"Truyện tóm tắt";
const pairOf=b=>b?.pair||pairKey(b?.filename||b?.remotePath||"");
const linkedBooks=entry=>matchingBooks(books,entry,catalog);
const publicBook=entry=>linkedBooks(entry)[0]||null;
const changed=(b,entry)=>!!(b&&entry?.version&&b.remoteVersion!==entry.version);
const readyOffline=b=>!!b&&!b.sessionOnly;
const remoteEntry=b=>b?catalog.find(e=>linkedBooks(e).some(x=>x.id===b.id)):null;
function allEditions(){
  const linked=new Set(),publicItems=catalog.map(entry=>{
    const matches=linkedBooks(entry);for(const b of matches)linked.add(b.id);
    return {entry,b:matches[0]||null};
  });
  return [...publicItems,...books.filter(b=>!linked.has(b.id)).map(b=>({b,entry:null}))];
}
function editionKind(item){return item.b?kindOf(item.b):item.entry.kind}
function editionPair(item){return item.entry?.pair||pairOf(item.b)}
function catalogUnique(entries){
  const result=[],keys=new Map();
  // If the exact same bytes are still in a legacy folder, prefer the new explicit folder.
  for(const e of new Map(entries.map(x=>[x.key,x])).values()){const key=e.version?e.kind+"|"+e.pair+"|"+e.version:e.key;
    if(!keys.has(key)){keys.set(key,result.length);result.push(e)}
    else if(result[keys.get(key)].path?.split("/").length<e.path?.split("/").length)result[keys.get(key)]=e;
  }return result;
}
function pairCandidates(k,pair){
  if(!pair)return [];
  return allEditions().filter(x=>editionKind(x)===k&&editionPair(x)===pair);
}
function findMatchingChapter(b,from){
  if(!b||!from)return null;
  const byURL=from.source?b.chapters.filter(c=>c.source&&c.source===from.source):[];
  if(byURL.length===1)return byURL[0];
  const n=String(from.number).normalize("NFC").trim(),matches=b.chapters.filter(c=>String(c.number).normalize("NFC").trim()===n);
  if(matches.length===1)return matches[0];
  if(matches.length>1)return null;
  if(n!==""&&Number.isFinite(Number(n))){const m=b.chapters.filter(c=>String(c.number).trim()!==""&&Number.isFinite(Number(c.number))&&Number(c.number)===Number(n));if(m.length===1)return m[0]}
  return null;
}
function renderEditionSwitch(b,c){
  const here=kindOf(b),other=here==="original"?"summary":"original",pair=remoteEntry(b)?.pair||pairOf(b);
  const items=pairCandidates(other,pair);
  for(const btn of document.querySelectorAll("[data-reader-kind]")){
    const k=btn.dataset.readerKind,current=k===here;btn.classList.toggle("active",current);btn.setAttribute("aria-pressed",String(current));
    const available=items.length===1,downloaded=!!items[0]?.b;
    btn.disabled=current||!available||(!downloaded&&(!navigator.onLine||downloading||importing));
    btn.textContent=kindLabel(k)+(current?"":available&&!downloaded?" ↓":"");
    btn.title=current?"Bản đang đọc":items.length>1?"Có nhiều DB cùng tên. Hãy mở từ thư viện.":!available?"Chưa có bản cùng tên":!downloaded?"Tải bản tương ứng":"Mở cùng chương";
  }
  $("readerEditionHint").textContent=items.length===1?"Chuyển qua lại cùng chương":items.length>1?"Có nhiều bản cùng tên; chọn bản phù hợp trong thư viện.":"Chưa có "+kindLabel(other).toLocaleLowerCase("vi")+" cùng tên file.";
}
function switchEdition(kind){
  const b=book(),c=chapter();if(!b||!c||kindOf(b)===kind)return;
  const items=pairCandidates(kind,remoteEntry(b)?.pair||pairOf(b));
  if(items.length!==1){toast(items.length?"Có nhiều DB cùng tên. Hãy mở bản phù hợp từ thư viện.":"Chưa có bản cùng tên.");return}
  const item=items[0];
  if(item.b){const found=findMatchingChapter(item.b,c);if(!found){toast("Bản kia không có một chương khớp duy nhất với chương "+c.number+".");return}selectBook(item.b.id,true,false,found.id)}
  else downloadPublic([item.entry],{select:true,matchChapter:c});
}
const book=()=>books.find(b=>b.id===activeId);
const chapter=()=>book()?.chapters.find(c=>c.id===chapterId);
const stateOf=b=>reading[b.id]||{last:null,saved:[],opened:[]};
function modifyReading(b,fn){const s={...stateOf(b)};fn(s);reading[b.id]=s;setLocal("nr.reading",reading)}
function toast(message){$("toast").textContent=message;$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,3800)}
function openStore(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open("novelreader-library",1);r.onupgradeneeded=()=>{r.result.createObjectStore("books",{keyPath:"id"})};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Kho dữ liệu đang bị khóa"))});return dbPromise}
async function storeAction(mode,action){const db=await openStore();return new Promise((resolve,reject)=>{const tx=db.transaction("books",mode);let r;try{r=action(tx.objectStore("books"))}catch(e){reject(e);return}tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error||r.error);tx.onabort=()=>reject(tx.error||Error("Giao dịch bị hủy"))})}
const storeBook=b=>storeAction("readwrite",s=>s.put(b));
async function persist(b){try{await storeBook({...b,sessionOnly:false});b.sessionOnly=false;return true}catch(e){b.sessionOnly=true;storageOK=false;toast("Không thể lưu vào bộ nhớ thiết bị. Truyện chỉ có trong phiên này.");return false}}
function normal(s){return String(s||"").toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d")}
function chapterName(c){const label="Chương "+c.number;return c.title&&normal(c.title)!==normal(label)&&c.title!==c.number?label+" · "+c.title:label}
function readyList(b){return b.chapters.filter(c=>c.ready)}
function navList(b,c){return filter==="all"||!c.ready?b.chapters:readyList(b)}
function chapterStatus(c,b=book()){if(isOriginal(b))return c.ready?"Có nội dung":"Chưa có nội dung";if(c.ready)return "Đã tóm tắt";if(c.status==="error")return "Lỗi phân tích";if(c.status==="queued")return "Đang chờ";return "Chưa tóm tắt"}
function setProgress(id,value){$(id).style.width=Math.min(100,Math.max(0,value||0))+"%"}
function updateSidebarAccess(){const closed=view!=="reader"||((innerWidth<=800||focus)&&!$("sidebar").classList.contains("open"));$("sidebar").inert=closed;$("sidebar").setAttribute("aria-hidden",String(closed))}
function openSidebar(){if(view!=="reader")return;if(innerWidth<=800||focus){$("sidebar").classList.add("open");$("overlay").hidden=false;updateSidebarAccess();$("footerToc").setAttribute("aria-expanded","true");$("mobileChapters").setAttribute("aria-expanded","true");requestAnimationFrame(()=>{renderChapters(true);$("closeToc").focus({preventScroll:true})})}else{$("chapterSearch").focus({preventScroll:true})}}
function closeSidebar(){const wasOpen=$("sidebar").classList.contains("open");$("sidebar").classList.remove("open");$("overlay").hidden=true;updateSidebarAccess();$("footerToc").setAttribute("aria-expanded","false");$("mobileChapters").setAttribute("aria-expanded","false");if(wasOpen&&view==="reader")$("footerToc").focus({preventScroll:true})}
function setView(next){view=next;document.body.classList.toggle("library-mode",view==="library");$("emptyView").hidden=view!=="library";$("readerView").hidden=view!=="reader"||!book();$("homeNav").classList.toggle("active",view==="library");$("readingNav").classList.toggle("active",view==="reader");$("homeNav").setAttribute("aria-current",view==="library"?"page":"false");$("readingNav").setAttribute("aria-current",view==="reader"?"page":"false");$("readingNav").disabled=!book();setLocal("nr.view",view);updateSidebarAccess()}
function showLibrary(){saveScroll();restoreEpoch++;restoring=false;focus=false;document.body.classList.remove("focus");$("focusBtn").setAttribute("aria-pressed","false");setView("library");closeSidebar();renderLibrary();document.title="Novel Reader — Thư viện truyện";window.scrollTo(0,0)}
function resumeReader(){const b=book()||books[0];if(b)selectBook(b.id,true)}
function scrollLimit(){return Math.max(0,document.documentElement.scrollHeight-window.innerHeight)}
function saveScroll(){const b=book(),c=chapter();if(view!=="reader"||restoring||!b||!c)return;const y=Math.max(0,Math.min(window.scrollY,scrollLimit())),limit=scrollLimit();modifyReading(b,s=>{const positions={...(s.positions||{})};delete positions[c.id];positions[c.id]={y,ratio:limit?y/limit:0,width:window.innerWidth};s.positions=Object.fromEntries(Object.entries(positions).slice(-40))})}
function moveScroll(pos){const token=++restoreEpoch;restoring=true;clearTimeout(scrollTimer);requestAnimationFrame(()=>requestAnimationFrame(()=>{if(token!==restoreEpoch)return;const sameWidth=pos&&Math.abs(pos.width-window.innerWidth)<30;window.scrollTo({top:pos?Math.min(scrollLimit(),Math.max(0,sameWidth?pos.y:pos.ratio*scrollLimit())):0,behavior:"instant"});requestAnimationFrame(()=>{if(token===restoreEpoch)restoring=false})}))}
function makeCover(node,title){node.replaceChildren(el("span","cover-initial",title.trim().charAt(0).toLocaleUpperCase("vi")||"N"));const colors=["#356553","#7d7052","#47647d","#82606f","#65794b","#856248"];let h=0;for(const char of title)h=(h*31+char.codePointAt(0))>>>0;node.style.setProperty("--cover-color",colors[h%colors.length])}
function renderLibrary(){
  const both=allEditions(),all=both.filter(x=>editionKind(x)===libraryKind);
  const offline=all.filter(x=>readyOffline(x.b)).length,publicCount=all.filter(x=>x.entry).length;
  $("summaryCount").textContent=vi(both.filter(x=>editionKind(x)==="summary").length);$("originalCount").textContent=vi(both.filter(x=>editionKind(x)==="original").length);
  for(const btn of document.querySelectorAll("#editionTabs button")){const selected=btn.dataset.kind===libraryKind;btn.classList.toggle("active",selected);btn.setAttribute("aria-pressed",String(selected))}
  $("libraryOverview").textContent=vi(all.length)+" "+kindLabel(libraryKind).toLocaleLowerCase("vi")+" · "+vi(offline)+" đã tải offline"+(publicCount?" · "+vi(publicCount)+" trên GitHub":"");
  $("homeCount").textContent=vi(all.length);$("homeSync").disabled=catalogSyncing||downloading||importing;$("homeSync").textContent=catalogSyncing?"Đang đồng bộ…":"↻ Đồng bộ";
  const downloadable=catalog.some(e=>e.kind===libraryKind&&(!readyOffline(publicBook(e))||changed(publicBook(e),e)));$("homeDownload").hidden=!downloadable;$("homeDownload").disabled=downloading||importing||!navigator.onLine;$("homeDownload").textContent=downloading?"Đang tải…":"↓ Tải tất cả";
  $("homeCatalogStatus").textContent=!navigator.onLine?"Ngoại tuyến · Chỉ đọc truyện đã tải":catalogSyncing||downloading||/lỗi|chưa tải|danh sách đã lưu/i.test(catalogNotice)?catalogNotice:"";$("homeCatalogStatus").hidden=!$("homeCatalogStatus").textContent;
  const recent=book()&&kindOf(book())===libraryKind?book():books.filter(b=>kindOf(b)===libraryKind&&stateOf(b).last).sort((a,b)=>(stateOf(b).lastOpened||0)-(stateOf(a).lastOpened||0))[0];
  const last=recent?.chapters.find(c=>c.id===stateOf(recent).last);
  $("continueCard").hidden=!last;
  if(last){makeCover($("continueCover"),recent.title);$("continueTitle").textContent=recent.title;$("continueChapter").textContent=chapterName(last);const opened=(stateOf(recent).opened||[]).filter(id=>recent.chapters.some(c=>c.id===id&&c.ready)).length;setProgress("continueProgress",recent.readyCount?opened/recent.readyCount*100:0);$("continueInfo").textContent=vi(opened)+"/"+vi(recent.readyCount)+(isOriginal(recent)?" chương gốc đã mở":" chương tóm tắt đã mở");$("continueBtn").onclick=()=>selectBook(recent.id,true)}
  const q=normal(librarySearch).trim(),items=all.filter(({b,entry})=>{
    const title=b?.title||entry.title;if(q&&!normal(title).includes(q))return false;
    const offline=readyOffline(b);
    return libraryFilter==="offline"?offline:libraryFilter==="github"?!!entry:libraryFilter==="private"?!entry:libraryFilter==="saved"?!!b&&(stateOf(b).saved||[]).length>0:true;
  });
  const title=x=>x.b?.title||x.entry.title;
  const recentAt=x=>x.b?(stateOf(x.b).lastOpened||Date.parse(x.b.importedAt)||0):0;
  items.sort((a,b)=>librarySort==="title"?title(a).localeCompare(title(b),"vi"):librarySort==="ready"?((b.b?.readyCount??b.entry?.ready??-1)-(a.b?.readyCount??a.entry?.ready??-1))||title(a).localeCompare(title(b),"vi"):recentAt(b)-recentAt(a)||title(a).localeCompare(title(b),"vi"));
  $("librarySort").value=librarySort;for(const btn of document.querySelectorAll("[data-library-filter]")){const active=btn.dataset.libraryFilter===libraryFilter;btn.classList.toggle("active",active);btn.setAttribute("aria-pressed",String(active))}
  for(const [id,mode] of [["gridMode","grid"],["listMode","list"]]){$(id).classList.toggle("active",libraryMode===mode);$(id).setAttribute("aria-pressed",String(libraryMode===mode))}
  const list=$("libraryCards");list.classList.toggle("list-layout",libraryMode==="list");list.replaceChildren();
  $("libraryEmpty").hidden=!!items.length;$("emptyTitle").textContent=all.length?"Không tìm thấy truyện phù hợp":"Chưa có "+kindLabel(libraryKind).toLocaleLowerCase("vi");$("emptyText").textContent=all.length?"Thử một từ khóa hoặc bộ lọc khác.":"Nhập DB hoặc thêm vào db/"+(libraryKind==="original"?"truyen-goc/":"truyen-tom-tat/")+" trên GitHub.";$("emptyImport").hidden=!!all.length;$("clearLibraryFilters").hidden=!all.length;$("chooseLibrary").hidden=true;$("dropHint").hidden=!!all.length;
  const frag=document.createDocumentFragment();
  for(const {b,entry} of items){
    const title=b?.title||entry.title,busy=!!entry&&downloadTarget===entry.key,offline=readyOffline(b),update=entry&&changed(b,entry),lastChapter=b?.chapters.find(c=>c.id===stateOf(b).last);
    const tile=el("button","library-tile"+(b?.id===activeId?" active":""));tile.type="button";tile.disabled=busy;tile.title=title;tile.dataset.bookTitle=title;
    const cover=el("span","tile-cover");makeCover(cover,title);cover.setAttribute("aria-hidden","true");
    const body=el("span","tile-body"),name=el("span","tile-title",title);
    const unit=(b?isOriginal(b):entry.kind==="original")?" chương có nội dung":" chương tóm tắt";const info=b?vi(b.readyCount)+"/"+vi(b.total)+unit:entry.ready!=null&&entry.total!=null?vi(entry.ready)+"/"+vi(entry.total)+unit:entry.size!=null?(entry.size/1048576).toFixed(1)+" MB":"Chưa tải DB";
    const status=busy?"Đang tải…":offline?(update?"↻ Có bản mới · Offline":"✓ Đã lưu offline"):b?"Chỉ trong phiên này":navigator.onLine?"↓ Chạm để tải":"Cần mạng để tải";
    body.append(name,el("span","tile-source",entry?"GitHub":"DB trên thiết bị"),el("span","tile-meta",info),el("span","tile-status"+(offline?"":" pending"),status));
    const counterpart=pairCandidates(libraryKind==="original"?"summary":"original",entry?.pair||pairOf(b));
    if(counterpart.length===1)body.append(el("span","tile-pair",libraryKind==="original"?"Có bản tóm tắt":"Có bản gốc"));
    if(lastChapter&&b.readyCount){const opened=(stateOf(b).opened||[]).filter(id=>b.chapters.some(c=>c.id===id&&c.ready)).length;const track=el("span","tile-progress"),bar=el("span","progress-track"),fill=el("i");fill.style.width=Math.min(100,opened/b.readyCount*100)+"%";bar.append(fill);track.append(bar,el("span","",chapterName(lastChapter)));body.append(track)}
    tile.append(cover,body);tile.onclick=()=>b?selectBook(b.id,true):downloadPublic([entry],{select:true});frag.append(tile)
  }
  list.append(frag)
}
function renderBooks(){
  renderLibrary();$("readingNav").disabled=!book();
  const missing=catalog.filter(e=>!publicBook(e));
  $("bookCount").textContent=vi(allEditions().filter(x=>editionKind(x)===libraryKind).length);
  $("syncCatalog").disabled=catalogSyncing||downloading||importing;
  $("syncCatalog").textContent=catalogSyncing?"Đang đồng bộ…":"↻ Đồng bộ";
  $("downloadAll").hidden=!catalog.some(e=>e.kind===libraryKind&&(!readyOffline(publicBook(e))||changed(publicBook(e),e)));
  $("downloadAll").disabled=downloading||importing||!navigator.onLine;
  $("downloadAll").textContent=downloading?"Đang tải…":"↓ Tải tất cả";
  $("catalogStatus").textContent=!navigator.onLine?"Ngoại tuyến · "+vi(books.filter(readyOffline).length)+" đã tải":catalogSyncing||downloading||/lỗi|chưa tải|danh sách đã lưu/i.test(catalogNotice)?catalogNotice:catalog.length?vi(catalog.length)+" trên GitHub · "+vi(books.filter(readyOffline).length)+" lưu offline":"Chưa có truyện trên GitHub";
  const list=$("bookList");list.replaceChildren();
  if(!books.length&&!missing.length){list.append(el("p","book-empty","Nhập DB cá nhân hoặc thêm file vào thư mục db/ trên GitHub."));return}
  const colors=["#397563","#ad8057","#536e88","#946477","#747e4f"];
  const card=(title,subtitle,active,remote,busy,onclick,index,arrow)=>{
    const button=el("button","book-card"+(active?" active":"")+(remote?" remote":"")+(busy?" busy":""));button.type="button";button.setAttribute("aria-pressed",String(active));button.disabled=busy;
    const cover=el("span","cover",title.trim().charAt(0).toLocaleUpperCase("vi")||"N");cover.style.backgroundColor=colors[index%colors.length];cover.setAttribute("aria-hidden","true");
    const txt=el("span","book-text"),name=el("span","book-name",title);name.title=title;txt.append(name,el("span","book-sub",subtitle));
    button.append(cover,txt,el("span","book-arrow",arrow));button.onclick=onclick;list.append(button);
  };
  let index=0;
  if(catalog.some(e=>e.kind===libraryKind))list.append(el("div","book-divider","THƯ VIỆN GITHUB · "+kindLabel(libraryKind).toUpperCase()));
  for(const entry of catalog.filter(e=>e.kind===libraryKind)){
    const b=publicBook(entry),busy=downloadTarget===entry.key,local=b&&readyOffline(b),update=changed(b,entry);
    const info=b?vi(b.readyCount)+"/"+vi(b.total)+" chương":entry.ready!=null&&entry.total!=null?vi(entry.ready)+"/"+vi(entry.total)+" chương":entry.size!=null?(entry.size/1024/1024).toFixed(1)+" MB":"";
    const status=busy?"Đang tải…":local?(update?"Có bản mới · Đọc offline":"Đã lưu offline"):b?"Chỉ trong phiên này":navigator.onLine?"Chạm để tải":"Cần mạng để tải";
    card(b?.title||entry.title,[info,status].filter(Boolean).join(" · "),b?.id===activeId,!b,busy,()=>{if(b)selectBook(b.id,true);else downloadPublic([entry],{select:true})},index++,local?"✓":busy?"…":"↓");
  }
  const privateBooks=books.filter(b=>kindOf(b)===libraryKind&&!remoteEntry(b));
  if(privateBooks.length)list.append(el("div","book-divider","DB TRÊN THIẾT BỊ"));
  for(const b of privateBooks){
    card(b.title,vi(b.readyCount)+"/"+vi(b.total)+" chương · "+(readyOffline(b)?"Đã lưu offline":"Chỉ trong phiên này"),b.id===activeId,false,false,()=>selectBook(b.id,true),index++,b.id===activeId?"›":"✓");
  }
}
function renderChapters(scrollToActive=false){
  const b=book();$("chaptersPanel").hidden=!b;if(!b)return;
  $("chapterCount").textContent=vi(b.total);
  const pct=b.total?b.readyCount/b.total*100:0;
  $("readyFilter").textContent=isOriginal(b)?"Có nội dung":"Đã tóm tắt";$("searchContentLabel").textContent=isOriginal(b)?"Tìm cả nội dung gốc":"Tìm cả nội dung tóm tắt";
  const progress=$("bookProgress");progress.replaceChildren(el("span","",vi(b.readyCount)+" / "+vi(b.total)+(isOriginal(b)?" chương có nội dung · ":" chương đã tóm tắt · ")+Math.round(pct)+"%"));
  const track=el("div","progress-track"),fill=el("i");fill.style.width=pct+"%";track.append(fill);progress.append(track);
  document.querySelectorAll("#chapterFilters button").forEach(btn=>{btn.classList.toggle("active",btn.dataset.filter===filter);btn.setAttribute("aria-pressed",String(btn.dataset.filter===filter))});
  const saved=new Set(stateOf(b).saved||[]),q=normal(search).trim();
  const items=b.chapters.filter(c=>(filter==="ready"?c.ready:filter==="saved"?saved.has(c.id):true)&&(!q||normal([chapterName(c),c.number,c.role,...c.characters,...(searchContent?[c.main,c.short]:[])].join(" ")).includes(q)));
  const list=$("chapterList"),oldScroll=list.scrollTop;list.replaceChildren();
  if(!items.length){list.append(el("p","book-empty",q?"Không tìm thấy chương phù hợp.":filter==="saved"?"Chưa lưu chương nào. Nhấn ☆ khi đọc để đánh dấu.":(isOriginal(b)?"Chưa có chương có nội dung.":"Chưa có chương đã tóm tắt.")));return}
  const frag=document.createDocumentFragment();
  for(const c of items){
    const row=el("button","chapter-row"+(c.id===chapterId?" active":""));row.dataset.id=c.id;if(c.id===chapterId)row.setAttribute("aria-current","true");
    const icon=el("span","chapter-icon"+(c.ready?"":" pending"),c.ready?"✓":c.status==="error"?"!":"○");icon.setAttribute("aria-hidden","true");
    const text=el("span","chapter-row-text"),title=el("span","chapter-row-title",chapterName(c));title.title=chapterName(c);
    text.append(title,el("span","chapter-row-sub",c.ready?(c.characters.slice(0,2).join(" · ")||chapterStatus(c,b)):chapterStatus(c)));
    if(q&&searchContent){const body=(c.main+" "+c.short).replace(/\s+/g," ").trim(),idx=normal(body).indexOf(q);if(idx>=0){const from=Math.max(0,idx-25),to=Math.min(body.length,idx+q.length+65);text.append(el("span","chapter-snippet",(from?"…":"")+body.slice(from,to)+(to<body.length?"…":"")))}}
    row.append(icon,text);if(saved.has(c.id))row.append(el("span","saved-symbol","★"));row.onclick=()=>selectChapter(c.id,true);frag.append(row);
  }
  list.append(frag);list.scrollTop=oldScroll;
  if(scrollToActive){const current=list.querySelector(".active");if(current){const top=current.getBoundingClientRect().top-list.getBoundingClientRect().top+list.scrollTop;if(top<list.scrollTop||top+current.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=Math.max(0,top-list.clientHeight/2)}}
}
function renderReader(){
  const b=book(),c=chapter();$("emptyView").hidden=view!=="library";$("readerView").hidden=view!=="reader"||!b;if(!b||!c||view!=="reader")return;
  $("crumbBook").textContent=b.title;renderEditionSwitch(b,c);$("contentHeading").textContent=isOriginal(b)?"Nội dung nguyên chương":"Tóm tắt nội dung";
  $("chapterLabel").textContent="CHƯƠNG "+c.number+" · "+vi(b.total)+" CHƯƠNG";
  $("chapterTitle").textContent=c.title||"Chương "+c.number;
  const badge=$("statusBadge");badge.textContent=chapterStatus(c);badge.classList.toggle("missing",!c.ready);
  $("chapterRole").textContent=c.role;$("chapterRole").hidden=!settings.showMeta||!c.role;
  const chars=$("characters");chars.replaceChildren();chars.hidden=!settings.showMeta||!c.characters.length;if(c.characters.length){chars.append(el("span","character-label","Nhân vật:"));for(const ch of c.characters)chars.append(el("span","",ch))}
  const summary=c.main||c.short;const dest=$("summary");dest.replaceChildren();
  if(summary){for(const part of summary.replace(/\r\n/g,"\n").split(/\n\s*\n/).filter(x=>x.trim()))dest.append(el("p","",part.trim()));}else{dest.append(el("p","no-summary",isOriginal(b)?"Chương này chưa có nội dung gốc.":c.status==="error"?"Chương này phân tích chưa thành công. Hãy cập nhật file DB sau khi có bản tóm tắt mới.":"Chương này chưa có bản tóm tắt hiện hành. Bạn có thể chọn chương khác hoặc cập nhật DB sau."))}
  $("readTime").textContent=summary?Math.max(1,Math.ceil(summary.trim().split(/\s+/).length/220))+" phút đọc":"";
  $("shortBox").hidden=!c.main||!c.short||c.short===c.main;$("shortSummary").textContent=c.short;
  const types={REALITY:"Hiện thực",SIMULATION:"Mô phỏng",FLASHBACK:"Hồi tưởng",HYPOTHETICAL:"Giả định",REPORTED:"Được thuật lại",DREAM:"Giấc mơ"};
  $("contextsBox").hidden=!settings.showMeta||!c.contexts.length;$("contextsBox").open=false;$("contextCount").textContent="("+c.contexts.length+")";$("contextList").replaceChildren();
  for(const ctx of c.contexts){const row=el("div","context-row");row.append(el("strong","",[types[ctx.type]||ctx.type,ctx.label].filter(Boolean).join(" · ")),el("p","",ctx.notes));$("contextList").append(row)}
  let url;try{const u=new URL(c.source);if(["http:","https:"].includes(u.protocol))url=u.href}catch{}
  $("sourceBox").hidden=!url;$("sourceLink").href=url||"#";
  const saved=(stateOf(b).saved||[]).includes(c.id);
  $("bookmarkBtn").textContent=saved?"★":"☆";$("bookmarkBtn").classList.toggle("bookmarked",saved);$("bookmarkBtn").setAttribute("aria-pressed",String(saved));$("bookmarkBtn").title=saved?"Bỏ đánh dấu":"Đánh dấu chương";
  const arr=navList(b,c),idx=arr.findIndex(x=>x.id===c.id);
  for(const id of ["prevBtn","prevBottom"])$(id).disabled=idx<=0;
  for(const id of ["nextBtn","nextBottom"])$(id).disabled=idx<0||idx>=arr.length-1;
  $("footerCurrent").textContent="Chương "+c.number;$("footerTotal").textContent=(idx+1)+"/"+vi(arr.length)+(arr.length===b.total?"":isOriginal(b)?" có nội dung":" đã tóm tắt");setProgress("readerProgress",(idx+1)/arr.length*100);
  document.title=chapterName(c)+" · "+b.title+" — Novel Reader";
}
function selectChapter(id,close=false,preserveScroll=false,skipSave=false){
  const b=book();if(!b||!b.chapters.some(c=>c.id===id))return;
  if(!skipSave)saveScroll();
  const same=id===chapterId,prev=stateOf(b).positions?.[id];
  chapterId=id;modifyReading(b,s=>{s.last=id;s.lastOpened=Date.now();s.opened=[...new Set([...(s.opened||[]),id])];s.saved||=[]});
  renderChapters(true);renderReader();if(view==="reader")moveScroll((preserveScroll||same)?prev:null);if(close)closeSidebar();
}
function selectBook(id,close=false,stay=false,targetChapterId=null){
  const b=books.find(b=>b.id===id);if(!b)return;saveScroll();activeId=id;libraryKind=kindOf(b);setLocal("nr.libraryKind",libraryKind);setLocal("nr.active",id);
  if(!stay)setView("reader");
  filter=b.readyCount?"ready":"all";search="";$("chapterSearch").value="";$("clearSearch").hidden=true;
  const last=targetChapterId||stateOf(b).last;chapterId=b.chapters.some(c=>c.id===last)?last:(b.chapters.find(c=>c.ready)||b.chapters[0]).id;
  if(!b.chapters.find(c=>c.id===chapterId).ready)filter="all";
  selectChapter(chapterId,close,true,true);renderBooks();
}
function navigate(delta){if(view!=="reader")return;const b=book(),c=chapter();if(!b||!c)return;const arr=navList(b,c),idx=arr.findIndex(x=>x.id===c.id);if(arr[idx+delta])selectChapter(arr[idx+delta].id)}
function refreshEmpty(){activeId=null;chapterId=null;setLocal("nr.active",null);setView("library");renderBooks();renderChapters();renderReader();document.title="Novel Reader — Thư viện truyện"}
function openJump(){
  const b=book(),c=chapter();if(!b||!c)return;const slider=$("jumpSlider");slider.max=b.chapters.length;slider.value=b.chapters.findIndex(x=>x.id===c.id)+1;$("jumpNumber").value=c.number;updateJump(c);$("jumpDialog").showModal();
}
function updateJump(c){jumpSelectedId=c?.id||null;$("jumpLabel").textContent=c?"Chương "+c.number:"";$("jumpStatus").textContent=c?chapterName(c)+" · "+chapterStatus(c):"Không tìm thấy chương này."; $("jumpGo").disabled=!c}
function findJump(){const b=book();if(!b)return null;let q=normal($("jumpNumber").value).trim().replace(/^chuong\s+/,"");return b.chapters.find(c=>normal(c.number)===q)||null}
function applySettings(){
  const theme=settings.theme==="auto"?(systemTheme.matches?"dark":"light"):settings.theme;
  document.documentElement.dataset.theme=theme;
  document.documentElement.style.setProperty("--reader-margin",settings.readerMargin+"px");document.documentElement.style.setProperty("--reader-width",settings.readerWidth+"px");document.documentElement.style.setProperty("--font-size",settings.fontSize+"px");document.documentElement.style.setProperty("--line-height",settings.lineHeight);
  document.documentElement.style.setProperty("--story-font",settings.fontFamily==="sans"?"system-ui, -apple-system, 'Segoe UI', sans-serif":"Georgia, 'Times New Roman', serif");
  document.querySelector('meta[name=theme-color]').content={light:"#f3f5ef",sepia:"#eee4d0",dark:"#111a19"}[theme]||"#f7f5ef";
  document.querySelectorAll(".theme-option").forEach(btn=>{btn.classList.toggle("active",btn.dataset.theme===settings.theme);btn.setAttribute("aria-pressed",String(btn.dataset.theme===settings.theme))});
  $("fontSize").value=settings.fontSize;$("fontSizeValue").textContent=settings.fontSize+" px";$("lineHeight").value=settings.lineHeight;$("lineHeightValue").textContent=Number(settings.lineHeight).toFixed(1);$("fontFamily").value=settings.fontFamily;$("showMeta").checked=settings.showMeta;$("readerMargin").value=settings.readerMargin;$("readerMarginValue").textContent=settings.readerMargin+" px";$("readerWidth").value=settings.readerWidth;$("readerWidthValue").textContent=settings.readerWidth+" px";
  setLocal("nr.settings",settings);renderReader();
}
function parseFile(buffer,filename){return new Promise((resolve,reject)=>{
  const worker=new Worker("./db-worker.js?v=4");let timer=setTimeout(()=>{worker.terminate();reject(Error("Thời gian đọc quá lâu. File có thể quá lớn hoặc bị lỗi."))},120000);
  const finish=(fn,v)=>{clearTimeout(timer);worker.terminate();fn(v)};
  worker.onmessage=e=>e.data.ok?finish(resolve,e.data.book):finish(reject,Error(e.data.error));worker.onerror=e=>finish(reject,Error(e.message||"Không khởi động được bộ đọc SQLite."));
  worker.postMessage({buffer,filename},[buffer]);
})}
async function hashFile(buffer){
  if(globalThis.crypto?.subtle){const hash=await crypto.subtle.digest("SHA-256",buffer);return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("")}
  let hash=2166136261;for(const x of new Uint8Array(buffer))hash=Math.imul(hash^x,16777619);return buffer.byteLength+"-"+(hash>>>0).toString(16);
}
let lastSyncAt=0;
const SYNC_INTERVAL=10*60*1000;
function cacheCatalog(){setLocal("nr.catalog",catalog.map(validEntry).filter(Boolean))}
function updateCatalogFromBook(entry,b){
  catalog=catalogUnique(catalog.map(e=>e.key===entry.key?{...e,version:b.remoteVersion,total:b.total,ready:b.readyCount,size:b.fileSize,live:!!e.live&&e.version===b.remoteVersion}:e));
  cacheCatalog();
}
function knownCandidates(entry){return books.filter(b=>isAliasCandidate(b,entry,catalog))}
function needsAutoUpdate(entry){
  const candidates=knownCandidates(entry),direct=directBooks(books,entry),linked=linkedBooks(entry);
  if(!candidates.length)return false;
  if(!direct.length||linked.length>1)return true;
  return !entry.live||!readyOffline(direct[0])||changed(direct[0],entry);
}
async function syncPublicCatalog({initial=false,background=false}={}){
  if(catalogSyncing||downloading||importing||!navigator.onLine)return;
  lastSyncAt=Date.now();catalogSyncing=true;catalogNotice="Đang kiểm tra phiên bản DB…";renderBooks();
  let success=false;
  try{
    const old=catalog.map(validEntry).filter(Boolean);
    let fallback=old;
    try{
      const entries=await staticCatalog();
      // Retain cached paths if a GitHub static catalog is out of date. A live
      // directory listing removes paths; its SHA takes precedence.
      const github=/\.github\.io$/i.test(location.hostname);
      fallback=github?[...new Map([...old,...entries].map(e=>[e.key,e])).values()]:entries;
      success=true;
    }catch{}
    try{
      const discovered=await githubCatalog(fallback);
      if(discovered!==null){fallback=discovered;success=true}
    }catch{}
    catalog=catalogUnique(fallback);cacheCatalog();
    catalogNotice=success?"":catalog.length?"Đang dùng danh sách đã lưu":"Chưa tải được danh sách. Nhấn Đồng bộ khi có mạng.";
  }finally{catalogSyncing=false;renderBooks();if(view==="reader"&&book()&&chapter())renderEditionSwitch(book(),chapter())}
  // Only previously downloaded/imported candidates are updated automatically.
  // An entirely new GitHub book is still downloaded on demand.
  if(initial&&!books.length&&catalog.length&&!getLocal("nr.autoDownloaded",false)&&navigator.onLine&&!importing){
    await downloadPublic([catalog.find(x=>x.kind===libraryKind)||catalog[0]],{select:true,automatic:true});
  }else{
    const updates=catalog.filter(needsAutoUpdate);
    if(updates.length&&!importing&&navigator.onLine){
      const result=await downloadPublic(updates,{automatic:true,updateOnly:true});
      if(result?.ok&&!result.failed)toast("Đã cập nhật "+result.ok+" truyện · Giữ nguyên tiến độ đọc.");
      else if(!background&&!initial&&result&&!result.failed&&!result.ok)toast("Các DB đã tải đang ở bản hiện hành.");
    }else if(!initial&&!background&&success)toast("Danh mục và DB đã tải đã được đồng bộ.");
  }
}
async function gitBlobVersion(buffer){
  if(!globalThis.crypto?.subtle)return null;
  const header=new TextEncoder().encode("blob "+buffer.byteLength+"\0"),blob=new Uint8Array(header.length+buffer.byteLength);
  blob.set(header);blob.set(new Uint8Array(buffer),header.length);
  const bytes=new Uint8Array(await crypto.subtle.digest("SHA-1",blob));
  return Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
}
async function commitReplacement(b,oldBooks){
  // A single transaction replaces the old edition and removes only verified aliases.
  // If quota/storage fails, IndexedDB rolls back, and the old offline DB stays readable.
  const db=await openStore();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("books","readwrite"),store=tx.objectStore("books");
    store.put({...b,sessionOnly:false});
    for(const old of oldBooks)if(old.id!==b.id)store.delete(old.id);
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||Error("Không lưu được DB mới."));tx.onabort=()=>reject(tx.error||Error("Cập nhật bị hủy."));
  });
}
function choosePrimary(oldBooks,entry){
  const direct=oldBooks.filter(b=>remoteKey(b)===entry.key);
  const pool=direct.length?direct:oldBooks;
  return pool.find(b=>b.id===activeId)||[...pool].sort((a,b)=>(stateOf(b).lastOpened||0)-(stateOf(a).lastOpened||0))[0]||null;
}
async function replacePublicBook(parsed,entry,{hash,remoteVersion,etag,byteSize,updateOnly}){
  const proposed={...parsed,pair:entry.pair,hash,originalTitle:parsed.title};
  const matches=matchingBooks(books,entry,catalog,proposed);
  const previouslyLinked=directBooks(books,entry).length?linkedBooks(entry):[];
  const oldBooks=[...new Map([...matches,...previouslyLinked].map(x=>[x.id,x])).values()];
  // Do not create an extra library item while automatically checking an unverified local alias.
  if(updateOnly&&!oldBooks.length)return null;
  const old=choosePrimary(oldBooks,entry);
  if(old&&kindOf(old)!==parsed.kind)throw Error("Loại DB không khớp bản đang đọc.");
  // If the same path now contains a different title, require a matching source to
  // prevent an accidental replacement of an unrelated novel.
  if(old&&normal(old.originalTitle||old.title)!==normal(parsed.title)){
    const urls=new Set(parsed.chapters.map(c=>c.source).filter(Boolean));
    if(!old.chapters.some(c=>c.source&&urls.has(c.source)))throw Error("Tên truyện trong DB mới khác bản cũ. Giữ bản cũ để bảo vệ tiến độ.");
  }
  const b={...proposed,id:old?.id||"github-"+entry.key,title:old&&old.originalTitle&&old.title!==old.originalTitle?old.title:parsed.title,
    importedAt:old?.importedAt||new Date().toISOString(),fileSize:byteSize,remotePath:entry.key,remoteVersion:remoteVersion||null,remoteETag:etag||null,
    remoteHistory:[...new Set([...(old?.remoteHistory||[]),old?.remoteVersion].filter(v=>v&&v!==remoteVersion))].slice(-8),sessionOnly:false};
  if(old){
    const oldIds=new Set(oldBooks.map(x=>x.id));
    if(oldIds.has(activeId))saveScroll();
    const migration=migrateReading(b,oldBooks,reading,activeId);
    if(migration.missing.length)throw Error("DB mới thiếu chương đang đọc/đã mở/đánh dấu ("+migration.missing.slice(0,3).join(", ")+"). Giữ bản cũ để không mất tiến độ.");
    // Do not mutate the in-memory DB or reading state until the durable write succeeds.
    try{await commitReplacement(b,oldBooks)}catch{throw Error("Không lưu được bản mới. Bản cũ và tiến độ vẫn được giữ.")}
    const activeOld=oldBooks.find(x=>x.id===activeId),activeChapter=activeOld?chapter():null;
    if(activeOld)saveScroll();
    const latest=migrateReading(b,oldBooks,reading,activeId);
    // Any reading change made while the IndexedDB transaction was pending is merged too.
    const state=latest.missing.length?migration.state:latest.state;
    const mapped=chapterMapper(b)(activeChapter);
    for(const x of oldBooks)delete reading[x.id];
    if(mapped&&activeOld){state.last=mapped.id;state.opened=[...new Set([...(state.opened||[]),mapped.id])]}
    reading[b.id]=state;setLocal("nr.reading",reading);
    books=books.filter(x=>!oldIds.has(x.id));books.push(b);
    if(activeOld){
      activeId=b.id;setLocal("nr.active",b.id);
      chapterId=mapped?.id||state.last||(b.chapters.find(c=>c.ready)||b.chapters[0]).id;
      if(!b.chapters.find(c=>c.id===chapterId)?.ready)filter="all";
      renderChapters(true);renderReader();
      if(view==="reader")moveScroll(state.positions?.[chapterId]);
    }
  }else{
    await persist(b);books.push(b);
  }
  updateCatalogFromBook(entry,b);
  if(!b.sessionOnly)setLocal("nr.autoDownloaded",true);
  return b;
}
async function downloadPublic(entries,{select=false,automatic=false,matchChapter=null,updateOnly=false}={}){
  if(downloading||importing||!entries.length)return;
  if(!navigator.onLine){toast("Cần kết nối mạng để tải DB từ GitHub.");return}
  downloading=true;let ok=0,failed=0,unchanged=0,last=null;
  try{
    for(const entry of entries){
      downloadTarget=entry.key;catalogNotice=(updateOnly?"Đang kiểm tra/cập nhật ":"Đang tải ")+(ok+failed+unchanged+1)+"/"+entries.length+" · "+entry.title;renderBooks();if(view==="reader"&&book()&&chapter())renderEditionSwitch(book(),chapter());
      try{
        if(entry.size&&entry.size>256*1024*1024)throw Error("File vượt quá 256 MB.");
        const direct=directBooks(books,entry),existing=direct[0];
        const canConditional=updateOnly&&!entry.live&&existing&&readyOffline(existing)&&existing.remoteETag&&direct.length===1&&linkedBooks(entry).length===1;
        // A stale static catalog may contain the previous SHA. In fallback mode
        // ask Pages itself, with a conditional ETag when available.
        const url=dbURL(entry);
        if(!entry.live)url.searchParams.delete("v");
        if(updateOnly&&!entry.live&&!canConditional)url.searchParams.set("check",String(Date.now()));
        const response=await fetchWithTimeout(url,{cache:"no-store",credentials:"same-origin",headers:canConditional?{"If-None-Match":existing.remoteETag}:{}},30000);
        if(response.status===304&&canConditional){updateCatalogFromBook(entry,existing);unchanged++;continue}
        if(!response.ok)throw Error("Không tải được file DB (HTTP "+response.status+"). Hãy chờ GitHub Pages triển khai.");
        const contentSize=Number(response.headers.get("content-length"));
        if(contentSize>256*1024*1024)throw Error("File vượt quá 256 MB.");
        const buffer=await response.arrayBuffer();
        if(buffer.byteLength>256*1024*1024||buffer.byteLength<100)throw Error("Dung lượng DB không hợp lệ.");
        const actual=await gitBlobVersion(buffer);
        // Only a live GitHub SHA is authoritative. If Pages still serves the old
        // deployment, never overwrite the working offline DB or mark it updated.
        if(entry.live&&entry.version&&actual!==entry.version)throw Error("GitHub Pages chưa triển khai đúng bản mới. Giữ bản cũ và sẽ thử lại.");
        if(!entry.live&&actual&&existing?.remoteVersion!==actual&&existing?.remoteHistory?.includes(actual))throw Error("Máy chủ đang trả về một bản cũ. Giữ phiên bản đã tải và sẽ thử lại.");
        const byteSize=buffer.byteLength,hash=await hashFile(buffer),etag=response.headers.get("etag");
        const version=actual||null;
        // Revalidate an unchanged local copy without reparsing or moving reading state.
        if(updateOnly&&existing&&readyOffline(existing)&&existing.hash===hash&&direct.length===1&&linkedBooks(entry).length===1){
          if(existing.remoteVersion!==version||existing.remoteETag!==etag){
            const meta={...existing,remoteVersion:version,remoteETag:etag};
            try{await storeBook({...meta,sessionOnly:false});Object.assign(existing,meta)}catch{throw Error("Không thể lưu thông tin phiên bản. Bản cũ vẫn còn.")}
          }
          updateCatalogFromBook(entry,existing);unchanged++;continue
        }
        const parsed=await parseFile(buffer,entry.file);
        if(parsed.kind!==entry.kind)throw Error("Loại DB không khớp thư mục/tên: DB thực tế là "+kindLabel(parsed.kind)+".");
        const b=await replacePublicBook(parsed,entry,{hash,remoteVersion:version,etag,byteSize,updateOnly});
        if(!b){unchanged++;continue}
        last=b.id;ok++;
        if(select){if(matchChapter){const match=findMatchingChapter(b,matchChapter);if(match)selectBook(b.id,true,false,match.id);else toast("Đã tải bản còn lại nhưng không có chương khớp duy nhất với chương "+matchChapter.number+".");}else if(b.id!==activeId||view!=="reader")selectBook(b.id,true)}
        if(b.sessionOnly)catalogNotice="Truyện chỉ lưu trong phiên này; không thể đảm bảo offline.";
      }catch(err){
        failed++;console.warn("Catalog download failed",entry.file,err);toast(entry.title+": "+(err.message||String(err)));
      }
    }
  }finally{
    downloading=false;downloadTarget=null;
    catalogNotice=failed?(updateOnly?"Cập nhật ":"Tải ")+ok+" truyện · "+failed+" lỗi · Bản cũ vẫn được giữ":ok?((updateOnly?"Đã cập nhật ":"Đã tải ")+ok+" truyện · "+vi(books.filter(readyOffline).length)+" lưu offline"):"";
    renderBooks();if(view==="reader"&&book()&&chapter())renderEditionSwitch(book(),chapter());
  }
  if(last&&!book())selectBook(last,select,!select);
  if(ok&&!failed&&!automatic&&!matchChapter)toast("Đã tải/cập nhật "+ok+" truyện. "+(books.find(b=>b.id===last)?.sessionOnly?"Chỉ có trong phiên này.":"Có thể đọc offline."));
  return {ok,failed,unchanged};
}
function addImportResult(title,description,error=false){const item=el("div","import-result"+(error?" error":""));item.append(el("strong","",title),el("span","",description));$("importResults").append(item)}
async function importFiles(files,replaceId=null){
  if(downloading){toast("Hãy chờ tải truyện GitHub hoàn tất.");return}if(importing||!files.length)return;importing=true;closeSidebar();if($("bookDialog").open)$("bookDialog").close();$("importResults").replaceChildren();$("importStatus").textContent="Đang đọc file SQLite…";$("closeImport").hidden=true;$("doneImport").hidden=true;setProgress("importProgress",0);$("importDialog").showModal();
  let lastId=null,ok=0,failed=0;
  for(const [i,file] of [...files].entries()){
    $("importStatus").textContent="Đang đọc "+(i+1)+"/"+files.length+" · "+file.name;
    try{
      if(file.size>256*1024*1024)throw Error("File lớn hơn 256 MB. Hãy xuất DB tóm tắt riêng hoặc giảm dung lượng.");
      if(file.size<100)throw Error("File quá nhỏ hoặc không hợp lệ.");
      const buffer=await file.arrayBuffer(),hash=await hashFile(buffer),existing=books.find(b=>b.hash===hash);
      if(existing&&(!replaceId||existing.id===replaceId)){
        if(/_tomtat\.(db|sqlite|sqlite3)$/i.test(file.name)&&isOriginal(existing))throw Error("Tên có _tomtat nhưng schema là truyện gốc.");
        if(!existing.remotePath&&pairOf(existing)!==pairKey(file.name)&&confirm("DB này đã được nhập. Dùng tên file mới \u201c"+file.name+"\u201d để ghép cặp truyện, giữ nguyên tiến độ đọc?")){
          existing.filename=file.name;existing.pair=pairKey(file.name);await persist(existing);
          addImportResult(existing.title,"Đã cập nhật tên ghép cặp, giữ nguyên tiến độ.");
        }else addImportResult(existing.title,"File đã được nhập trước đó.");
        lastId=existing.id;ok++;continue
      }
      const parsed=await parseFile(buffer,file.name);const old=replaceId?books.find(b=>b.id===replaceId):null;
      if(/_tomtat\.(db|sqlite|sqlite3)$/i.test(file.name)&&parsed.kind!=="summary")throw Error("Tên có _tomtat nhưng schema là truyện gốc; hãy đổi tên bỏ hậu tố _tomtat.");
      if(old&&kindOf(old)!==parsed.kind)throw Error("Không thể thay DB "+kindLabel(kindOf(old))+" bằng "+kindLabel(parsed.kind)+". Hãy nhập thêm như truyện mới.");
      if(replaceId&&!old)throw Error("Không tìm thấy truyện cần cập nhật.");
      if(old&&normal(old.originalTitle||old.title)!==normal(parsed.title)&&!confirm("Tên truyện trong file mới khác truyện hiện tại. Bạn có chắc muốn thay thế?"))throw Error("Đã hủy cập nhật.");
      const id=old?.id||("novel-"+hash),b={...parsed,id,hash,pair:pairKey(file.name),originalTitle:parsed.title,title:old&&old.title!==old.originalTitle?old.title:parsed.title,importedAt:new Date().toISOString(),fileSize:file.size};
      const saved=await persist(b);b.sessionOnly=!saved;
      if(old){books=books.map(x=>x.id===id?b:x);const ids=new Set(b.chapters.map(c=>c.id));modifyReading(b,s=>{s.saved=(s.saved||[]).filter(x=>ids.has(x));s.opened=(s.opened||[]).filter(x=>ids.has(x));if(!ids.has(s.last))s.last=null})}else{books.push(b)}
      ok++;lastId=id;addImportResult(b.title,vi(b.readyCount)+"/"+vi(b.total)+(isOriginal(b)?" chương có nội dung":" chương đã tóm tắt")+(saved?"":" · Không lưu được trên thiết bị"));
    }catch(err){failed++;addImportResult(file.name,err?.message||String(err),true)}
    finally{setProgress("importProgress",(i+1)/files.length*100)}
  }
  importing=false;$("importStatus").textContent="Hoàn tất · "+ok+" file thành công"+(failed?" · "+failed+" file lỗi":"");$("closeImport").hidden=false;$("doneImport").hidden=false;
  if(lastId)selectBook(lastId);else renderBooks();
}
$("syncCatalog").onclick=()=>syncPublicCatalog();
$("downloadAll").onclick=()=>{const entries=catalog.filter(e=>e.kind===libraryKind&&(!readyOffline(publicBook(e))||changed(publicBook(e),e)));downloadPublic(entries)};
$("chooseLibrary").onclick=resumeReader;
for(const id of ["brandHome","homeNav","sideHome","readerBack","mobileMenu"])$(id).onclick=showLibrary;
$("readingNav").onclick=resumeReader;
$("homeSync").onclick=()=>syncPublicCatalog();
$("homeDownload").onclick=()=>{const entries=catalog.filter(e=>e.kind===libraryKind&&(!readyOffline(publicBook(e))||changed(publicBook(e),e)));downloadPublic(entries)};
$("librarySearch").oninput=e=>{librarySearch=e.target.value;renderLibrary()};
$("librarySort").onchange=e=>{librarySort=e.target.value;setLocal("nr.librarySort",librarySort);renderLibrary()};
for(const btn of document.querySelectorAll("[data-library-filter]"))btn.onclick=()=>{libraryFilter=libraryFilter===btn.dataset.libraryFilter?"all":btn.dataset.libraryFilter;renderLibrary()};
for(const [id,mode] of [["gridMode","grid"],["listMode","list"]])$(id).onclick=()=>{libraryMode=mode;setLocal("nr.libraryMode",mode);renderLibrary()};
$("clearLibraryFilters").onclick=()=>{librarySearch="";libraryFilter="all";$("librarySearch").value="";renderLibrary()};
for(const btn of document.querySelectorAll("#editionTabs button"))btn.onclick=()=>{libraryKind=btn.dataset.kind;setLocal("nr.libraryKind",libraryKind);libraryFilter="all";renderBooks()};
for(const btn of document.querySelectorAll("[data-reader-kind]"))btn.onclick=()=>switchEdition(btn.dataset.readerKind);
$("footerJump").onclick=openJump;$("jumpSlider").oninput=e=>{const c=book()?.chapters[Number(e.target.value)-1];if(c){$("jumpNumber").value=c.number;updateJump(c)}};
$("jumpNumber").oninput=()=>{const c=findJump();if(c)$("jumpSlider").value=book().chapters.indexOf(c)+1;updateJump(c)};
$("jumpNumber").onkeydown=e=>{if(e.key==="Enter"&&!$("jumpGo").disabled)$("jumpGo").click()};
$("jumpGo").onclick=()=>{const c=book()?.chapters.find(x=>x.id===jumpSelectedId);if(!c)return;$("jumpDialog").close();if(!c.ready)filter="all";search="";$("chapterSearch").value="";$("clearSearch").hidden=true;selectChapter(c.id,true)};
$("footerToc").onclick=openSidebar;$("closeToc").onclick=closeSidebar;
$("footerAa").onclick=()=>$("settingsDialog").showModal();
$("readerMargin").oninput=e=>{settings.readerMargin=+e.target.value;applySettings()};$("readerWidth").oninput=e=>{settings.readerWidth=+e.target.value;applySettings()};systemTheme.addEventListener?.("change",()=>{if(settings.theme==="auto")applySettings()});
for(const id of ["importTop","importSide","importEmpty","emptyImport"])$(id).onclick=()=>$("fileInput").click();
$("fileInput").onchange=e=>{const files=Array.from(e.target.files);e.target.value="";importFiles(files)};
$("updateInput").onchange=e=>{const files=Array.from(e.target.files);e.target.value="";if(files.length)importFiles(files,updateId)};
$("mobileChapters").onclick=openSidebar;$("overlay").onclick=closeSidebar;
$("chapterSearch").oninput=e=>{search=e.target.value;$("clearSearch").hidden=!search;clearTimeout(searchTimer);searchTimer=setTimeout(()=>renderChapters(),searchContent?140:0)};
$("searchContent").onchange=e=>{searchContent=e.target.checked;renderChapters()};
$("clearSearch").onclick=()=>{$("chapterSearch").value="";search="";$("clearSearch").hidden=true;renderChapters();$("chapterSearch").focus()};
for(const btn of document.querySelectorAll("#chapterFilters button"))btn.onclick=()=>{filter=btn.dataset.filter;renderChapters(true);renderReader()};
for(const id of ["prevBtn","prevBottom"])$(id).onclick=()=>navigate(-1);
for(const id of ["nextBtn","nextBottom"])$(id).onclick=()=>navigate(1);
$("bookmarkBtn").onclick=()=>{const b=book(),c=chapter();if(!b||!c)return;let added;modifyReading(b,s=>{const saved=new Set(s.saved||[]);added=!saved.has(c.id);if(added)saved.add(c.id);else saved.delete(c.id);s.saved=[...saved]});renderChapters();renderReader();renderLibrary();toast(added?"Đã đánh dấu chương "+c.number:"Đã bỏ đánh dấu")};
$("focusBtn").onclick=()=>{focus=!focus;closeSidebar();document.body.classList.toggle("focus",focus);$("focusBtn").setAttribute("aria-pressed",String(focus));updateSidebarAccess()};
$("settingsBtn").onclick=()=>$("settingsDialog").showModal();
for(const btn of document.querySelectorAll(".close-dialog"))btn.onclick=()=>btn.closest("dialog").close();
for(const btn of document.querySelectorAll(".theme-option"))btn.onclick=()=>{settings.theme=btn.dataset.theme;applySettings()};
$("fontSize").oninput=e=>{settings.fontSize=+e.target.value;applySettings()};$("lineHeight").oninput=e=>{settings.lineHeight=+e.target.value;applySettings()};
$("fontFamily").onchange=e=>{settings.fontFamily=e.target.value;applySettings()};$("showMeta").onchange=e=>{settings.showMeta=e.target.checked;applySettings()};
$("resetSettings").onclick=()=>{settings={...defaults};applySettings()};
$("bookMenuBtn").onclick=()=>{const b=book();if(!b)return;$("renameBook").value=b.title;$("bookDetails").textContent=b.filename+" · "+(b.fileSize/1024/1024).toFixed(2)+" MB · "+vi(b.readyCount)+"/"+vi(b.total)+(isOriginal(b)?" chương có nội dung":" chương đã tóm tắt")+(b.remotePath?" · GitHub":"");$("remoteUpdate").hidden=!remoteEntry(b);$("updateBook").hidden=!!remoteEntry(b);$("deleteBook").textContent=remoteEntry(b)?"Xóa bản tải trên thiết bị":"Xóa truyện khỏi thư viện";$("bookDialog").showModal()};
$("saveName").onclick=async()=>{const b=book(),name=$("renameBook").value.trim();if(!b||!name)return;b.title=name;await persist(b);renderBooks();renderReader();$("bookDialog").close();toast("Đã đổi tên truyện")};
$("updateBook").onclick=()=>{updateId=activeId;$("updateInput").click()};
$("remoteUpdate").onclick=()=>{const entry=remoteEntry(book());if(!entry)return;$("bookDialog").close();downloadPublic([entry],{select:true})};
$("deleteBook").onclick=async()=>{const b=book();if(!b||!confirm("Xóa “"+b.title+"” và tiến độ đọc khỏi thư viện trên thiết bị này? File DB gốc không bị xóa."))return;try{await storeAction("readwrite",s=>s.delete(b.id))}catch(e){if(storageOK){toast("Không xóa được dữ liệu. Vui lòng thử lại.");return}}
  books=books.filter(x=>x.id!==b.id);delete reading[b.id];setLocal("nr.reading",reading);$("bookDialog").close();if(books.length)selectBook(books[0].id);else refreshEmpty();toast("Đã xóa truyện")};
for(const id of ["doneImport","closeImport"])$(id).onclick=()=>$("importDialog").close();
$("importDialog").addEventListener("cancel",e=>{if(importing)e.preventDefault()});
window.addEventListener("resize",()=>{if(innerWidth>800&&!focus)closeSidebar();updateSidebarAccess()});
window.addEventListener("scroll",()=>{if(view!=="reader"||restoring)return;clearTimeout(scrollTimer);scrollTimer=setTimeout(saveScroll,200)},{passive:true});
window.addEventListener("pagehide",saveScroll);document.addEventListener("visibilitychange",()=>{if(document.hidden)saveScroll()});
document.addEventListener("keydown",e=>{if(e.target.matches("input,textarea,select,button")||document.querySelector("dialog[open]"))return;if(e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==="ArrowLeft")navigate(-1);if(e.key==="ArrowRight")navigate(1);if(e.key==="Escape"){closeSidebar();if(focus){focus=false;document.body.classList.remove("focus");$("focusBtn").setAttribute("aria-pressed","false");updateSidebarAccess()}}});
let dragDepth=0;window.addEventListener("dragenter",e=>{if(e.dataTransfer?.types.includes("Files")){e.preventDefault();dragDepth++;document.body.classList.add("dragging")}});window.addEventListener("dragover",e=>{if(e.dataTransfer?.types.includes("Files"))e.preventDefault()});window.addEventListener("dragleave",()=>{if(--dragDepth<=0){dragDepth=0;document.body.classList.remove("dragging")}});window.addEventListener("drop",e=>{if(e.dataTransfer?.files.length){e.preventDefault();dragDepth=0;document.body.classList.remove("dragging");importFiles(Array.from(e.dataTransfer.files))}});
function updateOnline(){$("offlineState").classList.toggle("offline",!navigator.onLine);$("offlineState").lastChild.textContent=navigator.onLine?" Trực tuyến":" Ngoại tuyến"}
window.addEventListener("online",()=>{updateOnline();catalogNotice="";renderBooks();syncPublicCatalog({background:true})});window.addEventListener("offline",()=>{updateOnline();catalogNotice=catalog.length?"Ngoại tuyến · Chỉ đọc truyện đã tải":"Ngoại tuyến";renderBooks();if(view==="reader"&&book()&&chapter())renderEditionSwitch(book(),chapter())});updateOnline();
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&navigator.onLine&&Date.now()-lastSyncAt>=60000)syncPublicCatalog({background:true})});
setInterval(()=>{if(!document.hidden&&navigator.onLine&&Date.now()-lastSyncAt>=SYNC_INTERVAL)syncPublicCatalog({background:true})},SYNC_INTERVAL);
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvent=e;$("installBtn").hidden=false});
$("installBtn").onclick=async()=>{if(!installEvent)return;await installEvent.prompt();await installEvent.userChoice;installEvent=null;$("installBtn").hidden=true};
window.addEventListener("appinstalled",()=>{$("installBtn").hidden=true;toast("Đã cài Novel Reader")});
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(e=>console.warn("Không thể bật chế độ offline",e)));
(async()=>{document.body.classList.add("library-mode");updateSidebarAccess();applySettings();try{books=await storeAction("readonly",s=>s.getAll());books.sort((a,b)=>a.importedAt.localeCompare(b.importedAt));if(books.length){selectBook(books.find(b=>b.id===getLocal("nr.active",null))?.id||books[0].id);if(requestedView==="library"){libraryKind=requestedKind==="original"?"original":"summary";setLocal("nr.libraryKind",libraryKind);restoreEpoch++;restoring=false;showLibrary()}}else refreshEmpty()}catch(e){storageOK=false;refreshEmpty();toast("Bộ nhớ thiết bị không khả dụng. Các truyện nhập sẽ chỉ ở phiên này.")}
  if(navigator.onLine)syncPublicCatalog({initial:true});else{catalogNotice="Ngoại tuyến · Chỉ đọc truyện đã tải";renderBooks()}
})();
