"""Conservative local-only HTTP boundary. Not an authentication system.

Reject non-loopback Host headers, mismatched cross-origin write requests and
oversize request bodies before expensive multipart work. LAN access is a
separate future feature; do not weaken this boundary to enable it.
"""
from starlette.datastructures import Headers
from starlette.responses import JSONResponse

class BodySizeLimit(Exception):pass

class LocalBoundary:
    def __init__(self,app,max_body_bytes=151*1024*1024):
        self.app=app;self.max_body_bytes=max_body_bytes
    @staticmethod
    def valid_host(host):
        # Server binds IPv4 loopback; accept conventional local hostname only.
        parts=host.lower().split(":")
        return len(parts) in (1,2) and parts[0] in ("localhost","127.0.0.1") and (len(parts)==1 or (parts[1].isascii() and parts[1].isdigit() and len(parts[1])<=5 and 1<=int(parts[1])<=65535))
    async def __call__(self,scope,receive,send):
        if scope["type"]!="http":
            return await self.app(scope,receive,send)
        h=Headers(scope=scope);host=h.get("host","")
        async def reject(code,detail):
            await JSONResponse({"detail":detail},status_code=code)(scope,receive,send)
        if len(h.getlist("host"))!=1 or not self.valid_host(host):
            return await reject(400,"Swing Coach accepts loopback hostnames only.")
        if scope.get("method","GET") not in ("GET","HEAD","OPTIONS"):
            origin=h.get("origin")
            expected=scope.get("scheme","http")+"://"+host
            if (origin is not None and origin.lower()!=expected.lower()) or h.get("sec-fetch-site") in ("cross-site","same-site") or len(h.getlist("origin"))>1:
                return await reject(403,"Cross-origin writes to the local Swing Coach service are not allowed.")
        declared=h.get("content-length")
        if declared is not None:
            try:
                if len(h.getlist("content-length"))!=1 or not declared.isascii() or not declared.isdigit() or len(declared)>18:raise ValueError()
                size=int(declared)
            except ValueError:return await reject(400,"Invalid request size.")
            if size>self.max_body_bytes:return await reject(413,"Request exceeds the local upload limit.")
        received=0;started=False;oversize=False
        async def bounded_receive():
            nonlocal received,oversize
            message=await receive()
            if message["type"]=="http.request":
                received+=len(message.get("body",b""))
                if received>self.max_body_bytes:
                    oversize=True;raise BodySizeLimit()
            return message
        async def guarded_send(message):
            nonlocal started
            # Multipart parsing may translate a receive exception to HTTP 400.
            # Return a meaningful 413 once, without sending a partial response.
            if oversize:
                if not started:
                    started=True
                    response=JSONResponse({"detail":"Request exceeds the local upload limit."},status_code=413)
                    await response(scope,receive,send)
                return
            if message["type"]=="http.response.start":started=True
            await send(message)
        try:await self.app(scope,bounded_receive,guarded_send)
        except BodySizeLimit:
            if not started:await reject(413,"Request exceeds the local upload limit.")
