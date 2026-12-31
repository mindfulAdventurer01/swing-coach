import unittest
from fastapi import FastAPI,File,UploadFile,Request
from fastapi.testclient import TestClient
from backend.local_boundary import LocalBoundary
from backend.main import app
class LocalBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.c=TestClient(app,base_url="http://127.0.0.1:8000")
    def test_nonloopback_host_and_cross_origin_writes_rejected(self):
        self.assertEqual(self.c.get("/api/status",headers={"Host":"evil.invalid"}).status_code,400)
        self.assertEqual(self.c.get("/api/status",headers={"Host":"localhost.evil.invalid"}).status_code,400)
        self.assertEqual(self.c.get("/api/status",headers={"Host":"127.0.0.1:bad"}).status_code,400)
        self.assertEqual(self.c.post("/api/video-index",headers={"Origin":"https://evil.invalid"},files={"file":("x",b"x")}).status_code,403)
        self.assertEqual(self.c.post("/api/video-index",headers={"Sec-Fetch-Site":"cross-site"},files={"file":("x",b"x")}).status_code,403)
        self.assertEqual(self.c.post("/api/video-index",headers={"Origin":"http://127.0.0.1:8000","Sec-Fetch-Site":"same-origin"},files={"file":("x",b"")}).status_code,400)
        self.assertEqual(self.c.get("/api/status",headers={"Host":"localhost:8000"}).status_code,200)
    def test_declared_and_streamed_size_guard(self):
        test=FastAPI();test.add_middleware(LocalBoundary,max_body_bytes=256)
        @test.post("/body")
        async def body(request:Request):
            return {"bytes":len(await request.body())}
        @test.post("/upload")
        async def upload(file:UploadFile=File(...)):
            return {"bytes":len(await file.read())}
        c=TestClient(test,base_url="http://127.0.0.1")
        self.assertEqual(c.post("/body",content=b"a"*257).status_code,413)
        self.assertEqual(c.post("/body",content=b"a"*10).json(),{"bytes":10})
        self.assertEqual(c.post("/body",content=iter([b"a"*160,b"b"*160])).status_code,413)
        self.assertEqual(c.post("/upload",files={"file":("x",b"a"*257)}).status_code,413)
