# frozen_string_literal: true

class SimpleChecklistsController < ApplicationController
  accept_api_auth :index, :create, :update, :destroy, :toggle, :change_status, :reorder, :apply_template, :save_as_template, :convert_to_subtask, :expand_to_subtasks, :add_comment, :delete_comment, :upload_attachment, :delete_attachment

  before_action :find_issue_and_project
  before_action :authorize
  before_action :find_item, only: [:update, :destroy, :toggle, :change_status, :convert_to_subtask, :add_comment, :delete_comment, :upload_attachment, :delete_attachment]

  def index
    render json: {
      items: @issue.simple_checklist_items.ordered.map(&:as_checklist_json),
      stats: checklist_stats
    }
  end

  def create
    item = @issue.simple_checklist_items.build(item_params)
    item.position = @issue.simple_checklist_items.maximum(:position).to_i + 1
    if item.save
      @issue.sync_done_ratio_from_checklist!
      SimpleChecklists::JournalLogger.log_change(@issue, action: 'added', subject: item.subject)
      render json: { item: item.as_checklist_json, stats: checklist_stats }, status: :created
    else
      render json: { errors: item.errors.full_messages }, status: :unprocessable_entity
    end
  end

  def update
    old_subject = @item.subject
    if @item.update(item_params)
      if old_subject != @item.subject
        SimpleChecklists::JournalLogger.log_change(@issue, action: 'changed', old_subject: old_subject, subject: @item.subject)
      end
      render json: { item: @item.as_checklist_json, stats: checklist_stats }
    else
      render json: { errors: @item.errors.full_messages }, status: :unprocessable_entity
    end
  end

  def toggle
    if @item.is_section?
      render json: { error: 'Cannot toggle a section header' }, status: :unprocessable_entity
      return
    end

    new_done = !@item.is_done?
    old_assignee_name = @item.assigned_to&.name || '—'
    reassigned = false
    if new_done && User.current.logged? && @item.assigned_to_id != User.current.id &&
       @project.assignable_users.any? { |u| u.id == User.current.id }
      @item.assigned_to_id = User.current.id
      reassigned = true
    end

    @item.is_done = new_done
    @item.save!
    @issue.sync_done_ratio_from_checklist!
    if reassigned
      SimpleChecklists::JournalLogger.log_change(
        @issue,
        action: 'changed',
        old_subject: "#{@item.subject} (#{l(:field_assigned_to)}: #{old_assignee_name})",
        subject: "#{@item.subject} (#{l(:field_assigned_to)}: #{User.current.name})"
      )
    end
    SimpleChecklists::JournalLogger.log_change(
      @issue,
      action: @item.is_done? ? 'done' : 'undone',
      subject: @item.subject
    )
    render json: { item: @item.as_checklist_json, stats: checklist_stats }
  end

  def change_status
    new_status_id = params[:status_id].presence&.to_i
    old_status_name = @item.checklist_status&.name || '—'
    old_assignee_name = @item.assigned_to&.name || '—'
    was_done = @item.is_done?
    @item.status_id = new_status_id

    reassigned = false
    new_status = new_status_id ? SimpleChecklistStatus.find_by(id: new_status_id) : nil
    if !@item.is_section? && new_status&.is_closed? && !was_done &&
       User.current.logged? && @item.assigned_to_id != User.current.id &&
       @project.assignable_users.any? { |u| u.id == User.current.id }
      @item.assigned_to_id = User.current.id
      reassigned = true
    end

    if @item.save
      @issue.sync_done_ratio_from_checklist! unless @item.is_section?
      if reassigned
        SimpleChecklists::JournalLogger.log_change(
          @issue,
          action: 'changed',
          old_subject: "#{@item.subject} (#{l(:field_assigned_to)}: #{old_assignee_name})",
          subject: "#{@item.subject} (#{l(:field_assigned_to)}: #{User.current.name})"
        )
      end
      new_status_name = @item.checklist_status&.name || '—'
      if old_status_name != new_status_name
        SimpleChecklists::JournalLogger.log_change(
          @issue,
          action: 'changed',
          old_subject: "#{@item.subject} [#{old_status_name}]",
          subject: "#{@item.subject} [#{new_status_name}]"
        )
      end
      render json: { item: @item.as_checklist_json, stats: checklist_stats }
    else
      render json: { errors: @item.errors.full_messages }, status: :unprocessable_entity
    end
  end

  def destroy
    deleted_subject = @item.subject
    @item.destroy!
    @issue.sync_done_ratio_from_checklist!
    SimpleChecklists::JournalLogger.log_change(@issue, action: 'deleted', subject: deleted_subject)
    render json: { deleted_id: @item.id, stats: checklist_stats }
  end

  def reorder
    ids = Array(params[:ids]).map(&:to_i).uniq
    SimpleChecklistItem.transaction do
      ids.each_with_index do |item_id, idx|
        @issue.simple_checklist_items.where(id: item_id).update_all(position: idx + 1)
      end
    end
    render json: { ok: true, stats: checklist_stats }
  end

  def apply_template
    template = SimpleChecklistTemplate.visible_for(@project, User.current).find(params[:template_id])
    created = template.apply_to_issue!(@issue, user: User.current, log: true)
    render json: {
      items: created.map(&:as_checklist_json),
      stats: checklist_stats
    }, status: :created
  rescue ActiveRecord::RecordNotFound
    render json: { error: 'Template not found' }, status: :not_found
  end

  def save_as_template
    scope = params[:scope].to_s == 'public' ? 'public' : 'project'
    if scope == 'public' && !User.current.admin?
      render json: { error: l(:notice_not_authorized) }, status: :forbidden
      return
    end

    items = @issue.simple_checklist_items.ordered
    if items.empty?
      render json: { error: l(:error_simple_checklist_empty_template) }, status: :unprocessable_entity
      return
    end

    lines = items.map do |it|
      prefix = it.is_section? ? '## ' : (it.is_required? ? '! ' : '')
      suffix = it.color.present? ? " [#{it.color}]" : ''
      "#{prefix}#{it.subject}#{suffix}"
    end.join("\n")
    tpl = SimpleChecklistTemplate.new(
      name: params[:name].to_s.strip,
      project: (scope == 'public' ? nil : @project),
      category_id: params[:category_id].presence,
      tracker_id: (params[:bind_tracker].to_s == '1' ? @issue.tracker_id : nil),
      user: User.current,
      is_public: true,
      is_default: false,
      template_items: lines
    )

    if tpl.save
      label = tpl.category ? "[#{tpl.category.name}] #{tpl.name}" : tpl.name
      render json: { template: { id: tpl.id, name: tpl.name, label: label, scope: scope } }, status: :created
    else
      render json: { errors: tpl.errors.full_messages }, status: :unprocessable_entity
    end
  end

  def convert_to_subtask
    if @item.is_section?
      render json: { error: 'Cannot convert a section header' }, status: :unprocessable_entity
      return
    end
    unless User.current.allowed_to?(:add_issues, @project) && User.current.allowed_to?(:manage_subtasks, @project)
      render json: { error: l(:notice_not_authorized) }, status: :forbidden
      return
    end

    subtask = Issue.new(
      project: @project,
      tracker: @issue.tracker,
      parent_issue_id: @issue.id,
      subject: @item.subject,
      author: User.current,
      assigned_to: @item.assigned_to || @issue.assigned_to,
      due_date: @item.due_date,
      priority: @issue.priority,
      status: @issue.tracker.default_status || IssueStatus.first
    )
    subtask.simple_checklist_enabled = '0'

    if subtask.save
      SimpleChecklists::JournalLogger.log_change(
        @issue,
        action: 'changed',
        old_subject: @item.subject,
        subject: "#{@item.subject} (##{subtask.id})"
      )
      render json: {
        subtask_id: subtask.id,
        subtask_url: issue_path(subtask)
      }, status: :created
    else
      render json: { errors: subtask.errors.full_messages }, status: :unprocessable_entity
    end
  end

  def expand_to_subtasks
    unless User.current.allowed_to?(:add_issues, @project) && User.current.allowed_to?(:manage_subtasks, @project)
      render json: { error: l(:notice_not_authorized) }, status: :forbidden
      return
    end

    all_items = @issue.simple_checklist_items.ordered.to_a
    if params[:section_id].present?
      sec_idx = all_items.index { |i| i.id == params[:section_id].to_i && i.is_section? }
      if sec_idx.nil?
        render json: { error: 'Section not found' }, status: :not_found
        return
      end
      selected = [all_items[sec_idx]]
      j = sec_idx + 1
      while j < all_items.size && !all_items[j].is_section?
        selected << all_items[j]
        j += 1
      end
      target_items = selected
    else
      target_items = all_items
    end

    if target_items.empty?
      render json: { error: l(:label_no_data) }, status: :unprocessable_entity
      return
    end

    link_seq = params[:link_sequential].to_s == '1'
    created = []
    current_section_issue = nil
    prev_task_issue = nil
    default_status = @issue.tracker.default_status || IssueStatus.first
    base_start = @issue.start_date || User.current.today

    ActiveRecord::Base.transaction do
      target_items.each do |item|
        parent_id = item.is_section? ? @issue.id : (current_section_issue&.id || @issue.id)
        item_due = item.due_date || current_section_issue&.due_date || @issue.due_date
        item_start = (item_due && item_due < base_start) ? item_due : base_start

        sub = Issue.new(
          project: @project,
          tracker: @issue.tracker,
          parent_issue_id: parent_id,
          subject: item.subject,
          author: User.current,
          assigned_to: item.assigned_to || @issue.assigned_to,
          start_date: item_start,
          due_date: item_due,
          priority: @issue.priority,
          status: default_status
        )
        sub.simple_checklist_enabled = '0'
        sub.save!
        created << sub

        if item.is_section?
          current_section_issue = sub
          prev_task_issue = nil
        else
          if link_seq && prev_task_issue
            IssueRelation.create(
              issue_from: prev_task_issue,
              issue_to: sub,
              relation_type: IssueRelation::TYPE_PRECEDES
            )
          end
          prev_task_issue = sub
        end
      end
    end

    SimpleChecklists::JournalLogger.log_change(
      @issue,
      action: 'added',
      subject: l(:text_simple_checklist_expanded_subtasks_log, count: created.size)
    )
    render json: {
      created_count: created.size,
      subtask_ids: created.map(&:id),
      issue_url: issue_path(@issue)
    }, status: :created
  rescue ActiveRecord::RecordInvalid => e
    render json: { error: e.record.errors.full_messages.join(', ') }, status: :unprocessable_entity
  end

  def add_comment
    comment = @item.comments.build(body: params[:body].to_s.strip, user: User.current)
    if comment.save
      SimpleChecklists::JournalLogger.log_change(
        @issue,
        action: 'commented',
        old_subject: @item.subject,
        subject: comment.body.truncate(120)
      )
      render json: {
        comment: comment.as_comment_json(User.current),
        comments_count: @item.comments.count
      }, status: :created
    else
      render json: { errors: comment.errors.full_messages }, status: :unprocessable_entity
    end
  end

  def delete_comment
    comment = @item.comments.find(params[:comment_id])
    unless comment.deletable_by?(User.current)
      render json: { error: l(:notice_not_authorized) }, status: :forbidden
      return
    end

    deleted_body = comment.body.truncate(120)
    comment.destroy!
    SimpleChecklists::JournalLogger.log_change(
      @issue,
      action: 'comment_deleted',
      old_subject: @item.subject,
      subject: deleted_body
    )
    render json: { deleted_id: comment.id, comments_count: @item.comments.count }
  rescue ActiveRecord::RecordNotFound
    render json: { error: 'Comment not found' }, status: :not_found
  end

  def upload_attachment
    file = params[:file]
    if file.blank?
      render json: { error: l(:error_simple_checklist_file_missing) }, status: :unprocessable_entity
      return
    end

    proj_setting = SimpleChecklistProjectSetting.for_project(@project)
    max_bytes = proj_setting.max_file_size_bytes
    if file.respond_to?(:size) && file.size.to_i > max_bytes
      render json: {
        error: l(:error_simple_checklist_file_too_large, max_kb: (max_bytes / 1024))
      }, status: :unprocessable_entity
      return
    end

    orig_name = file.respond_to?(:original_filename) ? file.original_filename : file.to_s
    unless proj_setting.extension_allowed?(orig_name)
      msg = if proj_setting.effective_allowed_extensions.any?
              l(:error_simple_checklist_file_type_not_allowed, allowed: proj_setting.effective_allowed_extensions.join(', '))
            else
              l(:error_simple_checklist_file_type_denied, denied: proj_setting.effective_denied_extensions.join(', '))
            end
      render json: { error: msg }, status: :unprocessable_entity
      return
    end

    attachment = Attachment.new(file: file, author: User.current)
    attachment.container = @item
    if attachment.save
      SimpleChecklists::JournalLogger.log_change(
        @issue,
        action: 'file_added',
        old_subject: @item.subject,
        subject: attachment.filename
      )
      render json: {
        attachment: {
          id: attachment.id,
          filename: attachment.filename,
          filesize: attachment.filesize,
          author_name: attachment.author&.name || '—',
          download_url: download_named_attachment_path(attachment, attachment.filename),
          can_delete: User.current.admin? || attachment.author_id == User.current.id
        },
        attachments_count: @item.attachments.count
      }, status: :created
    else
      render json: { errors: attachment.errors.full_messages }, status: :unprocessable_entity
    end
  end

  def delete_attachment
    attachment = @item.attachments.find(params[:attachment_id])
    can_del = User.current.admin? || attachment.author_id == User.current.id
    unless can_del
      render json: { error: l(:notice_not_authorized) }, status: :forbidden
      return
    end

    fname = attachment.filename
    attachment.destroy!
    SimpleChecklists::JournalLogger.log_change(
      @issue,
      action: 'file_deleted',
      old_subject: @item.subject,
      subject: fname
    )
    render json: { deleted_id: attachment.id, attachments_count: @item.attachments.count }
  rescue ActiveRecord::RecordNotFound
    render json: { error: 'Attachment not found' }, status: :not_found
  end

  private

  def find_issue_and_project
    @issue = Issue.find(params[:issue_id])
    @project = @issue.project
    render_403 unless @issue.visible?
  rescue ActiveRecord::RecordNotFound
    render_404
  end

  def find_item
    @item = @issue.simple_checklist_items.find(params[:id])
  rescue ActiveRecord::RecordNotFound
    render_404
  end

  def item_params
    params.require(:simple_checklist_item).permit(
      :subject, :is_done, :is_section, :is_required, :is_locked, :position, :assigned_to_id, :due_date, :color, :status_id
    )
  end

  def checklist_stats
    @issue.simple_checklist_items.reload
    {
      done: @issue.checklist_done_count,
      total: @issue.checklist_total_count,
      percent: @issue.checklist_progress_percent,
      done_ratio: @issue.done_ratio,
      sync_done_ratio: SimpleChecklists::Config.done_ratio_enabled?(@project)
    }
  end
end
