# frozen_string_literal: true

class SimpleChecklistTemplatesController < ApplicationController
  before_action :find_optional_project_for_templates
  before_action :authorize_template_access
  before_action :find_template, only: [:edit, :update, :destroy]

  def index
    @categories = SimpleChecklistTemplateCategory.ordered
    @templates = if @project
                   SimpleChecklistTemplate.where(project_id: @project.id).includes(:category, :tracker).ordered
                 else
                   SimpleChecklistTemplate.where(project_id: nil).includes(:category, :tracker).ordered
                 end
  end

  def new
    source = params[:copy_from_id].present? ? SimpleChecklistTemplate.where(project_id: nil, is_public: true).find_by(id: params[:copy_from_id]) : nil
    @template = SimpleChecklistTemplate.new(
      project: @project,
      name: source ? source.name : nil,
      category_id: source ? source.category_id : nil,
      tracker_id: params[:tracker_id].presence || source&.tracker_id,
      is_public: true,
      is_default: params[:is_default].to_s == '1' || (source ? source.is_default? : false),
      template_items: source ? source.template_items : nil
    )
    load_form_collections
  end

  def create
    @template = SimpleChecklistTemplate.new(template_params)
    @template.project = @project
    @template.user = User.current
    if @template.save
      flash[:notice] = l(:notice_successful_create)
      redirect_to templates_redirect_path
    else
      load_form_collections
      render :new
    end
  end

  def edit
    load_form_collections
  end

  def update
    if @template.update(template_params)
      flash[:notice] = l(:notice_successful_update)
      redirect_to templates_redirect_path
    else
      load_form_collections
      render :edit
    end
  end

  def destroy
    @template.destroy!
    flash[:notice] = l(:notice_successful_delete)
    redirect_to templates_redirect_path
  end

  private

  def find_optional_project_for_templates
    @project = Project.find(params[:project_id]) if params[:project_id].present?
  rescue ActiveRecord::RecordNotFound
    render_404
  end

  def authorize_template_access
    if @project
      authorize_global if false
      return render_403 unless @project.module_enabled?(:simple_checklists)
      return render_403 unless User.current.allowed_to?(:manage_checklist_templates, @project)
    else
      require_admin
    end
  end

  def find_template
    scope = @project ? SimpleChecklistTemplate.where(project_id: @project.id) : SimpleChecklistTemplate.where(project_id: nil)
    @template = scope.find(params[:id])
  rescue ActiveRecord::RecordNotFound
    render_404
  end

  def load_form_collections
    @categories = SimpleChecklistTemplateCategory.ordered
    @trackers = @project ? @project.trackers.sorted : Tracker.sorted
  end

  def template_params
    params.require(:simple_checklist_template).permit(
      :name, :category_id, :tracker_id, :is_public, :is_default, :template_items
    )
  end

  def templates_redirect_path
    if @project
      settings_project_path(@project, tab: 'simple_checklists')
    else
      plugin_settings_path('simple_checklists')
    end
  end
end
