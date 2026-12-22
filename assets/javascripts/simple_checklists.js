/* Simple Checklists — Vanilla JS (Redmine 7.0 / Propshaft compatible) */
(function () {
  function getCsrfToken() {
    var meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') : '';
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function requestJson(url, method, body) {
    var opts = {
      method: method,
      headers: {
        'Accept': 'application/json',
        'X-CSRF-Token': getCsrfToken()
      },
      credentials: 'same-origin'
    };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    return fetch(url, opts).then(function (resp) {
      if (!resp.ok) {
        return resp.json().catch(function () { return {}; }).then(function (err) {
          throw new Error((err.errors && err.errors.join(', ')) || err.error || ('HTTP ' + resp.status));
        });
      }
      return resp.json();
    });
  }

  function initShowPanel() {
    var panel = document.getElementById('simple-checklist-panel');
    if (!panel || panel.dataset.scInit === '1') return;
    panel.dataset.scInit = '1';

    var baseUrl = panel.dataset.baseUrl;
    var list = document.getElementById('simple-checklist-items');

    function updateProgress(stats) {
      var wrap = panel.querySelector('.simple-checklist__progress-wrap');
      var fill = panel.querySelector('.simple-checklist__progress-fill');
      var text = panel.querySelector('.simple-checklist__progress-text');
      if (!wrap || !stats) return;
      if (stats.total > 0) {
        wrap.style.display = '';
        fill.style.width = stats.percent + '%';
        text.textContent = stats.done + ' / ' + stats.total + ' (' + stats.percent + '%)';
      } else {
        wrap.style.display = 'none';
      }

      if (stats.sync_done_ratio && typeof stats.done_ratio === 'number') {
        var progressAttr = document.querySelector('.progress.attribute');
        if (progressAttr) {
          var pctEl = progressAttr.querySelector('.percent');
          if (pctEl) pctEl.textContent = stats.done_ratio + '%';
          var closedTd = progressAttr.querySelector('table.progress td.closed');
          var todoTd = progressAttr.querySelector('table.progress td.todo');
          if (closedTd) closedTd.style.width = stats.done_ratio + '%';
          if (todoTd) todoTd.style.width = (100 - stats.done_ratio) + '%';
        }
      }
    }

    if (list) {
      list.addEventListener('change', function (e) {
        if (e.target.classList.contains('simple-checklist__checkbox')) {
          var li = e.target.closest('.simple-checklist__item');
          requestJson(baseUrl + '/' + li.dataset.id + '/toggle', 'PATCH').then(function (data) {
            li.classList.toggle('is-done', !!data.item.is_done);
            li.dataset.done = data.item.is_done ? 'true' : 'false';
            e.target.checked = !!data.item.is_done;
            syncItemAssigneeBadge(li, data.item);
            updateProgress(data.stats);
          }).catch(function (err) {
            e.target.checked = !e.target.checked;
            alert(err.message);
          });
          return;
        }

        if (e.target.classList.contains('simple-checklist__status-select')) {
          var sel = e.target;
          var li2 = sel.closest('.simple-checklist__item');
          var newStatusId = sel.value;
          requestJson(baseUrl + '/' + li2.dataset.id + '/change_status', 'PATCH', {
            status_id: newStatusId
          }).then(function (data) {
            li2.dataset.statusId = data.item.status_id || '';
            if (data.item.status_color) {
              sel.style.setProperty('--sc-status-color', data.item.status_color);
            } else {
              sel.style.removeProperty('--sc-status-color');
            }
            if (!data.item.is_section) {
              li2.classList.toggle('is-done', !!data.item.is_done);
              li2.dataset.done = data.item.is_done ? 'true' : 'false';
              var cb = li2.querySelector('.simple-checklist__checkbox');
              if (cb) cb.checked = !!data.item.is_done;
              syncItemAssigneeBadge(li2, data.item);
              updateProgress(data.stats);
            }
          }).catch(function (err) {
            alert(err.message);
          });
        }
      });

      function syncItemAssigneeBadge(liEl, itemData) {
        if (!liEl || !itemData) return;
        liEl.dataset.assigneeId = itemData.assigned_to_id ? String(itemData.assigned_to_id) : '';
        var badge = liEl.querySelector('.simple-checklist__assignee');
        if (itemData.assigned_to_name) {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'simple-checklist__assignee';
            var actions = liEl.querySelector('.simple-checklist__actions');
            if (actions) actions.insertBefore(badge, actions.firstChild);
          }
          badge.textContent = itemData.assigned_to_name;
        } else if (badge) {
          badge.remove();
        }
      }

      var commentsPerPage = parseInt(panel.dataset.commentsPerPage || '6', 10) || 6;
      var filesPerPage = parseInt(panel.dataset.filesPerPage || '6', 10) || 6;
      var showUserId = panel.dataset.currentUserId || '';

      function paginateDrawerList(ul, pagerEl, perPage, page) {
        if (!ul || !pagerEl) return;
        var rows = Array.from(ul.children);
        var totalPages = Math.max(1, Math.ceil(rows.length / perPage));
        var cur = Math.min(Math.max(1, page || 1), totalPages);
        ul.dataset.page = String(cur);
        var start = (cur - 1) * perPage;
        var end = start + perPage;
        rows.forEach(function (r, idx) {
          r.style.display = (idx >= start && idx < end) ? '' : 'none';
        });
        if (totalPages > 1) {
          pagerEl.style.display = 'flex';
          pagerEl.innerHTML =
            '<button type="button" class="sc-drawer-pager__btn" data-pager-dir="prev"' + (cur <= 1 ? ' disabled="disabled"' : '') + '>&lsaquo;</button>' +
            '<span>' + cur + ' / ' + totalPages + '</span>' +
            '<button type="button" class="sc-drawer-pager__btn" data-pager-dir="next"' + (cur >= totalPages ? ' disabled="disabled"' : '') + '>&rsaquo;</button>';
        } else {
          pagerEl.style.display = 'none';
          pagerEl.innerHTML = '';
        }
      }

      function seenStorageKey(itemId, tab) {
        return 'sc_seen_' + showUserId + '_' + itemId + '_' + tab;
      }

      function refreshUnreadBadges() {
        var unreadComments = 0;
        var unreadFiles = 0;
        list.querySelectorAll('.sc-btn-toggle-drawer[data-latest-ts]').forEach(function (btn) {
          var liU = btn.closest('.simple-checklist__item');
          if (!liU) return;
          var tab = btn.dataset.drawerTab || 'comments';
          var latestTs = parseInt(btn.dataset.latestTs || '0', 10) || 0;
          var latestAuthor = String(btn.dataset.latestAuthorId || '0');
          var seenTs = 0;
          try { seenTs = parseInt(localStorage.getItem(seenStorageKey(liU.dataset.id, tab)) || '0', 10) || 0; } catch (err) {}
          var isUnread = latestTs > 0 && latestTs > seenTs && latestAuthor !== String(showUserId);
          btn.classList.toggle('has-unread', isUnread);
          if (isUnread) {
            if (tab === 'comments') unreadComments++;
            else unreadFiles++;
          }
        });
        var summaryEl = document.getElementById('sc-unread-summary');
        if (summaryEl) {
          var parts = [];
          if (unreadComments > 0) parts.push('&#128172; ' + unreadComments + ' ' + escapeHtml(panel.dataset.labelUnreadComments || 'new'));
          if (unreadFiles > 0) parts.push('&#128206; ' + unreadFiles + ' ' + escapeHtml(panel.dataset.labelUnreadFiles || 'new'));
          if (parts.length > 0) {
            summaryEl.innerHTML = parts.join(' &middot; ');
            summaryEl.style.display = 'inline-flex';
          } else {
            summaryEl.style.display = 'none';
          }
        }
      }

      refreshUnreadBadges();

      list.addEventListener('click', function (e) {
        var pagerBtn = e.target.closest('.sc-drawer-pager__btn');
        if (pagerBtn) {
          var pager = pagerBtn.closest('.sc-drawer-pager');
          var col = pagerBtn.closest('.sc-item-drawer__col');
          if (!pager || !col) return;
          var kind = pager.dataset.pagerFor;
          var ulP = col.querySelector(kind === 'files' ? '.sc-item-files-list' : '.sc-item-comments-list');
          var curP = parseInt((ulP && ulP.dataset.page) || '1', 10) || 1;
          var nextP = pagerBtn.dataset.pagerDir === 'prev' ? (curP - 1) : (curP + 1);
          paginateDrawerList(ulP, pager, kind === 'files' ? filesPerPage : commentsPerPage, nextP);
          return;
        }

        var drawerBtn = e.target.closest('.sc-btn-toggle-drawer');
        if (drawerBtn) {
          var liD = drawerBtn.closest('.simple-checklist__item');
          var drawer = liD ? liD.querySelector('.sc-item-drawer') : null;
          if (drawer) {
            var tab = drawerBtn.dataset.drawerTab || 'comments';
            var isAlreadyOpen = drawer.style.display !== 'none' && drawer.dataset.activeTab === tab;
            liD.querySelectorAll('.sc-btn-toggle-drawer').forEach(function (b) {
              b.classList.remove('is-open');
            });
            if (isAlreadyOpen) {
              drawer.style.display = 'none';
              drawer.dataset.activeTab = '';
            } else {
              drawer.style.display = 'block';
              drawer.dataset.activeTab = tab;
              drawerBtn.classList.add('is-open');
              drawer.querySelectorAll('[data-drawer-pane]').forEach(function (pane) {
                pane.style.display = (pane.dataset.drawerPane === tab) ? 'block' : 'none';
              });
              // Paginate active pane (reverse chronological, page 1)
              var activeUl = drawer.querySelector(tab === 'files' ? '.sc-item-files-list' : '.sc-item-comments-list');
              var activePager = drawer.querySelector('.sc-drawer-pager[data-pager-for="' + tab + '"]');
              paginateDrawerList(activeUl, activePager, tab === 'files' ? filesPerPage : commentsPerPage, 1);
              // Mark unread as seen
              var latestTsSeen = parseInt(drawerBtn.dataset.latestTs || '0', 10) || 0;
              if (latestTsSeen > 0) {
                try { localStorage.setItem(seenStorageKey(liD.dataset.id, tab), String(latestTsSeen)); } catch (err) {}
                refreshUnreadBadges();
              }
              if (tab === 'comments') {
                var cmInput = drawer.querySelector('.sc-item-comment-input');
                if (cmInput) cmInput.focus();
              }
            }
          }
          return;
        }

        var addCmBtn = e.target.closest('.sc-item-comment-submit');
        if (addCmBtn) {
          var liC = addCmBtn.closest('.simple-checklist__item');
          var inp = liC ? liC.querySelector('.sc-item-comment-input') : null;
          var body = inp ? inp.value.trim() : '';
          if (!liC || !body) { if (inp) inp.focus(); return; }
          addCmBtn.disabled = true;
          requestJson(baseUrl + '/' + liC.dataset.id + '/add_comment', 'POST', { body: body }).then(function (data) {
            var ul = liC.querySelector('.sc-item-comments-list');
            if (ul && data.comment) {
              var c = data.comment;
              var itemEl = document.createElement('li');
              itemEl.className = 'sc-item-comment';
              itemEl.dataset.commentId = String(c.id);
              var delHtml = c.can_delete ? ' <button type="button" class="sc-item-comment__del">&times;</button>' : '';
              itemEl.innerHTML =
                '<span class="sc-item-comment__meta"><strong>' + escapeHtml(c.user_name) + '</strong> ' +
                '<span class="sc-muted">' + escapeHtml(c.created_at || '') + '</span>' + delHtml + '</span>' +
                '<div class="sc-item-comment__body">' + escapeHtml(c.body) + '</div>';
              ul.insertBefore(itemEl, ul.firstChild);
              paginateDrawerList(ul, liC.querySelector('.sc-drawer-pager[data-pager-for="comments"]'), commentsPerPage, 1);
            }
            var cnt = liC.querySelector('.sc-comments-count');
            if (cnt) {
              cnt.textContent = String(data.comments_count);
              cnt.parentElement.classList.toggle('has-items', data.comments_count > 0);
            }
            inp.value = '';
          }).catch(function (err) {
            alert(err.message);
          }).finally(function () {
            addCmBtn.disabled = false;
          });
          return;
        }

        var delCmBtn = e.target.closest('.sc-item-comment__del');
        if (delCmBtn) {
          var liDC = delCmBtn.closest('.simple-checklist__item');
          var cmEl = delCmBtn.closest('.sc-item-comment');
          if (!liDC || !cmEl) return;
          requestJson(baseUrl + '/' + liDC.dataset.id + '/delete_comment?comment_id=' + cmEl.dataset.commentId, 'DELETE').then(function (data) {
            cmEl.remove();
            var ulDC = liDC.querySelector('.sc-item-comments-list');
            paginateDrawerList(ulDC, liDC.querySelector('.sc-drawer-pager[data-pager-for="comments"]'), commentsPerPage, parseInt((ulDC && ulDC.dataset.page) || '1', 10));
            var cnt = liDC.querySelector('.sc-comments-count');
            if (cnt) {
              cnt.textContent = String(data.comments_count);
              cnt.parentElement.classList.toggle('has-items', data.comments_count > 0);
            }
          }).catch(function (err) {
            alert(err.message);
          });
          return;
        }

        var uploadBtn = e.target.closest('.sc-item-file-upload');
        if (uploadBtn) {
          var liF = uploadBtn.closest('.simple-checklist__item');
          var fileInput = liF ? liF.querySelector('.sc-item-file-input') : null;
          if (!liF || !fileInput || !fileInput.files || fileInput.files.length === 0) return;
          var pickedFile = fileInput.files[0];
          var maxBytes = parseInt(panel.dataset.maxFileBytes || '1048576', 10);
          if (pickedFile.size > maxBytes) {
            alert(panel.dataset.errFileTooLarge || 'File exceeds 1 MB limit');
            fileInput.value = '';
            return;
          }
          var allowedExtsRaw = (panel.dataset.allowedExts || '').trim();
          var deniedExtsRaw = (panel.dataset.deniedExts || '').trim();
          var extMatch = pickedFile.name.match(/\.([^.]+)$/);
          var ext = extMatch ? extMatch[1].toLowerCase() : '';
          if (allowedExtsRaw) {
            var allowedExts = allowedExtsRaw.split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
            if (allowedExts.length > 0 && allowedExts.indexOf(ext) === -1) {
              alert(panel.dataset.errFileType || ('Allowed file types: ' + allowedExts.join(', ')));
              fileInput.value = '';
              return;
            }
          }
          if (deniedExtsRaw && ext) {
            var deniedExts = deniedExtsRaw.split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
            if (deniedExts.indexOf(ext) !== -1) {
              alert(panel.dataset.errFileDenied || ('Denied file types: ' + deniedExts.join(', ')));
              fileInput.value = '';
              return;
            }
          }
          uploadBtn.disabled = true;
          var fd = new FormData();
          fd.append('file', pickedFile);
          fetch(baseUrl + '/' + liF.dataset.id + '/upload_attachment', {
            method: 'POST',
            headers: {
              'X-CSRF-Token': getCsrfToken(),
              'Accept': 'application/json'
            },
            credentials: 'same-origin',
            body: fd
          }).then(function (resp) {
            return resp.json().then(function (data) {
              if (!resp.ok) throw new Error((data.errors && data.errors.join(', ')) || data.error || 'Upload failed');
              return data;
            });
          }).then(function (data) {
            var ulF = liF.querySelector('.sc-item-files-list');
            if (ulF && data.attachment) {
              var a = data.attachment;
              var fEl = document.createElement('li');
              fEl.className = 'sc-item-file';
              fEl.dataset.attachmentId = String(a.id);
              var delF = a.can_delete ? ' <button type="button" class="sc-item-file__del">&times;</button>' : '';
              fEl.innerHTML =
                '<a href="' + a.download_url + '" class="sc-item-file__link">' + escapeHtml(a.filename) + '</a> ' +
                '<span class="sc-muted">(' + Math.max(1, Math.round((a.filesize || 0) / 1024)) + ' KB)</span>' + delF;
              ulF.insertBefore(fEl, ulF.firstChild);
              paginateDrawerList(ulF, liF.querySelector('.sc-drawer-pager[data-pager-for="files"]'), filesPerPage, 1);
            }
            var cntF = liF.querySelector('.sc-files-count');
            if (cntF) {
              cntF.textContent = String(data.attachments_count);
              cntF.parentElement.classList.toggle('has-items', data.attachments_count > 0);
            }
            fileInput.value = '';
          }).catch(function (err) {
            alert(err.message);
          }).finally(function () {
            uploadBtn.disabled = false;
          });
          return;
        }

        var delFileBtn = e.target.closest('.sc-item-file__del');
        if (delFileBtn) {
          var liDF = delFileBtn.closest('.simple-checklist__item');
          var fRow = delFileBtn.closest('.sc-item-file');
          if (!liDF || !fRow) return;
          requestJson(baseUrl + '/' + liDF.dataset.id + '/delete_attachment?attachment_id=' + fRow.dataset.attachmentId, 'DELETE').then(function (data) {
            fRow.remove();
            var ulDF = liDF.querySelector('.sc-item-files-list');
            paginateDrawerList(ulDF, liDF.querySelector('.sc-drawer-pager[data-pager-for="files"]'), filesPerPage, parseInt((ulDF && ulDF.dataset.page) || '1', 10));
            var cntF = liDF.querySelector('.sc-files-count');
            if (cntF) {
              cntF.textContent = String(data.attachments_count);
              cntF.parentElement.classList.toggle('has-items', data.attachments_count > 0);
            }
          }).catch(function (err) {
            alert(err.message);
          });
          return;
        }

        var subBtn = e.target.closest('.simple-checklist__btn-subtask');
        if (!subBtn) return;
        var li = subBtn.closest('.simple-checklist__item');
        if (!li) return;
        if (!confirm(subBtn.dataset.confirm || 'Create subtask from this item?')) return;
        subBtn.disabled = true;
        requestJson(baseUrl + '/' + li.dataset.id + '/convert_to_subtask', 'POST').then(function (data) {
          if (data.subtask_url) window.location.href = data.subtask_url;
        }).catch(function (err) {
          alert(err.message);
          subBtn.disabled = false;
        });
      });
    }

    // Quick filter bar on Issue Show
    var filterBar = document.getElementById('simple-checklist-filters');
    if (filterBar && list) {
      var activeMode = 'all';
      var currentUserId = panel.dataset.currentUserId || '';
      var filterStatusSel = document.getElementById('sc-filter-status');
      var filterAssigneeSel = document.getElementById('sc-filter-assignee');

      function applyShowFilters() {
        var statusVal = filterStatusSel ? filterStatusSel.value : '';
        var assigneeVal = filterAssigneeSel ? filterAssigneeSel.value : '';
        var rows = Array.from(list.querySelectorAll('.simple-checklist__item'));

        function matchesTask(li) {
          if (activeMode === 'mine' && li.dataset.assigneeId !== currentUserId) return false;
          if (activeMode === 'unassigned' && li.dataset.assigneeId) return false;
          if (activeMode === 'open' && li.dataset.done === 'true') return false;
          if (statusVal && li.dataset.statusId !== statusVal) return false;
          if (assigneeVal && li.dataset.assigneeId !== assigneeVal) return false;
          return true;
        }

        var filtering = activeMode !== 'all' || !!statusVal || !!assigneeVal;
        if (!filtering) {
          rows.forEach(function (r) { r.style.display = ''; });
          return;
        }

        // First mark tasks, then show sections only if they match directly or have >=1 visible child
        var i = 0;
        while (i < rows.length) {
          if (rows[i].dataset.section === 'true') {
            var sec = rows[i];
            var anyChildVisible = false;
            var j = i + 1;
            while (j < rows.length && rows[j].dataset.section !== 'true') {
              var vis = matchesTask(rows[j]);
              rows[j].style.display = vis ? '' : 'none';
              if (vis) anyChildVisible = true;
              j++;
            }
            var secMatches = (statusVal && sec.dataset.statusId === statusVal) ||
                             (assigneeVal && sec.dataset.assigneeId === assigneeVal) ||
                             (activeMode === 'mine' && sec.dataset.assigneeId === currentUserId);
            sec.style.display = (anyChildVisible || secMatches) ? '' : 'none';
            i = j;
          } else {
            rows[i].style.display = matchesTask(rows[i]) ? '' : 'none';
            i++;
          }
        }
      }

      filterBar.addEventListener('click', function (e) {
        var btn = e.target.closest('.sc-filter-btn');
        if (!btn) return;
        activeMode = btn.dataset.filterMode || 'all';
        filterBar.querySelectorAll('.sc-filter-btn').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        applyShowFilters();
      });
      if (filterStatusSel) filterStatusSel.addEventListener('change', applyShowFilters);
      if (filterAssigneeSel) filterAssigneeSel.addEventListener('change', applyShowFilters);
    }

    var openSaveTplBtn = document.getElementById('simple-checklist-open-save-tpl');
    var viewSwitch = document.getElementById('simple-checklist-view-switch');
    var timelineEl = document.getElementById('simple-checklist-timeline');
    var filtersEl = document.getElementById('simple-checklist-filters');
    if (timelineEl) {
      timelineEl.addEventListener('click', function (e) {
        var toggleAll = e.target.closest('[data-tl-toggle="all"]');
        if (toggleAll) {
          var willOpen = !toggleAll.classList.contains('is-open');
          toggleAll.classList.toggle('is-open', willOpen);
          toggleAll.innerHTML = willOpen ? '&#9662;' : '&#9656;';
          timelineEl.querySelectorAll('[data-tl-row="1"]').forEach(function (row) {
            if (!willOpen) {
              row.style.display = 'none';
            } else {
              var parentId = row.dataset.tlParent;
              if (parentId) {
                var secBtn = timelineEl.querySelector('[data-tl-toggle-section="' + parentId + '"]');
                row.style.display = (secBtn && !secBtn.classList.contains('is-open')) ? 'none' : '';
              } else {
                row.style.display = '';
              }
            }
          });
          return;
        }

        var toggleSec = e.target.closest('[data-tl-toggle-section]');
        if (toggleSec) {
          var secId = toggleSec.dataset.tlToggleSection;
          var secOpen = !toggleSec.classList.contains('is-open');
          toggleSec.classList.toggle('is-open', secOpen);
          toggleSec.innerHTML = secOpen ? '&#9662;' : '&#9656;';
          timelineEl.querySelectorAll('[data-tl-parent="' + secId + '"]').forEach(function (row) {
            row.style.display = secOpen ? '' : 'none';
          });
        }
      });
    }
    if (viewSwitch && timelineEl && list) {
      viewSwitch.addEventListener('click', function (e) {
        var btn = e.target.closest('.sc-view-switch__btn');
        if (!btn) return;
        var mode = btn.dataset.view || 'list';
        viewSwitch.querySelectorAll('.sc-view-switch__btn').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        var isTl = mode === 'timeline';
        list.style.display = isTl ? 'none' : '';
        if (filtersEl) filtersEl.style.display = isTl ? 'none' : '';
        timelineEl.style.display = isTl ? 'block' : 'none';
      });
    }

    var openExpandBtn = document.getElementById('simple-checklist-open-expand');
    var expandBox = document.getElementById('simple-checklist-expand-box');
    var expandSeq = document.getElementById('sc-expand-sequential');
    var expandSubmit = document.getElementById('sc-expand-submit');
    var expandCancel = document.getElementById('sc-expand-cancel');
    if (openExpandBtn && expandBox) {
      openExpandBtn.addEventListener('click', function () {
        var vis = expandBox.style.display !== 'none';
        expandBox.style.display = vis ? 'none' : 'flex';
      });
    }
    if (expandCancel && expandBox) {
      expandCancel.addEventListener('click', function () {
        expandBox.style.display = 'none';
      });
    }
    if (expandSubmit && expandBox) {
      expandSubmit.addEventListener('click', function () {
        if (!confirm(expandBox.dataset.confirm || 'Create subtasks from checklist?')) return;
        expandSubmit.disabled = true;
        requestJson(baseUrl + '/expand_to_subtasks', 'POST', {
          link_sequential: (expandSeq && expandSeq.checked) ? '1' : '0'
        }).then(function () {
          window.location.reload();
        }).catch(function (err) {
          alert(err.message);
          expandSubmit.disabled = false;
        });
      });
    }
    var saveTplBox = document.getElementById('simple-checklist-save-tpl-box');
    var saveTplName = document.getElementById('sc-save-tpl-name');
    var saveTplScope = document.getElementById('sc-save-tpl-scope');
    var saveTplCat = document.getElementById('sc-save-tpl-category');
    var saveTplSubmit = document.getElementById('sc-save-tpl-submit');
    var saveTplCancel = document.getElementById('sc-save-tpl-cancel');

    if (openSaveTplBtn && saveTplBox) {
      openSaveTplBtn.addEventListener('click', function () {
        var visible = saveTplBox.style.display !== 'none';
        saveTplBox.style.display = visible ? 'none' : 'flex';
        if (!visible && saveTplName) saveTplName.focus();
      });
    }
    if (saveTplCancel && saveTplBox) {
      saveTplCancel.addEventListener('click', function () {
        saveTplBox.style.display = 'none';
      });
    }
    if (saveTplSubmit && saveTplName) {
      saveTplSubmit.addEventListener('click', function () {
        var name = saveTplName.value.trim();
        if (!name) { saveTplName.focus(); return; }
        saveTplSubmit.disabled = true;
        requestJson(baseUrl + '/save_as_template', 'POST', {
          name: name,
          scope: saveTplScope ? saveTplScope.value : 'project',
          category_id: saveTplCat ? saveTplCat.value : ''
        }).then(function () {
          saveTplName.value = '';
          saveTplBox.style.display = 'none';
          alert(saveTplBox.dataset.savedMsg || 'Template saved');
        }).catch(function (err) {
          alert(err.message);
        }).finally(function () {
          saveTplSubmit.disabled = false;
        });
      });
    }
  }

  /* Issue form (New / Edit / Comment) with multi-template chips, ordering, and AJAX-safe delegation */
  var formCounter = 1000;

  function reindexFormPositions(rowsWrap) {
    if (!rowsWrap) return;
    var pos = 1;
    rowsWrap.querySelectorAll('.simple-checklist-form__row').forEach(function (row) {
      var destroyInput = row.querySelector('.sc-form-destroy');
      if (destroyInput && destroyInput.value === '1') return;
      var posInput = row.querySelector('.sc-form-pos');
      if (posInput) posInput.value = pos++;
    });
  }

  function getFormMeta() {
    var formEl = document.getElementById('simple-checklist-form');
    if (!formEl) return { assignables: [], statuses: [], labels: {}, messages: {} };
    var assignables = [];
    var statuses = [];
    try { assignables = JSON.parse(formEl.dataset.assignables || '[]'); } catch (e) {}
    try { statuses = JSON.parse(formEl.dataset.statuses || '[]'); } catch (e) {}
    return {
      assignables: assignables,
      statuses: statuses,
      maxItemLength: parseInt(formEl.dataset.maxItemLength || '512', 10) || 512,
      maxSectionLength: parseInt(formEl.dataset.maxSectionLength || '512', 10) || 512,
      showTemplateLabel: formEl.dataset.showTemplateLabel !== '0',
      labels: {
        assignee: formEl.dataset.labelAssignee || 'Assignee',
        status: formEl.dataset.labelStatus || 'Status',
        due: formEl.dataset.labelDue || 'Due date',
        required: formEl.dataset.labelRequired || 'Required',
        cbBulk: formEl.dataset.labelCbBulk || 'Select',
        cbDone: formEl.dataset.labelCbDone || 'Done',
        cbReq: formEl.dataset.labelCbReq || 'Req',
        color: formEl.dataset.labelColor || 'Color',
        colorClear: formEl.dataset.labelColorClear || 'Reset color',
        lockToggle: formEl.dataset.labelLockToggle || 'Lock / unlock',
        lockShort: formEl.dataset.labelLockShort || 'Lock',
        unlockShort: formEl.dataset.labelUnlockShort || 'Unlock'
      },
      messages: {
        confirmDelete: formEl.dataset.msgConfirmDelete || 'Are you sure you want to delete this checklist item?',
        confirmDeleteNamed: formEl.dataset.msgConfirmDeleteNamed || 'Are you sure you want to delete "%{subject}"?',
        sectionBeforeChild: formEl.dataset.msgSectionBeforeChild || 'Section due date cannot be earlier than the latest item due date (%{date}).',
        childAfterSection: formEl.dataset.msgChildAfterSection || 'Item due date cannot be later than its section due date (%{date}).'
      }
    };
  }

  function applyFormSectionGradients(rowsWrap) {
    if (!rowsWrap) return;
    var currentSectionColor = '';
    var inSection = false;
    var prevTplId = '';
    getVisibleFormRows(rowsWrap).forEach(function (row) {
      var tplId = row.dataset.templateId || '';
      if (tplId !== prevTplId) {
        currentSectionColor = '';
        inSection = false;
        prevTplId = tplId;
      }
      var isSec = row.classList.contains('is-section');
      var valInp = row.querySelector('.sc-form-color-val');
      var ownColor = valInp ? valInp.value : '';
      var effective = '';
      if (isSec) {
        inSection = true;
        currentSectionColor = ownColor;
        effective = currentSectionColor;
      } else {
        effective = ownColor || currentSectionColor;
      }
      row.classList.toggle('is-in-section', !isSec && inSection);
      if (effective) {
        row.classList.add('has-color');
        row.classList.toggle('inherits-section-color', !isSec && !ownColor && !!currentSectionColor);
        row.style.setProperty('--sc-item-color', effective);
      } else {
        row.classList.remove('has-color', 'inherits-section-color');
        row.style.removeProperty('--sc-item-color');
      }
    });
  }

  function setRowColor(row, hexColor) {
    var valInp = row.querySelector('.sc-form-color-val');
    var picker = row.querySelector('.sc-form-color-picker');
    var clearBtn = row.querySelector('.sc-form-color-clear');
    var wrap = row.querySelector('.sc-color-picker-wrap');
    if (valInp) valInp.value = hexColor || '';
    if (picker && hexColor) picker.value = hexColor;
    if (clearBtn) clearBtn.style.display = hexColor ? '' : 'none';
    if (wrap) wrap.classList.toggle('has-custom-color', !!hexColor);
  }

  function buildSelectOptionsHtml(pairs, selectedVal, emptyLabel) {
    var out = '';
    if (emptyLabel !== undefined && emptyLabel !== null) {
      out += '<option value="">' + emptyLabel + '</option>';
    }
    pairs.forEach(function (pair) {
      var label = String(pair[0]).replace(/</g, '&lt;').replace(/>/g, '&gt;');
      var val = String(pair[1]);
      var sel = (selectedVal && String(selectedVal).toLowerCase() === val.toLowerCase()) ? ' selected="selected"' : '';
      out += '<option value="' + val + '"' + sel + '>' + label + '</option>';
    });
    return out;
  }

  function appendFormRow(rowsWrap, addItemBtn, isSection, subjectVal, templateId, extra) {
    extra = extra || {};
    var meta = getFormMeta();
    var idx = 'new_' + (formCounter++);
    var locked = !!templateId;
    var row = document.createElement('span');
    row.className = 'simple-checklist-form__row' + (isSection ? ' is-section' : '') + (locked ? ' is-locked' : '');
    if (locked) row.dataset.templateId = String(templateId);

    var html = '' +
      (locked ? '<input type="hidden" name="issue[simple_checklist_items_attributes][' + idx + '][source_template_id]" value="' + String(templateId) + '" />' : '') +
      '<input type="hidden" name="issue[simple_checklist_items_attributes][' + idx + '][is_section]" value="' + (isSection ? '1' : '0') + '" />' +
      '<input type="hidden" name="issue[simple_checklist_items_attributes][' + idx + '][is_locked]" value="0" class="sc-form-lock-val" />' +
      '<input type="hidden" name="issue[simple_checklist_items_attributes][' + idx + '][position]" value="1" class="sc-form-pos" />' +
      '<input type="hidden" name="issue[simple_checklist_items_attributes][' + idx + '][_destroy]" value="0" class="sc-form-destroy" />';

    if (isSection) {
      html += '<span class="simple-checklist-form__badge">' + (addItemBtn ? addItemBtn.dataset.sectionLabel : 'Section') + '</span>';
    } else {
      html += '<label class="sc-cb-label sc-cb-label--done sc-lockable-ctrl" title="' + escapeHtml(meta.labels.cbDone) + '">' +
                '<input type="hidden" name="issue[simple_checklist_items_attributes][' + idx + '][is_done]" value="0" />' +
                '<input type="checkbox" name="issue[simple_checklist_items_attributes][' + idx + '][is_done]" value="1" />' +
                '<span class="sc-cb-icon">&#10003;</span>' +
              '</label>';
    }

    var ph = isSection
      ? (addItemBtn ? addItemBtn.dataset.placeholderSection : 'Section title...')
      : (addItemBtn ? addItemBtn.dataset.placeholderItem : 'Checklist item...');
    var maxLen = isSection ? meta.maxSectionLength : meta.maxItemLength;
    html += '<input type="text" name="issue[simple_checklist_items_attributes][' + idx + '][subject]" class="simple-checklist-form__input sc-lockable-ctrl' + (locked ? ' is-readonly' : '') + '" maxlength="' + maxLen + '" placeholder="' + ph + '"' + (locked ? ' readonly="readonly"' : '') + ' />';

    if (!isSection) {
      html += '<label class="sc-cb-label sc-form-req-label sc-lockable-ctrl" title="' + escapeHtml(meta.labels.required) + '">' +
                '<input type="hidden" name="issue[simple_checklist_items_attributes][' + idx + '][is_required]" value="0" />' +
                '<input type="checkbox" name="issue[simple_checklist_items_attributes][' + idx + '][is_required]" value="1"' + (extra.is_required ? ' checked="checked"' : '') + ' />' +
                '<span class="sc-cb-icon sc-cb-icon--req">!</span>' +
              '</label>';
    }

    html += '<select name="issue[simple_checklist_items_attributes][' + idx + '][assigned_to_id]" class="sc-form-mini-select sc-form-assignee sc-lockable-ctrl" title="' + escapeHtml(meta.labels.assignee) + '">' +
              buildSelectOptionsHtml(meta.assignables, extra.assigned_to_id, '—') +
            '</select>';
    if (meta.statuses && meta.statuses.length > 0) {
      html += '<select name="issue[simple_checklist_items_attributes][' + idx + '][status_id]" class="sc-form-mini-select sc-form-status sc-lockable-ctrl" title="' + escapeHtml(meta.labels.status) + '">' +
                buildSelectOptionsHtml(meta.statuses, extra.status_id, meta.labels.status) +
              '</select>';
    }
    html += '<input type="date" name="issue[simple_checklist_items_attributes][' + idx + '][due_date]" class="sc-form-mini-date sc-form-due sc-lockable-ctrl" title="' + escapeHtml(meta.labels.due) + '" value="' + (extra.due_date || '') + '" />';

    var initColor = extra.color || '';
    html += '<span class="sc-color-picker-wrap sc-lockable-ctrl' + (initColor ? ' has-custom-color' : '') + (locked ? ' is-color-locked' : '') + '">' +
              '<input type="hidden" name="issue[simple_checklist_items_attributes][' + idx + '][color]" value="' + initColor + '" class="sc-form-color-val" />' +
              '<input type="color" value="' + (initColor || '#00205b') + '" class="sc-form-color-picker" title="' + escapeHtml(meta.labels.color) + '" />' +
              '<button type="button" class="sc-form-color-clear" title="' + escapeHtml(meta.labels.colorClear) + '" style="' + (initColor && !locked ? '' : 'display:none;') + '">&times;</button>' +
            '</span>';

    var bulkCb = '<label class="sc-cb-label sc-cb-label--bulk sc-lockable-ctrl" title="' + escapeHtml(meta.labels.cbBulk) + '"><input type="checkbox" class="sc-bulk-select" /></label>';
    if (locked) {
      row.classList.add('is-template-locked');
      var lockHint = (addItemBtn && addItemBtn.dataset.lockedHint) ? addItemBtn.dataset.lockedHint : 'Template item (read-only)';
      var tplBadgeHtml = (meta.showTemplateLabel && extra.templateName)
        ? '<span class="sc-tpl-row-badge" title="' + escapeHtml(extra.templateName) + '">&#128203; ' + escapeHtml(extra.templateName) + '</span>'
        : '';
      html = bulkCb + html + tplBadgeHtml + '<span class="simple-checklist-form__lock" title="' + lockHint + '">&#128274;</span>';
    } else {
      var upTitle = (addItemBtn && addItemBtn.dataset.labelUp) ? addItemBtn.dataset.labelUp : 'Move up';
      var downTitle = (addItemBtn && addItemBtn.dataset.labelDown) ? addItemBtn.dataset.labelDown : 'Move down';
      html = bulkCb + '<span class="simple-checklist__handle sc-form-handle sc-lockable-ctrl">&#8942;&#8942;</span>' + html +
             '<span class="sc-row-menu-wrap">' +
               '<button type="button" class="sc-form-lock-badge sc-form-lock-btn" title="' + escapeHtml(meta.labels.lockToggle) + '" style="display:none;">&#128274;</button>' +
               '<button type="button" class="sc-row-menu-btn">&#8942;</button>' +
               '<span class="sc-row-menu" style="display:none;">' +
                 '<button type="button" class="sc-row-menu__item sc-row-up">&#8593; ' + escapeHtml(upTitle) + '</button>' +
                 '<button type="button" class="sc-row-menu__item sc-row-down">&#8595; ' + escapeHtml(downTitle) + '</button>' +
                 '<button type="button" class="sc-row-menu__item sc-form-lock-btn">&#128274; ' + escapeHtml(meta.labels.lockShort) + '</button>' +
                 '<button type="button" class="sc-row-menu__item sc-row-menu__item--danger simple-checklist-form__remove">&times; ' + escapeHtml(meta.labels.remove || 'Delete') + '</button>' +
               '</span>' +
             '</span>';
    }

    row.innerHTML = html;
    rowsWrap.appendChild(row);
    reindexFormPositions(rowsWrap);
    applyFormSectionGradients(rowsWrap);
    syncSectionDateConstraints(rowsWrap);
    var textInput = row.querySelector('.simple-checklist-form__input');
    if (textInput) {
      if (subjectVal) textInput.value = subjectVal;
      else if (!locked) textInput.focus();
    }
  }

  function getVisibleFormRows(rowsWrap) {
    return Array.from(rowsWrap.querySelectorAll('.simple-checklist-form__row')).filter(function (r) {
      var d = r.querySelector('.sc-form-destroy');
      return !(d && d.value === '1') && r.style.display !== 'none';
    });
  }

  // Group contiguous rows of the same template into one block; manual rows are single-row blocks
  function getFormBlocks(rowsWrap) {
    var rows = getVisibleFormRows(rowsWrap);
    var blocks = [];
    rows.forEach(function (row) {
      var tid = row.dataset.templateId || null;
      var last = blocks.length > 0 ? blocks[blocks.length - 1] : null;
      if (tid && last && last.templateId === tid) {
        last.rows.push(row);
      } else {
        blocks.push({ templateId: tid, rows: [row] });
      }
    });
    return blocks;
  }

  function syncChipsOrderFromRows(chipsWrap, rowsWrap) {
    if (!chipsWrap || !rowsWrap) return;
    var seen = [];
    getFormBlocks(rowsWrap).forEach(function (b) {
      if (b.templateId && seen.indexOf(b.templateId) === -1) seen.push(b.templateId);
    });
    seen.forEach(function (tid) {
      var chip = chipsWrap.querySelector('.sc-applied-chip[data-template-id="' + tid + '"]');
      if (chip) chipsWrap.appendChild(chip);
    });
  }

  function moveTemplateBlock(rowsWrap, chipsWrap, tid, direction) {
    if (!rowsWrap) return;
    var blocks = getFormBlocks(rowsWrap);
    var idx = blocks.findIndex(function (b) { return b.templateId === String(tid); });
    if (idx === -1) return;

    if (direction === 'up' && idx > 0) {
      var targetAnchor = blocks[idx - 1].rows[0];
      blocks[idx].rows.forEach(function (r) { rowsWrap.insertBefore(r, targetAnchor); });
    } else if (direction === 'down' && idx < blocks.length - 1) {
      var nextBlockRows = blocks[idx + 1].rows;
      var afterAnchor = nextBlockRows[nextBlockRows.length - 1].nextSibling;
      blocks[idx].rows.forEach(function (r) { rowsWrap.insertBefore(r, afterAnchor); });
    }
    syncChipsOrderFromRows(chipsWrap, rowsWrap);
    reindexFormPositions(rowsWrap);
  }

  function moveSingleRow(rowsWrap, row, direction) {
    if (!rowsWrap || !row) return;
    var blocks = getFormBlocks(rowsWrap);
    var idx = blocks.findIndex(function (b) { return b.rows.indexOf(row) !== -1; });
    if (idx === -1) return;

    if (direction === 'up' && idx > 0) {
      var prevAnchor = blocks[idx - 1].rows[0];
      rowsWrap.insertBefore(row, prevAnchor);
    } else if (direction === 'down' && idx < blocks.length - 1) {
      var nextRows = blocks[idx + 1].rows;
      var afterAnchor = nextRows[nextRows.length - 1].nextSibling;
      rowsWrap.insertBefore(row, afterAnchor);
    }
    reindexFormPositions(rowsWrap);
  }

  function addAppliedChip(chipsWrap, tplId, tplLabel) {
    if (!chipsWrap) return;
    chipsWrap.style.display = 'flex';
    var chip = document.createElement('span');
    chip.className = 'sc-applied-chip';
    chip.dataset.templateId = String(tplId);

    var labelSpan = document.createElement('span');
    labelSpan.className = 'sc-applied-chip__label';
    labelSpan.textContent = tplLabel;

    var upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'sc-applied-chip__btn sc-chip-up';
    upBtn.title = chipsWrap.dataset.labelUp || 'Move up';
    upBtn.innerHTML = '&#8593;';

    var downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'sc-applied-chip__btn sc-chip-down';
    downBtn.title = chipsWrap.dataset.labelDown || 'Move down';
    downBtn.innerHTML = '&#8595;';

    var rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'sc-applied-chip__btn sc-chip-remove';
    rmBtn.title = chipsWrap.dataset.labelRemove || 'Remove';
    rmBtn.innerHTML = '&times;';

    chip.appendChild(labelSpan);
    chip.appendChild(upBtn);
    chip.appendChild(downBtn);
    chip.appendChild(rmBtn);
    chipsWrap.appendChild(chip);
  }

  function getSectionGroupRows(rowsWrap, sectionRow) {
    var rows = getVisibleFormRows(rowsWrap);
    var start = rows.indexOf(sectionRow);
    if (start === -1) return [sectionRow];
    var secTplId = sectionRow.dataset.templateId || '';
    var group = [sectionRow];
    for (var i = start + 1; i < rows.length; i++) {
      if (rows[i].classList.contains('is-section')) break;
      if ((rows[i].dataset.templateId || '') !== secTplId) break;
      group.push(rows[i]);
    }
    return group;
  }

  function getParentSectionRow(rowsWrap, row) {
    var rows = getVisibleFormRows(rowsWrap);
    var idx = rows.indexOf(row);
    for (var i = idx - 1; i >= 0; i--) {
      if (rows[i].classList.contains('is-section')) return rows[i];
    }
    return null;
  }

  function getMaxChildDueDate(rowsWrap, sectionRow) {
    var group = getSectionGroupRows(rowsWrap, sectionRow);
    var maxDue = '';
    group.slice(1).forEach(function (child) {
      var d = child.querySelector('.sc-form-due');
      if (d && d.value && (!maxDue || d.value > maxDue)) {
        maxDue = d.value;
      }
    });
    return maxDue;
  }

  function syncSectionDateConstraints(rowsWrap) {
    if (!rowsWrap) return;
    var rows = getVisibleFormRows(rowsWrap);
    var i = 0;
    while (i < rows.length) {
      if (rows[i].classList.contains('is-section')) {
        var sec = rows[i];
        var secDueInp = sec.querySelector('.sc-form-due');
        var secDue = secDueInp ? secDueInp.value : '';
        var maxChild = '';
        var j = i + 1;
        while (j < rows.length && !rows[j].classList.contains('is-section')) {
          var cDueInp = rows[j].querySelector('.sc-form-due');
          if (cDueInp) {
            if (secDue) cDueInp.setAttribute('max', secDue);
            else cDueInp.removeAttribute('max');
            cDueInp.dataset.prevDue = cDueInp.value || '';
            if (cDueInp.value && (!maxChild || cDueInp.value > maxChild)) {
              maxChild = cDueInp.value;
            }
          }
          j++;
        }
        if (secDueInp) {
          if (maxChild) secDueInp.setAttribute('min', maxChild);
          else secDueInp.removeAttribute('min');
          secDueInp.dataset.prevDue = secDue || '';
        }
        i = j;
      } else {
        var dInp = rows[i].querySelector('.sc-form-due');
        if (dInp) {
          dInp.removeAttribute('max');
          dInp.dataset.prevDue = dInp.value || '';
        }
        i++;
      }
    }
  }

  function cascadeFromSection(rowsWrap, sectionRow, fieldClass, newVal, forceOverwrite) {
    if (!newVal) return;
    var group = getSectionGroupRows(rowsWrap, sectionRow);
    group.slice(1).forEach(function (child) {
      var input = child.querySelector('.' + fieldClass);
      if (!input) return;
      if (forceOverwrite || !input.value) {
        input.value = newVal;
      }
    });
  }

  function initIssueFormDelegation() {
    if (document.documentElement.dataset.scFormDelegated === '1') return;
    document.documentElement.dataset.scFormDelegated = '1';

    document.addEventListener('input', function (e) {
      if (e.target.id === 'sc-bulk-color') {
        var cbColor = document.getElementById('sc-bulk-color-enabled');
        if (cbColor) cbColor.checked = true;
        return;
      }
      if (e.target.classList.contains('sc-form-color-picker')) {
        var rowC = e.target.closest('.simple-checklist-form__row');
        if (!rowC) return;
        setRowColor(rowC, e.target.value);
        applyFormSectionGradients(document.getElementById('simple-checklist-form-rows'));
      }
    });

    document.addEventListener('change', function (e) {
      if (e.target.id === 'sc-bulk-color') {
        var cbColor2 = document.getElementById('sc-bulk-color-enabled');
        if (cbColor2) cbColor2.checked = true;
        return;
      }
      if (e.target.classList.contains('sc-form-color-picker')) {
        var rowC2 = e.target.closest('.simple-checklist-form__row');
        if (rowC2) {
          setRowColor(rowC2, e.target.value);
          applyFormSectionGradients(document.getElementById('simple-checklist-form-rows'));
        }
        return;
      }
      if (e.target.classList.contains('sc-form-assignee')) {
        var rowA = e.target.closest('.simple-checklist-form__row');
        var rowsWrapA = document.getElementById('simple-checklist-form-rows');
        if (rowA && rowA.classList.contains('is-section') && rowsWrapA) {
          cascadeFromSection(rowsWrapA, rowA, 'sc-form-assignee', e.target.value, false);
        }
        return;
      }
      if (e.target.classList.contains('sc-form-due')) {
        var rowD = e.target.closest('.simple-checklist-form__row');
        var rowsWrapD = document.getElementById('simple-checklist-form-rows');
        if (!rowD || !rowsWrapD) return;
        var metaD = getFormMeta();
        var newDue = e.target.value;

        if (rowD.classList.contains('is-section')) {
          var maxChild = getMaxChildDueDate(rowsWrapD, rowD);
          if (newDue && maxChild && newDue < maxChild) {
            alert(metaD.messages.sectionBeforeChild.replace('%{date}', maxChild));
            e.target.value = e.target.dataset.prevDue || maxChild;
            syncSectionDateConstraints(rowsWrapD);
            return;
          }
          if (newDue) cascadeFromSection(rowsWrapD, rowD, 'sc-form-due', newDue, false);
          syncSectionDateConstraints(rowsWrapD);
        } else {
          var parentSec = getParentSectionRow(rowsWrapD, rowD);
          var secDueInp = parentSec ? parentSec.querySelector('.sc-form-due') : null;
          var secDue = secDueInp ? secDueInp.value : '';
          if (newDue && secDue && newDue > secDue) {
            alert(metaD.messages.childAfterSection.replace('%{date}', secDue));
            e.target.value = e.target.dataset.prevDue || '';
            syncSectionDateConstraints(rowsWrapD);
            return;
          }
          syncSectionDateConstraints(rowsWrapD);
        }
        return;
      }
      if (e.target.id !== 'simple-checklist-enable-toggle') return;
      var body = document.getElementById('simple-checklist-form-body');
      if (!body) return;
      var enabled = !!e.target.checked;
      body.style.display = enabled ? 'flex' : 'none';
      body.querySelectorAll('input, select, button').forEach(function (el) {
        if (el.tagName === 'OPTION') return;
        el.disabled = !enabled;
      });
    });

    document.addEventListener('click', function (e) {
      var addItemBtn = e.target.closest('#simple-checklist-form-add-item');
      var addSectionBtn = e.target.closest('#simple-checklist-form-add-section');
      var bulkToggleBtn = e.target.closest('#simple-checklist-form-bulk-toggle');
      var bulkApplyBtn = e.target.closest('#sc-bulk-paste-apply');
      var bulkCancelBtn = e.target.closest('#sc-bulk-paste-cancel');
      var bulkAssignBtn = e.target.closest('#sc-bulk-assign-apply');
      var applyTplBtn = e.target.closest('#simple-checklist-form-apply-template');
      var removeBtn = e.target.closest('.simple-checklist-form__remove');
      var rowUp = e.target.closest('.sc-row-up');
      var rowDown = e.target.closest('.sc-row-down');
      var chipUp = e.target.closest('.sc-chip-up');
      var chipDown = e.target.closest('.sc-chip-down');
      var chipRemove = e.target.closest('.sc-chip-remove');

      if (addItemBtn) {
        var rowsWrap = document.getElementById('simple-checklist-form-rows');
        if (rowsWrap) appendFormRow(rowsWrap, addItemBtn, false, '', null);
        return;
      }

      if (addSectionBtn) {
        var rowsWrap2 = document.getElementById('simple-checklist-form-rows');
        var refBtn = document.getElementById('simple-checklist-form-add-item');
        if (rowsWrap2) appendFormRow(rowsWrap2, refBtn, true, '', null);
        return;
      }

      var clearColorBtn = e.target.closest('.sc-form-color-clear');
      if (clearColorBtn) {
        var rowClr = clearColorBtn.closest('.simple-checklist-form__row');
        if (rowClr) {
          setRowColor(rowClr, '');
          applyFormSectionGradients(document.getElementById('simple-checklist-form-rows'));
        }
        return;
      }

      if (bulkAssignBtn) {
        var rowsWrapBA = document.getElementById('simple-checklist-form-rows');
        var assigneeVal = (document.getElementById('sc-bulk-assignee') || {}).value || '';
        var statusVal = (document.getElementById('sc-bulk-status') || {}).value || '';
        var dueVal = (document.getElementById('sc-bulk-due') || {}).value || '';
        var colorEnabled = !!((document.getElementById('sc-bulk-color-enabled') || {}).checked);
        var colorVal = colorEnabled ? ((document.getElementById('sc-bulk-color') || {}).value || '') : '';
        var force = !!((document.getElementById('sc-bulk-force') || {}).checked);
        if (!rowsWrapBA || (!assigneeVal && !dueVal && !statusVal && !colorVal)) return;

        var metaBA = getFormMeta();
        getVisibleFormRows(rowsWrapBA).forEach(function (row) {
          var cb = row.querySelector('.sc-bulk-select');
          if (!cb || !cb.checked) return;

          var targets = row.classList.contains('is-section') ? getSectionGroupRows(rowsWrapBA, row) : [row];
          targets.forEach(function (tRow) {
            if (tRow.classList.contains('is-user-locked')) return;
            if (assigneeVal) {
              var aSel = tRow.querySelector('.sc-form-assignee');
              if (aSel && (force || !aSel.value)) aSel.value = assigneeVal;
            }
            if (statusVal) {
              var sSel = tRow.querySelector('.sc-form-status');
              if (sSel && (force || !sSel.value)) sSel.value = statusVal;
            }
            if (dueVal) {
              var dInp = tRow.querySelector('.sc-form-due');
              if (dInp && (force || !dInp.value)) {
                if (tRow.classList.contains('is-section')) {
                  var maxC = getMaxChildDueDate(rowsWrapBA, tRow);
                  if (!force && maxC && dueVal < maxC) {
                    alert(metaBA.messages.sectionBeforeChild.replace('%{date}', maxC));
                  } else {
                    dInp.value = dueVal;
                  }
                } else {
                  var pSec = getParentSectionRow(rowsWrapBA, tRow);
                  var pDue = pSec && pSec.querySelector('.sc-form-due') ? pSec.querySelector('.sc-form-due').value : '';
                  if (pDue && dueVal > pDue) {
                    alert(metaBA.messages.childAfterSection.replace('%{date}', pDue));
                  } else {
                    dInp.value = dueVal;
                  }
                }
              }
            }
            if (colorVal && !tRow.classList.contains('is-template-locked')) {
              var cValInp = tRow.querySelector('.sc-form-color-val');
              if (cValInp && (force || !cValInp.value)) {
                setRowColor(tRow, colorVal);
              }
            }
          });
          cb.checked = false;
        });
        applyFormSectionGradients(rowsWrapBA);
        syncSectionDateConstraints(rowsWrapBA);
        return;
      }

      if (bulkToggleBtn) {
        var box = document.getElementById('sc-bulk-paste-box');
        var ta = document.getElementById('sc-bulk-paste-text');
        if (box) {
          var vis = box.style.display !== 'none';
          box.style.display = vis ? 'none' : 'flex';
          if (!vis && ta) ta.focus();
        }
        return;
      }

      if (bulkCancelBtn) {
        var box2 = document.getElementById('sc-bulk-paste-box');
        if (box2) box2.style.display = 'none';
        return;
      }

      if (bulkApplyBtn) {
        var ta2 = document.getElementById('sc-bulk-paste-text');
        var box3 = document.getElementById('sc-bulk-paste-box');
        var rowsWrapB = document.getElementById('simple-checklist-form-rows');
        var refBtnB = document.getElementById('simple-checklist-form-add-item');
        if (!ta2 || !rowsWrapB) return;
        ta2.value.split(/\r?\n/).forEach(function (raw) {
          var line = raw.trim();
          if (!line) return;
          var color = '';
          var cm = line.match(/\s*\[(#[0-9a-fA-F]{6})\]\s*$/);
          if (cm) { color = cm[1]; line = line.replace(/\s*\[#[0-9a-fA-F]{6}\]\s*$/, '').trim(); }
          if (!line) return;
          if (/^(##|--)\s+/.test(line)) {
            appendFormRow(rowsWrapB, refBtnB, true, line.replace(/^(##|--)\s+/, '').trim(), null, { color: color });
          } else if (/^[!*]\s+/.test(line)) {
            appendFormRow(rowsWrapB, refBtnB, false, line.replace(/^[!*]\s+/, '').trim(), null, { is_required: true, color: color });
          } else {
            appendFormRow(rowsWrapB, refBtnB, false, line, null, { color: color });
          }
        });
        ta2.value = '';
        if (box3) box3.style.display = 'none';
        return;
      }

      if (applyTplBtn) {
        var sel = document.getElementById('simple-checklist-form-template-select');
        var rowsWrap3 = document.getElementById('simple-checklist-form-rows');
        var chipsWrap = document.getElementById('sc-applied-templates');
        var refBtn2 = document.getElementById('simple-checklist-form-add-item');
        if (!sel || !sel.value || !rowsWrap3) return;
        var opt = sel.options[sel.selectedIndex];
        if (!opt || opt.disabled || !opt.dataset.items) return;

        var tplId = sel.value;
        var tplLabel = opt.textContent.trim();
        try {
          var parsed = JSON.parse(opt.dataset.items);
          parsed.forEach(function (entry) {
            appendFormRow(rowsWrap3, refBtn2, !!entry.is_section, entry.subject || '', tplId, {
              is_required: !!entry.is_required,
              color: entry.color || '',
              templateName: tplLabel
            });
          });
          opt.disabled = true;
          addAppliedChip(chipsWrap, tplId, tplLabel);
          var hint = document.querySelector('.simple-checklist-form__default-hint');
          if (hint) hint.style.display = 'none';
          sel.value = '';
        } catch (err) {
          alert(err.message);
        }
        return;
      }

      if (rowUp || rowDown) {
        var mRow = e.target.closest('.simple-checklist-form__row');
        var rowsWrapM = document.getElementById('simple-checklist-form-rows');
        var chipsWrapM = document.getElementById('sc-applied-templates');
        moveSingleRow(rowsWrapM, mRow, rowUp ? 'up' : 'down');
        syncChipsOrderFromRows(chipsWrapM, rowsWrapM);
        applyFormSectionGradients(rowsWrapM);
        return;
      }

      if (chipUp || chipDown) {
        var chip = e.target.closest('.sc-applied-chip');
        var chipsWrap2 = document.getElementById('sc-applied-templates');
        var rowsWrap4 = document.getElementById('simple-checklist-form-rows');
        if (!chip || !rowsWrap4) return;
        moveTemplateBlock(rowsWrap4, chipsWrap2, chip.dataset.templateId, chipUp ? 'up' : 'down');
        applyFormSectionGradients(rowsWrap4);
        return;
      }

      if (chipRemove) {
        var chip2 = e.target.closest('.sc-applied-chip');
        var chipsWrap3 = document.getElementById('sc-applied-templates');
        var rowsWrap5 = document.getElementById('simple-checklist-form-rows');
        var sel2 = document.getElementById('simple-checklist-form-template-select');
        if (!chip2) return;
        var tid = chip2.dataset.templateId;
        if (rowsWrap5) {
          rowsWrap5.querySelectorAll('.simple-checklist-form__row[data-template-id="' + tid + '"]').forEach(function (r) {
            r.remove();
          });
          reindexFormPositions(rowsWrap5);
        }
        if (sel2) {
          var opt2 = sel2.querySelector('option[value="' + tid + '"]');
          if (opt2) opt2.disabled = false;
        }
        chip2.remove();
        if (chipsWrap3 && !chipsWrap3.querySelector('.sc-applied-chip')) {
          chipsWrap3.style.display = 'none';
        }
        return;
      }

      var menuBtn = e.target.closest('.sc-row-menu-btn');
      if (menuBtn) {
        var menuWrap = menuBtn.closest('.sc-row-menu-wrap');
        var menu = menuWrap ? menuWrap.querySelector('.sc-row-menu') : null;
        var wasOpen = menu && menu.style.display !== 'none';
        document.querySelectorAll('#simple-checklist-form-rows .sc-row-menu').forEach(function (m) {
          m.style.display = 'none';
        });
        if (menu && !wasOpen) menu.style.display = 'flex';
        return;
      }

      if (!e.target.closest('.sc-row-menu-wrap')) {
        document.querySelectorAll('#simple-checklist-form-rows .sc-row-menu').forEach(function (m) {
          m.style.display = 'none';
        });
      }

      function applyRowUserLockState(targetRow, lockedState, metaObj) {
        if (!targetRow || targetRow.classList.contains('is-template-locked')) return;
        var lv = targetRow.querySelector('.sc-form-lock-val');
        var si = targetRow.querySelector('.simple-checklist-form__input');
        var isPersistedSec = targetRow.dataset.sectionPersisted === '1';
        if (lv) lv.value = lockedState ? '1' : '0';
        targetRow.classList.toggle('is-user-locked', lockedState);
        if (si) {
          var ro = lockedState || isPersistedSec;
          si.readOnly = ro;
          si.classList.toggle('is-readonly', ro);
        }
        var cw = targetRow.querySelector('.sc-color-picker-wrap');
        if (cw) cw.classList.toggle('is-color-locked', lockedState);
        var bb = targetRow.querySelector('.sc-form-lock-badge');
        if (bb) {
          bb.classList.toggle('is-user-locked', lockedState);
          bb.style.display = lockedState ? '' : 'none';
        }
        var mlb = targetRow.querySelector('.sc-row-menu .sc-form-lock-btn');
        if (mlb) {
          mlb.classList.toggle('is-user-locked', lockedState);
          mlb.innerHTML = (lockedState ? '&#128275; ' : '&#128274; ') + escapeHtml(lockedState ? metaObj.labels.unlockShort : metaObj.labels.lockShort);
        }
      }

      var lockBtn = e.target.closest('.sc-form-lock-btn');
      if (lockBtn) {
        var lRow = lockBtn.closest('.simple-checklist-form__row');
        var rowsWrapL = document.getElementById('simple-checklist-form-rows');
        if (!lRow) return;
        var metaL = getFormMeta();
        var lockVal = lRow.querySelector('.sc-form-lock-val');
        var nowLocked = !(lockVal && lockVal.value === '1');

        // Prevent unlocking a child item while its parent section is locked
        if (!nowLocked && !lRow.classList.contains('is-section') && rowsWrapL) {
          var pSecL = getParentSectionRow(rowsWrapL, lRow);
          if (pSecL && pSecL.classList.contains('is-user-locked')) {
            var lMenu0 = lRow.querySelector('.sc-row-menu');
            if (lMenu0) lMenu0.style.display = 'none';
            return;
          }
        }

        if (lRow.classList.contains('is-section') && rowsWrapL) {
          getSectionGroupRows(rowsWrapL, lRow).forEach(function (gRow) {
            applyRowUserLockState(gRow, nowLocked, metaL);
          });
        } else {
          applyRowUserLockState(lRow, nowLocked, metaL);
        }
        var lMenu = lRow.querySelector('.sc-row-menu');
        if (lMenu) lMenu.style.display = 'none';
        return;
      }

      if (removeBtn) {
        var row = removeBtn.closest('.simple-checklist-form__row');
        var rowsWrap6 = document.getElementById('simple-checklist-form-rows');
        if (!row) return;
        var lockValR = row.querySelector('.sc-form-lock-val');
        if (lockValR && lockValR.value === '1') return;
        var rMenu = row.querySelector('.sc-row-menu');
        if (rMenu) rMenu.style.display = 'none';
        var metaR = getFormMeta();
        var subjTxt = ((row.querySelector('.simple-checklist-form__input') || {}).value || '').trim();
        var confirmMsg = subjTxt
          ? metaR.messages.confirmDeleteNamed.replace('%{subject}', subjTxt)
          : metaR.messages.confirmDelete;
        if (!confirm(confirmMsg)) return;
        var destroyInput = row.querySelector('.sc-form-destroy');
        var hasId = row.querySelector('input[name$="[id]"]');
        if (hasId && destroyInput) {
          destroyInput.value = '1';
          row.style.display = 'none';
        } else {
          row.remove();
        }
        reindexFormPositions(rowsWrap6);
      }
    });

    // Pointer-based Group Drag & Drop via handle (⋮⋮) with live blue drop-indicator line
    // Immune to Redmine's native form file-drop zone and input selection quirks
    var draggedFormRow = null;
    var draggedGroup = [];
    var dropIndicator = null;
    var dropTargetRef = null;

    function ensureDropIndicator() {
      if (!dropIndicator) {
        dropIndicator = document.createElement('span');
        dropIndicator.className = 'sc-drop-indicator';
      }
      return dropIndicator;
    }

    function cleanupFormDrag() {
      draggedGroup.forEach(function (r) { r.classList.remove('is-dragging'); });
      if (dropIndicator && dropIndicator.parentNode) {
        dropIndicator.parentNode.removeChild(dropIndicator);
      }
      document.body.classList.remove('sc-is-dragging-row');
      draggedFormRow = null;
      draggedGroup = [];
      dropTargetRef = null;
    }

    document.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var handle = e.target && e.target.closest ? e.target.closest('#simple-checklist-form-rows .sc-form-handle') : null;
      if (!handle) return;
      var row = handle.closest('.simple-checklist-form__row:not(.is-template-locked):not(.is-user-locked)');
      if (!row) return;
      var rowsWrapS = document.getElementById('simple-checklist-form-rows');
      if (!rowsWrapS) return;

      e.preventDefault();
      draggedFormRow = row;
      draggedGroup = row.classList.contains('is-section') ? getSectionGroupRows(rowsWrapS, row) : [row];
      draggedGroup.forEach(function (r) { r.classList.add('is-dragging'); });
      document.body.classList.add('sc-is-dragging-row');
    });

    document.addEventListener('pointermove', function (e) {
      if (!draggedFormRow || draggedGroup.length === 0) return;
      var rowsWrapM = document.getElementById('simple-checklist-form-rows');
      if (!rowsWrapM) return;

      var visible = getVisibleFormRows(rowsWrapM).filter(function (r) {
        return draggedGroup.indexOf(r) === -1;
      });
      if (visible.length === 0) return;

      var refNode = null;
      for (var i = 0; i < visible.length; i++) {
        var r = visible[i];
        var rect = r.getBoundingClientRect();
        var midY = rect.top + rect.height / 2;
        if (e.clientY < midY) {
          refNode = r;
          break;
        }
      }

      // Never allow dropping INSIDE a locked template block: snap before or after the whole block
      if (refNode && refNode.dataset.templateId) {
        var tid = refNode.dataset.templateId;
        var tplRows = visible.filter(function (vr) { return vr.dataset.templateId === tid; });
        if (tplRows.length > 0 && refNode !== tplRows[0]) {
          var firstRect = tplRows[0].getBoundingClientRect();
          var lastRect = tplRows[tplRows.length - 1].getBoundingClientRect();
          var blockMidY = (firstRect.top + lastRect.bottom) / 2;
          refNode = (e.clientY < blockMidY) ? tplRows[0] : tplRows[tplRows.length - 1].nextElementSibling;
        }
      }

      // Never allow dropping INSIDE a user-locked section or between contiguous user-locked items
      if (refNode) {
        var lockedParentSec = !refNode.classList.contains('is-section') ? getParentSectionRow(rowsWrapM, refNode) : null;
        if (lockedParentSec && lockedParentSec.classList.contains('is-user-locked')) {
          var lGrp = getSectionGroupRows(rowsWrapM, lockedParentSec);
          var lFirstR = lGrp[0].getBoundingClientRect();
          var lLastR = lGrp[lGrp.length - 1].getBoundingClientRect();
          refNode = (e.clientY < (lFirstR.top + lLastR.bottom) / 2) ? lGrp[0] : lGrp[lGrp.length - 1].nextElementSibling;
        } else if (refNode.classList.contains('is-user-locked')) {
          var refIdx = visible.indexOf(refNode);
          if (refIdx > 0 && visible[refIdx - 1].classList.contains('is-user-locked')) {
            var bStart = refIdx;
            while (bStart > 0 && visible[bStart - 1].classList.contains('is-user-locked')) bStart--;
            var bEnd = refIdx;
            while (bEnd + 1 < visible.length && visible[bEnd + 1].classList.contains('is-user-locked')) bEnd++;
            var bFirstR = visible[bStart].getBoundingClientRect();
            var bLastR = visible[bEnd].getBoundingClientRect();
            refNode = (e.clientY < (bFirstR.top + bLastR.bottom) / 2) ? visible[bStart] : visible[bEnd].nextElementSibling;
          }
        }
      }

      // When dragging a section, avoid splitting another section's children
      if (draggedFormRow.classList.contains('is-section') && refNode && !refNode.classList.contains('is-section') && !refNode.dataset.templateId) {
        var parentSec = getParentSectionRow(rowsWrapM, refNode);
        if (parentSec && draggedGroup.indexOf(parentSec) === -1) {
          var grp = getSectionGroupRows(rowsWrapM, parentSec);
          refNode = grp[grp.length - 1].nextElementSibling;
        }
      }

      dropTargetRef = refNode;
      var ind = ensureDropIndicator();
      if (refNode && refNode.parentNode === rowsWrapM) {
        rowsWrapM.insertBefore(ind, refNode);
      } else {
        rowsWrapM.appendChild(ind);
      }
    });

    document.addEventListener('pointerup', function () {
      if (!draggedFormRow || draggedGroup.length === 0) return;
      var rowsWrapD = document.getElementById('simple-checklist-form-rows');
      if (rowsWrapD && dropIndicator && dropIndicator.parentNode === rowsWrapD) {
        draggedGroup.forEach(function (r) {
          rowsWrapD.insertBefore(r, dropIndicator);
        });
        dropIndicator.parentNode.removeChild(dropIndicator);
        reindexFormPositions(rowsWrapD);
        applyFormSectionGradients(rowsWrapD);
        syncSectionDateConstraints(rowsWrapD);
      }
      cleanupFormDrag();
    });

    document.addEventListener('pointercancel', cleanupFormDrag);

    var initRowsWrap = document.getElementById('simple-checklist-form-rows');
    applyFormSectionGradients(initRowsWrap);
    syncSectionDateConstraints(initRowsWrap);
  }

  function initSettingsCategories() {
    var box = document.getElementById('sc-categories-manager');
    if (!box || box.dataset.scInit === '1') return;
    box.dataset.scInit = '1';

    var input = document.getElementById('sc-new-category-name');
    var btn = document.getElementById('sc-add-category-btn');
    var url = box.dataset.createUrl;

    function addCategory() {
      var name = input ? input.value.trim() : '';
      if (!name) { if (input) input.focus(); return; }
      btn.disabled = true;
      requestJson(url, 'POST', { simple_checklist_template_category: { name: name } }).then(function () {
        window.location.reload();
      }).catch(function (err) {
        alert(err.message);
        btn.disabled = false;
      });
    }

    if (btn) btn.addEventListener('click', addCategory);
    if (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          addCategory();
        }
      });
    }
  }

  function initSettingsStatuses() {
    var box = document.getElementById('sc-statuses-manager');
    if (!box || box.dataset.scInit === '1') return;
    box.dataset.scInit = '1';

    var nameInput = document.getElementById('sc-new-status-name');
    var colorInput = document.getElementById('sc-new-status-color');
    var closedInput = document.getElementById('sc-new-status-closed');
    var btn = document.getElementById('sc-add-status-btn');
    var url = box.dataset.createUrl;

    function addStatus() {
      var name = nameInput ? nameInput.value.trim() : '';
      if (!name) { if (nameInput) nameInput.focus(); return; }
      btn.disabled = true;
      requestJson(url, 'POST', {
        simple_checklist_status: {
          name: name,
          color: colorInput ? colorInput.value : '#00205b',
          is_closed: closedInput && closedInput.checked ? 1 : 0
        }
      }).then(function () {
        window.location.reload();
      }).catch(function (err) {
        alert(err.message);
        btn.disabled = false;
      });
    }

    if (btn) btn.addEventListener('click', addStatus);
    if (nameInput) {
      nameInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          addStatus();
        }
      });
    }
  }

  function initGanttOptionCheckbox() {
    var ganttInput = document.querySelector('form#query_form input[name="gantt"]');
    if (!ganttInput) return;
    var optionsFs = document.getElementById('options');
    if (!optionsFs || document.getElementById('sc-gantt-show-checklists')) return;

    var params = new URLSearchParams(window.location.search);
    var checked = params.get('show_checklists') !== '0';
    var metaLabel = document.querySelector('meta[name="sc-gantt-show-checklists-label"]');
    var labelText = metaLabel ? metaLabel.getAttribute('content') : 'Checklists';

    var container = optionsFs.querySelector('fieldset, table, div');
    if (!container) return;
    var wrap = document.createElement('label');
    wrap.className = 'sc-gantt-opt-label';
    wrap.style.marginLeft = '12px';
    wrap.innerHTML = '<input type="hidden" name="show_checklists" value="0" />' +
                     '<input type="checkbox" id="sc-gantt-show-checklists" name="show_checklists" value="1"' +
                     (checked ? ' checked="checked"' : '') + ' /> ' + escapeHtml(labelText);
    container.appendChild(wrap);
  }

  function initTemplateEditor() {
    var editor = document.getElementById('sc-tpl-editor');
    if (!editor || editor.dataset.scInit === '1') return;
    editor.dataset.scInit = '1';

    var rowsWrap = document.getElementById('sc-tpl-editor-rows');
    var rawWrap = document.getElementById('sc-tpl-raw-wrap');
    var rawTextarea = document.getElementById('sc-tpl-raw-textarea');
    var modeBtn = document.getElementById('sc-tpl-mode-toggle');
    var bulkBox = document.getElementById('sc-tpl-bulk-box');
    var bulkText = document.getElementById('sc-tpl-bulk-text');
    var isTextMode = false;

    function applyTplGradients() {
      var curColor = '';
      rowsWrap.querySelectorAll('.sc-tpl-editor__row').forEach(function (row) {
        var isSec = row.dataset.isSection === '1';
        var valInp = row.querySelector('.sc-form-color-val');
        var own = valInp ? valInp.value : '';
        var eff = '';
        if (isSec) {
          curColor = own;
          eff = own;
          row.classList.remove('inherits-section-color');
        } else {
          eff = own || curColor;
          row.classList.toggle('inherits-section-color', !own && !!curColor);
        }
        if (eff) {
          row.classList.add('has-color');
          row.style.setProperty('--sc-item-color', eff);
        } else {
          row.classList.remove('has-color');
          row.style.removeProperty('--sc-item-color');
        }
      });
    }

    function serializeRowsToTextarea() {
      if (!rawTextarea) return;
      var lines = [];
      rowsWrap.querySelectorAll('.sc-tpl-editor__row').forEach(function (row) {
        var inp = row.querySelector('.sc-tpl-editor__input');
        var subj = inp ? inp.value.trim() : '';
        if (!subj) return;
        var isSec = row.dataset.isSection === '1';
        var reqCb = row.querySelector('.sc-tpl-req');
        var isReq = !isSec && reqCb && reqCb.checked;
        var colInp = row.querySelector('.sc-form-color-val');
        var col = colInp ? colInp.value.trim() : '';
        var line = isSec ? ('## ' + subj) : (isReq ? ('! ' + subj) : subj);
        if (col) line += ' [' + col + ']';
        lines.push(line);
      });
      rawTextarea.value = lines.join('\n');
    }

    function createTplRow(isSec, subject, isReq, color) {
      var row = document.createElement('span');
      row.className = 'sc-tpl-editor__row' + (isSec ? ' is-section' : '') + (color ? ' has-color' : '');
      row.draggable = true;
      row.dataset.isSection = isSec ? '1' : '0';
      if (color) row.style.setProperty('--sc-item-color', color);

      var maxLen = isSec ? (editor.dataset.maxSectionLength || '512') : (editor.dataset.maxItemLength || '512');
      var ph = isSec ? (editor.dataset.placeholderSection || 'Section...') : (editor.dataset.placeholderItem || 'Item...');
      var leftPart = isSec
        ? '<span class="simple-checklist-form__badge">' + escapeHtml(editor.dataset.labelSection || 'Section') + '</span>'
        : '<label class="sc-cb-label sc-form-req-label" title="' + escapeHtml(editor.dataset.labelRequired || 'Required') + '">' +
            '<input type="checkbox" class="sc-tpl-req"' + (isReq ? ' checked="checked"' : '') + ' />' +
            '<span class="sc-cb-icon sc-cb-icon--req">!</span>' +
          '</label>';

      row.innerHTML =
        '<span class="simple-checklist__handle sc-tpl-handle">&#8942;&#8942;</span>' +
        leftPart +
        '<input type="text" class="sc-tpl-editor__input" maxlength="' + maxLen + '" placeholder="' + escapeHtml(ph) + '" />' +
        '<span class="sc-color-picker-wrap' + (color ? ' has-custom-color' : '') + '">' +
          '<input type="hidden" class="sc-form-color-val" value="' + escapeHtml(color || '') + '" />' +
          '<input type="color" class="sc-form-color-picker" value="' + escapeHtml(color || '#00205b') + '" title="' + escapeHtml(editor.dataset.labelColor || 'Color') + '" />' +
          '<button type="button" class="sc-form-color-clear" title="' + escapeHtml(editor.dataset.labelColorClear || 'Reset') + '" style="' + (color ? '' : 'display:none;') + '">&times;</button>' +
        '</span>' +
        '<span class="sc-row-menu-wrap">' +
          '<button type="button" class="sc-row-menu-btn">&#8942;</button>' +
          '<span class="sc-row-menu" style="display:none;">' +
            '<button type="button" class="sc-row-menu__item sc-tpl-row-up">&#8593; ' + escapeHtml(editor.dataset.labelUp || 'Up') + '</button>' +
            '<button type="button" class="sc-row-menu__item sc-tpl-row-down">&#8595; ' + escapeHtml(editor.dataset.labelDown || 'Down') + '</button>' +
            '<button type="button" class="sc-row-menu__item sc-row-menu__item--danger sc-tpl-row-del">&times; ' + escapeHtml(editor.dataset.labelDelete || 'Delete') + '</button>' +
          '</span>' +
        '</span>';

      var inp = row.querySelector('.sc-tpl-editor__input');
      if (inp && subject) inp.value = subject;
      return row;
    }

    function parseTextLinesIntoRows(text, replaceAll) {
      if (replaceAll) rowsWrap.innerHTML = '';
      (text || '').split(/\r?\n/).forEach(function (rawLine) {
        var line = rawLine.trim();
        if (!line) return;
        var color = '';
        var cm = line.match(/\s*\[(#[0-9a-fA-F]{6})\]\s*$/);
        if (cm) {
          color = cm[1];
          line = line.replace(/\s*\[(#[0-9a-fA-F]{6})\]\s*$/, '').trim();
        }
        var isSec = /^(##|--)\s+/.test(line);
        var isReq = false;
        if (isSec) {
          line = line.replace(/^(##|--)\s+/, '').trim();
        } else if (/^[!*]\s+/.test(line)) {
          isReq = true;
          line = line.replace(/^[!*]\s+/, '').trim();
        }
        if (line) rowsWrap.appendChild(createTplRow(isSec, line, isReq, color));
      });
      applyTplGradients();
      serializeRowsToTextarea();
    }

    function getTplGroup(row) {
      var all = Array.from(rowsWrap.querySelectorAll('.sc-tpl-editor__row'));
      var idx = all.indexOf(row);
      if (idx === -1) return [row];
      if (row.dataset.isSection !== '1') return [row];
      var grp = [row];
      for (var k = idx + 1; k < all.length; k++) {
        if (all[k].dataset.isSection === '1') break;
        grp.push(all[k]);
      }
      return grp;
    }

    editor.addEventListener('click', function (e) {
      if (e.target.closest('#sc-tpl-add-item')) {
        var r = createTplRow(false, '', false, '');
        rowsWrap.appendChild(r);
        applyTplGradients();
        r.querySelector('.sc-tpl-editor__input').focus();
        return;
      }
      if (e.target.closest('#sc-tpl-add-section')) {
        var rs = createTplRow(true, '', false, '');
        rowsWrap.appendChild(rs);
        applyTplGradients();
        rs.querySelector('.sc-tpl-editor__input').focus();
        return;
      }
      if (e.target.closest('#sc-tpl-bulk-toggle')) {
        if (bulkBox) bulkBox.style.display = (bulkBox.style.display === 'none') ? 'flex' : 'none';
        if (bulkBox && bulkBox.style.display !== 'none' && bulkText) bulkText.focus();
        return;
      }
      if (e.target.closest('#sc-tpl-bulk-cancel')) {
        if (bulkBox) bulkBox.style.display = 'none';
        return;
      }
      if (e.target.closest('#sc-tpl-bulk-apply')) {
        if (bulkText && bulkText.value.trim()) {
          parseTextLinesIntoRows(bulkText.value, false);
          bulkText.value = '';
        }
        if (bulkBox) bulkBox.style.display = 'none';
        return;
      }
      if (e.target.closest('#sc-tpl-mode-toggle')) {
        isTextMode = !isTextMode;
        if (isTextMode) {
          serializeRowsToTextarea();
          rowsWrap.style.display = 'none';
          if (rawWrap) rawWrap.style.display = 'block';
          if (modeBtn) modeBtn.textContent = editor.dataset.labelVisualMode || 'Visual editor';
        } else {
          parseTextLinesIntoRows(rawTextarea ? rawTextarea.value : '', true);
          rowsWrap.style.display = 'flex';
          if (rawWrap) rawWrap.style.display = 'none';
          if (modeBtn) modeBtn.textContent = editor.dataset.labelTextMode || 'Text mode';
        }
        return;
      }

      var menuBtn = e.target.closest('.sc-row-menu-btn');
      if (menuBtn) {
        var menu = menuBtn.closest('.sc-row-menu-wrap').querySelector('.sc-row-menu');
        var wasOpen = menu && menu.style.display !== 'none';
        editor.querySelectorAll('.sc-row-menu').forEach(function (m) { m.style.display = 'none'; });
        if (menu && !wasOpen) menu.style.display = 'flex';
        return;
      }
      if (!e.target.closest('.sc-row-menu-wrap')) {
        editor.querySelectorAll('.sc-row-menu').forEach(function (m) { m.style.display = 'none'; });
      }

      var clrBtn = e.target.closest('.sc-form-color-clear');
      if (clrBtn) {
        var rowC = clrBtn.closest('.sc-tpl-editor__row');
        if (rowC) {
          setRowColor(rowC, '');
          applyTplGradients();
          serializeRowsToTextarea();
        }
        return;
      }

      var upBtn = e.target.closest('.sc-tpl-row-up');
      var dnBtn = e.target.closest('.sc-tpl-row-down');
      if (upBtn || dnBtn) {
        var mRow = e.target.closest('.sc-tpl-editor__row');
        var grp = getTplGroup(mRow);
        if (upBtn) {
          var prev = grp[0].previousElementSibling;
          if (prev) {
            if (mRow.dataset.isSection === '1') {
              while (prev && prev.dataset.isSection !== '1' && prev.previousElementSibling) prev = prev.previousElementSibling;
            }
            grp.forEach(function (g) { rowsWrap.insertBefore(g, prev); });
          }
        } else {
          var after = grp[grp.length - 1].nextElementSibling;
          if (after) {
            var targetAfter = mRow.dataset.isSection === '1' ? getTplGroup(after).slice(-1)[0].nextElementSibling : after.nextElementSibling;
            grp.forEach(function (g) { rowsWrap.insertBefore(g, targetAfter); });
          }
        }
        editor.querySelectorAll('.sc-row-menu').forEach(function (m) { m.style.display = 'none'; });
        applyTplGradients();
        serializeRowsToTextarea();
        return;
      }

      var delBtn = e.target.closest('.sc-tpl-row-del');
      if (delBtn) {
        var dRow = delBtn.closest('.sc-tpl-editor__row');
        if (!dRow) return;
        var subj = ((dRow.querySelector('.sc-tpl-editor__input') || {}).value || '').trim();
        var msg = subj
          ? (editor.dataset.msgConfirmDeleteNamed || 'Delete "%{subject}"?').replace('%{subject}', subj)
          : (editor.dataset.msgConfirmDelete || 'Delete this item?');
        if (!confirm(msg)) return;
        dRow.remove();
        applyTplGradients();
        serializeRowsToTextarea();
      }
    });

    editor.addEventListener('input', function (e) {
      if (e.target.classList.contains('sc-form-color-picker')) {
        var rowP = e.target.closest('.sc-tpl-editor__row');
        if (rowP) {
          setRowColor(rowP, e.target.value);
          applyTplGradients();
        }
      }
      if (!isTextMode) serializeRowsToTextarea();
    });

    editor.addEventListener('change', function () {
      if (!isTextMode) serializeRowsToTextarea();
    });

    var draggedTplGroup = [];
    rowsWrap.addEventListener('dragstart', function (e) {
      var r = e.target.closest('.sc-tpl-editor__row');
      if (!r) return;
      draggedTplGroup = getTplGroup(r);
      draggedTplGroup.forEach(function (g) { g.classList.add('is-dragging'); });
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', 'sc-tpl-row');
    });
    rowsWrap.addEventListener('dragend', function () {
      draggedTplGroup.forEach(function (g) { g.classList.remove('is-dragging'); });
      rowsWrap.querySelectorAll('.is-drag-over').forEach(function (el) { el.classList.remove('is-drag-over'); });
      draggedTplGroup = [];
    });
    rowsWrap.addEventListener('dragover', function (e) {
      if (!draggedTplGroup.length) return;
      var target = e.target.closest('.sc-tpl-editor__row');
      if (!target || draggedTplGroup.indexOf(target) !== -1) return;
      e.preventDefault();
      rowsWrap.querySelectorAll('.is-drag-over').forEach(function (el) { el.classList.remove('is-drag-over'); });
      target.classList.add('is-drag-over');
    });
    rowsWrap.addEventListener('drop', function (e) {
      if (!draggedTplGroup.length) return;
      var target = e.target.closest('.sc-tpl-editor__row');
      if (!target || draggedTplGroup.indexOf(target) !== -1) return;
      e.preventDefault();
      var rect = target.getBoundingClientRect();
      var refNode = (e.clientY > rect.top + rect.height / 2) ? target.nextElementSibling : target;
      draggedTplGroup.forEach(function (g) { rowsWrap.insertBefore(g, refNode); });
      applyTplGradients();
      serializeRowsToTextarea();
    });

    var parentForm = editor.closest('form');
    if (parentForm) {
      parentForm.addEventListener('submit', function () {
        if (!isTextMode) serializeRowsToTextarea();
      });
    }

    applyTplGradients();
  }

  function boot() {
    initShowPanel();
    initIssueFormDelegation();
    initSettingsCategories();
    initSettingsStatuses();
    initGanttOptionCheckbox();
    initTemplateEditor();
  }

  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})();
