# frozen_string_literal: true

class AddIsLockedToSimpleChecklistItems < ActiveRecord::Migration[7.0]
  def change
    add_column :simple_checklist_items, :is_locked, :boolean, default: false, null: false
  end
end
