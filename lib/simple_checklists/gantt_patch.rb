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
      issue_top = options[:top]
      super
      return unless options[:format] == :html
      return unless show_simple_checklists?
      return unless object.is_a?(Issue)
      return unless object.project&.module_enabled?(:simple_checklists)
      return unless User.current.allowed_to?(:view_checklists, object.project)

      items = object.simple_checklist_items.includes(:assigned_to, :checklist_status).ordered.to_a
      return if items.empty?

      all_dates = items.filter_map(&:due_date)
      return if all_dates.empty?

      # If the issue itself has no start/due dates, draw a summary checklist span bar on the issue row
      if object.start_date.nil? && object.due_date.nil? &&
         !(options[:only] == :subjects || options[:only] == :selected_columns)
        render_issue_checklist_span_bar(object, all_dates.min, all_dates.max, issue_top, options)
      end

      # Build visible rows: sections that have own due_date OR dated children, plus all dated items
      visible_entries = []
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
          dated_children = children.select { |c| c.due_date.present? }
          child_dates = dated_children.map(&:due_date)
          eff_due = sec.due_date || child_dates.max
          if eff_due.present?
            eff_start = [object.start_date, child_dates.min, eff_due].compact.min
            sla = object.sc_section_sla_status(sec, children)
            visible_entries << { item: sec, sla: sla, start_date: eff_start, due_date: eff_due, depth: 1 }
            dated_children.each do |child|
              visible_entries << { item: child, sla: nil, start_date: child.due_date, due_date: child.due_date, depth: 2 }
            end
          end
          i = j
        else
          if items[i].due_date.present?
            visible_entries << { item: items[i], sla: nil, start_date: items[i].due_date, due_date: items[i].due_date, depth: 1 }
          end
          i += 1
        end
      end

      return if visible_entries.empty?

      increment_indent(options) do
        visible_entries.each do |entry|
          render_simple_checklist_gantt_row(entry, options)
          options[:top] += options[:top_increment]
          @number_of_rows += 1
          raise Redmine::Helpers::Gantt::MaxLinesLimitReached if @max_rows && @number_of_rows >= @max_rows
        end
      end
    end

    private

    def show_simple_checklists?
      return true unless view&.params&.key?(:show_checklists)

      view.params[:show_checklists].to_s != '0'
    end

    def short_gantt_date(d)
      d.strftime('%d.%m')
    end

    def render_issue_checklist_span_bar(issue, min_date, max_date, top, options)
      coords = coordinates(min_date, max_date, nil, options[:zoom])
      return unless coords[:start] && coords[:end]

      width = [coords[:end] - coords[:start], 10].max
      range_txt = min_date == max_date ? short_gantt_date(max_date) : "#{short_gantt_date(min_date)}–#{short_gantt_date(max_date)}"
      bar_style = "position:absolute;top:#{top + 3}px;left:#{coords[:start]}px;width:#{width}px;"
      @lines << view.content_tag(
        :div,
        '',
        class: 'sc-gantt-issue-span',
        style: bar_style,
        title: "#{issue.subject}: #{view.format_date(min_date)} – #{view.format_date(max_date)}"
      )
      lbl_style = "position:absolute;top:#{top + 1}px;left:#{coords[:start] + width + 6}px;"
      @lines << view.content_tag(:div, range_txt, class: 'sc-gantt-date-label is-summary', style: lbl_style)
    end

    def render_simple_checklist_gantt_row(entry, options)
      item = entry[:item]
      sla = entry[:sla]
      s_date = entry[:start_date]
      due = entry[:due_date]

      unless options[:only] == :lines || options[:only] == :selected_columns
        extra_indent = entry[:depth] == 2 ? 34 : 16
        left_px = options[:indent] + extra_indent
        style = +"position:absolute;top:#{options[:top]}px;left:#{left_px}px;"
        style << "width:#{[options[:subject_width] - left_px, 40].max}px;" if options[:subject_width]
        icon = item.is_section? ? '▪ ' : (item.is_done? ? '✓ ' : '◆ ')
        cls = +"sc-gantt-subj"
        cls << ' is-section' if item.is_section?
        cls << ' is-done' if item.is_done?
        cls << " is-sla-#{sla}" if sla
        date_str = due ? short_gantt_date(due) : nil
        title_txt = +"#{icon}#{item.subject}"
        title_txt << " [#{view.format_date(due)}]" if due
        title_txt << " (#{item.assigned_to.name})" if item.assigned_to

        inner = ERB::Util.html_escape("#{icon}#{item.subject}").html_safe
        if date_str
          inner += view.content_tag(:span, date_str, class: 'sc-gantt-subj-date')
        end
        if item.assigned_to
          inner += view.content_tag(:span, " · #{item.assigned_to.name}", class: 'sc-gantt-subj-assignee')
        end
        @subjects << view.content_tag(:div, inner, class: cls, style: style, title: title_txt)
      end

      unless options[:only] == :subjects || options[:only] == :selected_columns
        return unless due.present?

        if item.is_section?
          coords = coordinates(s_date || due, due, nil, options[:zoom])
          if coords[:start] && coords[:end]
            width = [coords[:end] - coords[:start], 10].max
            bar_cls = +"sc-gantt-section-bar"
            bar_cls << (sla ? " is-sla-#{sla}" : ' is-default')
            bar_style = +"position:absolute;top:#{options[:top] + 3}px;left:#{coords[:start]}px;width:#{width}px;"
            bar_style << "background:#{item.color};" if item.color.present? && sla.nil?
            range_txt = s_date && s_date != due ? "#{short_gantt_date(s_date)}–#{short_gantt_date(due)}" : short_gantt_date(due)
            @lines << view.content_tag(
              :div,
              '',
              class: bar_cls,
              style: bar_style,
              title: "#{item.subject} (#{range_txt})"
            )
            lbl_style = "position:absolute;top:#{options[:top] + 1}px;left:#{coords[:start] + width + 6}px;"
            @lines << view.content_tag(:div, range_txt, class: 'sc-gantt-date-label is-section', style: lbl_style)
          end
        else
          coords = coordinates(due, due, nil, options[:zoom])
          if coords[:start]
            m_cls = +"sc-gantt-milestone"
            m_cls << (item.is_done? ? ' is-done' : (item.overdue? ? ' is-overdue' : ' is-open'))
            m_style = "position:absolute;top:#{options[:top]}px;left:#{coords[:start]}px;"
            tip = "#{item.subject} — #{view.format_date(due)}"
            tip << " [#{item.checklist_status.name}]" if item.checklist_status
            @lines << view.content_tag(:div, '◆', class: m_cls, style: m_style, title: tip)

            lbl_style = "position:absolute;top:#{options[:top] + 1}px;left:#{coords[:start] + 10}px;"
            @lines << view.content_tag(:div, short_gantt_date(due), class: 'sc-gantt-date-label', style: lbl_style, title: tip)
          end
        end
      end
    end
  end
end
