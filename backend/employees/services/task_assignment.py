from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import transaction
from datetime import date

from employees.models import (
    EmployeeProfile,
    OnboardingTask,
    WorkflowExecutionLog,
)
from employees.services.onboarding_notifications import (
    OnboardingNotificationService,
)
from employees.services.onboarding_permissions import (
    OnboardingPermissionService,
)
User = get_user_model()

ASSIGNMENT_ROLES = {
    "SUPER_ADMIN",
    "HR_ADMIN",
    "HR_MANAGER",
}


class TaskAssignmentService:
    """Business operations for assigning onboarding tasks."""

    @staticmethod
    @transaction.atomic
    def assign_task(*, task_id, assigned_to_id, actor):
        """Assign or reassign an onboarding task with authorization and audit."""

        if not actor or not actor.is_authenticated:
            raise ValidationError(
                {"actor": "An authenticated actor is required."}
            )

        if not actor.is_active or actor.role not in ASSIGNMENT_ROLES:
            raise ValidationError(
                {"actor": "You are not authorized to assign onboarding tasks."}
            )

        try:
            task = (
                OnboardingTask.objects
                .select_for_update()
                .select_related("journey")
                .get(pk=task_id)
            )
        except OnboardingTask.DoesNotExist:
            raise ValidationError(
                {"task": "The onboarding task does not exist."}
            )

        if not OnboardingPermissionService.can_view_task(actor, task):
            raise ValidationError(
                {"task": "You are not authorized to assign this task."}
            )

        if task.status in (
            OnboardingTask.Status.COMPLETED,
            OnboardingTask.Status.CANCELLED,
        ):
            raise ValidationError(
                {
                    "status": (
                        "Completed or cancelled tasks cannot be assigned."
                    )
                }
            )

        if assigned_to_id is None:
            raise ValidationError(
                {"assigned_to": "An assignee is required."}
            )

        try:
            assignee = (
                User.objects
                .select_for_update()
                .get(pk=assigned_to_id)
            )
        except User.DoesNotExist:
            raise ValidationError(
                {"assigned_to": "The assignee does not exist."}
            )

        if not assignee.is_active:
            raise ValidationError(
                {"assigned_to": "An inactive user cannot be assigned."}
            )

        assignee_profile = (
            EmployeeProfile.objects
            .filter(user=assignee)
            .only("department_id")
            .first()
        )

        if assignee_profile is None:
            raise ValidationError(
                {
                    "assigned_to": (
                        "Only users with an employee profile "
                        "can be assigned onboarding tasks."
                    )
                }
            )

        if (
            actor.role == "HR_MANAGER"
            and assignee_profile.department_id
            != task.journey.employee.department_id
        ):
            raise ValidationError(
                {
                    "assigned_to": (
                        "HR managers can only assign tasks "
                        "to employees in their own department."
                    )
                }
            )

        previous_assignee_id = task.assigned_to_id

        if previous_assignee_id == assignee.pk:
            return task

        task.assigned_to = assignee
        task.save(update_fields=["assigned_to", "updated_at"])

        event_type = (
            "TASK_REASSIGNED"
            if previous_assignee_id is not None
            else "TASK_ASSIGNED"
        )

        WorkflowExecutionLog.objects.create(
            journey=task.journey,
            task=task,
            actor=actor,
            event_type=event_type,
            outcome=WorkflowExecutionLog.Outcome.SUCCESS,
            details={
                "previous_assignee_id": (
                    str(previous_assignee_id)
                    if previous_assignee_id is not None
                    else None
                ),
                "new_assignee_id": str(assignee.pk),
            },
        )
        OnboardingNotificationService.notify_task_assigned(
            task_id=task.pk,
        )
        return task

    @staticmethod
    @transaction.atomic
    def update_task_details(*, task_id, changes, actor):
        """Update task priority and due date with authorization and audit."""

        if not actor or not actor.is_authenticated:
            raise ValidationError(
                {"actor": "An authenticated actor is required."}
            )

        if not actor.is_active or actor.role not in ASSIGNMENT_ROLES:
            raise ValidationError(
                {"actor": "You are not authorized to update this task."}
            )

        allowed_fields = {"priority", "due_date"}

        if not changes or not set(changes).issubset(allowed_fields):
            raise ValidationError(
                {"details": "Only priority and due_date can be updated."}
            )

        try:
            task = (
                OnboardingTask.objects
                .select_for_update()
                .select_related("journey__employee")
                .get(pk=task_id)
            )
        except OnboardingTask.DoesNotExist:
            raise ValidationError(
                {"task": "The onboarding task does not exist."}
            )

        if not OnboardingPermissionService.can_view_task(actor, task):
            raise ValidationError(
                {"task": "You are not authorized to update this task."}
            )

        if task.status in (
            OnboardingTask.Status.COMPLETED,
            OnboardingTask.Status.CANCELLED,
        ):
            raise ValidationError(
                {"status": "Completed or cancelled tasks cannot be modified."}
            )

        if (
            "priority" in changes
            and changes["priority"] not in OnboardingTask.Priority.values
        ):
            raise ValidationError(
                {"priority": "Invalid task priority."}
            )

        if (
            "due_date" in changes
            and changes["due_date"] is not None
            and (
                not isinstance(changes["due_date"], date)
                or isinstance(changes["due_date"], __import__("datetime").datetime)
            )
        ):
            raise ValidationError(
                {"due_date": "A valid date or null is required."}
            )

        events = []
        update_fields = []

        for field in allowed_fields:
            if field not in changes:
                continue

            previous_value = getattr(task, field)
            new_value = changes[field]

            if previous_value == new_value:
                continue

            setattr(task, field, new_value)
            update_fields.append(field)

            events.append({
                "event_type": (
                    "TASK_PRIORITY_CHANGED"
                    if field == "priority"
                    else "TASK_DUE_DATE_CHANGED"
                ),
                "details": {
                    "previous_value": (
                        previous_value.isoformat()
                        if previous_value is not None
                        and hasattr(previous_value, "isoformat")
                        else previous_value
                    ),
                    "new_value": (
                        new_value.isoformat()
                        if new_value is not None
                        and hasattr(new_value, "isoformat")
                        else new_value
                    ),
                },
            })

        if not update_fields:
            return task

        task.save(update_fields=[*update_fields, "updated_at"])

        for event in events:
            WorkflowExecutionLog.objects.create(
                journey=task.journey,
                task=task,
                actor=actor,
                event_type=event["event_type"],
                outcome=WorkflowExecutionLog.Outcome.SUCCESS,
                details=event["details"],
            )

        return task
