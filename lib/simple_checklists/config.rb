# frozen_string_literal: true

module SimpleChecklists
  module Config
    module_function

    def settings
      Setting.plugin_simple_checklists.is_a?(Hash) ? Setting.plugin_simple_checklists : {}
    end

    def resolve_value(key, project = nil)
      if project
        ps = SimpleChecklistProjectSetting.find_by(project_id: project.id)
        proj_val = ps&.public_send(key) if ps&.respond_to?(key)
        return proj_val.to_s if proj_val.present?
      end
      settings[key.to_s].to_s
    end

    def done_ratio_enabled?(project = nil)
      resolve_value(:issue_done_ratio, project) == '1'
    end

    def block_issue_closing?(project = nil)
      %w[1 all required].include?(resolve_value(:block_issue_closing, project))
    end

    def block_closing_mode(project = nil)
      val = resolve_value(:block_issue_closing, project)
      return :required if val == 'required'
      return :all if %w[1 all].include?(val)

      :none
    end

    def save_log?(project = nil)
      resolve_value(:save_log, project) == '1'
    end

    def shift_dates_with_issue?(project = nil)
      resolve_value(:shift_dates_with_issue, project) == '1'
    end

    def enforce_issue_due_date?(project = nil)
      resolve_value(:enforce_issue_due_date, project) == '1'
    end

    def show_template_label?(project = nil)
      resolve_value(:show_template_label, project) != '0'
    end

    def require_comment_on_edit?(project = nil)
      resolve_value(:require_comment_on_edit, project) != '0'
    end

    def comments_per_page(project = nil)
      val = resolve_value(:comments_per_page, project).to_i
      val = 6 if val <= 0
      val.clamp(1, 50)
    end

    def files_per_page(project = nil)
      val = resolve_value(:files_per_page, project).to_i
      val = 6 if val <= 0
      val.clamp(1, 50)
    end

    def global_max_file_size_kb
      val = settings['max_file_size_kb'].to_i
      val = SimpleChecklistProjectSetting::MAX_ALLOWED_FILE_SIZE_KB if val <= 0
      val.clamp(1, SimpleChecklistProjectSetting::MAX_ALLOWED_FILE_SIZE_KB)
    end

    def global_max_item_length
      val = settings['max_item_length'].to_i
      val = SimpleChecklistProjectSetting::MAX_SUBJECT_LENGTH if val <= 0
      val.clamp(SimpleChecklistProjectSetting::MIN_SUBJECT_LENGTH, SimpleChecklistProjectSetting::MAX_SUBJECT_LENGTH)
    end

    def global_max_section_length
      val = settings['max_section_length'].to_i
      val = SimpleChecklistProjectSetting::MAX_SUBJECT_LENGTH if val <= 0
      val.clamp(SimpleChecklistProjectSetting::MIN_SUBJECT_LENGTH, SimpleChecklistProjectSetting::MAX_SUBJECT_LENGTH)
    end
  end
end
