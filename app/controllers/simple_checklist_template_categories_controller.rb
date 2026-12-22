# frozen_string_literal: true

class SimpleChecklistTemplateCategoriesController < ApplicationController
  before_action :require_admin

  def create
    cat = SimpleChecklistTemplateCategory.new(params.require(:simple_checklist_template_category).permit(:name, :position))
    respond_to do |format|
      if cat.save
        format.html do
          flash[:notice] = l(:notice_successful_create)
          redirect_to plugin_settings_path('simple_checklists')
        end
        format.json { render json: { id: cat.id, name: cat.name }, status: :created }
      else
        format.html do
          flash[:error] = cat.errors.full_messages.join(', ')
          redirect_to plugin_settings_path('simple_checklists')
        end
        format.json { render json: { errors: cat.errors.full_messages }, status: :unprocessable_entity }
      end
    end
  end

  def destroy
    cat = SimpleChecklistTemplateCategory.find(params[:id])
    cat.destroy!
    respond_to do |format|
      format.html do
        flash[:notice] = l(:notice_successful_delete)
        redirect_to plugin_settings_path('simple_checklists')
      end
      format.json { render json: { deleted_id: cat.id } }
    end
  rescue ActiveRecord::RecordNotFound
    render_404
  end
end
