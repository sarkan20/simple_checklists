# frozen_string_literal: true

module SimpleChecklists
  module IssuesHelperPatch
    def show_detail(detail, no_html = false, options = {})
      return super unless detail.property == 'simple_checklist'

      label = l(:label_simple_checklist_plural)
      val = detail.value.to_s
      old_val = detail.old_value.to_s

      unless no_html
        label = content_tag('strong', label)
        val = content_tag('i', h(val)) unless val.empty?
        old_val = content_tag('del', content_tag('i', h(old_val))) unless old_val.empty?
      end

      case detail.prop_key
      when 'added'
        l(:text_simple_checklist_journal_added, label: label, value: val).html_safe
      when 'deleted'
        l(:text_simple_checklist_journal_deleted, label: label, value: old_val).html_safe
      when 'done'
        l(:text_simple_checklist_journal_done, label: label, value: val).html_safe
      when 'undone'
        l(:text_simple_checklist_journal_undone, label: label, value: old_val).html_safe
      when 'changed'
        l(:text_simple_checklist_journal_changed, label: label, old_value: old_val, value: val).html_safe
      when 'commented'
        l(:text_simple_checklist_journal_commented, label: label, item: old_val, value: val).html_safe
      when 'comment_deleted'
        l(:text_simple_checklist_journal_comment_deleted, label: label, item: val, value: old_val).html_safe
      when 'file_added'
        l(:text_simple_checklist_journal_file_added, label: label, item: old_val, value: val).html_safe
      when 'file_deleted'
        l(:text_simple_checklist_journal_file_deleted, label: label, item: val, value: old_val).html_safe
      else
        super
      end
    end
  end
end
