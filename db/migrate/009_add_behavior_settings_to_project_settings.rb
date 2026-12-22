# frozen_string_literal: true

class AddBehaviorSettingsToProjectSettings < ActiveRecord::Migration[7.0]
  def change
    add_column :simple_checklist_project_settings, :issue_done_ratio, :string, limit: 16
    add_column :simple_checklist_project_settings, :block_issue_closing, :string, limit: 16
    add_column :simple_checklist_project_settings, :save_log, :string, limit: 16
    add_column :simple_checklist_project_settings, :shift_dates_with_issue, :string, limit: 16
    add_column :simple_checklist_project_settings, :enforce_issue_due_date, :string, limit: 16
  end
end
