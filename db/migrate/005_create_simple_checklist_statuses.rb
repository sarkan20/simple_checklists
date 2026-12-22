# frozen_string_literal: true

class CreateSimpleChecklistStatuses < ActiveRecord::Migration[7.0]
  def change
    create_table :simple_checklist_statuses do |t|
      t.string :name, null: false, limit: 100
      t.string :color, limit: 16, default: '#00205B'
      t.boolean :is_closed, default: false, null: false
      t.integer :position, default: 1, null: false
      t.integer :project_id
      t.timestamps
    end

    add_index :simple_checklist_statuses, :project_id
    add_index :simple_checklist_statuses, :position

    create_table :simple_checklist_project_statuses do |t|
      t.integer :project_id, null: false
      t.integer :status_id, null: false
      t.timestamps
    end

    add_index :simple_checklist_project_statuses, [:project_id, :status_id],
              unique: true,
              name: 'idx_sc_proj_statuses_uniq'

    add_column :simple_checklist_items, :status_id, :integer
    add_index :simple_checklist_items, :status_id
  end
end
