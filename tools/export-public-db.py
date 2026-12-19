#!/usr/bin/env python3
"""Export only reader data from an internal Novel Intelligence SQLite database."""
import argparse, pathlib, sqlite3
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=pathlib.Path)
parser.add_argument("destination", type=pathlib.Path)
args=parser.parse_args()
src=args.source.resolve()
dst=args.destination.resolve()
if src==dst or dst.exists():
    raise SystemExit("Choose a new destination file; the source will never be overwritten.")
dst.parent.mkdir(parents=True,exist_ok=True)
with sqlite3.connect(src.as_uri()+"?mode=ro",uri=True) as source, sqlite3.connect(dst) as target:
    columns = lambda t: {r[1] for r in source.execute('PRAGMA table_info("'+t+'")')}
    mapping = {
        "chapter_info": ["chapter_id","chapter_order","chapter_number","title","chapter_type","role","central_characters_json","source_url","status","contexts_present_json"],
        "chapter_summaries": ["chapter_id","main_content","short_summary","revision","is_current","updated_at"],
        "project_meta": ["key","value"],
    }
    for table, names in mapping.items():
        keys=[c for c in names if c in columns(table)]
        if not keys:
            continue
        schema=",".join('"'+c+'" '+("INTEGER" if c in ["chapter_order","revision","is_current"] else "TEXT") for c in keys)
        target.execute(f'CREATE TABLE "{table}" ({schema})')
        filter_sql=""
        if table=="chapter_summaries" and "is_current" in keys: filter_sql=" WHERE is_current=1"
        if table=="project_meta": filter_sql=" WHERE key='book_title'"
        q=",".join('"'+c+'"' for c in keys)
        target.executemany(f'INSERT INTO "{table}" VALUES ({",".join("?" for _ in keys)})',source.execute(f'SELECT {q} FROM "{table}"'+filter_sql))
    target.commit()
print("Exported",dst,dst.stat().st_size,"bytes")
