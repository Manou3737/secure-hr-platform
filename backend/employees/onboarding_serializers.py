
from rest_framework import serializers

from employees.models import (
    OnboardingTemplate,
    OnboardingPhase,
    OnboardingActivityTemplate,
    OnboardingJourney,
    OnboardingTask,
    WorkflowExecutionLog,
    TaskDependency,
)


class OnboardingActivityTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = OnboardingActivityTemplate
        fields = "__all__"
        read_only_fields = ("id", "created_at", "updated_at")

    def validate(self, attrs):
        phase = attrs.get(
            "phase",
            getattr(self.instance, "phase", None),
        )
        if phase and phase.template.status != OnboardingTemplate.Status.DRAFT:
            raise serializers.ValidationError(
                {"phase": "Activities can only be changed in draft templates."}
            )
        return attrs

class OnboardingPhaseSerializer(serializers.ModelSerializer):
    activities = OnboardingActivityTemplateSerializer(
        many=True,
        read_only=True,
    )

    class Meta:
        model = OnboardingPhase
        fields = "__all__"
        read_only_fields = ("id", "created_at", "updated_at")

    def validate(self, attrs):
        template = attrs.get(
            "template",
            getattr(self.instance, "template", None),
        )
        if (
            template
            and template.status != OnboardingTemplate.Status.DRAFT
        ):
            raise serializers.ValidationError(
                {"template": "Only draft templates can be modified."}
            )
        return attrs

class OnboardingTemplateSerializer(serializers.ModelSerializer):
    phases = OnboardingPhaseSerializer(many=True, read_only=True)

    class Meta:
        model = OnboardingTemplate
        fields = "__all__"
        read_only_fields = (
            "id",
            "version",
            "status",
            "created_by",
            "published_at",
            "created_at",
            "updated_at",
        )

class OnboardingTemplateListSerializer(serializers.ModelSerializer):
    phase_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = OnboardingTemplate
        fields = (
            "id",
            "name",
            "description",
            "version",
            "status",
            "published_at",
            "created_at",
            "phase_count",
        )
        read_only_fields = fields

class OnboardingJourneyStartSerializer(serializers.Serializer):
    employee_id = serializers.IntegerField(min_value=1)
    template_id = serializers.UUIDField()
    target_completion_date = serializers.DateField(
        required=False,
        allow_null=True,
    )

class OnboardingJourneyDetailSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(
        source="employee.user.get_full_name",
        read_only=True,
    )
    template_name = serializers.CharField(
        source="template.name",
        read_only=True,
    )

    class Meta:
        model = OnboardingJourney
        fields = "__all__"
        read_only_fields = fields

class OnboardingTaskDetailSerializer(serializers.ModelSerializer):
    assigned_to_name = serializers.CharField(
        source="assigned_to.get_full_name",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = OnboardingTask
        fields = "__all__"
        read_only_fields = fields

class WorkflowExecutionLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(
        source="actor.get_full_name",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = WorkflowExecutionLog
        fields = "__all__"
        read_only_fields = fields

class TaskDependencySerializer(serializers.ModelSerializer):
    prerequisite_title = serializers.CharField(
        source="prerequisite_task.title",
        read_only=True,
    )
    dependent_title = serializers.CharField(
        source="dependent_task.title",
        read_only=True,
    )

    class Meta:
        model = TaskDependency
        fields = "__all__"
        read_only_fields = ("id", "created_at")

    def validate(self, attrs):
        prerequisite = attrs.get(
            "prerequisite_task",
            getattr(self.instance, "prerequisite_task", None),
        )
        dependent = attrs.get(
            "dependent_task",
            getattr(self.instance, "dependent_task", None),
        )

        if not prerequisite or not dependent:
            return attrs

        if prerequisite.pk == dependent.pk:
            raise serializers.ValidationError(
                "A task cannot depend on itself."
            )

        if prerequisite.journey_id != dependent.journey_id:
            raise serializers.ValidationError(
                "Both tasks must belong to the same journey."
            )

        dependencies = TaskDependency.objects.exclude(
            pk=getattr(self.instance, "pk", None)
        ).values_list("prerequisite_task_id", "dependent_task_id")

        graph = {}
        for source_id, target_id in dependencies:
            graph.setdefault(source_id, set()).add(target_id)

        # Adding prerequisite -> dependent is invalid if dependent
        # already reaches prerequisite.
        stack = [dependent.pk]
        visited = set()

        while stack:
            current = stack.pop()

            if current == prerequisite.pk:
                raise serializers.ValidationError(
                    "This dependency would create a circular workflow."
                )

            if current in visited:
                continue

            visited.add(current)
            stack.extend(graph.get(current, ()))

        return attrs

class OnboardingTaskUpdateSerializer(serializers.Serializer):
    priority = serializers.ChoiceField(
        choices=OnboardingTask.Priority.choices,
        required=False,
    )
    due_date = serializers.DateField(
        required=False,
        allow_null=True,
    )

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError(
                "At least one field must be provided."
            )
        return attrs
