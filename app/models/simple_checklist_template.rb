# frozen_string_literal: true

class SimpleChecklistTemplate < ActiveRecord::Base
  belongs_to :project, optional: true
  belongs_to :category, class_name: 'SimpleChecklistTemplateCategory', optional: true
  belongs_to :tracker, optional: true
  belongs_to :user, optional: true

  validates :name, presence: true, length: { maximum: 255 }
  validates :template_items, presence: true

  scope :ordered, -> { order(:name, :id) }

  def self.visible_for(project, user = User.current)
    project_ids = project ? [project.id] : []
    where(project_id: [nil] + project_ids)
      .where('is_public = ? OR user_id = ?', true, user&.id.to_i)
      .ordered
  end

  def self.default_for(project, tracker_id)
    return nil if tracker_id.blank?

    if project
      tpl = where(project_id: project.id, tracker_id: tracker_id, is_default: true).first
      return tpl if tpl
    end
    where(project_id: nil, tracker_id: tracker_id, is_default: true).first
  end

  # Parses newline-separated text into array of hashes:
  # - Lines starting with "## " or "-- " become section headers
  # - Lines starting with "! " or "* " become required items
  # - Optional trailing "[#RRGGBB]" sets item/section color
  def parsed_items
    template_items.to_s.lines.filter_map do |raw|
      line = raw.strip
      next if line.blank?

      color = nil
      if line =~ /\s*\[(#[0-9a-fA-F]{6})\]\s*\z/
        color = Regexp.last_match(1)
        line = line.sub(/\s*\[#[0-9a-fA-F]{6}\]\s*\z/, '').strip
      end
      next if line.blank?

      if line.start_with?('## ', '-- ')
        subj = line.sub(/\A(?:##|--)\s+/, '').strip
        next if subj.blank?
        { subject: subj, is_section: true, is_required: false, color: color }
      elsif line.start_with?('! ', '* ')
        subj = line.sub(/\A[!*]\s+/, '').strip
        next if subj.blank?
        { subject: subj, is_section: false, is_required: true, color: color }
      else
        { subject: line, is_section: false, is_required: false, color: color }
      end
    end
  end

  def apply_to_issue!(issue, user: User.current, log: true)
    items = parsed_items
    return [] if items.empty?

    created = []
    next_pos = issue.simple_checklist_items.maximum(:position).to_i
    SimpleChecklistItem.transaction do
      items.each do |entry|
        next_pos += 1
        created << issue.simple_checklist_items.create!(
          subject: entry[:subject],
          is_section: entry[:is_section],
          is_required: entry[:is_required] || false,
          color: entry[:color],
          is_done: false,
          position: next_pos,
          source_template_id: id
        )
      end
    end

    issue.sync_done_ratio_from_checklist!
    if log && SimpleChecklists::Config.save_log? && created.any?
      journal = issue.init_journal(user)
      created.each do |item|
        SimpleChecklists::JournalLogger.add_detail(journal, action: 'added', subject: item.subject)
      end
      journal.save
    end
    created
  end
end
