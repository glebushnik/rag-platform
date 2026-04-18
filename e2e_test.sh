#!/usr/bin/env bash
set -euo pipefail

BASE="http://localhost:8000"
TIMESTAMP=$(date +%s)
EMAIL="e2etest_${TIMESTAMP}@test.local"
PASSWORD="TestPass123!"
TOPIC="Основы Python: переменные и типы данных"
DIRECTION="quick-start"

echo "=============================="
echo " E2E: генерация курса + PDF"
echo "=============================="

# ── 1. Регистрация ──────────────────────────────────────────────
echo ""
echo "▶ 1/6  Регистрация пользователя: $EMAIL"
REG=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\",\"name\":\"E2E Bot\"}")
REG_CODE=$(echo "$REG" | tail -1)
REG_BODY=$(echo "$REG" | sed '$d')
if [ "$REG_CODE" != "200" ] && [ "$REG_CODE" != "201" ]; then
  echo "   FAIL: регистрация вернула $REG_CODE"
  echo "   $REG_BODY"
  exit 1
fi
echo "   OK ($REG_CODE)"

# ── 2. Логин ────────────────────────────────────────────────────
echo ""
echo "▶ 2/6  Логин"
LOGIN=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")
LOGIN_CODE=$(echo "$LOGIN" | tail -1)
LOGIN_BODY=$(echo "$LOGIN" | sed '$d')
if [ "$LOGIN_CODE" != "200" ]; then
  echo "   FAIL: логин вернул $LOGIN_CODE"
  echo "   $LOGIN_BODY"
  exit 1
fi
TOKEN=$(echo "$LOGIN_BODY" | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])")
echo "   OK  token=${TOKEN:0:20}..."

# ── 3. Создание курса ──────────────────────────────────────────
echo ""
echo "▶ 3/6  Создание курса: '$TOPIC' (direction=$DIRECTION)"
CREATE=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/courses" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"topic\":\"$TOPIC\",\"direction_id\":\"$DIRECTION\",\"tone_id\":\"normal\",\"top_k\":5}")
CREATE_CODE=$(echo "$CREATE" | tail -1)
CREATE_BODY=$(echo "$CREATE" | sed '$d')
if [ "$CREATE_CODE" != "200" ] && [ "$CREATE_CODE" != "201" ] && [ "$CREATE_CODE" != "202" ]; then
  echo "   FAIL: создание курса вернуло $CREATE_CODE"
  echo "   $CREATE_BODY"
  exit 1
fi
COURSE_ID=$(echo "$CREATE_BODY" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
echo "   OK  course_id=$COURSE_ID"

# ── 4. Ожидание генерации ───────────────────────────────────────
echo ""
echo "▶ 4/6  Ожидание генерации (макс 10 мин)..."
MAX_WAIT=900
ELAPSED=0
INTERVAL=8
while [ $ELAPSED -lt $MAX_WAIT ]; do
  POLL=$(curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/courses/$COURSE_ID")
  STATUS=$(echo "$POLL" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status','unknown'))" 2>/dev/null || echo "parse_error")
  STEP_NAME=$(echo "$POLL" | python3 -c "import sys,json; print(json.load(sys.stdin).get('generation_step_name','') or '')" 2>/dev/null || echo "")

  if [ "$STATUS" = "ready" ]; then
    echo "   READY  (${ELAPSED}s)"
    break
  elif [ "$STATUS" = "error" ]; then
    echo "   ERROR  (${ELAPSED}s)"
    echo "   $POLL" | python3 -c "import sys,json; d=json.load(sys.stdin); print(json.dumps(d.get('content',{}), ensure_ascii=False, indent=2)[:500])" 2>/dev/null || true
    exit 1
  else
    printf "   [%3ds] status=%-12s step=%s\n" "$ELAPSED" "$STATUS" "$STEP_NAME"
  fi
  sleep $INTERVAL
  ELAPSED=$((ELAPSED + INTERVAL))
done

if [ "$STATUS" != "ready" ]; then
  echo "   TIMEOUT после ${MAX_WAIT}s, status=$STATUS"
  exit 1
fi

# ── 5. Проверка контента ────────────────────────────────────────
echo ""
echo "▶ 5/6  Проверка контента курса"
COURSE_JSON=$(curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/courses/$COURSE_ID")
MODULES=$(echo "$COURSE_JSON" | python3 -c "
import sys, json
d = json.load(sys.stdin)
c = d.get('content', {})
modules = c.get('modules', [])
print(f'modules={len(modules)}')
total_sections = sum(len(m.get('sections',[])) for m in modules)
print(f'sections={total_sections}')
ok = sum(1 for m in modules for s in m.get('sections',[]) if s.get('content','').strip())
print(f'with_content={ok}')
quiz = sum(1 for m in modules for s in m.get('sections',[]) if s.get('quiz'))
print(f'with_quiz={quiz}')
")
echo "   $MODULES"

# ── 6. Экспорт PDF ─────────────────────────────────────────────
echo ""
echo "▶ 6/6  Экспорт PDF"
PDF_FILE="/tmp/e2e_course_${COURSE_ID:0:8}.pdf"
PDF_CODE=$(curl -s -o "$PDF_FILE" -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" \
  "$BASE/api/courses/$COURSE_ID/export/pdf")
if [ "$PDF_CODE" != "200" ]; then
  echo "   FAIL: PDF export вернул $PDF_CODE"
  cat "$PDF_FILE"
  exit 1
fi
PDF_SIZE=$(ls -lh "$PDF_FILE" | awk '{print $5}')
PDF_TYPE=$(file "$PDF_FILE" | cut -d: -f2)
echo "   OK  ${PDF_SIZE} ${PDF_TYPE}"
echo "   file: $PDF_FILE"

# ── Итог ────────────────────────────────────────────────────────
echo ""
echo "=============================="
echo " E2E PASSED"
echo "=============================="
