#!/usr/bin/env python3
"""Smoke-проверка health endpoint-ов локального стека GrowinAI."""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request


ENDPOINTS = [
    ("gateway", "http://localhost:8000/health"),
    ("auth-service", "http://localhost:8080/api/auth/health"),
    ("ingestion-service", "http://localhost:8001/health"),
    ("embedding-service", "http://localhost:8003/health"),
    ("retrieval-service", "http://localhost:8004/health"),
    ("course-builder-service", "http://localhost:8005/health"),
    ("email-service", "http://localhost:8006/health"),
    ("notifications-service", "http://localhost:8007/health"),
]


def fetch_json(url: str) -> tuple[int, dict]:
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=5) as resp:
        body = resp.read().decode("utf-8")
        return resp.status, json.loads(body)


def main() -> int:
    failed = 0
    for name, url in ENDPOINTS:
        try:
            status, body = fetch_json(url)
            ok = status == 200 and body.get("status") in {"UP", "ok", "healthy"}
            print(f"{name:24} HTTP {status} {body}")
            failed += 0 if ok else 1
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            print(f"{name:24} ОШИБКА {exc}")
            failed += 1
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
