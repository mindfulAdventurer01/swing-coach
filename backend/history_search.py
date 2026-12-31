"""Read-only projection of the bounded archive. No second persistent copy of notes."""
import json
import re
import sqlite3
from contextlib import closing

ALIASES = {
    "dtl": ("down the line",),
    "fo": ("face on",),
    "pw": ("pitching wedge",),
    "sw": ("sand wedge",),
    "gw": ("gap wedge",),
    "lw": ("lob wedge",),
    **{f"{n}i": (f"{n} iron",) for n in range(3, 10)},
}

def fields(value, names):
    if not isinstance(value, dict):
        return ""
    return " ".join(value[k] for k in names.split() if isinstance(value.get(k), str))

def documents(db):
    # Never read session pose streams or index arbitrary JSON, filenames in
    # reference libraries, video bytes, IDs or fingerprints as coaching notes.
    sql = """SELECT kind,id,created,name,club,shot,
             CASE WHEN kind!='session' THEN record END AS body
             FROM records ORDER BY created DESC,kind,id"""
    for row in db.execute(sql):
        p = json.loads(row["body"])["payload"] if row["body"] else {}
        kind = row["kind"]
        context = p if kind == "practice" else p.get("profile", {})
        notes, coaching = [], []
        name = row["name"]
        if kind == "practice":
            notes = [fields(p, "title goal correction expected result notes golfer day status"),
                     " ".join(p["tags"]), fields(p["camera"], "label notes")]
        if kind == "review":
            for snap in p["snapshots"]:
                for f in snap["feedback"]:
                    if f["state"] in ("warn","bad","good"):
                        coaching.append(fields(snap,"position phase")+" "+fields(f,"name state value target reason action"))
        if kind == "workspace":
            f = p.get("focus")
            if not isinstance(f,dict):
                continue
            context = f.get("profile")
            name = fields(f,"position name") or name
            notes = [fields(f,"note")]
            coaching = [fields(f,"phase position name pattern status"),fields(f.get("baseline"),"value target state")]
            past = f.get("previous")
            for item in (past[:20] if isinstance(past,list) else [])+[f.get("retest")]:
                if isinstance(item,dict):
                    notes.extend([fields(item,"note"),fields(item.get("shot"),"strike")])
                    coaching.extend([fields(item,"result"),fields(item.get("observation"),"value target state")])
        meta = dict(kind=kind,id=row["id"],created=row["created"],name=name,
                    club=fields(context,"club") or row["club"],shot=fields(context,"shot") or row["shot"])
        header = " ".join([name,meta["club"],meta["shot"],fields(context,"view handed")])
        yield meta,header,"\n".join(notes),"\n".join(coaching)

def words(text):
    return re.findall(r"[^\W_]+",text.casefold())

def run_search(db, query, scope, phrase, aliases, kind):
    tokens = words(query)
    if not 1 <= len(tokens) <= 16:
        raise ValueError("Enter 1 to 16 search words.")
    terms = [[token,*ALIASES.get(token,())] if aliases else [token] for token in tokens]
    if phrase:
        terms = [[" ".join(tokens)]]
    # User text is tokenized first, never interpreted as a MATCH expression.
    match = " AND ".join("("+" OR ".join('"'+t+'"'+('' if phrase or len(t)<3 else '*') for t in group)+")" for group in terms)
    with closing(sqlite3.connect(":memory:")) as idx:
        try:
            idx.execute("CREATE VIRTUAL TABLE docs USING fts5(header, notes, coaching)")
        except sqlite3.OperationalError as e:
            if "no such module" not in str(e):
                raise
            return basic_search(db,terms,scope,phrase,kind)
        meta = []
        for m,h,n,c in documents(db):
            if kind!="all" and kind!=m["kind"]:
                continue
            meta.append(m)
            idx.execute("INSERT INTO docs(rowid,header,notes,coaching) VALUES(?,?,?,?)",(len(meta),h,n,c))
        if scope!="all":
            match=scope+" : ("+match+")"
        rows=idx.execute("""SELECT rowid,snippet(docs,-1,'[',']',' … ',22)
            FROM docs WHERE docs MATCH ? ORDER BY bm25(docs,1,4,2),rowid""",(match,))
        return {"engine":"SQLite FTS5","results":[dict(meta[i-1],excerpt=snippet[:600]) for i,snippet in rows]}

def basic_search(db,terms,scope,phrase,kind):
    results=[]
    for meta,h,n,c in documents(db):
        if kind!="all" and kind!=meta["kind"]:
            continue
        body={"all":h+" "+n+" "+c,"notes":n,"coaching":c}[scope]
        normalized=" "+" ".join(words(body))+" "
        if all(any(" "+t+(" " if phrase or len(t)<3 else "") in normalized for t in group) for group in terms):
            results.append(dict(meta,excerpt=body[:350]))
    return {"engine":"Basic word search","results":results}
