# frozen_string_literal: true

module SimpleChecklists
  module AttachmentPatch
    def validate_file_extension
      if container_type == 'SimpleChecklistItem' && container&.project
        setting = SimpleChecklistProjectSetting.for_project(container.project)
        unless setting.extension_allowed?(filename)
          errors.add(:base, l(:error_attachment_extension_not_allowed, extension: File.extname(filename)))
        end
        return
      end

      super
    end
  end
end
