# frozen_string_literal: true

class AddShowTemplateLabelToProjectSettings < ActiveRecord::Migration[7.0]
  def change
    add_column :simple_checklist_project_settings, :show_template_label, :string, limit: 16
  end
end
