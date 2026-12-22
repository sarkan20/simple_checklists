# frozen_string_literal: true

class AddLengthLimitsToProjectSettings < ActiveRecord::Migration[7.0]
  def change
    add_column :simple_checklist_project_settings, :max_item_length, :integer, default: 512, null: false
    add_column :simple_checklist_project_settings, :max_section_length, :integer, default: 512, null: false
  end
end
