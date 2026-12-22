# frozen_string_literal: true

class CreateSimpleChecklistProjectSettings < ActiveRecord::Migration[7.0]
  def change
    create_table :simple_checklist_project_settings do |t|
      t.integer :project_id, null: false
      t.string :allowed_extensions, limit: 500
      t.integer :max_file_size_kb, default: 1024, null: false
      t.timestamps
    end

    add_index :simple_checklist_project_settings, :project_id, unique: true
  end
end
