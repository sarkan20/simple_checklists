# frozen_string_literal: true

module SimpleChecklists
  module IssuePatch
    def self.included(base)
      base.class_eval do
        has_many :simple_checklist_items,
                 -> { order(:position, :id) },
                 class_name: 'SimpleChecklistItem',
                 dependent: :destroy,
                 inverse_of: :issue

        accepts_nested_attributes_for :simple_checklist_items,
                                      allow_destroy: true,
                                      reject_if: ->(attrs) { attrs['subject'].to_s.strip.blank? }

        attr_accessor :simple_checklist_enabled

        safe_attributes 'simple_checklist_items_attributes', 'simple_checklist_enabled',
                        if: ->(issue, user) {
                          issue.project&.module_enabled?(:simple_checklists) &&
                            user.allowed_to?(:edit_checklists, issue.project)
                        }

        before_validation :inherit_sc_section_assignee_and_due_date
        validate :validate_simple_checklist_section_due_dates
        validate :validate_simple_checklist_against_issue_due_date
        validate :validate_simple_checklist_comment_required, on: :update
        validate :validate_simple_checklist_before_closing
        before_save :record_simple_checklist_form_changes
        after_create :apply_default_simple_checklist_template
        after_save :shift_simple_checklist_dates_on_issue_reschedule
        after_save :sync_simple_checklist_done_ratio_after_save
      end

      base.prepend(InstanceMethods)
    end

    module InstanceMethods
      def copy_from(arg, options = {})
        super
        source = arg.is_a?(Issue) ? arg : Issue.visible.find(arg)
        if source.project&.module_enabled?(:simple_checklists) && source.simple_checklist_items.any?
          self.simple_checklist_items = source.simple_checklist_items.ordered.map do |item|
            SimpleChecklistItem.new(
              subject: item.subject,
              is_done: false,
              is_section: item.is_section,
              is_required: item.is_required,
              is_locked: item.is_locked,
              color: item.color,
              assigned_to_id: item.assigned_to_id,
              due_date: item.due_date,
              position: item.position,
              source_template_id: item.source_template_id
            )
          end
        end
        self
      end

      def checklist_total_count
        simple_checklist_items.reject { |i| i.marked_for_destruction? || i.is_section? }.size
      end

      def checklist_done_count
        simple_checklist_items.count { |i| !i.marked_for_destruction? && !i.is_section? && i.is_done? }
      end

      def checklist_undone_count
        checklist_total_count - checklist_done_count
      end

      def checklist_required_undone_count
        simple_checklist_items.count { |i| !i.marked_for_destruction? && !i.is_section? && i.is_required? && !i.is_done? }
      end

      def checklist_progress_percent
        total = checklist_total_count
        return 0 if total.zero?

        ((checklist_done_count.to_f / total) * 100).round
      end

      def simple_checklist_progress
        total = checklist_total_count
        return '' if total.zero?

        "#{checklist_done_count}/#{total} (#{checklist_progress_percent}%)"
      end

      # Updates issue done_ratio from checklist progress if enabled in settings
      def sync_done_ratio_from_checklist!(reload_items: true)
        return false unless project&.module_enabled?(:simple_checklists)
        return false unless SimpleChecklists::Config.done_ratio_enabled?(project)
        return false unless Setting.issue_done_ratio == 'issue_field'

        simple_checklist_items.reload if reload_items && persisted?
        return false if checklist_total_count.zero?

        new_ratio = checklist_progress_percent
        return false if done_ratio == new_ratio

        update_column(:done_ratio, new_ratio)
        true
      end

      # Returns SLA status for a section given its child task items:
      # :green (all done on time / all done), :yellow (overdue & partially done), :red (overdue & 0 done), nil (not due / no tasks)
      def sc_section_sla_status(section, child_tasks)
        return nil if child_tasks.empty?

        done_cnt = child_tasks.count(&:is_done?)
        all_done = (done_cnt == child_tasks.size)
        today = User.current.today
        overdue = section.due_date.present? && section.due_date < today

        if all_done
          :green
        elsif overdue && done_cnt > 0
          :yellow
        elsif overdue && done_cnt.zero?
          :red
        else
          nil
        end
      end

      private

      def ordered_active_checklist_items
        simple_checklist_items.reject(&:marked_for_destruction?).sort_by { |i| [i.position.to_i, i.id.to_i] }
      end

      def inherit_sc_section_assignee_and_due_date
        return unless project&.module_enabled?(:simple_checklists)

        current_section = nil
        ordered_active_checklist_items.each do |item|
          if item.is_section?
            current_section = item
          elsif current_section
            item.assigned_to_id = current_section.assigned_to_id if item.assigned_to_id.blank? && current_section.assigned_to_id.present?
            item.due_date = current_section.due_date if item.due_date.blank? && current_section.due_date.present?
          end
        end
      end

      def validate_simple_checklist_section_due_dates
        return unless project&.module_enabled?(:simple_checklists)

        current_section = nil
        ordered_active_checklist_items.each do |item|
          if item.is_section?
            current_section = item
          elsif current_section&.due_date.present? && item.due_date.present? && item.due_date > current_section.due_date
            errors.add(
              :base,
              I18n.t(
                :error_simple_checklist_item_due_after_section,
                item: item.subject,
                section: current_section.subject,
                date: current_section.due_date.iso8601
              )
            )
          end
        end
      end

      def validate_simple_checklist_against_issue_due_date
        return unless project&.module_enabled?(:simple_checklists)
        return unless SimpleChecklists::Config.enforce_issue_due_date?(project)
        return if due_date.blank?

        ordered_active_checklist_items.each do |item|
          next unless item.due_date.present? && item.due_date > due_date

          errors.add(
            :base,
            I18n.t(
              :error_simple_checklist_item_due_after_issue,
              item: item.subject,
              date: due_date.iso8601
            )
          )
        end
      end

      def validate_simple_checklist_comment_required
        return unless persisted?
        return unless project&.module_enabled?(:simple_checklists)
        return unless SimpleChecklists::Config.require_comment_on_edit?(project)

        checklist_changed = simple_checklist_items.any? do |item|
          item.new_record? || item.marked_for_destruction? || item.changed?
        end
        return unless checklist_changed

        notes_text = ((respond_to?(:notes) ? notes : nil).presence || current_journal&.notes).to_s.strip
        if notes_text.blank?
          errors.add(:base, I18n.t(:error_simple_checklist_comment_required))
        end
      end

      def validate_simple_checklist_before_closing
        return unless project&.module_enabled?(:simple_checklists)
        return unless status&.is_closed?

        mode = SimpleChecklists::Config.block_closing_mode(project)
        return if mode == :none

        if mode == :required
          cnt = checklist_required_undone_count
          errors.add(:base, I18n.t(:error_simple_checklist_cannot_close_required, count: cnt)) if cnt > 0
        else
          cnt = checklist_undone_count
          errors.add(:base, I18n.t(:error_simple_checklist_cannot_close_issue, count: cnt)) if cnt > 0
        end
      end

      def record_simple_checklist_form_changes
        return unless persisted? && current_journal && SimpleChecklists::Config.save_log?(project)
        return unless project&.module_enabled?(:simple_checklists)

        simple_checklist_items.each do |item|
          if item.marked_for_destruction?
            SimpleChecklists::JournalLogger.add_detail(current_journal, action: 'deleted', subject: item.subject_was || item.subject)
          elsif item.new_record?
            SimpleChecklists::JournalLogger.add_detail(current_journal, action: 'added', subject: item.subject)
          else
            if item.will_save_change_to_subject?
              old_s, new_s = item.changes_to_save['subject']
              SimpleChecklists::JournalLogger.add_detail(current_journal, action: 'changed', old_subject: old_s, subject: new_s)
            end
            if !item.is_section? && item.will_save_change_to_is_done?
              act = item.is_done? ? 'done' : 'undone'
              SimpleChecklists::JournalLogger.add_detail(current_journal, action: act, subject: item.subject)
            end
            if item.will_save_change_to_assigned_to_id?
              old_id, new_id = item.changes_to_save['assigned_to_id']
              old_name = Principal.find_by(id: old_id)&.name || '—'
              new_name = Principal.find_by(id: new_id)&.name || '—'
              SimpleChecklists::JournalLogger.add_detail(
                current_journal,
                action: 'changed',
                old_subject: "#{item.subject} (#{old_name})",
                subject: "#{item.subject} (#{new_name})"
              )
            end
            if item.will_save_change_to_due_date?
              old_d, new_d = item.changes_to_save['due_date']
              SimpleChecklists::JournalLogger.add_detail(
                current_journal,
                action: 'changed',
                old_subject: "#{item.subject} [#{old_d || '—'}]",
                subject: "#{item.subject} [#{new_d || '—'}]"
              )
            end
            if item.will_save_change_to_status_id?
              old_sid, new_sid = item.changes_to_save['status_id']
              old_st = SimpleChecklistStatus.find_by(id: old_sid)&.name || '—'
              new_st = SimpleChecklistStatus.find_by(id: new_sid)&.name || '—'
              SimpleChecklists::JournalLogger.add_detail(
                current_journal,
                action: 'changed',
                old_subject: "#{item.subject} [#{old_st}]",
                subject: "#{item.subject} [#{new_st}]"
              )
            end
          end
        end
      end

      def apply_default_simple_checklist_template
        return unless project&.module_enabled?(:simple_checklists)
        return if simple_checklist_enabled.to_s == '0'
        return if simple_checklist_items.exists?

        tpl = SimpleChecklistTemplate.default_for(project, tracker_id)
        return unless tpl

        tpl.apply_to_issue!(self, user: author || User.current, log: false)
      end

      def shift_simple_checklist_dates_on_issue_reschedule
        return unless project&.module_enabled?(:simple_checklists)
        return unless SimpleChecklists::Config.shift_dates_with_issue?(project)
        return if previously_new_record?

        delta = 0
        if saved_change_to_due_date?
          old_d, new_d = saved_change_to_due_date
          delta = (new_d - old_d).to_i if old_d.present? && new_d.present?
        elsif saved_change_to_start_date?
          old_s, new_s = saved_change_to_start_date
          delta = (new_s - old_s).to_i if old_s.present? && new_s.present?
        end
        return if delta.zero?

        dated_items = simple_checklist_items.where.not(due_date: nil).to_a
        return if dated_items.empty?

        dated_items.each do |it|
          it.update_column(:due_date, it.due_date + delta)
        end
        sign = delta > 0 ? "+#{delta}" : delta.to_s
        SimpleChecklists::JournalLogger.log_change(
          self,
          action: 'changed',
          old_subject: I18n.t(:label_simple_checklist_dates_shifted_from),
          subject: I18n.t(:label_simple_checklist_dates_shifted_to, days: sign, count: dated_items.size)
        )
      end

      def sync_simple_checklist_done_ratio_after_save
        sync_done_ratio_from_checklist!(reload_items: true)
      end
    end
  end
end
