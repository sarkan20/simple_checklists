# frozen_string_literal: true

class SimpleChecklistStatusesController < ApplicationController
  before_action :find_optional_project
  before_action :authorize_status_management
  before_action :find_status, only: [:update, :destroy]

  def create
    @status = SimpleChecklistStatus.new(status_params)
    @status.project = @project

    if @status.save
      respond_to do |format|
        format.html do
          flash[:notice] = l(:notice_successful_create)
          redirect_to redirect_target
        end
        format.json { render json: { id: @status.id, name: @status.name, color: @status.color, is_closed: @status.is_closed? }, status: :created }
      end
    else
      respond_to do |format|
        format.html do
          flash[:error] = @status.errors.full_messages.join(', ')
          redirect_to redirect_target
        end
        format.json { render json: { errors: @status.errors.full_messages }, status: :unprocessable_entity }
      end
    end
  end

  def update
    if @status.update(status_params)
      respond_to do |format|
        format.html do
          flash[:notice] = l(:notice_successful_update)
          redirect_to redirect_target
        end
        format.json { render json: { id: @status.id, name: @status.name, color: @status.color, is_closed: @status.is_closed? } }
      end
    else
      respond_to do |format|
        format.html do
          flash[:error] = @status.errors.full_messages.join(', ')
          redirect_to redirect_target
        end
        format.json { render json: { errors: @status.errors.full_messages }, status: :unprocessable_entity }
      end
    end
  end

  def destroy
    @status.destroy
    respond_to do |format|
      format.html do
        flash[:notice] = l(:notice_successful_delete)
        redirect_to redirect_target
      end
      format.json { head :no_content }
    end
  end

  def update_bindings
    return render_403 unless @project

    global_ids = Array(params[:global_status_ids]).map(&:to_i).select { |id| id > 0 }
    valid_global_ids = SimpleChecklistStatus.global.where(id: global_ids).pluck(:id)

    SimpleChecklistProjectStatus.transaction do
      SimpleChecklistProjectStatus.where(project_id: @project.id).where.not(status_id: valid_global_ids).delete_all
      existing_ids = SimpleChecklistProjectStatus.where(project_id: @project.id).pluck(:status_id)
      (valid_global_ids - existing_ids).each do |sid|
        SimpleChecklistProjectStatus.create!(project_id: @project.id, status_id: sid)
      end
    end

    respond_to do |format|
      format.html do
        flash[:notice] = l(:notice_successful_update)
        redirect_to redirect_target
      end
      format.json { render json: { bound_ids: valid_global_ids } }
    end
  end

  private

  def find_optional_project
    @project = Project.find(params[:project_id]) if params[:project_id].present?
  rescue ActiveRecord::RecordNotFound
    render_404
  end

  def authorize_status_management
    if @project
      return render_403 unless User.current.allowed_to?(:manage_checklist_templates, @project)
    else
      return render_403 unless User.current.admin?
    end
  end

  def find_status
    scope = @project ? SimpleChecklistStatus.where(project_id: @project.id) : SimpleChecklistStatus.global
    @status = scope.find(params[:id])
  rescue ActiveRecord::RecordNotFound
    render_404
  end

  def status_params
    params.require(:simple_checklist_status).permit(:name, :color, :is_closed, :position)
  end

  def redirect_target
    if @project
      settings_project_path(@project, tab: 'simple_checklists')
    else
      plugin_settings_path('simple_checklists')
    end
  end
end
