# frozen_string_literal: true

module SimpleChecklists
  class Hooks < Redmine::Hook::ViewListener
    def view_layouts_base_html_head(_context = {})
      meta = tag(:meta, name: 'sc-gantt-show-checklists-label', content: l(:label_simple_checklist_gantt_show))
      meta +
        stylesheet_link_tag('simple_checklists', plugin: 'simple_checklists') +
        javascript_include_tag('simple_checklists', plugin: 'simple_checklists', defer: true)
    end

    def view_issues_show_description_bottom(context = {})
      issue = context[:issue]
      return '' unless issue&.project&.module_enabled?(:simple_checklists)
      return '' unless issue.simple_checklist_items.exists?

      user = User.current
      can_view = user.allowed_to?(:view_checklists, issue.project) ||
                 user.allowed_to?(:done_checklists, issue.project) ||
                 user.allowed_to?(:comment_checklists, issue.project) ||
                 user.allowed_to?(:attach_checklist_files, issue.project) ||
                 user.allowed_to?(:edit_checklists, issue.project)
      return '' unless can_view

      context[:controller].send(
        :render_to_string,
        partial: 'simple_checklists/issue_show',
        locals: {
          issue: issue,
          can_done: user.allowed_to?(:done_checklists, issue.project) || user.allowed_to?(:edit_checklists, issue.project),
          can_comment: user.allowed_to?(:comment_checklists, issue.project),
          can_attach: user.allowed_to?(:attach_checklist_files, issue.project),
          can_edit: user.allowed_to?(:edit_checklists, issue.project),
          can_convert_subtask: user.allowed_to?(:edit_checklists, issue.project) &&
                               user.allowed_to?(:add_issues, issue.project) &&
                               user.allowed_to?(:manage_subtasks, issue.project),
          can_save_project_template: user.allowed_to?(:manage_checklist_templates, issue.project),
          can_save_public_template: user.admin?
        }
      )
    end

    def view_issues_form_details_bottom(context = {})
      issue = context[:issue]
      return '' unless issue&.project&.module_enabled?(:simple_checklists)
      return '' unless User.current.allowed_to?(:edit_checklists, issue.project)

      context[:controller].send(
        :render_to_string,
        partial: 'simple_checklists/issue_form',
        locals: { issue: issue, form: context[:form] }
      )
    end

    # RedmineUP Agile Kanban card hook (safe no-op if redmine_agile is not installed)
    def view_agile_board_issues_card_bottom(context = {})
      issue = context[:issue]
      return '' unless issue&.project&.module_enabled?(:simple_checklists)
      return '' unless User.current.allowed_to?(:view_checklists, issue.project)

      total = issue.checklist_total_count
      return '' if total.zero?

      done = issue.checklist_done_count
      css_class = done == total ? 'simple-checklist-badge is-complete' : 'simple-checklist-badge'
      content_tag(:div, content_tag(:span, "✓ #{done}/#{total}", class: css_class), class: 'sc-agile-checklist-wrap')
    end
  end
end
