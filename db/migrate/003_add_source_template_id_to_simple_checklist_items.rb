# frozen_string_literal: true

class AddSourceTemplateIdToSimpleChecklistItems < ActiveRecord::Migration[7.2]
  def change
    add_column :simple_checklist_items, :source_template_id, :integer
    add_index :simple_checklist_items, :source_template_id
  end
end
