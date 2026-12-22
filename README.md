# Simple Checklists v3.6.0 for Redmine 7.0+

Нативний плагін чек-листів рівня PRO для **Redmine 7.0+** (Rails 8.1 / Ruby 4.0 / Propshaft / Zeitwerk).

**Автор:** Ihor Poliakov  
**Ліцензія:** [GNU GPL v2](LICENSE)  
**Репозиторій:** https://github.com/sarkan20/simple_checklists

## Можливості
- **Чек-листи в задачах:** пункти, розділи (секції), груповий Drag & Drop, прогрес-бар, конструктор у формі задачі, копіювання чек-листа при копіюванні задачі, швидкі фільтри, кольорові градієнти, пакетне призначення.
- **Відповідальність, SLA та статуси:** виконавці (з контролем учасників проєкту), ієрархічне успадкування розділ → пункти, дедлайни з live-контролем дат і SLA-світлофором, власні глобальні та проєктні статуси, обов'язкові пункти.
- **Коментарі та файли:** окремі панелі коментарів та вкладень для кожного пункту/розділу, ліміт розміру (до 1 МБ) та спадкування/перевизначення дозволених/заборонених розширень файлів.
- **Автоматизація та аудит:** синхронізація `% виконання` (`done_ratio`), 3-режимне блокування закриття задачі, аудит-безпечне редагування з повним логуванням у `Journal`, блокування збережених розділів і пунктів із шаблонів.
- **Шаблони:** глобальні та проєктні шаблони, категорії, автозастосування за трекером, мультишаблони з порядком, збереження чек-листа як шаблону, копіювання глобальних шаблонів у проєкт.
- **Гант та Таймлайн:** вбудований міні-Гант у картці задачі, інтеграція зі стандартним Гантом Redmine (`show_checklists=1`, бейджі `✓ X/Y`, смужки розділів і віхи), автозсув дат при перенесенні задачі, розгортання чек-листа в дерево підзадач для Easy Gantt PRO.
- **Пошук, віджети, фільтри та REST API:** колонка прогресу та фільтри в `IssueQuery`, блок «Мої пункти чек-листів» на My Page, глобальний пошук Redmine, бейдж у `redmine_agile`, повний JSON REST API (`X-Redmine-API-Key`).
- **Локалізація:** українська (`uk`), російська (`ru`), англійська (`en`).

## Встановлення (Docker / Linux)

1. Клонуйте репозиторій у директорію плагінів Redmine:
   ```bash
   git clone https://github.com/sarkan20/simple_checklists.git /data/redmine-plugins/simple_checklists
   ```
2. Виконайте міграцію БД (або задайте `REDMINE_PLUGINS_MIGRATE=1` у `docker-compose.yml`):
   ```bash
   docker compose exec redmine bundle exec rake redmine:plugins:migrate NAME=simple_checklists RAILS_ENV=production
   ```
3. Перезапустіть контейнер Redmine.
4. Увімкніть модуль **Чек-листи** у налаштуваннях проєкту, видайте права ролям і налаштуйте опції в **Адміністрування → Плагіни → Simple Checklists → Налаштувати**.


## REST API (`X-Redmine-API-Key`)

| Метод | Endpoint | Опис |
|---|---|---|
| `GET` | `/issues/:issue_id/simple_checklists.json` | Список пунктів і статистика |
| `POST` | `/issues/:issue_id/simple_checklists.json` | Створити пункт/секцію (`simple_checklist_item[subject, is_section]`) |
| `PATCH` | `/issues/:issue_id/simple_checklists/:id.json` | Оновити пункт |
| `PATCH` | `/issues/:issue_id/simple_checklists/:id/toggle.json` | Перемкнути статус виконання |
| `PATCH` | `/issues/:issue_id/simple_checklists/:id/change_status.json` | Змінити статус пункту |
| `DELETE` | `/issues/:issue_id/simple_checklists/:id.json` | Видалити пункт |
| `PATCH` | `/issues/:issue_id/simple_checklists/reorder.json` | Змінити порядок (`ids: [...]`) |
| `POST` | `/issues/:issue_id/simple_checklists/apply_template.json` | Застосувати шаблон (`template_id`) |
| `POST` | `/issues/:issue_id/simple_checklists/save_as_template.json` | Зберегти чек-лист як шаблон |
| `POST` | `/issues/:issue_id/simple_checklists/:id/convert_to_subtask.json` | Створити підзадачу з пункту |
| `POST` | `/issues/:issue_id/simple_checklists/expand_to_subtasks.json` | Розгорнути чек-лист у дерево підзадач |

## Документація
- [Посібник користувача (Українською)](docs/USER_GUIDE_UK.md) — детальна інструкція по всіх можливостях плагіна.
- [User Guide (English)](docs/USER_GUIDE.md) — complete English user documentation.
- [CHANGELOG.md](CHANGELOG.md) — історія версій та змін.
