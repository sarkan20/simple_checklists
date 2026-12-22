# frozen_string_literal: true

class AddPaginationToProjectSettings < ActiveRecord::Migration[7.0]
  def change
    add_column :simple_checklist_project_settings, :comments_per_page, :integer
    add_column :simple_checklist_project_settings, :files_per_page, :integer
  end
end
