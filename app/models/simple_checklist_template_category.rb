# frozen_string_literal: true

class SimpleChecklistTemplateCategory < ActiveRecord::Base
  has_many :templates,
           class_name: 'SimpleChecklistTemplate',
           foreign_key: :category_id,
           dependent: :nullify

  validates :name, presence: true, length: { maximum: 255 }

  scope :ordered, -> { order(:position, :name) }
end
