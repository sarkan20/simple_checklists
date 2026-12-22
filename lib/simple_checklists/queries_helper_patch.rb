# frozen_string_literal: true

module SimpleChecklists
  module QueriesHelperPatch
    def column_value(column, item, value)
      if column.name == :simple_checklist_progress && item.is_a?(Issue)
        total = item.checklist_total_count
        return '' if total.zero?

        done = item.checklist_done_count
        pct = item.checklist_progress_percent
        css_class = done == total ? 'simple-checklist-badge is-complete' : 'simple-checklist-badge'
        return content_tag(:span, "#{done}/#{total} (#{pct}%)", class: css_class)
      end

      super
    end
  end
end
