# frozen_string_literal: true

class SimpleChecklistProjectSetting < ApplicationRecord
  self.table_name = 'simple_checklist_project_settings'

  MAX_ALLOWED_FILE_SIZE_KB = 1024 # 1 MB hard ceiling
  MIN_SUBJECT_LENGTH = 10
  MAX_SUBJECT_LENGTH = 512

  belongs_to :project

  validates :project_id, presence: true, uniqueness: true
  validates :max_file_size_kb,
            numericality: {
              only_integer: true,
              greater_than: 0,
              less_than_or_equal_to: MAX_ALLOWED_FILE_SIZE_KB
            }
  validates :max_item_length, :max_section_length,
            numericality: {
              only_integer: true,
              greater_than_or_equal_to: MIN_SUBJECT_LENGTH,
              less_than_or_equal_to: MAX_SUBJECT_LENGTH
            }
  validates :comments_per_page, :files_per_page,
            numericality: {
              only_integer: true,
              greater_than_or_equal_to: 1,
              less_than_or_equal_to: 50
            },
            allow_nil: true

  before_validation :normalize_settings

  def self.for_project(project)
    g_kb = SimpleChecklists::Config.global_max_file_size_kb
    g_item = SimpleChecklists::Config.global_max_item_length
    g_sec = SimpleChecklists::Config.global_max_section_length
    return new(max_file_size_kb: g_kb, max_item_length: g_item, max_section_length: g_sec) unless project

    find_by(project_id: project.id) ||
      new(project: project, max_file_size_kb: g_kb, max_item_length: g_item, max_section_length: g_sec)
  end

  def self.parse_extensions(raw)
    raw.to_s.split(/[\s,;]+/).map { |e| e.delete_prefix('.').downcase }.reject(&:blank?).uniq
  end

  def project_allowed_extension_list
    self.class.parse_extensions(allowed_extensions)
  end

  def project_denied_extension_list
    self.class.parse_extensions(denied_extensions)
  end

  def global_allowed_extension_list
    self.class.parse_extensions(Setting.attachment_extensions_allowed)
  end

  def global_denied_extension_list
    self.class.parse_extensions(Setting.attachment_extensions_denied)
  end

  # Project setting overrides global Redmine setting when present; otherwise inherits global
  def effective_allowed_extensions
    project_allowed_extension_list.any? ? project_allowed_extension_list : global_allowed_extension_list
  end

  def effective_denied_extensions
    project_denied_extension_list.any? ? project_denied_extension_list : global_denied_extension_list
  end

  # Backward-compatible alias
  alias allowed_extension_list effective_allowed_extensions

  def extension_allowed?(filename)
    ext = File.extname(filename.to_s).delete_prefix('.').downcase
    allowed = effective_allowed_extensions
    denied = effective_denied_extensions

    return false if allowed.any? && (ext.blank? || !allowed.include?(ext))
    return false if denied.any? && ext.present? && denied.include?(ext)

    true
  end

  def max_file_size_bytes
    [max_file_size_kb.to_i, MAX_ALLOWED_FILE_SIZE_KB].min * 1024
  end

  def accept_attribute
    exts = effective_allowed_extensions
    exts.empty? ? nil : exts.map { |e| ".#{e}" }.join(',')
  end

  def effective_max_item_length
    (max_item_length.presence || SimpleChecklists::Config.global_max_item_length).to_i.clamp(MIN_SUBJECT_LENGTH, MAX_SUBJECT_LENGTH)
  end

  def effective_max_section_length
    (max_section_length.presence || SimpleChecklists::Config.global_max_section_length).to_i.clamp(MIN_SUBJECT_LENGTH, MAX_SUBJECT_LENGTH)
  end

  private

  def normalize_settings
    self.max_file_size_kb = SimpleChecklists::Config.global_max_file_size_kb if max_file_size_kb.blank?
    self.max_item_length = SimpleChecklists::Config.global_max_item_length if max_item_length.blank?
    self.max_section_length = SimpleChecklists::Config.global_max_section_length if max_section_length.blank?
    self.comments_per_page = nil if comments_per_page.blank?
    self.files_per_page = nil if files_per_page.blank?
    cleaned_allowed = project_allowed_extension_list
    cleaned_denied = project_denied_extension_list
    self.allowed_extensions = cleaned_allowed.any? ? cleaned_allowed.join(', ') : nil
    self.denied_extensions = cleaned_denied.any? ? cleaned_denied.join(', ') : nil
    %i[issue_done_ratio block_issue_closing save_log shift_dates_with_issue enforce_issue_due_date show_template_label require_comment_on_edit].each do |attr|
      self[attr] = self[attr].to_s.strip.presence
    end
  end
end
