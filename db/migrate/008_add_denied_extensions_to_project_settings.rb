# frozen_string_literal: true

class AddDeniedExtensionsToProjectSettings < ActiveRecord::Migration[7.0]
  def change
    add_column :simple_checklist_project_settings, :denied_extensions, :string, limit: 500
  end
end
