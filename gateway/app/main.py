from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
import httpx
from jose import jwt, JWTError
from .config import settings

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
    if path.startswith("/api/courses"):
        return settings.course_builder_service_url + path
    raise HTTPException(status_code=404, detail="Route not found")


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
            payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
            extra_headers = {
                "X-User-Id": payload.get("sub", ""),
                "X-User-Email": payload.get("email", ""),
                "X-User-Role": payload.get("role", "USER"),
            }
        except JWTError:
            raise HTTPException(status_code=401, detail="Invalid token")

    target_url = route_to_url(full_path)
    body = await request.body()
    headers = {
        k: v for k, v in request.headers.items()
        if k.lower() not in ("host", "content-length")
    }
    headers.update(extra_headers)

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.request(
            method=request.method,
            url=target_url,
            headers=headers,
            content=body,
            params=dict(request.query_params),
        )

    excluded = {"transfer-encoding", "content-encoding", "content-length", "connection"}
    headers = {k: v for k, v in resp.headers.items() if k.lower() not in excluded}
    return Response(
        content=resp.content,
        status_code=resp.status_code,
        headers=headers,
        media_type=resp.headers.get("content-type"),
    )
