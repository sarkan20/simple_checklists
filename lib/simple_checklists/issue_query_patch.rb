# frozen_string_literal: true

module SimpleChecklists
  module IssueQueryPatch
    def self.included(base)
      base.prepend(InstanceMethods)

      unless base.available_columns.any? { |c| c.name == :simple_checklist_progress }
        base.available_columns << QueryColumn.new(
          :simple_checklist_progress,
          caption: :label_simple_checklist_plural
        )
      end
    end

    module InstanceMethods
      def initialize_available_filters
        super
        if project.nil? || project.module_enabled?(:simple_checklists)
          add_available_filter(
            'simple_checklist_item',
            type: :text,
            name: l(:label_simple_checklist_filter_item)
          )
          add_available_filter(
            'simple_checklist_undone',
            type: :list,
            values: [[l(:general_text_yes), '1'], [l(:general_text_no), '0']],
            name: l(:label_simple_checklist_filter_undone)
          )
        end
      end

      def sql_for_simple_checklist_item_field(field, operator, value)
        table = SimpleChecklistItem.table_name
        issues_table = Issue.table_name
        case operator
        when '*'
          "EXISTS (SELECT 1 FROM #{table} WHERE #{table}.issue_id = #{issues_table}.id AND #{table}.is_section = #{ActiveRecord::Base.connection.quoted_false})"
        when '!*'
          "NOT EXISTS (SELECT 1 FROM #{table} WHERE #{table}.issue_id = #{issues_table}.id AND #{table}.is_section = #{ActiveRecord::Base.connection.quoted_false})"
        when '~'
          cond = sql_for_field(field, operator, value, table, 'subject')
          "EXISTS (SELECT 1 FROM #{table} WHERE #{table}.issue_id = #{issues_table}.id AND #{cond})"
        when '!~'
          cond = sql_for_field(field, '~', value, table, 'subject')
          "NOT EXISTS (SELECT 1 FROM #{table} WHERE #{table}.issue_id = #{issues_table}.id AND #{cond})"
        else
          '1=1'
        end
      end

      def sql_for_simple_checklist_undone_field(_field, operator, value)
        table = SimpleChecklistItem.table_name
        issues_table = Issue.table_name
        f_val = ActiveRecord::Base.connection.quoted_false
        has_undone_sql = "EXISTS (SELECT 1 FROM #{table} WHERE #{table}.issue_id = #{issues_table}.id AND #{table}.is_section = #{f_val} AND #{table}.is_done = #{f_val})"

        want_undone = (operator == '=' && value.include?('1')) || (operator == '!' && value.include?('0'))
        want_undone ? has_undone_sql : "NOT #{has_undone_sql}"
      end
    end
  end
end
