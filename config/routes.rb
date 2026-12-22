# frozen_string_literal: true

Rails.application.routes.draw do
  resources :issues, only: [] do
    resources :simple_checklists, only: [:index, :create, :update, :destroy] do
      member do
        patch :toggle
        patch :change_status
        post :convert_to_subtask
        post :add_comment
        delete :delete_comment
        post :upload_attachment
        delete :delete_attachment
      end
      collection do
        patch :reorder
        post :apply_template
        post :save_as_template
        post :expand_to_subtasks
      end
    end
  end

  resources :simple_checklist_templates, except: [:show]
  resources :simple_checklist_template_categories, only: [:create, :destroy]
  resources :simple_checklist_statuses, only: [:create, :update, :destroy]

  resources :projects, only: [] do
    resources :simple_checklist_templates, except: [:show]
    resources :simple_checklist_statuses, only: [:create, :update, :destroy] do
      collection do
        post :update_bindings
      end
    end
    patch 'simple_checklist_settings', to: 'simple_checklist_project_settings#update', as: :simple_checklist_settings
  end
end
