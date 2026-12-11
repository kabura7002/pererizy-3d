#!/bin/bash
# Подключает мини-приложение к боту: кнопка меню, описание, команды.
# Использование: BOT_TOKEN=123:abc APP_URL=https://user.github.io/repo/ ./setup_bot.sh
set -euo pipefail
: "${BOT_TOKEN:?нужен BOT_TOKEN}"; : "${APP_URL:?нужен APP_URL}"
API="https://api.telegram.org/bot${BOT_TOKEN}"
curl -s "$API/setChatMenuButton" -H 'Content-Type: application/json' \
  -d "{\"menu_button\":{\"type\":\"web_app\",\"text\":\"Відкрити 3D\",\"web_app\":{\"url\":\"${APP_URL}\"}}}"; echo
curl -s "$API/setMyDescription" --data-urlencode "description=🧊 3D-тренажёр по стереометрии для №14 ЕГЭ: конструктор сечений, задачи с автопроверкой и решением, теория. Нажмите «Відкрити 3D» внизу." ; echo
curl -s "$API/setMyShortDescription" --data-urlencode "short_description=3D-перерізи та задачі зі стереометрії"; echo
curl -s "$API/setMyCommands" -H 'Content-Type: application/json' \
  -d '{"commands":[{"command":"start","description":"Відкрити тренажер"}]}'; echo
