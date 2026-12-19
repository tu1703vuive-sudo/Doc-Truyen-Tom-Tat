#!/usr/bin/env python3
"""Build catalog for original/summary DBs without changing any DB."""
import hashlib,json,pathlib,sqlite3
root=pathlib.Path(__file__).resolve().parent.parent
folder=root/"db"
folder.mkdir(exist_ok=True)
paths=["db","db/truyen-goc","db/truyen-tom-tat","truyen-goc","truyen-tom-tat"]
entries=[]
for relative in paths:
    directory=root/relative
    if not directory.is_dir():continue
    for f in sorted(directory.iterdir()):
        if not f.is_file() or f.name.startswith(".") or f.suffix.lower() not in {".db",".sqlite",".sqlite3"}:continue
        title=f.stem
        if title.lower().endswith("_tomtat"):title=title[:-7]
        title=title.replace("_"," ").replace("-"," ")
        expected="summary" if f.stem.lower().endswith("_tomtat") or relative.endswith("truyen-tom-tat") else "original" if relative.endswith("truyen-goc") else None
        try:
            with sqlite3.connect(f.resolve().as_uri()+"?mode=ro",uri=True) as c:
                tables={r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                def columns(table):return {r[1] for r in c.execute("PRAGMA table_info("+table+")")}
                if "project_meta" in tables and {"key","value"}.issubset(columns("project_meta")):
                    row=c.execute("SELECT value FROM project_meta WHERE key='book_title' LIMIT 1").fetchone()
                    if row and row[0]:title=row[0]
                if {"chapter_info","chapter_summaries"}.issubset(tables):
                    kind="summary"
                    total=c.execute("SELECT COUNT(*) FROM chapter_info").fetchone()[0]
                    cols=columns("chapter_summaries")
                    condition=" AND is_current=1" if "is_current" in cols else ""
                    expression="COALESCE(main_content,'')"
                    if "short_summary" in cols:expression+=" || COALESCE(short_summary,'')"
                    ready=c.execute("SELECT COUNT(DISTINCT chapter_id) FROM chapter_summaries WHERE LENGTH(TRIM("+expression+"))>0"+condition).fetchone()[0]
                elif "chapters" in tables:
                    kind="original";cols=columns("chapters")
                    number="num" if "num" in cols else "chapter_number" if "chapter_number" in cols else None
                    body="text" if "text" in cols else "content" if "content" in cols else None
                    if not number or not body:raise ValueError("Unsupported original chapters schema")
                    if "book" in cols and c.execute("SELECT COUNT(DISTINCT book) FROM chapters").fetchone()[0]>1:raise ValueError("Multiple books in single DB")
                    if "books" in tables and "title" in columns("books"):
                        b=c.execute("SELECT title FROM books WHERE id=(SELECT book FROM chapters LIMIT 1)" if "book" in cols and "id" in columns("books") else "SELECT title FROM books LIMIT 1").fetchone()
                        if b and b[0]:title=b[0]
                    total=c.execute("SELECT COUNT(*) FROM chapters").fetchone()[0]
                    ready=c.execute("SELECT COUNT(*) FROM chapters WHERE LENGTH("+body+")>0").fetchone()[0]
                else:raise ValueError("Unsupported DB schema")
                if expected and expected!=kind:raise ValueError("File name/folder does not match DB type: "+kind)
            h=hashlib.sha1();h.update(f"blob {f.stat().st_size}\0".encode())
            with f.open("rb") as r:
                for block in iter(lambda:r.read(1024*1024),b""):h.update(block)
            entries.append({"file":f.name,"path":f.relative_to(root).as_posix(),"kind":kind,"title":title,"size":f.stat().st_size,"version":h.hexdigest(),"total":total,"ready":ready})
        except (sqlite3.Error,ValueError) as e:print("Skipped",str(f.relative_to(root)),str(e))
(folder/"catalog.json").write_text(json.dumps({"version":2,"books":entries},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print("Catalog:",len(entries),"books",sum(e["kind"]=="original" for e in entries),"originals")
