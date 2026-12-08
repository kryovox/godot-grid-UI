# Grid Studio: браузерный доступ к серверному Godot

Портал React + Ant Design использует палитры Grid Light/Mirage/Dark,
Golos Text и JetBrains Mono из этого репозитория. Нативный редактор Godot
Grid UI работает на Linux VPS; noVNC передаёт его окно и ввод через WebSocket. При недоступном WebSocket
портал автоматически использует HTTP-канал с последовательной передачей ввода.
Проекты, импорт ресурсов, компиляция C# и выполнение игры находятся на VPS.

## Возможности первой версии

- Один личный рабочий стол, один открытый проект; вкладку можно закрыть
  и затем подключиться к продолжающемуся сеансу.
- Создание 2D-проектов GDScript/C#, загрузка и скачивание ZIP.
- Просмотр файлов и сохранение текста с проверкой конфликтов.
- Сборка C# через .NET SDK 10 и пакеты Godot из той же сборки движка.
- Остановка редактора с предупреждением о несохранённой работе.
- Полный экран и масштабирование удалённого рабочего стола 1600 × 1000.
- Смена темы портала. Тема самого Godot выбирается в настройках редактора.

## Сборка портала и проверки

Из `server/workspace` с Node.js 24:

```sh
npm ci
npm test
npm run build
```

`prepare.mjs` копирует локальные шрифты и общий `palette.json` в статическую
сборку. Внешние CDN для интерфейса не нужны. `dist` и `node_modules`
не входят в Git. Серверу нужны `server.mjs`, `archive.py`, `dist`,
`package.json`, `package-lock.json` и зависимости `npm ci --omit=dev`.

Проверки API поднимают реальный временный HTTP-сервис и проверяют изменение
файлов, устаревшие записи, сохранение после рестарта, ZIP round trip,
запрет выхода за папку проекта, Origin и WebSocket/HTTP → RFB.

## Linux .NET редактор

Workflow `.github/workflows/grid-server-build.yml` собирает Linux x64 .NET
редактор из этого форка, managed bindings, локальные NuGet-пакеты,
проверяет темы на X11/Mesa и компилирует/запускает C#-проект.
Артефакт `godot-grid-server-linux-dotnet` содержит `Godot_Grid`,
`GodotSharp`, `packages`, лицензии и `VERSION.txt`.

При развёртывании распаковать его в `/opt/godot-grid/editor` и установить
право исполнения `Godot_Grid`. Важно сохранять бинарник, `GodotSharp`
и NuGet-пакеты одной версии. Основа форка: Godot 4.8 RC.

## Первая установка на Ubuntu 24.04 x64

Сначала проверить свободные порты 18770, 5908 и X display :77,
наличие ресурсов и отсутствие одноимённых сервисов.

```sh
apt-get install --no-install-recommends xvfb x11vnc fluxbox libgl1-mesa-dri libglx-mesa0 mesa-utils dbus-x11 unzip curl ca-certificates
python3 /opt/godot-grid/deploy/install-runtime.py
```

Разместить `workspace` и `deploy` в `/opt/godot-grid/`.
Создать `/opt/godot-grid/portal.env`:

```ini
PORT=18770
GRID_PUBLIC_HOST=your-private-site.termal.ink
```

Создать личный внутренний сайт Termalin с адресом `localhost:18770`.
Затем выполнить `bash /opt/godot-grid/deploy/install-services.sh`.
Установщик запускает только два сервиса Grid Studio. Node.js и .NET
устанавливаются в отдельный `/opt/godot-grid/runtime`; системные версии
сохраняются. Установка runtime требует интернета к официальным серверам
Node.js и Microsoft.

## Эксплуатация

| Назначение | Расположение |
|---|---|
| Код и runtime | `/opt/godot-grid` |
| Проекты | `/var/lib/godot-grid/projects/<uuid>/project` |
| Импортированные проекты | `/var/lib/godot-grid/projects/<uuid>/imported` |
| Профиль и NuGet-кэш | `/var/lib/godot-grid/profile` |
| Журнал редактора | `/var/lib/godot-grid/editor.log` |
| Портал | `godot-grid-portal.service`, loopback 18770 |
| Рабочий стол | `godot-grid-desktop.service`, loopback 5908, X11 :77 |

```sh
systemctl status godot-grid-portal godot-grid-desktop
journalctl -u godot-grid-portal -u godot-grid-desktop -n 80 --no-pager
curl http://127.0.0.1:18770/api/status
```

Открывать через личную ссылку из кабинета Termalin. Аутентификация
выполняется этим шлюзом. Портал и VNC слушают loopback; перед отдельной
публичной публикацией потребуется аутентифицирующий reverse proxy
с поддержкой WebSocket. Запускать сервис напрямую на публичном интерфейсе
с текущей конфигурацией нельзя.

Для обновления сохранить работу, завершить редактор, остановить оба
сервиса, заменить код/бинарники и запустить их заново. Каталог
`/var/lib/godot-grid` сохранять. Резервная копия проектов делается после
сохранения файлов в Godot; кнопка ZIP также позволяет забрать проект.
Резервное копирование по расписанию в первую версию не входит.

Профиль рассчитан на одного владельца: общий рабочий стол и пользователь
ОС `godotgrid`. Для учебных аккаунтов потребуется изоляция отдельных
сеансов, каталогов и квот. Лимиты systemd: рабочий стол 600 МБ/1 CPU,
портал с Godot и .NET 3 ГБ/2 CPU. На VPS без подходящего GPU используется
Mesa software rendering; производительность сложных 3D-сцен требует
отдельной оценки. Звук через noVNC не передаётся, редактор запускается
с Dummy audio driver.

Шаблоны экспорта игр устанавливаются отдельно и должны соответствовать
версии движка. Эта поставка включает редактор и запуск проектов на VPS.

После установки можно выполнить `deploy/verify-server.py` от пользователя
`godotgrid` с переменными окружения сервиса и путями Node/.NET в PATH.
Проверка создаёт два постоянных демопроекта, проверяет сборку и выполнение
C#, GDScript и короткий запуск редактора. Уже открытый сеанс сохраняется.
