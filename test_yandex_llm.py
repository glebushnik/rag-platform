#!/usr/bin/env python3
"""
Тест Yandex AI Studio по официальной документации.
"""
import os
import json
import urllib.request
import urllib.error

API_KEY = os.getenv("YANDEX_API_KEY")
FOLDER_ID = os.getenv("YANDEX_FOLDER_ID")
MODEL_ID = os.getenv("YANDEX_LLM_MODEL", "deepseek-v32/latest")

if not API_KEY:
    raise SystemExit("Set YANDEX_API_KEY before running this script.")

if not FOLDER_ID:
    raise SystemExit("Set YANDEX_FOLDER_ID before running this script.")

BASE_URL = "https://ai.api.cloud.yandex.net/v1"
FULL_MODEL = f"gpt://{FOLDER_ID}/{MODEL_ID}"

print(f"Base URL : {BASE_URL}")
print(f"Model    : {FULL_MODEL}")
print(f"API Key  : {API_KEY[:12]}...{API_KEY[-4:]}")
print("-" * 60)

# Test via chat/completions (OpenAI-compatible)
payload = json.dumps({
    "model": FULL_MODEL,
    "messages": [
        {"role": "system", "content": "Ты помощник."},
        {"role": "user", "content": "Скажи OK"},
    ],
    "temperature": 0.3,
    "max_tokens": 20,
}).encode("utf-8")

req = urllib.request.Request(
    f"{BASE_URL}/chat/completions",
    data=payload,
    headers={
        "Authorization": f"Api-Key {API_KEY}",
        "x-folder-id": FOLDER_ID,
        "Content-Type": "application/json",
    },
    method="POST",
)

print("Отправляю запрос (chat/completions)...")
try:
    with urllib.request.urlopen(req, timeout=30) as resp:
        body = json.loads(resp.read().decode())
        print(f"✓ HTTP {resp.status} OK")
        print(f"  Ответ  : {body['choices'][0]['message']['content'].strip()}")
        if "usage" in body:
            u = body["usage"]
            print(f"  Токены : {u.get('prompt_tokens')} prompt + {u.get('completion_tokens')} completion")
except urllib.error.HTTPError as e:
    body = e.read().decode()
    print(f"✗ HTTP {e.code} {e.reason}")
    try:
        err = json.loads(body)
        print(f"  Детали: {json.dumps(err, ensure_ascii=False, indent=2)}")
    except Exception:
        print(f"  Тело  : {body[:400]}")
except Exception as e:
    print(f"✗ Ошибка: {e}")
