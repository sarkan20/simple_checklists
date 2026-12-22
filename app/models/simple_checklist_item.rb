# frozen_string_literal: true

class SimpleChecklistItem < ApplicationRecord
  include Redmine::Acts::Searchable
  include Redmine::Acts::Event
  include Redmine::Acts::Attachable

  HEX_COLOR_REGEX = /\A#[0-9a-fA-F]{6}\z/

  belongs_to :issue
  belongs_to :source_template, class_name: 'SimpleChecklistTemplate', optional: true
  belongs_to :assigned_to, class_name: 'Principal', optional: true
  belongs_to :checklist_status, class_name: 'SimpleChecklistStatus', foreign_key: :status_id, optional: true
  has_many :comments,
           class_name: 'SimpleChecklistComment',
           foreign_key: :simple_checklist_item_id,
           dependent: :destroy

  acts_as_attachable view_permission: :view_checklists,
                     edit_permission: :attach_checklist_files,
                     delete_permission: :attach_checklist_files

  acts_as_searchable columns: ["#{table_name}.subject"],
                     project_key: "#{Issue.table_name}.project_id",
                     date_column: :created_at,
                     scope: ->(_options) { joins(issue: :project).where(is_section: false) },
                     permission: :view_checklists

  acts_as_event title: ->(o) { "#{o.issue.tracker.name} ##{o.issue_id}: #{o.subject}" },
                description: ->(o) { o.issue.subject },
                datetime: :created_at,
                type: 'issue',
                url: ->(o) { { controller: 'issues', action: 'show', id: o.issue_id, anchor: 'simple-checklist-panel' } }

  validates :subject, presence: true, length: { maximum: 512 }
  validates :position, numericality: { only_integer: true, greater_than_or_equal_to: 1 }
  validates :color, format: { with: HEX_COLOR_REGEX }, allow_blank: true
  validate :prevent_editing_locked_item_subject, on: :update
  validate :validate_assignee_belongs_to_project
  validate :validate_status_available_for_project
  validate :validate_subject_length_for_project

  scope :ordered, -> { order(:position, :id) }
  scope :tasks, -> { where(is_section: false) }
  scope :done_tasks, -> { tasks.where(is_done: true) }
  scope :undone_tasks, -> { tasks.where(is_done: false) }
  scope :required_undone_tasks, -> { undone_tasks.where(is_required: true) }

  before_validation :assign_default_position, on: :create
  before_validation :normalize_fields
  before_destroy :prevent_destroying_locked_item

  def project
    issue&.project
  end

  def visible?(user = User.current)
    issue.present? && issue.visible?(user) && user.allowed_to?(:view_checklists, issue.project)
  end

  def attachments_visible?(user = User.current)
    visible?(user)
  end

  def attachments_editable?(user = User.current)
    issue.present? && issue.visible?(user) &&
      (user.allowed_to?(:done_checklists, issue.project) || user.allowed_to?(:edit_checklists, issue.project))
  end

  def attachments_deletable?(user = User.current)
    issue.present? && issue.visible?(user) && user.allowed_to?(:edit_checklists, issue.project)
  end

  def from_template?
    source_template_id.present?
  end

  def overdue?
    !is_section? && !is_done? && due_date.present? && due_date < User.current.today
  end

  def as_checklist_json
    {
      id: id,
      issue_id: issue_id,
      subject: subject,
      is_done: is_done,
      is_section: is_section,
      is_required: is_required,
      is_locked: is_locked,
      position: position,
      assigned_to_id: assigned_to_id,
      assigned_to_name: assigned_to&.name,
      due_date: due_date&.iso8601,
      overdue: overdue?,
      color: color,
      status_id: status_id,
      status_name: checklist_status&.name,
      status_color: checklist_status&.color,
      status_closed: checklist_status&.is_closed?,
      source_template_id: source_template_id,
      from_template: from_template?
    }
  end

  private

  def assign_default_position
    return if position.present? && position > 0 && !position_changed?

    if position.nil? || (new_record? && position == 1 && issue_id.present?)
      max_pos = self.class.where(issue_id: issue_id).maximum(:position).to_i
      self.position = max_pos + 1 if max_pos > 0
    end
  end

  def normalize_fields
    self.color = color.to_s.strip.presence
    if is_section?
      self.is_done = false
      self.is_required = false
    elsif status_id_changed? && checklist_status.present?
      self.is_done = checklist_status.is_closed?
    end
  end

  def validate_status_available_for_project
    return if status_id.blank?
    proj = issue&.project
    return unless proj

    allowed_ids = SimpleChecklistStatus.available_for_project(proj).pluck(:id)
    unless allowed_ids.include?(status_id.to_i)
      errors.add(:status_id, I18n.t(:error_simple_checklist_status_not_in_project))
    end
  end

  def validate_assignee_belongs_to_project
    return if assigned_to_id.blank?
    proj = issue&.project
    return unless proj

    allowed_ids = proj.assignable_users.map(&:id)
    unless allowed_ids.include?(assigned_to_id.to_i)
      errors.add(:assigned_to_id, I18n.t(:error_simple_checklist_assignee_not_member))
    end
  end

  def validate_subject_length_for_project
    return if subject.blank?
    proj = issue&.project
    return unless proj

    ps = SimpleChecklistProjectSetting.for_project(proj)
    limit = is_section? ? ps.effective_max_section_length : ps.effective_max_item_length
    if subject.length > limit
      errors.add(:subject, :too_long, count: limit)
    end
  end

  def prevent_editing_locked_item_subject
    if from_template?
      if will_save_change_to_subject? || will_save_change_to_color?
        errors.add(:subject, I18n.t(:error_simple_checklist_template_item_locked))
      end
      return
    end

    if is_section? && will_save_change_to_subject?
      errors.add(:subject, I18n.t(:error_simple_checklist_section_locked))
      return
    end

    if is_locked? && is_locked_in_database
      protected_changes = %w[subject color due_date assigned_to_id status_id is_required is_done]
      if (changes_to_save.keys & protected_changes).any?
        errors.add(:base, I18n.t(:error_simple_checklist_item_user_locked))
      end
    end
  end

  def prevent_destroying_locked_item
    return if destroyed_by_association.present?

    if from_template?
      errors.add(:base, I18n.t(:error_simple_checklist_template_item_locked))
      throw(:abort)
    elsif is_section?
      errors.add(:base, I18n.t(:error_simple_checklist_section_locked))
      throw(:abort)
    elsif is_locked?
      errors.add(:base, I18n.t(:error_simple_checklist_item_user_locked))
      throw(:abort)
    end
  end
end
