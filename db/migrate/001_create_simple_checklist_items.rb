# frozen_string_literal: true

class CreateSimpleChecklistItems < ActiveRecord::Migration[7.2]
  def change
    create_table :simple_checklist_items do |t|
      t.integer :issue_id, null: false
      t.string :subject, limit: 512, null: false
      t.boolean :is_done, default: false, null: false
      t.boolean :is_section, default: false, null: false
      t.integer :position, default: 1, null: false
      t.timestamps
    end

    add_index :simple_checklist_items, :issue_id
    add_index :simple_checklist_items, [:issue_id, :position]
  end
end
