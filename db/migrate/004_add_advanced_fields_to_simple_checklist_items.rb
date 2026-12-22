# frozen_string_literal: true

class AddAdvancedFieldsToSimpleChecklistItems < ActiveRecord::Migration[7.2]
  def change
    add_column :simple_checklist_items, :assigned_to_id, :integer
    add_column :simple_checklist_items, :due_date, :date
    add_column :simple_checklist_items, :is_required, :boolean, default: false, null: false
    add_column :simple_checklist_items, :color, :string, limit: 20

    add_index :simple_checklist_items, :assigned_to_id
    add_index :simple_checklist_items, :due_date
  end
end
