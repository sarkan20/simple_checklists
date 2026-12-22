# frozen_string_literal: true

class CreateSimpleChecklistTemplates < ActiveRecord::Migration[7.2]
  def change
    create_table :simple_checklist_template_categories do |t|
      t.string :name, limit: 255, null: false
      t.integer :position, default: 1, null: false
      t.timestamps
    end

    create_table :simple_checklist_templates do |t|
      t.string :name, limit: 255, null: false
      t.integer :project_id
      t.integer :category_id
      t.integer :tracker_id
      t.integer :user_id
      t.boolean :is_public, default: true, null: false
      t.boolean :is_default, default: false, null: false
      t.text :template_items, null: false
      t.timestamps
    end

    add_index :simple_checklist_templates, :project_id
    add_index :simple_checklist_templates, :category_id
    add_index :simple_checklist_templates, :tracker_id
    add_index :simple_checklist_templates, [:tracker_id, :is_default]
  end
end
