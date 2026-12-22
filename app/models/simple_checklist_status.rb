# frozen_string_literal: true

class SimpleChecklistStatus < ApplicationRecord
  self.table_name = 'simple_checklist_statuses'

  belongs_to :project, optional: true
  has_many :project_bindings,
           class_name: 'SimpleChecklistProjectStatus',
           foreign_key: :status_id,
           dependent: :destroy
  has_many :bound_projects, through: :project_bindings, source: :project
  has_many :checklist_items,
           class_name: 'SimpleChecklistItem',
           foreign_key: :status_id,
           dependent: :nullify

  validates :name, presence: true, length: { maximum: 100 }
  validates :color, format: { with: /\A#[0-9a-fA-F]{6}\z/ }, allow_blank: true

  scope :ordered, -> { order(:position, :id) }
  scope :global, -> { where(project_id: nil) }
  scope :for_project_only, ->(project_id) { where(project_id: project_id) }

  before_create :assign_default_position

  def global?
    project_id.nil?
  end

  def self.available_for_project(project)
    return none unless project

    bound_global_ids = SimpleChecklistProjectStatus.where(project_id: project.id).pluck(:status_id)
    where(project_id: project.id).or(where(id: bound_global_ids, project_id: nil)).ordered
  end

  private

  def assign_default_position
    return if position.present? && position > 0

    scope = project_id ? self.class.where(project_id: project_id) : self.class.global
    self.position = (scope.maximum(:position) || 0) + 1
  end
end
