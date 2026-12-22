# frozen_string_literal: true

class SimpleChecklistProjectStatus < ApplicationRecord
  self.table_name = 'simple_checklist_project_statuses'

  belongs_to :project
  belongs_to :status, class_name: 'SimpleChecklistStatus'

  validates :status_id, uniqueness: { scope: :project_id }
end
