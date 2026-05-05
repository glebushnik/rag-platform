import logging
import time

from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
import httpx
from jose import jwt, JWTError
from .config import settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("gateway")

app = FastAPI(title="RAG Platform Gateway", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Public routes (no auth required)
PUBLIC = [
    ("POST", "/api/auth/register"),
    ("POST", "/api/auth/login"),
    ("POST", "/api/auth/refresh"),
    ("GET", "/api/auth/health"),
    ("GET", "/api/email/verify/"),
    ("GET", "/health"),
]


def route_to_url(path: str) -> str:
    if path.startswith("/api/auth"):
        return settings.auth_service_url + path
    if path.startswith("/api/sources") or path.startswith("/api/ingest"):
        return settings.ingestion_service_url + path
    if path.startswith("/api/embeddings"):
        return settings.embedding_service_url + path
    if path.startswith("/api/search"):
        return settings.retrieval_service_url + path
    if path.startswith("/api/courses") or path.startswith("/api/favorites") \
       or path.startswith("/api/community") or path.startswith("/api/directions") \
       or path.startswith("/api/tones") or path.startswith("/api/admin"):
        return settings.course_builder_service_url + path
    if path.startswith("/api/email"):
        return settings.email_service_url + path
    if path.startswith("/api/notifications"):
        return settings.notifications_service_url + path
    raise HTTPException(status_code=404, detail="Route not found")


# ── Analytics BFF ─────────────────────────────────────────────────────────────

@app.get("/api/analytics")
async def analytics_bff(request: Request):
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authorization required")
    token = auth_header[7:]
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256", "HS384", "HS512"])
        user_id = payload.get("sub", "")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

    headers = {"X-User-Id": user_id}
    async with httpx.AsyncClient(timeout=15.0) as client:
        courses_resp = await client.get(
            f"{settings.course_builder_service_url}/api/courses",
            headers=headers,
        )
        sources_resp = await client.get(
            f"{settings.ingestion_service_url}/api/sources",
            headers=headers,
        )

    courses = courses_resp.json() if courses_resp.status_code == 200 else []
    sources = sources_resp.json() if sources_resp.status_code == 200 else []
    if isinstance(sources, dict):
        sources = sources.get("items", sources.get("sources", []))

    from collections import Counter
    courses_by_status = dict(Counter(c.get("status", "unknown") for c in courses))
    sources_by_type = dict(Counter(s.get("type", "unknown") for s in sources))

    from collections import defaultdict
    monthly: dict[str, int] = defaultdict(int)
    for c in courses:
        dt = c.get("created_at", "")
        if dt:
            monthly[dt[:7]] += 1

    total_modules = sum(
        len(c.get("content", {}).get("sections", []))
        for c in courses if isinstance(c.get("content"), dict)
    )

    return {
        "total_courses": len(courses),
        "total_sources": len(sources),
        "courses_by_status": courses_by_status,
        "sources_by_type": sources_by_type,
        "courses_per_month": [{"month": k, "count": v} for k, v in sorted(monthly.items())],
        "avg_modules_per_course": round(total_modules / max(len(courses), 1), 1),
        "community_likes": 0,
        "community_views": 0,
    }


@app.get("/health")
async def health():
    return {"status": "UP", "service": "gateway"}


@app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
async def gateway(request: Request, path: str):
    full_path = "/" + path

    is_public = any(
        request.method == m and full_path.startswith(r)
        for m, r in PUBLIC
    )

    extra_headers: dict = {}
    if not is_public:
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            raise HTTPException(status_code=401, detail="Authorization required")
        token = auth_header[7:]
        try:
            payload = jwt.decode(
                token, settings.jwt_secret,
                algorithms=["HS256", "HS384", "HS512"],
            )
            extra_headers = {
                "X-User-Id": payload.get("sub", ""),
                "X-User-Email": payload.get("email", ""),
                "X-User-Role": payload.get("role", "USER"),
            }
        except JWTError:
            raise HTTPException(status_code=401, detail="Invalid token")

    target_url = route_to_url(full_path)
    body = await request.body()
    user_id = extra_headers.get("X-User-Id", "anon")[:8]
    logger.info(f"→ {request.method} {full_path} → {target_url} (user={user_id}, body={len(body)}b)")

    headers = {
        k: v for k, v in request.headers.items()
        if k.lower() not in ("host", "content-length")
    }
    headers.update(extra_headers)

    t0 = time.time()
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.request(
                method=request.method,
                url=target_url,
                headers=headers,
                content=body,
                params=dict(request.query_params),
            )
        elapsed = time.time() - t0
        logger.info(f"← {resp.status_code} {full_path} ({elapsed:.2f}s, {len(resp.content)}b)")
        if resp.status_code >= 400:
            logger.warning(f"  Error body: {resp.text[:300]}")
    except httpx.ConnectError as e:
        logger.error(f"← CONNECT FAILED: {target_url} — {e}")
        raise HTTPException(status_code=502, detail=f"Service unavailable: {target_url}")
    except httpx.ReadTimeout:
        elapsed = time.time() - t0
        logger.error(f"← TIMEOUT: {target_url} after {elapsed:.1f}s")
        raise HTTPException(status_code=504, detail="Service timeout")

    excluded = {"transfer-encoding", "content-encoding", "content-length", "connection"}
    resp_headers = {k: v for k, v in resp.headers.items() if k.lower() not in excluded}
    return Response(
        content=resp.content,
        status_code=resp.status_code,
        headers=resp_headers,
        media_type=resp.headers.get("content-type"),
    )
