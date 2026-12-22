# frozen_string_literal: true

module SimpleChecklists
  module ProjectsHelperPatch
    def project_settings_tabs
      tabs = super
      if @project.module_enabled?(:simple_checklists) && User.current.allowed_to?(:manage_checklist_templates, @project)
        tabs << {
          name: 'simple_checklists',
          action: :manage_checklist_templates,
          partial: 'projects/settings/simple_checklists',
          label: :label_simple_checklist_templates
        }
      end
      tabs
    end
  end
end
