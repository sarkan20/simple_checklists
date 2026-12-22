# frozen_string_literal: true

class AddRequireCommentOnEditToProjectSettings < ActiveRecord::Migration[7.0]
  def change
    add_column :simple_checklist_project_settings, :require_comment_on_edit, :string, limit: 16
  end
end
