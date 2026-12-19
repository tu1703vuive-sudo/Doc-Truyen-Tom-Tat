#!/usr/bin/env python3
"""Build public DB catalog for static hosts and offline fallback."""
import hashlib, json, pathlib, sqlite3
root=pathlib.Path(__file__).resolve().parent.parent
folder=root/"db"
folder.mkdir(exist_ok=True)
entries=[]
for f in sorted(folder.iterdir()):
    if not f.is_file() or f.suffix.lower() not in {".db",".sqlite",".sqlite3"}:continue
    try:
        with sqlite3.connect(f.resolve().as_uri()+"?mode=ro",uri=True) as c:
            title=f.stem.replace("_"," ").replace("-"," ")
            try:
                row=c.execute("SELECT value FROM project_meta WHERE key='book_title' LIMIT 1").fetchone()
                if row and row[0]:title=row[0]
            except sqlite3.Error:pass
            total=c.execute("SELECT COUNT(*) FROM chapter_info").fetchone()[0]
            cols={row[1] for row in c.execute("PRAGMA table_info(chapter_summaries)")}
            condition=" AND is_current=1" if "is_current" in cols else ""
            expression="COALESCE(main_content,'')"
            if "short_summary" in cols:expression+=" || COALESCE(short_summary,'')"
            ready=c.execute("SELECT COUNT(DISTINCT chapter_id) FROM chapter_summaries WHERE LENGTH(TRIM("+expression+"))>0"+condition).fetchone()[0]
        h=hashlib.sha1()
        h.update(f"blob {f.stat().st_size}\0".encode())
        with f.open("rb") as r:
            for block in iter(lambda:r.read(1024*1024),b""):h.update(block)
        entries.append({"file":f.name,"title":title,"size":f.stat().st_size,"version":h.hexdigest(),"total":total,"ready":ready})
    except sqlite3.Error as e:print("Skipped",f.name,str(e))
(folder/"catalog.json").write_text(json.dumps({"version":1,"books":entries},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print("Catalog:",len(entries),"books")
