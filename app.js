const $ = id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};
const vi=n=>Number(n).toLocaleString("vi-VN");
const defaults={theme:"light",fontSize:20,lineHeight:1.9,fontFamily:"serif",showMeta:true};
function getLocal(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function setLocal(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
let settings={...defaults,...getLocal("nr.settings",{})},books=[],activeId=null,chapterId=null,filter="ready",search="",focus=false,dbPromise,importing=false,toastTimer,installEvent,updateId;
let reading=getLocal("nr.reading",{}), storageOK=true;
const book=()=>books.find(b=>b.id===activeId);
const chapter=()=>book()?.chapters.find(c=>c.id===chapterId);
const stateOf=b=>reading[b.id]||{last:null,saved:[],opened:[]};
function modifyReading(b,fn){const s={...stateOf(b)};fn(s);reading[b.id]=s;setLocal("nr.reading",reading)}
function toast(message){$("toast").textContent=message;$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").hidden=true,3800)}
function openStore(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open("novelreader-library",1);r.onupgradeneeded=()=>{r.result.createObjectStore("books",{keyPath:"id"})};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Kho dữ liệu đang bị khóa"))});return dbPromise}
async function storeAction(mode,action){const db=await openStore();return new Promise((resolve,reject)=>{const tx=db.transaction("books",mode);let r;try{r=action(tx.objectStore("books"))}catch(e){reject(e);return}tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error||r.error);tx.onabort=()=>reject(tx.error||Error("Giao dịch bị hủy"))})}
const storeBook=b=>storeAction("readwrite",s=>s.put(b));
async function persist(b){try{await storeBook(b);return true}catch(e){storageOK=false;toast("Không thể lưu vào bộ nhớ thiết bị. Truyện chỉ có trong phiên này.");return false}}
function normal(s){return String(s||"").toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d")}
function chapterName(c){const label="Chương "+c.number;return c.title&&normal(c.title)!==normal(label)&&c.title!==c.number?label+" · "+c.title:label}
function readyList(b){return b.chapters.filter(c=>c.ready)}
function navList(b,c){return filter==="all"||!c.ready?b.chapters:readyList(b)}
function chapterStatus(c){if(c.ready)return "Đã tóm tắt";if(c.status==="error")return "Lỗi phân tích";if(c.status==="queued")return "Đang chờ";return "Chưa tóm tắt"}
function setProgress(id,value){$(id).style.width=Math.min(100,Math.max(0,value||0))+"%"}
function openSidebar(){if(innerWidth<=800){$("sidebar").classList.add("open");$("overlay").hidden=false}}
function closeSidebar(){$("sidebar").classList.remove("open");$("overlay").hidden=true}
function renderBooks(){
  $("bookCount").textContent=vi(books.length);
  const list=$("bookList");list.replaceChildren();
  if(!books.length){list.append(el("p","book-empty","Chưa có truyện nào. Nhấn + để thêm file cơ sở dữ liệu."));return}
  const colors=["#397563","#ad8057","#536e88","#946477","#747e4f"];
  books.forEach((b,i)=>{
    const button=el("button","book-card"+(b.id===activeId?" active":""));button.type="button";button.setAttribute("aria-pressed",String(b.id===activeId));
    const cover=el("span","cover",b.title.trim().charAt(0).toLocaleUpperCase("vi")||"N");cover.style.backgroundColor=colors[i%colors.length];cover.setAttribute("aria-hidden","true");
    const txt=el("span","book-text"),title=el("span","book-name",b.title);title.title=b.title;txt.append(title,el("span","book-sub",vi(b.readyCount)+"/"+vi(b.total)+" chương tóm tắt"));
    button.append(cover,txt,el("span","book-arrow",b.id===activeId?"›":""));
    button.onclick=()=>selectBook(b.id);list.append(button);
  })
}
function renderChapters(scrollToActive=false){
  const b=book();$("chaptersPanel").hidden=!b;if(!b)return;
  $("chapterCount").textContent=vi(b.total);
  const pct=b.total?b.readyCount/b.total*100:0;
  const progress=$("bookProgress");progress.replaceChildren(el("span","",vi(b.readyCount)+" / "+vi(b.total)+" chương đã tóm tắt · "+Math.round(pct)+"%"));
  const track=el("div","progress-track"),fill=el("i");fill.style.width=pct+"%";track.append(fill);progress.append(track);
  document.querySelectorAll("#chapterFilters button").forEach(btn=>{btn.classList.toggle("active",btn.dataset.filter===filter);btn.setAttribute("aria-pressed",String(btn.dataset.filter===filter))});
  const saved=new Set(stateOf(b).saved||[]),q=normal(search).trim();
  const items=b.chapters.filter(c=>(filter==="ready"?c.ready:filter==="saved"?saved.has(c.id):true)&&(!q||normal([chapterName(c),c.number,c.role,...c.characters].join(" ")).includes(q)));
  const list=$("chapterList"),oldScroll=list.scrollTop;list.replaceChildren();
  if(!items.length){list.append(el("p","book-empty",q?"Không tìm thấy chương phù hợp.":filter==="saved"?"Chưa lưu chương nào. Nhấn ☆ khi đọc để đánh dấu.":"Chưa có chương đã tóm tắt."));return}
  const frag=document.createDocumentFragment();
  for(const c of items){
    const row=el("button","chapter-row"+(c.id===chapterId?" active":""));row.dataset.id=c.id;if(c.id===chapterId)row.setAttribute("aria-current","true");
    const icon=el("span","chapter-icon"+(c.ready?"":" pending"),c.ready?"✓":c.status==="error"?"!":"○");icon.setAttribute("aria-hidden","true");
    const text=el("span","chapter-row-text"),title=el("span","chapter-row-title",chapterName(c));title.title=chapterName(c);
    text.append(title,el("span","chapter-row-sub",c.ready?(c.characters.slice(0,2).join(" · ")||"Đã tóm tắt"):chapterStatus(c)));
    row.append(icon,text);if(saved.has(c.id))row.append(el("span","saved-symbol","★"));row.onclick=()=>selectChapter(c.id,true);frag.append(row);
  }
  list.append(frag);list.scrollTop=oldScroll;
  if(scrollToActive){const current=list.querySelector(".active");if(current){const top=current.offsetTop-list.offsetTop;if(top<list.scrollTop||top+current.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=Math.max(0,top-list.clientHeight/2)}}
}
function renderReader(){
  const b=book(),c=chapter();$("emptyView").hidden=!!b;$("readerView").hidden=!b;if(!b||!c)return;
  $("crumbBook").textContent=b.title;
  $("chapterLabel").textContent="CHƯƠNG "+c.number;
  $("chapterTitle").textContent=c.title||"Chương "+c.number;
  const badge=$("statusBadge");badge.textContent=chapterStatus(c);badge.classList.toggle("missing",!c.ready);
  $("chapterRole").textContent=c.role;$("chapterRole").hidden=!settings.showMeta||!c.role;
  const chars=$("characters");chars.replaceChildren();chars.hidden=!settings.showMeta||!c.characters.length;if(c.characters.length){chars.append(el("span","character-label","Nhân vật:"));for(const ch of c.characters)chars.append(el("span","",ch))}
  const summary=c.main||c.short;const dest=$("summary");dest.replaceChildren();
  if(summary){for(const part of summary.replace(/\r\n/g,"\n").split(/\n\s*\n/).filter(x=>x.trim()))dest.append(el("p","",part.trim()));}else{dest.append(el("p","no-summary",c.status==="error"?"Chương này phân tích chưa thành công. Hãy cập nhật file DB sau khi có bản tóm tắt mới.":"Chương này chưa có bản tóm tắt hiện hành. Bạn có thể chọn chương khác hoặc cập nhật DB sau."))}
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
  $("footerCurrent").textContent="Chương "+c.number;$("footerTotal").textContent=(idx+1)+"/"+vi(arr.length)+(arr.length===b.total?" chương":" chương đã tóm tắt");setProgress("readerProgress",(idx+1)/arr.length*100);
  document.title=chapterName(c)+" · "+b.title+" — Novel Reader";
}
function selectChapter(id,close=false,preserveScroll=false){
  const b=book();if(!b||!b.chapters.some(c=>c.id===id))return;
  chapterId=id;modifyReading(b,s=>{s.last=id;s.opened=[...new Set([...(s.opened||[]),id])];s.saved||=[]});
  renderChapters(true);renderReader();if(!preserveScroll)window.scrollTo({top:0,behavior:"instant"});if(close)closeSidebar();
}
function selectBook(id,close=false){
  const b=books.find(b=>b.id===id);if(!b)return;activeId=id;setLocal("nr.active",id);
  filter=b.readyCount?"ready":"all";search="";$("chapterSearch").value="";$("clearSearch").hidden=true;
  const last=stateOf(b).last;chapterId=b.chapters.some(c=>c.id===last)?last:(b.chapters.find(c=>c.ready)||b.chapters[0]).id;
  if(!b.chapters.find(c=>c.id===chapterId).ready)filter="all";
  renderBooks();selectChapter(chapterId,close);
}
function navigate(delta){const b=book(),c=chapter();if(!b||!c)return;const arr=navList(b,c),idx=arr.findIndex(x=>x.id===c.id);if(arr[idx+delta])selectChapter(arr[idx+delta].id)}
function refreshEmpty(){activeId=null;chapterId=null;setLocal("nr.active",null);renderBooks();renderChapters();renderReader();document.title="Novel Reader — Thư viện truyện"}
function applySettings(){
  document.documentElement.dataset.theme=settings.theme;
  document.documentElement.style.setProperty("--font-size",settings.fontSize+"px");document.documentElement.style.setProperty("--line-height",settings.lineHeight);
  document.documentElement.style.setProperty("--story-font",settings.fontFamily==="sans"?"system-ui, -apple-system, 'Segoe UI', sans-serif":"Georgia, 'Times New Roman', serif");
  document.querySelector('meta[name=theme-color]').content={light:"#f7f5ef",sepia:"#eee4d0",dark:"#121b1a"}[settings.theme]||"#f7f5ef";
  document.querySelectorAll(".theme-option").forEach(btn=>{btn.classList.toggle("active",btn.dataset.theme===settings.theme);btn.setAttribute("aria-pressed",String(btn.dataset.theme===settings.theme))});
  $("fontSize").value=settings.fontSize;$("fontSizeValue").textContent=settings.fontSize+" px";$("lineHeight").value=settings.lineHeight;$("lineHeightValue").textContent=Number(settings.lineHeight).toFixed(1);$("fontFamily").value=settings.fontFamily;$("showMeta").checked=settings.showMeta;
  setLocal("nr.settings",settings);renderReader();
}
function parseFile(buffer,filename){return new Promise((resolve,reject)=>{
  const worker=new Worker("./db-worker.js");let timer=setTimeout(()=>{worker.terminate();reject(Error("Thời gian đọc quá lâu. File có thể quá lớn hoặc bị lỗi."))},120000);
  const finish=(fn,v)=>{clearTimeout(timer);worker.terminate();fn(v)};
  worker.onmessage=e=>e.data.ok?finish(resolve,e.data.book):finish(reject,Error(e.data.error));worker.onerror=e=>finish(reject,Error(e.message||"Không khởi động được bộ đọc SQLite."));
  worker.postMessage({buffer,filename},[buffer]);
})}
async function hashFile(buffer){
  if(globalThis.crypto?.subtle){const hash=await crypto.subtle.digest("SHA-256",buffer);return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("")}
  let hash=2166136261;for(const x of new Uint8Array(buffer))hash=Math.imul(hash^x,16777619);return buffer.byteLength+"-"+(hash>>>0).toString(16);
}
function addImportResult(title,description,error=false){const item=el("div","import-result"+(error?" error":""));item.append(el("strong","",title),el("span","",description));$("importResults").append(item)}
async function importFiles(files,replaceId=null){
  if(importing||!files.length)return;importing=true;closeSidebar();if($("bookDialog").open)$("bookDialog").close();$("importResults").replaceChildren();$("importStatus").textContent="Đang đọc file SQLite…";$("closeImport").hidden=true;$("doneImport").hidden=true;setProgress("importProgress",0);$("importDialog").showModal();
  let lastId=null,ok=0,failed=0;
  for(const [i,file] of [...files].entries()){
    $("importStatus").textContent="Đang đọc "+(i+1)+"/"+files.length+" · "+file.name;
    try{
      if(file.size>256*1024*1024)throw Error("File lớn hơn 256 MB. Hãy xuất DB tóm tắt riêng hoặc giảm dung lượng.");
      if(file.size<100)throw Error("File quá nhỏ hoặc không hợp lệ.");
      const buffer=await file.arrayBuffer(),hash=await hashFile(buffer),existing=books.find(b=>b.hash===hash);
      if(existing&&(!replaceId||existing.id===replaceId)){addImportResult(existing.title,"File đã được nhập trước đó.");lastId=existing.id;ok++;continue}
      const parsed=await parseFile(buffer,file.name);const old=replaceId?books.find(b=>b.id===replaceId):null;
      if(replaceId&&!old)throw Error("Không tìm thấy truyện cần cập nhật.");
      if(old&&normal(old.originalTitle||old.title)!==normal(parsed.title)&&!confirm("Tên truyện trong file mới khác truyện hiện tại. Bạn có chắc muốn thay thế?"))throw Error("Đã hủy cập nhật.");
      const id=old?.id||("novel-"+hash),b={...parsed,id,hash,originalTitle:parsed.title,title:old&&old.title!==old.originalTitle?old.title:parsed.title,importedAt:new Date().toISOString(),fileSize:file.size};
      const saved=await persist(b);
      if(old){books=books.map(x=>x.id===id?b:x);const ids=new Set(b.chapters.map(c=>c.id));modifyReading(b,s=>{s.saved=(s.saved||[]).filter(x=>ids.has(x));s.opened=(s.opened||[]).filter(x=>ids.has(x));if(!ids.has(s.last))s.last=null})}else{books.push(b)}
      ok++;lastId=id;addImportResult(b.title,vi(b.readyCount)+"/"+vi(b.total)+" chương đã tóm tắt"+(saved?"":" · Không lưu được trên thiết bị"));
    }catch(err){failed++;addImportResult(file.name,err?.message||String(err),true)}
    finally{setProgress("importProgress",(i+1)/files.length*100)}
  }
  importing=false;$("importStatus").textContent="Hoàn tất · "+ok+" file thành công"+(failed?" · "+failed+" file lỗi":"");$("closeImport").hidden=false;$("doneImport").hidden=false;
  if(lastId)selectBook(lastId);else renderBooks();
}
for(const id of ["importTop","importSide","importEmpty"])$(id).onclick=()=>$("fileInput").click();
$("fileInput").onchange=e=>{const files=Array.from(e.target.files);e.target.value="";importFiles(files)};
$("updateInput").onchange=e=>{const files=Array.from(e.target.files);e.target.value="";if(files.length)importFiles(files,updateId)};
$("mobileMenu").onclick=openSidebar;$("mobileChapters").onclick=openSidebar;$("overlay").onclick=closeSidebar;
$("chapterSearch").oninput=e=>{search=e.target.value;$("clearSearch").hidden=!search;renderChapters()};
$("clearSearch").onclick=()=>{$("chapterSearch").value="";search="";$("clearSearch").hidden=true;renderChapters();$("chapterSearch").focus()};
for(const btn of document.querySelectorAll("#chapterFilters button"))btn.onclick=()=>{filter=btn.dataset.filter;renderChapters(true);renderReader()};
for(const id of ["prevBtn","prevBottom"])$(id).onclick=()=>navigate(-1);
for(const id of ["nextBtn","nextBottom"])$(id).onclick=()=>navigate(1);
$("bookmarkBtn").onclick=()=>{const b=book(),c=chapter();if(!b||!c)return;let added;modifyReading(b,s=>{const saved=new Set(s.saved||[]);added=!saved.has(c.id);if(added)saved.add(c.id);else saved.delete(c.id);s.saved=[...saved]});renderChapters();renderReader();toast(added?"Đã đánh dấu chương "+c.number:"Đã bỏ đánh dấu")};
$("focusBtn").onclick=()=>{focus=!focus;document.body.classList.toggle("focus",focus);$("focusBtn").setAttribute("aria-pressed",String(focus))};
$("settingsBtn").onclick=()=>$("settingsDialog").showModal();
for(const btn of document.querySelectorAll(".close-dialog"))btn.onclick=()=>btn.closest("dialog").close();
for(const btn of document.querySelectorAll(".theme-option"))btn.onclick=()=>{settings.theme=btn.dataset.theme;applySettings()};
$("fontSize").oninput=e=>{settings.fontSize=+e.target.value;applySettings()};$("lineHeight").oninput=e=>{settings.lineHeight=+e.target.value;applySettings()};
$("fontFamily").onchange=e=>{settings.fontFamily=e.target.value;applySettings()};$("showMeta").onchange=e=>{settings.showMeta=e.target.checked;applySettings()};
$("resetSettings").onclick=()=>{settings={...defaults};applySettings()};
$("bookMenuBtn").onclick=()=>{const b=book();if(!b)return;$("renameBook").value=b.title;$("bookDetails").textContent=b.filename+" · "+(b.fileSize/1024/1024).toFixed(2)+" MB · "+vi(b.readyCount)+"/"+vi(b.total)+" chương đã tóm tắt";$("bookDialog").showModal()};
$("saveName").onclick=async()=>{const b=book(),name=$("renameBook").value.trim();if(!b||!name)return;b.title=name;await persist(b);renderBooks();renderReader();$("bookDialog").close();toast("Đã đổi tên truyện")};
$("updateBook").onclick=()=>{updateId=activeId;$("updateInput").click()};
$("deleteBook").onclick=async()=>{const b=book();if(!b||!confirm("Xóa “"+b.title+"” và tiến độ đọc khỏi thư viện trên thiết bị này? File DB gốc không bị xóa."))return;try{await storeAction("readwrite",s=>s.delete(b.id))}catch(e){if(storageOK){toast("Không xóa được dữ liệu. Vui lòng thử lại.");return}}
  books=books.filter(x=>x.id!==b.id);delete reading[b.id];setLocal("nr.reading",reading);$("bookDialog").close();if(books.length)selectBook(books[0].id);else refreshEmpty();toast("Đã xóa truyện")};
for(const id of ["doneImport","closeImport"])$(id).onclick=()=>$("importDialog").close();
$("importDialog").addEventListener("cancel",e=>{if(importing)e.preventDefault()});
document.addEventListener("keydown",e=>{if(e.target.matches("input,textarea,select,button")||document.querySelector("dialog[open]"))return;if(e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==="ArrowLeft")navigate(-1);if(e.key==="ArrowRight")navigate(1);if(e.key==="Escape"){closeSidebar();if(focus){focus=false;document.body.classList.remove("focus")}}});
let dragDepth=0;window.addEventListener("dragenter",e=>{if(e.dataTransfer?.types.includes("Files")){e.preventDefault();dragDepth++;document.body.classList.add("dragging")}});window.addEventListener("dragover",e=>{if(e.dataTransfer?.types.includes("Files"))e.preventDefault()});window.addEventListener("dragleave",()=>{if(--dragDepth<=0){dragDepth=0;document.body.classList.remove("dragging")}});window.addEventListener("drop",e=>{if(e.dataTransfer?.files.length){e.preventDefault();dragDepth=0;document.body.classList.remove("dragging");importFiles(Array.from(e.dataTransfer.files))}});
function updateOnline(){$("offlineState").classList.toggle("offline",!navigator.onLine);$("offlineState").lastChild.textContent=navigator.onLine?" Trực tuyến":" Ngoại tuyến"}
window.addEventListener("online",updateOnline);window.addEventListener("offline",updateOnline);updateOnline();
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvent=e;$("installBtn").hidden=false});
$("installBtn").onclick=async()=>{if(!installEvent)return;await installEvent.prompt();await installEvent.userChoice;installEvent=null;$("installBtn").hidden=true};
window.addEventListener("appinstalled",()=>{$("installBtn").hidden=true;toast("Đã cài Novel Reader")});
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(e=>console.warn("Không thể bật chế độ offline",e)));
(async()=>{applySettings();try{books=await storeAction("readonly",s=>s.getAll());books.sort((a,b)=>a.importedAt.localeCompare(b.importedAt));if(books.length)selectBook(books.find(b=>b.id===getLocal("nr.active",null))?.id||books[0].id);else refreshEmpty()}catch(e){storageOK=false;refreshEmpty();toast("Bộ nhớ thiết bị không khả dụng. Các truyện nhập sẽ chỉ ở phiên này.")}})();
