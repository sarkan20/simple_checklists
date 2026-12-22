# Simple Checklists — User Guide (v3.6.0)

This guide covers all features of the **Simple Checklists** plugin for **Redmine 6.0+ / 7.0+**: setup, permissions, checklists editing, assignees, SLA traffic lights, templates, custom statuses, comments, file attachments, Gantt/Timeline integration, and REST API.

> Українська версія: [USER_GUIDE_UK.md](USER_GUIDE_UK.md)

---

## Table of Contents
1. [Quick Start & Permissions](#1-quick-start--permissions)
2. [Creating & Editing Issue Checklists](#2-creating--editing-issue-checklists)
3. [Assignees, Due Dates, SLA & Bulk Assignment](#3-assignees-due-dates-sla--bulk-assignment)
4. [Working with Checklists on the Issue Page](#4-working-with-checklists-on-the-issue-page)
5. [Checklist Templates](#5-checklist-templates)
6. [Custom Checklist Statuses](#6-custom-checklist-statuses)
7. [Timeline, Gantt & Subtasks](#7-timeline-gantt--subtasks)
8. [Issue Queries, Search, My Page & Kanban](#8-issue-queries-search-my-page--kanban)
9. [Global & Project Settings](#9-global--project-settings)
10. [REST API](#10-rest-api)

---

## 1. Quick Start & Permissions

### Enable in a Project
1. Go to **Project Settings → Modules**.
2. Check **Checklists** and save.

### Role Permissions (Administration → Roles and permissions)
| Permission | Capabilities |
|---|---|
| **View checklists** (`view_checklists`) | View checklists on issues, use quick filters, view progress column and Gantt/Kanban badges. |
| **Done checklists** (`done_checklists`) | Toggle item completion and change item status. |
| **Comment on checklist items** (`comment_checklists`) | Add comments to items/sections and delete own comments. |
| **Attach files to checklists** (`attach_checklist_files`) | Upload files to items/sections and delete own attachments. |
| **Edit checklists** (`edit_checklists`) | Create/edit checklist structure in the issue form, apply templates, reorder items, convert items to subtasks. |
| **Manage checklist templates** (`manage_checklist_templates`) | Manage project templates, save issue checklist as a project template, manage project statuses and project checklist settings. |

> **Note:** Creating and editing **global (public)** templates, categories, and global statuses is restricted to **Redmine Administrators**.

---

## 2. Creating & Editing Issue Checklists

### Opt-in Toggle on Issue Form
When creating or editing an issue, use the **"Create checklist for this issue"** checkbox:
- When **unchecked**, the checklist builder is hidden, default tracker templates are not applied, and the checklist block is not shown on the issue page.
- When **checked**, the full checklist builder is unlocked.

### Items, Sections, Compact Icons & Row Menu `⋮`
- **+ Add item** — adds a checklist task row.
- **+ Add section** — adds a section header grouping subsequent items until the next section.
- A legend above the list explains the compact icons:
  - **Select** — selects rows for bulk assignment.
  - **`✓`** — marks an item completed.
  - **`!`** — marks an item as required (used by the *"required items only"* close guard).
- Each manual row has a compact **action menu `⋮`** (`↑ Move up`, `↓ Move down`, `🔒 Lock / 🔓 Unlock`, `× Delete`). Deleting an item always asks for confirmation displaying the item's title.

### User-Controlled Lock (`🔓` / `🔒`)
Users with `edit_checklists` can lock important items against accidental edits or deletion:
- When locked (`🔒`), the **entire row becomes inactive** (subject, checkboxes, assignee, status, due date, color/gradient, Drag & Drop, bulk assignment, and deletion are blocked in both UI and server validation).
- Clicking the yellow `🔒` badge or choosing **Unlock** in the `⋮` menu immediately restores the row to active state.

### Bulk Paste ("Paste list")
Click **Paste list**, paste multiple lines from your clipboard, and click **Add**. Supported markup:
```text
## Preparation [#00205B]
! Verify permissions [#D93025]
Update configuration
## Testing [#3E8E8B]
Run smoke test
```
- `## Title` — creates a section.
- `! Title` — marks the item as required (`*`).
- `[#HEX]` — sets a custom hex color for the section or item.

### Color Coding & Gradients
- Every section and item has a full color picker (with a clear `×` button).
- Setting a **section color** automatically applies a subtle horizontal gradient background and left accent border to all child items in that section.
- Individual items can override the section color with their own color.

### Ordering & Group Drag & Drop
- Reorder rows with `↑` / `↓` buttons or drag by the `⋮⋮` handle.
- **Group Drag & Drop:** dragging a **section** moves the section together with all its child items; dragging an **item** moves only that item.

### Audit-Safe Editing & Locking (🔒)
To prevent silent deletion or tampering:
- On the **Issue Show** page, only safe actions are available: toggling completion, changing status, comments, file attachments, filtering, timeline view, and converting to subtasks.
- Structural edits (adding items or applying additional templates to an existing issue) are performed via the **Edit** form so every change is recorded in the issue `Journal` (and requires filling in issue **Notes** when `require_comment_on_edit` is enabled).
- **Template-sourced items** and **persisted sections** are locked from subject editing and deletion (`readonly` + 🔒). Template items can only be modified at the template level (in global or project settings).

---

## 3. Assignees, Due Dates, SLA & Bulk Assignment

### Project Member Validation
Assignee dropdowns and server-side validation strictly allow **only users who are members of the current project**.

### Hierarchical Inheritance (Section → Items)
- Assigning a **user** or **due date** to a section automatically populates all child items that do not yet have a value.
- Child items that already have an explicit assignee or due date are **preserved**.

### Live Date Constraints
- A child item's due date cannot exceed its parent section's due date (the date picker automatically enforces `max` on items and `min` on sections, and invalid manual entries are immediately reverted).
- When **"Enforce issue due date"** is enabled, section and item due dates also cannot exceed `issue.due_date`.

### Section SLA Traffic Lights
Sections with a due date are highlighted automatically:
- 🟢 **Green** — all items in the section are completed.
- 🟡 **Yellow** — section due date has passed, some items are completed.
- 🔴 **Red** — section due date has passed and no items are completed.

### Bulk Assignment
1. Check **Select** on the target items/sections.
2. In the **Bulk assign** bar, choose an assignee, due date, status, and/or color.
3. Optionally check **"Overwrite existing assignments"** (otherwise only empty fields are filled).
4. Click **Apply to selected**.

---

## 4. Working with Checklists on the Issue Page

- **Progress Bar:** displays completed count and percentage in the header.
- **Toggling, Auto-Reassign & Statuses:** clicking a checkbox updates completion via AJAX. Marking an item done (or selecting a *"Closed"* status) **automatically reassigns the item to the current user** (if they are a project member) and logs it to `Journal`. Switching a status back from closed to open (e.g., *"In Progress"*) automatically unchecks `is_done` and recalculates progress.
- **Quick Filter Bar:** filter items instantly by **All / Mine / Unassigned / Open**, or by specific **Status** and **Assignee**.
- **Comments (`💬`) & Files (`📎`):**
  - Displayed in **reverse chronological order** (newest on top) with pagination (`‹ 1 / N ›`, default 6 per page).
  - Deleting comments and attachments is restricted to **their author or a Redmine Administrator**.
  - **Unread indicators for managers:** when another user adds a new comment or file, an orange dot appears on the item's `💬`/`📎` button along with a summary badge in the checklist header; opening the drawer clears the indicator.
- **Journal Audit Log:** all actions (add, done/undone, edit, assignee/due date/status change, comments, file uploads/deletions) are recorded in the issue `Journal` and trigger standard Redmine email notifications.

---

## 5. Checklist Templates

### Managing Templates
- **Global templates & categories:** *Administration → Plugins → Simple Checklists → Configure*.
- **Project templates:** *Project Settings → Checklists*. Also displays the active default template per tracker and lists global templates (viewable and copyable to the project via **"Copy to project"**).

### Visual Template Builder & Template Labels
- Creating and editing templates (both global and project-scoped) uses an **interactive visual builder** matching the issue form (`+ Add item`, `+ Add section`, `!` required flag, color gradient picker, group Drag & Drop, `⋮` row menu, **Paste list**, and a **Text mode** toggle).
- Template-sourced blocks on issues are grouped inside a framed card with a **`📋 Template: <Name>`** header (configurable via `show_template_label`).

### Automatic & Manual Application
- Templates marked as **Default** for a tracker (or for all trackers) are automatically applied when creating a new issue with checklists enabled.
- In the issue form, you can apply **multiple templates**, reorder them with `↑` / `↓` on their chips, or remove a template (`×`). Duplicate application of the same template is prevented.

### Save Checklist as Template
On the issue page, click **Save as template**, enter a name, optional category, and scope (**Project** for users with `manage_checklist_templates`, **Public** for administrators only).

---

## 6. Custom Checklist Statuses

- **Global statuses** are managed in Plugin Settings (name, color, *"Marks as done"* flag).
- **Project statuses** are managed in *Project Settings → Checklists*, where you can also bind/unbind which global statuses are available in that project.

---

## 7. Timeline, Gantt & Subtasks

### Inline Timeline (Mini-Gantt)
Use the **☰ List | 📊 Timeline (Gantt)** switcher in the checklist header to view a summary issue row, time scale, straight vertical **Today** line, color-coded section bars (with auto-derived date ranges from dated children and SLA colors), dated item milestones (`◆`) with `dd.mm` labels, two-level indentation, and collapse/expand toggles (`▾` / `▸`).

### Native Redmine Gantt Integration
- Issues with checklists display a compact progress badge `✓ X/Y` (blue = in progress, green = complete, red = overdue).
- Checklist sections and dated items are shown **by default** (can be toggled off via **"Show checklists"** in Options) with native collapse/expand for projects, issues, and sections, summary span bars for issues without own dates, and visible `dd.mm` date labels.

### Automatic Date Shifting
When **"Shift checklist dates with issue"** is enabled, rescheduling an issue (manually or by dragging it on a Gantt chart) automatically shifts all section and item due dates by the same day delta and logs the shift in the `Journal`.

### Convert to Subtasks (Easy Gantt PRO Compatible)
- Click `↳` on any item to create a child subtask (copying subject, assignee, and due date).
- Click **↳ Subtasks (Gantt)** in the header to expand the entire checklist into a hierarchical subtask tree (sections → child items) with optional `precedes` issue relations.

---

## 8. Issue Queries, Search, My Page & Kanban

- **Issue List (`IssueQuery`):** add the **Checklist** column (shows `3/5 (60%)`, supports CSV export) and filter by **Checklist item** or **Has undone checklist items**.
- **My Page:** add the **"My checklist items"** block to track all open items assigned to you across projects, sorted by due date.
- **Global Search:** check **Checklists** in Redmine Search to find issues by checklist item text.
- **Kanban (`redmine_agile`):** cards automatically show a `✓ X/Y` progress badge.

---

## 9. Global & Project Settings

All behavior and file settings are configured globally in *Administration → Plugins → Simple Checklists → Configure* and can be **overridden per project** in *Project Settings → Checklists*:

| Setting | Description |
|---|---|
| **Update issue done ratio** | Automatically syncs issue `% Done` with checklist completion. |
| **Block issue closing** | 3 modes: *Off*, *Any undone items*, or *Required (`*`) undone items only*. |
| **Save changes to journal** | Logs checklist actions to the issue `Journal`. |
| **Shift dates with issue** | Shifts checklist due dates when issue dates change. |
| **Enforce issue due date** | Prevents setting section/item due dates after `issue.due_date`. |
| **Show template label** | Displays the framed `📋 Template: <Name>` header on template-sourced blocks. |
| **Require comment on edit** | Requires filling in issue Notes when modifying an existing issue's checklist. |
| **Max item / section length** | Character limit for item and section subjects (`10..512`, default `512`). |
| **Comments / Files per page** | Items per page in reverse chronological order (`1..50`, default `6`). |
| **Max file size (KB)** | Ceiling for checklist attachments (hard max: 1024 KB / 1 MB). |
| **Allowed / Denied extensions** | Inherits Redmine global file settings (*Administration → Settings → Files*) when empty; overrides them when specified in project settings. |

---

## 10. REST API

Requires Redmine REST API enabled and the `X-Redmine-API-Key: <your_key>` header.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/issues/:issue_id/simple_checklists.json` | List checklist items and progress stats |
| `POST` | `/issues/:issue_id/simple_checklists.json` | Create an item or section |
| `PATCH` | `/issues/:issue_id/simple_checklists/:id.json` | Update an item |
| `PATCH` | `/issues/:issue_id/simple_checklists/:id/toggle.json` | Toggle item completion |
| `PATCH` | `/issues/:issue_id/simple_checklists/:id/change_status.json` | Change item status |
| `DELETE` | `/issues/:issue_id/simple_checklists/:id.json` | Delete an item |
| `PATCH` | `/issues/:issue_id/simple_checklists/reorder.json` | Reorder items (`{"ids": [3, 1, 2]}`) |
| `POST` | `/issues/:issue_id/simple_checklists/apply_template.json` | Apply a template (`{"template_id": 1}`) |
| `POST` | `/issues/:issue_id/simple_checklists/save_as_template.json` | Save checklist as a template |
| `POST` | `/issues/:issue_id/simple_checklists/:id/convert_to_subtask.json` | Convert a single item to a subtask |
| `POST` | `/issues/:issue_id/simple_checklists/expand_to_subtasks.json` | Expand checklist into a subtask tree |

### Example (`curl`)
```bash
curl -H "X-Redmine-API-Key: YOUR_API_KEY" \
     -H "Content-Type: application/json" \
     -X POST \
     -d '{"simple_checklist_item":{"subject":"Verify backup","is_required":true}}' \
     https://redmine.example.com/issues/1/simple_checklists.json
```
