import copy
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
import sqlite3

from fastapi.testclient import TestClient
from backend.archive import Archive, ArchiveConflict, ArchiveError, ArchiveFull
from backend.main import app

CREATED="2026-12-30T19:00:00.000Z"
PROFILE={"club":"7 iron","shot":"Full","view":"Face-on","handed":"Right","enabled":True,"headMax":.1,"torsoMax":15,"shaftTarget":30,"shaftTolerance":10}
def review(id="one"):
    return {"kind":"review","id":id,"created":CREATED,"payload":{"id":id,"created":CREATED,"videoName":"swing.mp4","profile":PROFILE.copy(),"mode":"Hybrid","aspect":1.77,"evidencePolicy":"frame-matched-v1","clipIdentity":{"size":12345,"fingerprint":{"algorithm":"sampled-sha256-v1","digest":"a"*64}},"snapshots":[{"phase":"Top","position":"P4","t":1,"feedback":[{"id":"head","name":"Head","state":"good","value":"0.1","target":"0.2","reason":"measured","action":"maintain","confidence":.9}]}]}}
def session(id="session-one"):
    return {"kind":"session","id":id,"created":CREATED,"payload":{"schema":6,"video":{"name":"swing.mp4","duration":2,"size":12345,"fps":30,"fingerprint":None},"profile":PROFILE.copy(),"manual":{},"drawings":{},"marks":{},"frames":[]}}
def workspace(id="workspace-one"):
    return {"kind":"workspace","id":id,"created":CREATED,"payload":{"schema":1,"focus":None,"references":{"schema":2,"profiles":{}}}}

def practice(id="set-one",root=None,parent=None):
    return {"kind":"practice","id":id,"created":CREATED,"payload":{"schema":1,"practiceId":root or id,"parentId":parent,"title":"7-iron punch","day":"2026-12-30","golfer":"","club":"7-iron","shot":"Punch","view":"Face-on","handed":"Right","goal":"Contact","correction":"Rehearse","expected":"Recorded result","result":"","notes":"","tags":["contact"],"camera":{"label":"Tripod","heightCm":110,"distanceCm":300,"fps":60,"notes":""},"status":"active","reviewIds":["one"],"baselineId":"one","favorite":True}}

class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.path=Path(self.temp.name)/"archive.sqlite3"
        self.db=Archive(self.path)
    def test_persistence_and_distinct_kind(self):
        self.assertEqual(self.db.merge([review(),session("one"),workspace()]),{"added":3,"duplicates":0})
        fresh=Archive(self.path)
        self.assertEqual(fresh.get("review","one"),review())
        self.assertEqual(fresh.get("session","one"),session("one"))
        self.assertEqual(fresh.list()["schema"],2)
        self.assertEqual(len(fresh.list()["records"]),3)
        self.assertEqual(fresh.reviews(),[review()])
    def test_backup_round_trip_and_idempotence(self):
        self.db.merge([review(),session(),workspace()])
        backup=self.db.backup()
        other=Archive(self.path.with_name("other.db"))
        self.assertEqual(other.restore(backup),{"added":3,"duplicates":0})
        self.assertEqual(other.backup(),backup)
        self.assertEqual(other.restore(backup),{"added":0,"duplicates":3})
    def test_conflict_rolls_back_entire_import(self):
        self.db.merge([review()])
        changed=review();changed["payload"]["videoName"]="other.mp4"
        with self.assertRaises(ArchiveConflict):self.db.merge([session(),changed])
        self.assertIsNone(self.db.get("session","session-one"))
        self.assertEqual(self.db.get("review","one"),review())
    def test_invalid_record_is_atomic(self):
        bad=review("bad");bad["payload"]["snapshots"][0]["feedback"][0]["state"]="fake"
        with self.assertRaises(ArchiveError):self.db.merge([session(),bad])
        self.assertFalse(self.db.list()["records"])
    def test_future_schema_is_not_replaced(self):
        with sqlite3.connect(self.path) as db:db.execute("PRAGMA user_version=99")
        with self.assertRaises(ArchiveError):self.db.list()
        with sqlite3.connect(self.path) as db:self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0],99)
    def test_foreign_database_refused(self):
        with sqlite3.connect(self.path) as db:db.execute("CREATE TABLE unfamiliar(id INTEGER)")
        with self.assertRaises(ArchiveError):self.db.list()
    def test_deletion_and_backup_recovery(self):
        self.db.merge([review()])
        backup=self.db.backup()
        self.assertTrue(self.db.delete("review","one"))
        self.assertFalse(self.db.delete("review","one"))
        self.assertFalse(self.db.list()["records"])
        self.db.restore(backup)
        self.assertEqual(self.db.get("review","one"),review())
    def test_capacity_rollback(self):
        self.db.merge([review()])
        with patch("backend.archive.MAX_RECORDS",2):
            with self.assertRaises(ArchiveFull):self.db.merge([session(),workspace()])
        self.assertEqual(len(self.db.list()["records"]),1)
    def test_byte_cap(self):
        with patch("backend.archive.MAX_TOTAL",200):
            with self.assertRaises(ArchiveFull):self.db.merge([review()])
        self.assertFalse(self.db.list()["records"])
    def test_concurrent_idempotent_writes(self):
        with ThreadPoolExecutor(max_workers=5) as pool:
            results=list(pool.map(lambda _:Archive(self.path).merge([review()]),range(10)))
        self.assertEqual(sum(x["added"] for x in results),1)
        self.assertEqual(sum(x["duplicates"] for x in results),9)
    def test_concurrent_first_open_wal_switch(self):
        for i in range(5):
            path=self.path.with_name(f"race-{i}.db")
            with ThreadPoolExecutor(max_workers=8) as pool:
                results=list(pool.map(lambda _:Archive(path).merge([review()]),range(12)))
            self.assertEqual(sum(x["added"] for x in results),1)
            with sqlite3.connect(path) as db:self.assertEqual(db.execute("PRAGMA journal_mode").fetchone()[0],"wal")
    def test_hostile_fields(self):
        for val in (float("nan"),{"__proto__":{"x":1}},{"x":"x"*16385}):
            bad=review();bad["payload"]["extra"]=val
            with self.assertRaises(ArchiveError):self.db.merge([bad])
        bad=review();bad["payload"]["mode"]=[]
        with self.assertRaises(ArchiveError):self.db.merge([bad])
        bad=review();bad["payload"]["clipIdentity"]["fingerprint"]["digest"]="not-hash"
        with self.assertRaises(ArchiveError):self.db.merge([bad])
    def test_schema_one_database_and_legacy_backup_migrate(self):
        self.db.merge([review()])
        with sqlite3.connect(self.path) as db:db.execute("PRAGMA user_version=1")
        self.assertEqual(Archive(self.path).get("review","one"),review())
        self.assertEqual(self.db.list()["schema"],2)
        self.assertEqual(self.db.restore({"schema":1,"records":[review()]}),{"added":0,"duplicates":1})
        with self.assertRaises(ArchiveError):self.db.restore({"schema":1,"records":[practice()]})
    def test_revision_lineage_and_branches_preserved_in_backup(self):
        root=practice()
        a=practice("child-a","set-one","set-one");b=practice("child-b","set-one","set-one")
        # Merge order can differ from revision order.
        self.assertEqual(self.db.merge([a,b,root])["added"],3)
        self.assertEqual(len(self.db.practices()),3)
        with self.assertRaises(ArchiveConflict):self.db.delete("practice","set-one")
        other=Archive(self.path.with_name("copy.db"))
        self.assertEqual(other.restore(self.db.backup())["added"],3)
        self.assertEqual(other.backup(),self.db.backup())
        self.assertTrue(other.delete("practice","child-a"))
        self.assertTrue(other.delete("practice","child-b"))
        self.assertTrue(other.delete("practice","set-one"))
    def test_orphan_cross_root_and_cycle_rollback(self):
        child=practice("child","set-one","set-one")
        with self.assertRaises(ArchiveError):self.db.merge([review(),child])
        self.assertFalse(self.db.list()["records"])
        cross=practice("cross","set-two","set-one")
        with self.assertRaises(ArchiveError):self.db.merge([practice(),practice("set-two"),cross])
        a=practice("alpha","set-one","beta");b=practice("beta","set-one","alpha")
        with self.assertRaises(ArchiveError):self.db.merge([practice(),a,b])
        self.assertFalse(self.db.list()["records"])
    def test_practice_validation_and_missing_review_links(self):
        root=practice()
        self.db.merge([review(),root])
        self.assertTrue(self.db.delete("review","one"))
        self.assertEqual(self.db.get("practice","set-one"),root)
        for key,val in (("tags",["Foo","foo"]),("day","2026-02-30"),("baselineId","other"),("reviewIds",["one","one"]),("camera",{"label":"bad"})):
            bad=practice("bad");bad["payload"][key]=val
            with self.assertRaises(ArchiveError):self.db.merge([bad])
    def test_full_review_history_and_practice_api(self):
        c=TestClient(app,base_url="http://127.0.0.1")
        with patch.dict("os.environ",{"SWING_DATA_DIR":self.temp.name}):
            self.db.merge([review("r"+str(i)) for i in range(55)]+[practice()])
            self.assertEqual(len(c.get("/api/archive/reviews").json()),50)
            self.assertEqual(len(c.get("/api/archive/reviews?full=true").json()),55)
            self.assertEqual(c.get("/api/archive/practices").json(),[practice()])
            self.assertEqual(c.get("/api/archive/backup").json()["schema"],2)

    def test_api_roundtrip_and_boundary(self):
        c=TestClient(app,base_url="http://127.0.0.1")
        with patch.dict("os.environ",{"SWING_DATA_DIR":self.temp.name}):
            self.assertEqual(c.get("/api/archive").json()["records"],[])
            self.assertEqual(c.post("/api/archive/records",json=review()).json()["added"],1)
            self.assertEqual(c.get("/api/archive/records/review/one").json(),review())
            self.assertEqual(c.get("/api/archive/reviews").json(),[review()])
            changed=review();changed["payload"]["videoName"]="other"
            self.assertEqual(c.post("/api/archive/records",json=changed).status_code,409)
            self.assertEqual(c.post("/api/archive/backup",json={"schema":3,"records":[]}).status_code,422)
            self.assertEqual(c.post("/api/archive/records",json=review("bad"),headers={"Origin":"https://example.com"}).status_code,403)
            self.assertEqual(c.post("/api/archive/records",content=b'{"kind":"review","kind":"session"}',headers={"Content-Type":"application/json"}).status_code,422)
            self.assertEqual(c.post("/api/archive/records",content=b'{}',headers={"Content-Type":"text/plain"}).status_code,415)
            self.assertEqual(c.delete("/api/archive/records/review/one").json(),{"deleted":True})
            self.assertEqual(c.get("/api/archive/records/review/one").status_code,404)

if __name__=="__main__":unittest.main()

class NumericArchiveTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.db=Archive(Path(self.temp.name)/'metrics.db')
        self.r=review('new')
        self.r['payload']['capture']=dict(schema=1,device='phone',heightCm=115,distanceCm=310,captureFps=120,width=1770,height=1000,indexedFps=29.97,variableRate=True,clock='presentation')
        self.f=self.r['payload']['snapshots'][0]['feedback'][0]
        self.f.update(value='13%',measurement={'value':12.567891234567,'unit':'percent_address_torso'})
    def test_numeric_view_and_backup(self):
        self.db.merge([review(),self.r])
        with self.db.connect() as conn:
            rows=conn.execute('SELECT review_id, numeric_value,unit,device,capture_fps,indexed_fps FROM review_measurements_v1 ORDER BY review_id').fetchall()
            self.assertEqual(tuple(rows[0]),('new',12.567891234567,'percent_address_torso','phone',120,29.97))
            self.assertEqual(tuple(rows[1]),('one',None,None,None,None,None))
        target=Archive(Path(self.temp.name)/'backup.db')
        target.restore(self.db.backup())
        self.assertEqual(target.get('review','new'),self.r)
        self.assertEqual(target.get('review','one'),review())
    def test_rejects_bad_measurement_before_any_write(self):
        for v in (None,{'value':13,'unit':'degrees'},{'value':True,'unit':'percent_address_torso'},{'value':20,'unit':'percent_address_torso'}):
            self.f['measurement']=v
            with self.assertRaises(ArchiveError):self.db.merge([review(),self.r])
        self.assertEqual(self.db.reviews(),[])
    def test_rejects_camera_mismatch(self):
        for change in (dict(schema=2),dict(width=2000),dict(captureFps=-1),dict(device='invented'),dict(variableRate=1)):
            r=copy.deepcopy(self.r);r['payload']['capture'].update(change)
            with self.assertRaises(ArchiveError):self.db.merge([r])
    def test_js_halfway_degree_rounding(self):
        self.f.update(id='shaft',value='31.3°',measurement={'unit':'degrees','value':31.25})
        self.db.merge([self.r])
        self.assertEqual(self.db.get('review','new'),self.r)

class HistorySearchTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path=Path(self.temp.name)/"archive.sqlite3"
        self.db=Archive(self.path)
        w=workspace()
        w["payload"]["focus"]={"profile":PROFILE,"position":"P7","name":"Projected shaft","note":"quiet hands",
            "previous":[{"note":"early release","shot":{"strike":"Thin"}}],"retest":{"note":"low point","shot":{"strike":"Solid"}}}
        w["payload"]["references"]["profiles"]["secret"]={"note":"unrelated confidential"}
        self.db.merge([review(),session(),practice(),w])
    def search(self,q,**kwargs):
        return self.db.search(dict({"query":q,"scope":"all","aliases":True,"phrase":False,"kind":"all"},**kwargs))["results"]
    def test_word_prefix_and_golf_alias(self):
        self.assertEqual(len(self.search("7i qui han")),1)
        self.assertEqual(self.search("7i quiet",aliases=False),[])
        self.assertEqual(len(self.search("FO measured")),1)
    def test_phrase_scope_and_kind(self):
        self.assertEqual(len(self.search("quiet hands",scope="notes",phrase=True)),1)
        self.assertEqual(self.search("hands quiet",phrase=True),[])
        self.assertEqual(self.search("quiet",scope="coaching"),[])
        self.assertEqual(self.search("measured",kind="practice"),[])
        self.assertEqual(len(self.search("P4 maintain",scope="coaching")),1)
    def test_saved_retests_and_separate_reference_library(self):
        self.assertEqual(len(self.search("release thin solid",scope="notes")),1)
        self.assertEqual(self.search("confidential"),[])
        self.assertEqual(self.search("fingerprint"),[])
        self.assertEqual(len(self.search("contact",scope="notes")),1)
    def test_query_operators_are_inert_and_limits_enforced(self):
        self.assertEqual(self.search('quiet OR missing'),[])
        for query in ("---","a "*17,"a"*161):
            with self.assertRaises(ArchiveError):self.search(query)
    def test_reopen_delete_restore_and_deduplicate(self):
        archived=self.db.backup()
        self.db=Archive(self.path)
        self.assertEqual(self.db.focuses()[0]["focus"]["note"],"quiet hands")
        self.assertEqual(len(self.search("hands")),1)
        self.db.delete("workspace","workspace-one")
        self.assertEqual(self.search("hands"),[])
        self.assertEqual(self.db.focuses(),[])
        self.db.restore(archived)
        self.db.restore(archived)
        self.assertEqual(len(self.search("hands")),1)
    def test_search_route_and_local_boundary(self):
        with patch.dict("os.environ",{"SWING_DATA_DIR":self.temp.name}):
            c=TestClient(app,base_url="http://127.0.0.1")
            params={"query":"quiet hands","kind":"all","scope":"notes","phrase":True,"aliases":False}
            self.assertEqual(len(c.post('/api/archive/search',json=params).json()['results']),1)
            self.assertEqual(len(c.get('/api/archive/focuses').json()),1)
            self.assertEqual(c.post('/api/archive/search',json=params,headers={"Origin":"https://example.com"}).status_code,403)
            self.assertEqual(c.post('/api/archive/search',json={**params,"scope":"unknown"}).status_code,422)
    def test_basic_fallback(self):
        from backend.history_search import basic_search
        with self.db.connect() as db:
            result=basic_search(db,[["quiet hands"]],"notes",True,"all")
            self.assertEqual(len(result['results']),1)
