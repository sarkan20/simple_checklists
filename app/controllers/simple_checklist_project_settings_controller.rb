# frozen_string_literal: true

class SimpleChecklistProjectSettingsController < ApplicationController
  before_action :find_project_by_project_id
  before_action :authorize

  def update
    setting = SimpleChecklistProjectSetting.find_or_initialize_by(project_id: @project.id)
    if setting.update(setting_params)
      flash[:notice] = l(:notice_successful_update)
    else
      flash[:error] = setting.errors.full_messages.join(', ')
    end
    redirect_to settings_project_path(@project, tab: 'simple_checklists')
  end

  private

  def setting_params
    params.require(:simple_checklist_project_setting).permit(
      :allowed_extensions, :denied_extensions, :max_file_size_kb,
      :max_item_length, :max_section_length,
      :comments_per_page, :files_per_page,
      :issue_done_ratio, :block_issue_closing, :save_log,
      :shift_dates_with_issue, :enforce_issue_due_date, :show_template_label, :require_comment_on_edit
    )
  end
end
