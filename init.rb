# frozen_string_literal: true

Redmine::Plugin.register :simple_checklists do
  name 'Simple Checklists'
  author 'Ihor Poliakov'
  description 'Native Redmine 7.0+ Checklists PRO plugin with sections, drag & drop, progress sync, close guard, history, templates, filters, and REST API'
  version '3.6.0'
  url 'https://github.com/sarkan20/simple_checklists'
  requires_redmine version_or_higher: '6.0.0'

  settings default: {
    'issue_done_ratio' => '0',
    'block_issue_closing' => '0',
    'save_log' => '1',
    'shift_dates_with_issue' => '1',
    'enforce_issue_due_date' => '0',
    'show_template_label' => '1',
    'require_comment_on_edit' => '1',
    'max_file_size_kb' => '1024',
    'max_item_length' => '512',
    'max_section_length' => '512',
    'comments_per_page' => '6',
    'files_per_page' => '6'
  }, partial: 'settings/simple_checklists'

  project_module :simple_checklists do
    permission :view_checklists, { simple_checklists: [:index] }, read: true
    permission :done_checklists, { simple_checklists: [:toggle, :change_status] }
    permission :comment_checklists, { simple_checklists: [:add_comment, :delete_comment] }
    permission :attach_checklist_files, { simple_checklists: [:upload_attachment, :delete_attachment] }
    permission :edit_checklists, { simple_checklists: [:create, :update, :destroy, :reorder, :toggle, :change_status, :apply_template, :convert_to_subtask, :expand_to_subtasks] }
    permission :manage_checklist_templates, {
      simple_checklist_templates: [:index, :new, :create, :edit, :update, :destroy],
      simple_checklist_statuses: [:create, :update, :destroy, :update_bindings],
      simple_checklist_project_settings: [:update],
      simple_checklists: [:save_as_template]
    }
  end
end

# Redmine 6+/7+ PluginLoader already runs init.rb inside Rails.application.config.to_prepare
Issue.include(SimpleChecklists::IssuePatch) unless Issue.included_modules.include?(SimpleChecklists::IssuePatch)
IssueQuery.include(SimpleChecklists::IssueQueryPatch) unless IssueQuery.included_modules.include?(SimpleChecklists::IssueQueryPatch)
IssuesHelper.prepend(SimpleChecklists::IssuesHelperPatch) unless IssuesHelper.ancestors.include?(SimpleChecklists::IssuesHelperPatch)
ProjectsHelper.prepend(SimpleChecklists::ProjectsHelperPatch) unless ProjectsHelper.ancestors.include?(SimpleChecklists::ProjectsHelperPatch)
QueriesHelper.prepend(SimpleChecklists::QueriesHelperPatch) unless QueriesHelper.ancestors.include?(SimpleChecklists::QueriesHelperPatch)
Attachment.prepend(SimpleChecklists::AttachmentPatch) unless Attachment.ancestors.include?(SimpleChecklists::AttachmentPatch)
Redmine::Helpers::Gantt.prepend(SimpleChecklists::GanttPatch) unless Redmine::Helpers::Gantt.ancestors.include?(SimpleChecklists::GanttPatch)
Redmine::Search.map { |search| search.register :simple_checklist_items }
SimpleChecklists::Hooks
