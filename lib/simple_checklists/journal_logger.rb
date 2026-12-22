# frozen_string_literal: true

module SimpleChecklists
  module JournalLogger
    module_function

    # action: 'added', 'deleted', 'done', 'undone', 'changed'
    def log_change(issue, action:, subject:, old_subject: nil, user: User.current)
      return unless SimpleChecklists::Config.save_log?(issue&.project)
      return unless issue&.persisted?

      journal = Journal.new(journalized: issue, user: user)
      add_detail(journal, action: action, subject: subject, old_subject: old_subject)
      journal.save
    end

    def add_detail(journal, action:, subject:, old_subject: nil)
      return unless journal

      case action.to_s
      when 'added'
        journal.details << JournalDetail.new(property: 'simple_checklist', prop_key: 'added', old_value: nil, value: subject)
      when 'deleted'
        journal.details << JournalDetail.new(property: 'simple_checklist', prop_key: 'deleted', old_value: subject, value: nil)
      when 'done'
        journal.details << JournalDetail.new(property: 'simple_checklist', prop_key: 'done', old_value: nil, value: subject)
      when 'undone'
        journal.details << JournalDetail.new(property: 'simple_checklist', prop_key: 'undone', old_value: subject, value: nil)
      when 'changed'
        journal.details << JournalDetail.new(property: 'simple_checklist', prop_key: 'changed', old_value: old_subject, value: subject)
      when 'commented'
        journal.details << JournalDetail.new(property: 'simple_checklist', prop_key: 'commented', old_value: old_subject, value: subject)
      when 'comment_deleted'
        journal.details << JournalDetail.new(property: 'simple_checklist', prop_key: 'comment_deleted', old_value: subject, value: old_subject)
      when 'file_added'
        journal.details << JournalDetail.new(property: 'simple_checklist', prop_key: 'file_added', old_value: old_subject, value: subject)
      when 'file_deleted'
        journal.details << JournalDetail.new(property: 'simple_checklist', prop_key: 'file_deleted', old_value: subject, value: old_subject)
      end
    end
  end
end
