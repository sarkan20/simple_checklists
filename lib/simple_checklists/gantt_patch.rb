# frozen_string_literal: true

module SimpleChecklists
  module GanttPatch
    def html_subject_content(object)
      s = super
      if object.is_a?(Issue) &&
         object.project&.module_enabled?(:simple_checklists) &&
         User.current.allowed_to?(:view_checklists, object.project)
        total = object.checklist_total_count
        if total > 0
          done = object.checklist_done_count
          overdue = object.simple_checklist_items.any?(&:overdue?)
          cls = if done == total
                  'sc-gantt-badge is-complete'
                elsif overdue
                  'sc-gantt-badge is-overdue'
                else
                  'sc-gantt-badge'
                end
          s = (s + view.content_tag(:span, "✓ #{done}/#{total}", class: cls)).html_safe
        end
      end
      s
    end

    def render_object_row(object, options)
      super
      return unless options[:format] == :html
      return unless show_simple_checklists?
      return unless object.is_a?(Issue)
      return unless object.project&.module_enabled?(:simple_checklists)
      return unless User.current.allowed_to?(:view_checklists, object.project)

      items = object.simple_checklist_items.includes(:assigned_to, :checklist_status).ordered.to_a
      return if items.empty?

      # Pre-calculate section SLA statuses
      sla_map = {}
      i = 0
      while i < items.size
        if items[i].is_section?
          sec = items[i]
          children = []
          j = i + 1
          while j < items.size && !items[j].is_section?
            children << items[j]
            j += 1
          end
          sla_map[sec.id] = object.sc_section_sla_status(sec, children)
          i = j
        else
          i += 1
        end
      end

      # Render sections and dated items as child rows under the issue
      visible_rows = items.select { |it| it.is_section? || it.due_date.present? }
      return if visible_rows.empty?

      prev_sec_end = object.start_date || date_from
      increment_indent(options) do
        visible_rows.each do |item|
          sla = item.is_section? ? sla_map[item.id] : nil
          render_simple_checklist_gantt_row(object, item, sla, prev_sec_end, options)
          prev_sec_end = item.due_date if item.is_section? && item.due_date.present?
          options[:top] += options[:top_increment]
          @number_of_rows += 1
          raise Redmine::Helpers::Gantt::MaxLinesLimitReached if @max_rows && @number_of_rows >= @max_rows
        end
      end
    end

    private

    def show_simple_checklists?
      view&.params && view.params[:show_checklists].to_s == '1'
    end

    def render_simple_checklist_gantt_row(issue, item, sla, prev_sec_end, options)
      unless options[:only] == :lines || options[:only] == :selected_columns
        style = +"position:absolute;top:#{options[:top]}px;left:#{options[:indent]}px;"
        style << "width:#{options[:subject_width] - options[:indent]}px;" if options[:subject_width]
        icon = item.is_section? ? '▪ ' : (item.is_done? ? '✓ ' : '◆ ')
        cls = +"sc-gantt-subj"
        cls << ' is-section' if item.is_section?
        cls << ' is-done' if item.is_done?
        cls << " is-sla-#{sla}" if sla
        label = +"#{icon}#{item.subject}"
        label << " (#{item.assigned_to.name})" if item.assigned_to
        @subjects << view.content_tag(:div, label, class: cls, style: style, title: label)
      end

      unless options[:only] == :subjects || options[:only] == :selected_columns
        return unless item.due_date.present?

        if item.is_section?
          s_date = [prev_sec_end || item.due_date, item.due_date].min
          coords = coordinates(s_date, item.due_date, nil, options[:zoom])
          if coords[:start] && coords[:end]
            width = [coords[:end] - coords[:start], 8].max
            bar_cls = +"sc-gantt-section-bar"
            bar_cls << (sla ? " is-sla-#{sla}" : ' is-default')
            bar_style = +"position:absolute;top:#{options[:top] + 2}px;left:#{coords[:start]}px;width:#{width}px;"
            bar_style << "background:#{item.color};" if item.color.present? && sla.nil?
            @lines << view.content_tag(
              :div,
              '',
              class: bar_cls,
              style: bar_style,
              title: "#{item.subject} (#{view.format_date(item.due_date)})"
            )
          end
        else
          coords = coordinates(item.due_date, item.due_date, nil, options[:zoom])
          if coords[:start]
            m_cls = +"sc-gantt-milestone"
            m_cls << (item.is_done? ? ' is-done' : (item.overdue? ? ' is-overdue' : ' is-open'))
            m_style = "position:absolute;top:#{options[:top]}px;left:#{coords[:start]}px;"
            tip = "#{item.subject} — #{view.format_date(item.due_date)}"
            tip << " [#{item.checklist_status.name}]" if item.checklist_status
            @lines << view.content_tag(:div, '◆', class: m_cls, style: m_style, title: tip)
          end
        end
      end
    end
  end
end
