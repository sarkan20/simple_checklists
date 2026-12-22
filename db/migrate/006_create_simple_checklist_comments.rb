# frozen_string_literal: true

class CreateSimpleChecklistComments < ActiveRecord::Migration[7.0]
  def change
    create_table :simple_checklist_comments do |t|
      t.integer :simple_checklist_item_id, null: false
      t.integer :user_id, null: false
      t.text :body, null: false
      t.timestamps
    end

    add_index :simple_checklist_comments, :simple_checklist_item_id
    add_index :simple_checklist_comments, :user_id
  end
end
