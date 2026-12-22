# frozen_string_literal: true

class SimpleChecklistComment < ApplicationRecord
  self.table_name = 'simple_checklist_comments'

  belongs_to :checklist_item,
             class_name: 'SimpleChecklistItem',
             foreign_key: :simple_checklist_item_id
  belongs_to :user

  validates :body, presence: true, length: { maximum: 4000 }

  scope :chronological, -> { order(:created_at, :id) }

  def deletable_by?(usr = User.current)
    return false unless usr&.logged?

    usr.admin? || user_id == usr.id || usr.allowed_to?(:edit_checklists, checklist_item&.project)
  end

  def as_comment_json(viewer = User.current)
    {
      id: id,
      body: body,
      user_id: user_id,
      user_name: user&.name || '—',
      created_at: created_at&.strftime('%Y-%m-%d %H:%M'),
      can_delete: deletable_by?(viewer)
    }
  end
end
