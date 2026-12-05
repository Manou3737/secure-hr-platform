import hashlib
import uuid
from django.http import FileResponse, Http404
from django.db.models import Q, Count
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from rest_framework.exceptions import PermissionDenied as DRFPermissionDenied
from rest_framework.filters import OrderingFilter
from rest_framework import status, viewsets, mixins
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.filters import SearchFilter
from rest_framework.views import APIView

from accounts.models import AuditLog
from accounts.siem import create_security_event
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    extend_schema,
    extend_schema_view,
    OpenApiParameter,
    OpenApiResponse,
)
from employees.permissions import (
    HRDocumentDownloadPermission,
    HRDocumentPermission,
    OnboardingTemplatePermission,
    OnboardingJourneyPermission,
    OnboardingTaskPermission,
    DashboardPermission,
    OnboardingDependencyPermission,
)
from employees.storage import hr_document_storage
from employees.services.task_assignment import TaskAssignmentService
from employees.services.workflow_engine import WorkflowEngine
from employees.services.document_version import DocumentVersionService
from employees.services.document_review import DocumentReviewService
from employees.services.document_audit import DocumentAuditService
from employees.filters import DocumentAccessLogFilter
from employees.services.onboarding import OnboardingService
from employees.services.onboarding_permissions import OnboardingPermissionService

from .onboarding_serializers import (
    OnboardingTemplateSerializer,
    OnboardingTemplateListSerializer,
    OnboardingPhaseSerializer,
    OnboardingActivityTemplateSerializer,
    OnboardingJourneyStartSerializer,
    OnboardingJourneyDetailSerializer,
    OnboardingTaskDetailSerializer,
    OnboardingTaskUpdateSerializer,
    WorkflowExecutionLogSerializer,
    TaskDependencySerializer,
)

from .models import (
    Department,
    EmployeeProfile,
    LeaveRequest,
    PayPeriod,
    Payroll,
    PayrollRecord,
    Earning,
    Deduction,
    Payment,
    BankAccount,
    PerformanceReview,
    Position,
    Site,
    HRDocument,
    DocumentReview,
    OnboardingJourney,
    OnboardingTask,
    OnboardingTemplate,
    OnboardingPhase,
    OnboardingActivityTemplate,
    TaskDependency,
    WorkflowExecutionLog,
    DocumentAccessLog,
    DocumentFolder,
)
from .permissions import (
    EmployeeProfilePermission,
    DepartmentPositionReadPermission,
    LeaveRequestPermission,
    BankAccountPermission,
    PerformanceReviewPermission,
    DocumentAccessLogPermission,
    DocumentFolderPermission,
)
from .serializers import (
    DepartmentSerializer,
    SiteSerializer,
    PositionSerializer,
    EmployeeProfileSerializer,
    LeaveRequestSerializer,
    BankAccountSerializer,
    PerformanceReviewSerializer,
    HRDocumentSerializer,
    DocumentVersionSerializer,
    DocumentReviewSerializer,
    DocumentAccessLogSerializer,
    OnboardingJourneySerializer,
    OnboardingTaskSerializer,
    OnboardingTaskAssignmentSerializer,
    OnboardingTaskTransitionSerializer,
    DashboardFilterSerializer,
    DashboardResponseSerializer,
    DocumentFolderSerializer,
)
from employees.services.document_access import DocumentAccessService
from employees.services.dashboard.dashboard_service import DashboardService


class DepartmentViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only department endpoint with HR role isolation."""

    serializer_class = DepartmentSerializer
    permission_classes = (DepartmentPositionReadPermission,)

    def get_queryset(self):
        user = self.request.user

        if user.role in ("SUPER_ADMIN", "HR_ADMIN"):
            return Department.objects.all().order_by("name")

        if user.role == "HR_MANAGER":
            try:
                manager_profile = user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required for HR managers."
                )

            return Department.objects.filter(
                id=manager_profile.department_id
            ).order_by("name")

        return Department.objects.none()

class SiteViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only site endpoint with HR role isolation."""

    serializer_class = SiteSerializer
    permission_classes = (DepartmentPositionReadPermission,)

    def get_queryset(self):
        user = self.request.user

        if user.role in ("SUPER_ADMIN", "HR_ADMIN"):
            queryset = Site.objects.all()

        elif user.role == "HR_MANAGER":
            try:
                manager_profile = user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required for HR managers."
                )

            queryset = Site.objects.filter(
                department_id=manager_profile.department_id
            )

        else:
            return Site.objects.none()

        department_id = self.request.query_params.get("department")
        if department_id:
            queryset = queryset.filter(
                department_id=department_id
            )

        return queryset.select_related(
            "department"
        ).order_by("name")

class PositionViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only position endpoint with HR role isolation."""

    serializer_class = PositionSerializer
    permission_classes = (DepartmentPositionReadPermission,)

    def get_queryset(self):
        user = self.request.user

        if user.role in ("SUPER_ADMIN", "HR_ADMIN"):
            queryset = Position.objects.all()
        elif user.role == "HR_MANAGER":
            try:
                manager_profile = user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required for HR managers."
                )

            queryset = Position.objects.filter(
                department_id=manager_profile.department_id
            )
        else:
            return Position.objects.none()

        department_id = self.request.query_params.get("department")
        if department_id:
            queryset = queryset.filter(
                department_id=department_id
            )

        return queryset.select_related(
            "department"
        ).order_by("title")

class EmployeeProfileViewSet(viewsets.ModelViewSet):
    """API endpoint for managing employee profiles."""

    serializer_class = EmployeeProfileSerializer
    permission_classes = (
        EmployeeProfilePermission,
    )

    filter_backends = (
        DjangoFilterBackend,
        SearchFilter,
        OrderingFilter,
    )

    search_fields = (
        "employee_id",
        "department__name",
        "position__title",
    )

    filterset_fields = (
        "department",
        "position",
        "hire_date",
    )

    ordering_fields = (
        "employee_id",
        "hire_date",
        "created_at",
        "updated_at",
    )

    def permission_denied(
        self,
        request,
        message=None,
        code=None,
    ):
        """Record authenticated unauthorized access attempts."""

        if request.user.is_authenticated:
            create_security_event(
                request=request,
                user=request.user,
                event_type="UNAUTHORIZED_ACCESS",
                details=(
                    f"Unauthorized access attempt by "
                    f"{request.user.role} user."
                ),
            )

        super().permission_denied(
            request,
            message=message,
            code=code,
        )

    def perform_create(self, serializer):
        """Create an employee and record the security event."""

        employee = serializer.save()

        create_security_event(
            request=self.request,
            user=self.request.user,
            event_type="EMPLOYEE_CREATED",
            details=(
                f"Employee {employee.employee_id} created."
            ),
        )

    def perform_update(self, serializer):
        """Update an employee and record the security event."""

        employee = serializer.save()

        create_security_event(
            request=self.request,
            user=self.request.user,
            event_type="EMPLOYEE_UPDATED",
            details=(
                f"Employee {employee.employee_id} updated."
            ),
        )

    def perform_destroy(self, instance):
        """Delete an employee and record the security event."""

        employee_id = instance.employee_id

        create_security_event(
            request=self.request,
            user=self.request.user,
            event_type="EMPLOYEE_DELETED",
            details=(
                f"Employee {employee_id} deleted."
            ),
        )

        instance.delete()

    def get_queryset(self):
        """Restrict employee profiles according to the user's role."""

        user = self.request.user
        queryset = EmployeeProfile.objects.all()

        if not user.is_authenticated:
            return queryset.none()

        if user.role == "EMPLOYEE" and self.action == "list":
            queryset = queryset.filter(user=user)

        elif user.role == "HR_MANAGER":
            try:
                manager_profile = user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required for HR managers."
                )

            queryset = queryset.filter(
                department_id=manager_profile.department_id
            )

        # HR_ADMIN and SUPER_ADMIN retain global access.
        return queryset.select_related(
            "user",
            "department",
            "position",
            "site",
        ).order_by("-created_at", "-id")

class LeaveRequestViewSet(viewsets.ModelViewSet):
    """API endpoint for managing employee leave requests."""

    serializer_class = LeaveRequestSerializer
    permission_classes = (
        LeaveRequestPermission,
    )

    filter_backends = (
        DjangoFilterBackend,
        OrderingFilter,
    )

    filterset_fields = (
        "leave_type",
        "status",
        "start_date",
        "end_date",
        "employee",
    )

    ordering_fields = (
        "start_date",
        "end_date",
        "created_at",
        "updated_at",
    )

    def permission_denied(
        self,
        request,
        message=None,
        code=None,
    ):
        """Record unauthorized leave request access."""

        if request.user.is_authenticated:
            create_security_event(
                request=request,
                user=request.user,
                event_type="UNAUTHORIZED_ACCESS",
                details=(
                    f"Unauthorized leave request access "
                    f"attempt by {request.user.role} user."
                ),
            )

        super().permission_denied(
            request,
            message=message,
            code=code,
        )

    def destroy(self, request, *args, **kwargs):
        """Prevent direct deletion of leave requests."""

        return Response(
            {
                "detail": (
                    "Leave requests cannot be deleted. "
                    "Use the cancel action for pending requests."
                )
            },
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def get_queryset(self):
        """Restrict leave requests according to user role and department."""

        if getattr(self, "swagger_fake_view", False):
            return LeaveRequest.objects.none()
        user = self.request.user

        queryset = LeaveRequest.objects.select_related(
            "employee",
            "employee__user",
            "employee__department",
            "reviewed_by",
        ).order_by("-created_at", "-id")

        if user.role == "EMPLOYEE":
            return queryset.filter(
                employee__user=user
            )

        if user.role == "HR_MANAGER":
            try:
                manager_profile = user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required for HR managers."
                )

            return queryset.filter(
                employee__department_id=manager_profile.department_id
            )

        # HR_ADMIN and SUPER_ADMIN retain global access.
        return queryset

    def create(self, request, *args, **kwargs):
        """Reject employees without profiles before serializer validation."""

        if request.user.role == "EMPLOYEE":
            if not EmployeeProfile.objects.filter(
                user=request.user
            ).exists():
                self.permission_denied(
                    request,
                    message=(
                        "An employee profile is required to submit "
                        "a leave request."
                    ),
                )

        return super().create(
            request,
            *args,
            **kwargs,
        )


    def perform_create(self, serializer):
        """Create a leave request and record the event."""

        if self.request.user.role == "EMPLOYEE":
            try:
                employee = EmployeeProfile.objects.get(
                    user=self.request.user
                )
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required to submit "
                    "a leave request."
                )

            leave_request = serializer.save(
                employee=employee
            )
        else:
            leave_request = serializer.save()

        AuditLog.objects.create(
            user=self.request.user,
            action="LEAVE_REQUEST_CREATED",
            details=(
                f"Leave request {leave_request.id} created "
                f"for {leave_request.employee.employee_id}."
            ),
        )

        create_security_event(
            request=self.request,
            user=self.request.user,
            event_type="LEAVE_REQUEST_CREATED",
            details=(
                f"Leave request {leave_request.id} created "
                f"for {leave_request.employee.employee_id}."
            ),
        )


    @action(
        detail=True,
        methods=["post"],
    )
    def approve(self, request, pk=None):
        """Approve a pending leave request."""

        leave_request = self.get_object()

        try:
            leave_request.approve(
                reviewer=request.user
            )
        except ValidationError as exc:
            return Response(
                {
                    "detail": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        AuditLog.objects.create(
            user=request.user,
            action="LEAVE_REQUEST_APPROVED",
            details=(
                f"Leave request {leave_request.id} "
                f"approved for "
                f"{leave_request.employee.employee_id}."
            ),
        )

        create_security_event(
            request=request,
            user=request.user,
            event_type="LEAVE_REQUEST_APPROVED",
            details=(
                f"Leave request {leave_request.id} "
                f"approved for "
                f"{leave_request.employee.employee_id}."
            ),
        )

        return Response(
            self.get_serializer(
                leave_request
            ).data
        )

    @action(
        detail=True,
        methods=["post"],
    )
    def reject(self, request, pk=None):
        """Reject a pending leave request."""

        leave_request = self.get_object()

        try:
            leave_request.reject(
                reviewer=request.user
            )
        except ValidationError as exc:
            return Response(
                {
                    "detail": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        AuditLog.objects.create(
            user=request.user,
            action="LEAVE_REQUEST_REJECTED",
            details=(
                f"Leave request {leave_request.id} "
                f"rejected for "
                f"{leave_request.employee.employee_id}."
            ),
        )

        create_security_event(
            request=request,
            user=request.user,
            event_type="LEAVE_REQUEST_REJECTED",
            details=(
                f"Leave request {leave_request.id} "
                f"rejected for "
                f"{leave_request.employee.employee_id}."
            ),
        )

        return Response(
            self.get_serializer(
                leave_request
            ).data
        )

    @action(
        detail=True,
        methods=["post"],
    )
    def cancel(self, request, pk=None):
        """Cancel a pending leave request."""

        leave_request = self.get_object()

        try:
            leave_request.cancel()
        except ValidationError as exc:
            return Response(
                {
                    "detail": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        AuditLog.objects.create(
            user=request.user,
            action="LEAVE_REQUEST_CANCELLED",
            details=(
                f"Leave request {leave_request.id} "
                f"cancelled for "
                f"{leave_request.employee.employee_id}."
            ),
        )

        create_security_event(
            request=request,
            user=request.user,
            event_type="LEAVE_REQUEST_CANCELLED",
            details=(
                f"Leave request {leave_request.id} "
                f"cancelled for "
                f"{leave_request.employee.employee_id}."
            ),
        )

        return Response(
            self.get_serializer(
                leave_request
            ).data
        )

class BankAccountViewSet(viewsets.ModelViewSet):
    """Manage employee bank account information securely."""

    queryset = BankAccount.objects.select_related(
        "employee",
        "employee__user",
    ).order_by("-created_at", "-id")

    serializer_class = BankAccountSerializer
    permission_classes = (
        BankAccountPermission,
    )
    filter_backends = (
        DjangoFilterBackend,
        OrderingFilter,
    )

    filterset_fields = (
        "account_type",
        "is_primary",
        "is_verified",
        "employee",
    )

    ordering_fields = (
        "created_at",
        "updated_at",
        "last_four",
    )
    def get_queryset(self):
        """Limit bank account access by employee role and department."""

        queryset = super().get_queryset()
        user = self.request.user

        if user.role == "EMPLOYEE":
            queryset = queryset.filter(
                employee__user=user,
            )

        elif user.role == "HR_MANAGER":
            try:
                manager_department_id = (
                    user.employee_profile.department_id
                )
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required."
                )

            if manager_department_id is None:
                raise DRFPermissionDenied(
                    "A department is required."
                )

            queryset = queryset.filter(
                employee__department_id=manager_department_id,
            )

        return queryset

    def create(self, request, *args, **kwargs):
        """Create a bank account with secure access control."""

        if request.user.role == "EMPLOYEE":
            if not hasattr(
                request.user,
                "employee_profile",
            ):
                create_security_event(
                    request,
                    "UNAUTHORIZED_ACCESS",
                    details=(
                        "Employee attempted to create a "
                        "bank account without an employee profile."
                    ),
                    user=request.user,
                )

                return Response(
                    {
                        "detail": (
                            "Employee profile is required."
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            data = request.data.copy()
            data["employee"] = (
                request.user.employee_profile.id
            )

            serializer = self.get_serializer(
                data=data,
            )
        else:
            serializer = self.get_serializer(
                data=request.data,
            )

        serializer.is_valid(raise_exception=True)

        self.perform_create(serializer)

        headers = self.get_success_headers(
            serializer.data,
        )

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED,
            headers=headers,
        )

    def perform_create(self, serializer):
        """Create the bank account."""

        bank_account = serializer.save()

        create_security_event(
            self.request,
            "ACCOUNT_CHANGE",
            details=(
                "Bank account created for employee "
                f"{bank_account.employee.employee_id}."
            ),
            user=self.request.user,
        )

    def perform_update(self, serializer):
        """Update the bank account."""

        bank_account = serializer.save()

        create_security_event(
            self.request,
            "ACCOUNT_CHANGE",
            details=(
                "Bank account updated for employee "
                f"{bank_account.employee.employee_id}."
            ),
            user=self.request.user,
        )

    def destroy(self, request, *args, **kwargs):
        """Prevent physical deletion of bank accounts."""

        return Response(
            {
                "detail": (
                    "Bank accounts cannot be deleted. "
                    "Use account replacement or deactivation."
                )
            },
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

class PerformanceReviewViewSet(viewsets.ModelViewSet):
    """Manage employee performance reviews securely."""

    queryset = PerformanceReview.objects.select_related(
        "employee",
        "employee__user",
        "reviewer",
    ).order_by("-created_at", "-id")

    serializer_class = PerformanceReviewSerializer
    permission_classes = (
        PerformanceReviewPermission,
    )

    filter_backends = (
        DjangoFilterBackend,
        OrderingFilter,
    )

    filterset_fields = (
        "employee",
        "reviewer",
        "status",
        "review_period_start",
        "review_period_end",
    )

    ordering_fields = (
        "review_period_start",
        "review_period_end",
        "score",
        "created_at",
        "updated_at",
    )

    def get_queryset(self):
        """Limit employees to their own performance reviews."""

        queryset = super().get_queryset()

        if self.request.user.role == "EMPLOYEE":
            queryset = queryset.filter(
                employee__user=self.request.user,
            )

        return queryset

    def create(self, request, *args, **kwargs):
        """Create a performance review securely."""

        if request.user.role == "EMPLOYEE":
            employee_id = request.data.get("employee")

            try:
                employee = EmployeeProfile.objects.get(
                    pk=employee_id,
                )
            except (EmployeeProfile.DoesNotExist, TypeError, ValueError):
                return Response(
                    {
                        "detail": (
                            "Invalid employee."
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            if employee.user != request.user:
                return Response(
                    {
                        "detail": (
                            "Employees can only create "
                            "reviews for themselves."
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

        serializer = self.get_serializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        self.perform_create(serializer)

        headers = self.get_success_headers(
            serializer.data,
        )

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED,
            headers=headers,
        )

    def perform_create(self, serializer):
        """Create a review and record the security event."""

        review = serializer.save(
            reviewer=self.request.user,
        )

        create_security_event(
            self.request,
            "ACCOUNT_CHANGE",
            details=(
                "Performance review created for employee "
                f"{review.employee.employee_id}."
            ),
            user=self.request.user,
        )

    def perform_update(self, serializer):
        """Update a performance review according to its status."""

        review = self.get_object()
        user = self.request.user

        if (
            review.status in ("SUBMITTED", "ACKNOWLEDGED")
            and user.role not in ("SUPER_ADMIN", "HR_ADMIN", "HR_MANAGER")
        ):
            raise DRFValidationError(
                "Only authorized HR users can correct "
                "a submitted or acknowledged review."
            )

        review = serializer.save()

        create_security_event(
            self.request,
            "ACCOUNT_CHANGE",
            details=(
                "Performance review updated for employee "
                f"{review.employee.employee_id}."
            ),
            user=user,
        )

    def destroy(self, request, *args, **kwargs):
        """Prevent physical deletion of performance reviews."""

        return Response(
            {
                "detail": (
                    "Performance reviews cannot be deleted."
                )
            },
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(
        detail=True,
        methods=["post"],
    )
    def submit(self, request, pk=None):
        """Submit a draft performance review."""

        review = self.get_object()

        if review.status != "DRAFT":
            return Response(
                {
                    "detail": (
                        "Only draft performance reviews "
                        "can be submitted."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        review.status = "SUBMITTED"
        review.submitted_at = timezone.now()
        review.save()

        create_security_event(
            request,
            "ACCOUNT_CHANGE",
            details=(
                "Performance review submitted for employee "
                f"{review.employee.employee_id}."
            ),
            user=request.user,
        )

        return Response(
            self.get_serializer(review).data,
            status=status.HTTP_200_OK,
        )

    @action(
        detail=True,
        methods=["post"],
    )
    def acknowledge(self, request, pk=None):
        """Acknowledge a submitted performance review."""

        review = self.get_object()

        if review.status != "SUBMITTED":
            return Response(
                {
                    "detail": (
                        "Only submitted performance reviews "
                        "can be acknowledged."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        review.status = "ACKNOWLEDGED"
        review.save()

        create_security_event(
            request,
            "ACCOUNT_CHANGE",
            details=(
                "Performance review acknowledged for employee "
                f"{review.employee.employee_id}."
            ),
            user=request.user,
        )

        return Response(
            self.get_serializer(review).data,
            status=status.HTTP_200_OK,
        )

class DocumentFolderViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Expose authorized document folder operations."""

    serializer_class = DocumentFolderSerializer
    permission_classes = (DocumentFolderPermission,)

    filter_backends = (
        SearchFilter,
        OrderingFilter,
    )

    search_fields = ("name",)
    ordering_fields = ("name", "created_at")
    ordering = ("name",)

    def get_queryset(self):
        queryset = DocumentFolder.objects.select_related(
            "parent",
        )

        if self.request.user.role not in (
            "SUPER_ADMIN",
            "HR_ADMIN",
        ):
            queryset = queryset.filter(is_active=True)

        return queryset

class HRDocumentViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Expose authorized HR document metadata operations."""

    serializer_class = HRDocumentSerializer
    permission_classes = (HRDocumentPermission,)

    filter_backends = (
        DjangoFilterBackend,
        SearchFilter,
        OrderingFilter,
    )

    filterset_fields = ("folder", "employee")

    search_fields = (
        "title",
        "original_filename",
        "employee__employee_id",
    )

    ordering_fields = (
        "uploaded_at",
        "updated_at",
        "expires_at",
        "document_type",
        "status",
    )

    def get_queryset(self):
        """Return only documents accessible to the current user."""

        user = self.request.user

        queryset = DocumentAccessService.get_accessible_documents(
            user
        )

        return queryset.select_related(
            "employee",
            "employee__user",
            "uploaded_by",
            "verified_by",
        )
    def retrieve(self, request, *args, **kwargs):
        """Retrieve document metadata and record the access."""
        document = self.get_object()

        DocumentAuditService.record(
            request=request,
            action=DocumentAccessLog.Action.VIEW,
            document=document,
            details="HR document metadata viewed.",
        )

        serializer = self.get_serializer(document)
        return Response(serializer.data)
    @action(
        detail=True,
        methods=["get"],
        permission_classes=[HRDocumentDownloadPermission],
    )
    def download(self, request, pk=None):
        """Download a verified HR document as an attachment."""
        document = self.get_object()

        # Defense in depth: never open an unverified file.
        if document.status != HRDocument.Status.VERIFIED:
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied(
                "This document is not available for download."
            )

        try:
            file_handle = hr_document_storage.open(
                document.storage_key,
                "rb",
            )
        except Exception as exc:
            raise Http404(
                "The requested document is unavailable."
            ) from exc

        filename = (
            document.original_filename
            .split("/")[-1]
            .split("\\")[-1]
        )
        DocumentAuditService.record(
            request=request,
            action=DocumentAccessLog.Action.DOWNLOAD,
            document=document,
            details="Verified HR document downloaded.",
        )
        return FileResponse(
            file_handle,
            as_attachment=True,
            filename=filename,
            content_type="application/octet-stream",
        )

    @action(detail=True, methods=["get"], url_path="versions")
    def versions(self, request, pk=None):
        """List version metadata for an accessible HR document."""
        document = self.get_object()

        versions = document.versions.order_by("-version_number")

        serializer = DocumentVersionSerializer(
            versions,
            many=True,
            context=self.get_serializer_context(),
        )

        return Response(serializer.data, status=status.HTTP_200_OK)
    @action(detail=True, methods=["get"], url_path="reviews")
    def reviews(self, request, pk=None):
        """List review history for an accessible HR document."""
        document = self.get_object()

        reviews = document.reviews.select_related(
            "reviewer",
            "version",
        ).order_by("-reviewed_at")

        serializer = DocumentReviewSerializer(
            reviews,
            many=True,
            context=self.get_serializer_context(),
        )

        return Response(
            serializer.data,
            status=status.HTTP_200_OK,
        )
    @action(
        detail=True,
        methods=["post"],
        url_path="create-version",
        parser_classes = [MultiPartParser, FormParser],
    )
    def create_version(self, request, pk=None):
        """Create a new private version of an accessible HR document."""
        document = self.get_object()

        uploaded_file = request.FILES.get("file")
        if uploaded_file is None:
            raise DRFValidationError({
                "file": "This field is required."
            })

        try:
            version = DocumentVersionService.create_version(
                document_id=document.pk,
                uploaded_file=uploaded_file,
                actor=request.user,
            )
        except DjangoValidationError as exc:
            raise DRFValidationError({
                "file": exc.messages,
            }) from exc

        serializer = DocumentVersionSerializer(
            version,
            context=self.get_serializer_context(),
        )
        DocumentAuditService.record(
            request=request,
            action=DocumentAccessLog.Action.CREATE_VERSION,
            document=document,
            details="New HR document version created.",
        )
        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED,
        )

    def perform_create(self, serializer):
        """Create a document for an authorized employee."""
        user = self.request.user

        if user.role == "EMPLOYEE":
            try:
                employee = EmployeeProfile.objects.get(user=user)
            except EmployeeProfile.DoesNotExist:
                raise DRFValidationError(
                    "No employee profile is associated with this account."
                )
        else:
            employee_id = self.request.data.get("employee")

            if not employee_id:
                raise DRFValidationError(
                    {"employee": "This field is required."}
                )

            try:
                employee = EmployeeProfile.objects.get(pk=employee_id)
            except (
                EmployeeProfile.DoesNotExist,
                ValidationError,
                ValueError,
                TypeError,
            ):
                raise DRFValidationError(
                    {"employee": "Invalid employee profile."}
                )

        document = serializer.save(
            employee=employee,
            uploaded_by=user,
        )

        create_security_event(
            self.request,
            "ACCOUNT_CHANGE",
            details=(
                f"HR document uploaded: {document.pk}."
            ),
            user=user,
        )
        DocumentAuditService.record(
            request=self.request,
            action=DocumentAccessLog.Action.CREATE,
            document=document,
            details="HR document uploaded.",
        )
    def perform_update(self, serializer):
        """Save metadata changes and record a security event."""

        document = serializer.save()

        create_security_event(
            self.request,
            "ACCOUNT_CHANGE",
            details=(
                "HR document metadata updated for document "
                f"{document.pk}."
            ),
            user=self.request.user,
        )
        DocumentAuditService.record(
            request=self.request,
            action=DocumentAccessLog.Action.UPDATE,
            document=document,
            details="HR document metadata updated.",
        )
    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        """Verify a document pending HR review and record the decision."""

        document = self.get_object()

        try:
            DocumentReviewService.review_document(
                document_id=document.pk,
                actor=request.user,
                decision=DocumentReview.Decision.APPROVED,
            )
        except DjangoPermissionDenied as exc:
            raise DRFPermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            detail = (
                exc.messages
                if hasattr(exc, "messages")
                else str(exc)
            )
            raise DRFValidationError({"detail": detail}) from exc

        document.refresh_from_db()

        details = (
            f"HR document {document.pk} verified "
            f"for employee {document.employee.employee_id}."
        )

        AuditLog.objects.create(
            user=request.user,
            action="HR_DOCUMENT_VERIFIED",
            details=details,
        )

        create_security_event(
            request=request,
            user=request.user,
            event_type="HR_DOCUMENT_VERIFIED",
            details=details,
        )
        DocumentAuditService.record(
            request=request,
            action=DocumentAccessLog.Action.VERIFY,
            document=document,
            details="HR document verified.",
        )
        return Response(
            self.get_serializer(document).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        """Reject a document and record the review decision."""

        document = self.get_object()
        reason = request.data.get("reason")

        if not isinstance(reason, str) or not reason.strip():
            return Response(
                {"reason": "A non-empty rejection reason is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reason = reason.strip()

        try:
            DocumentReviewService.review_document(
                document_id=document.pk,
                actor=request.user,
                decision=DocumentReview.Decision.REJECTED,
                comment=reason,
            )
        except DjangoPermissionDenied as exc:
            raise DRFPermissionDenied(str(exc)) from exc
        except DjangoValidationError as exc:
            detail = (
                exc.messages
                if hasattr(exc, "messages")
                else str(exc)
            )
            raise DRFValidationError({"detail": detail}) from exc

        document.refresh_from_db()

        details = (
            f"HR document {document.pk} rejected "
            f"for employee {document.employee.employee_id}."
        )

        AuditLog.objects.create(
            user=request.user,
            action="HR_DOCUMENT_REJECTED",
            details=details,
        )

        create_security_event(
            request=request,
            user=request.user,
            event_type="HR_DOCUMENT_REJECTED",
            details=details,
        )
        DocumentAuditService.record(
            request=request,
            action=DocumentAccessLog.Action.REJECT,
            document=document,
            details="HR document rejected.",
        )
        return Response(
            self.get_serializer(document).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Archive a verified or rejected HR document."""
        document = self.get_object()

        if document.status not in ("VERIFIED", "REJECTED"):
            return Response(
                {
                    "detail": (
                        "Only verified or rejected documents "
                        "can be archived."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        document.status = "ARCHIVED"
        document.save(update_fields=["status", "updated_at"])

        details = (
            f"HR document {document.pk} archived "
            f"for employee {document.employee.employee_id}."
        )

        AuditLog.objects.create(
            user=request.user,
            action="HR_DOCUMENT_ARCHIVED",
            details=details,
        )

        create_security_event(
            request=request,
            user=request.user,
            event_type="HR_DOCUMENT_ARCHIVED",
            details=details,
        )
        DocumentAuditService.record(
            request=request,
            action=DocumentAccessLog.Action.ARCHIVE,
            document=document,
            details="HR document archived.",
        )
        return Response(
            self.get_serializer(document).data,
            status=status.HTTP_200_OK,
        )

class OnboardingTemplateViewSet(viewsets.ModelViewSet):
    """Manage onboarding templates."""

    serializer_class = OnboardingTemplateSerializer
    permission_classes = (OnboardingTemplatePermission,)

    filter_backends = (DjangoFilterBackend, SearchFilter, OrderingFilter)
    filterset_fields = ("status",)
    search_fields = ("name", "description")
    ordering_fields = ("name", "created_at", "updated_at", "status")
    ordering = ("-created_at",)

    def get_queryset(self):
        queryset = OnboardingTemplate.objects.annotate(
            phase_count=Count("phases")
        ).prefetch_related("phases__activities")

        if self.action == "list":
            return queryset

        return queryset

    def get_serializer_class(self):
        if self.action == "list":
            return OnboardingTemplateListSerializer
        return OnboardingTemplateSerializer

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        template = self.get_object()

        try:
            published = OnboardingService.publish_template(template.id)
        except DjangoValidationError as exc:
            raise DRFValidationError(exc.message_dict if hasattr(
                exc, "message_dict"
            ) else exc.messages)

        return Response(
            OnboardingTemplateSerializer(published).data,
            status=status.HTTP_200_OK,
        )

class OnboardingPhaseViewSet(viewsets.ModelViewSet):
    """Manage phases belonging to draft onboarding templates."""

    serializer_class = OnboardingPhaseSerializer
    permission_classes = (OnboardingTemplatePermission,)
    filter_backends = (DjangoFilterBackend, OrderingFilter)
    filterset_fields = ("template",)
    ordering_fields = ("order", "name", "created_at")
    ordering = ("template_id", "order")

    def get_queryset(self):
        return OnboardingPhase.objects.select_related(
            "template"
        ).prefetch_related("activities")

    def perform_create(self, serializer):
        template = serializer.validated_data["template"]

        if template.status != OnboardingTemplate.Status.DRAFT:
            raise DRFValidationError(
                {"template": "Only draft templates can be modified."}
            )

        serializer.save()

class OnboardingActivityTemplateViewSet(viewsets.ModelViewSet):
    """Manage activities belonging to draft onboarding phases."""

    serializer_class = OnboardingActivityTemplateSerializer
    permission_classes = (OnboardingTemplatePermission,)
    filter_backends = (DjangoFilterBackend, OrderingFilter)
    filterset_fields = ("phase", "activity_type", "is_required")
    ordering_fields = ("order", "name", "created_at")
    ordering = ("phase_id", "order")

    def get_queryset(self):
        return OnboardingActivityTemplate.objects.select_related(
            "phase__template"
        )

    def perform_create(self, serializer):
        phase = serializer.validated_data["phase"]

        if phase.template.status != OnboardingTemplate.Status.DRAFT:
            raise DRFValidationError(
                {"phase": "Only draft templates can be modified."}
            )

        serializer.save()

class OnboardingHistoryViewSet(viewsets.ReadOnlyModelViewSet):
    """Expose onboarding workflow history with role-based filtering."""

    serializer_class = WorkflowExecutionLogSerializer
    permission_classes = (OnboardingJourneyPermission,)
    filter_backends = (DjangoFilterBackend, OrderingFilter)

    filterset_fields = ("journey", "task", "event_type", "outcome")
    ordering_fields = ("created_at", "event_type", "outcome")
    ordering = ("-created_at",)

    def get_queryset(self):
        user = self.request.user

        queryset = WorkflowExecutionLog.objects.select_related(
            "actor",
            "journey__employee__user",
            "task__journey__employee__user",
        )

        if user.role in {"SUPER_ADMIN", "HR_ADMIN"}:
            return queryset

        if user.role == "HR_MANAGER":
            try:
                profile = user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required for HR managers."
                )

            if not profile.department_id:
                raise DRFPermissionDenied(
                    "A department is required for HR managers."
                )

            return queryset.filter(
                Q(journey__employee__department_id=profile.department_id)
                | Q(task__journey__employee__department_id=profile.department_id)
            )

        if user.role == "EMPLOYEE":
            return queryset.filter(
                Q(journey__employee__user_id=user.pk)
                | Q(task__journey__employee__user_id=user.pk)
                | Q(task__assigned_to_id=user.pk)
            )

        return queryset.none()

class OnboardingDependencyViewSet(viewsets.ModelViewSet):
    serializer_class = TaskDependencySerializer
    permission_classes = (OnboardingDependencyPermission,)
    http_method_names = ["get", "post", "delete", "head", "options"]

    filter_backends = (DjangoFilterBackend, OrderingFilter)
    filterset_fields = ("prerequisite_task", "dependent_task")
    ordering_fields = ("created_at",)
    ordering = ("-created_at",)

    def get_queryset(self):
        user = self.request.user

        queryset = TaskDependency.objects.select_related(
            "prerequisite_task__journey__employee",
            "dependent_task__journey__employee",
        )

        if user.role in {"SUPER_ADMIN", "HR_ADMIN"}:
            return queryset

        if user.role == "HR_MANAGER":
            try:
                profile = user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required."
                )

            if not profile.department_id:
                raise DRFPermissionDenied(
                    "A department is required."
                )

            return queryset.filter(
                prerequisite_task__journey__employee__department_id=profile.department_id,
                dependent_task__journey__employee__department_id=profile.department_id,
            )

        if user.role == "EMPLOYEE":
            return queryset.filter(
                Q(
                    prerequisite_task__journey__employee__user_id=user.pk
                )
                | Q(prerequisite_task__assigned_to_id=user.pk)
            ).filter(
                Q(
                    dependent_task__journey__employee__user_id=user.pk
                )
                | Q(dependent_task__assigned_to_id=user.pk)
            )

        return queryset.none()

    def perform_create(self, serializer):
        prerequisite = serializer.validated_data["prerequisite_task"]
        dependent = serializer.validated_data["dependent_task"]

        if not (
            OnboardingPermissionService.can_view_task(
                self.request.user, prerequisite
            )
            and OnboardingPermissionService.can_view_task(
                self.request.user, dependent
            )
        ):
            raise DRFPermissionDenied(
                "You cannot manage dependencies for these tasks."
            )

        serializer.save()

@extend_schema_view(
    retrieve=extend_schema(
        parameters=[
            OpenApiParameter(
                name="id",
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                required=True,
            ),
        ],
    ),
)
class OnboardingJourneyViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    """Expose onboarding journeys with role-based queryset filtering."""

    serializer_class = OnboardingJourneyDetailSerializer
    permission_classes = (OnboardingJourneyPermission,)

    filter_backends = (
        DjangoFilterBackend,
        OrderingFilter,
    )

    filterset_fields = (
        "employee",
    )

    ordering_fields = (
        "started_at",
        "target_completion_date",
        "completed_at",
        "created_at",
        "updated_at",
        "status",
    )

    ordering = ("-created_at",)
    def create(self, request, *args, **kwargs):
        serializer = OnboardingJourneyStartSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        employee_id = serializer.validated_data["employee_id"]
        template_id = serializer.validated_data["template_id"]
        target_completion_date = serializer.validated_data.get(
            "target_completion_date"
        )

        if request.user.role == "HR_MANAGER":
            try:
                manager_profile = request.user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required for HR managers."
                )

            if not manager_profile.department_id:
                raise DRFPermissionDenied(
                    "A department is required for HR managers."
                )

            if not EmployeeProfile.objects.filter(
                pk=employee_id,
                department_id=manager_profile.department_id,
                user__is_active=True,
            ).exists():
                raise DRFPermissionDenied(
                    "You can only start onboarding for employees in your department."
                )

        try:
            journey = OnboardingService.create_journey(
                employee_id=employee_id,
                template_id=template_id,
                created_by=request.user,
                target_completion_date=target_completion_date,
            )
        except DjangoValidationError as exc:
            raise DRFValidationError(
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
            )

        return Response(
            OnboardingJourneyDetailSerializer(journey).data,
            status=status.HTTP_201_CREATED,
        )
    def get_queryset(self):
        user = self.request.user

        queryset = OnboardingJourney.objects.select_related(
            "employee__user",
             "template",
        )

        if user.role in {"SUPER_ADMIN", "HR_ADMIN"}:
            return queryset

        if user.role == "HR_MANAGER":
            try:
                manager_profile = user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required for HR managers."
                )

            if manager_profile.department_id is None:
                raise DRFPermissionDenied(
                    "A department is required for HR managers."
                )

            return queryset.filter(
                employee__department_id=manager_profile.department_id
            )

        if user.role == "EMPLOYEE":
            return queryset.filter(employee__user_id=user.pk)

        return queryset.none()

@extend_schema_view(
    retrieve=extend_schema(
        parameters=[
            OpenApiParameter(
                name="id",
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                required=True,
            ),
        ],
    ),
    assign=extend_schema(
        parameters=[
            OpenApiParameter(
                name="id",
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                required=True,
            ),
        ],
    ),
    transition=extend_schema(
        parameters=[
            OpenApiParameter(
                name="id",
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                required=True,
            ),
        ],
    ),
)
class OnboardingTaskViewSet(viewsets.GenericViewSet):
    """Expose onboarding tasks and controlled workflow operations."""

    serializer_class = OnboardingTaskSerializer
    permission_classes = (OnboardingTaskPermission,)

    filter_backends = (
        DjangoFilterBackend,
        OrderingFilter,
    )

    filterset_fields = (
        "status",
        "priority",
        "assigned_to",
        "journey",
    )

    ordering_fields = (
        "due_date",
        "created_at",
        "updated_at",
        "priority",
        "status",
    )

    ordering = ("due_date", "created_at")

    def get_queryset(self):
        user = self.request.user

        queryset = OnboardingTask.objects.select_related(
            "journey__employee__user",
            "assigned_to",
        )

        if user.role in {"SUPER_ADMIN", "HR_ADMIN"}:
            return queryset

        if user.role == "HR_MANAGER":
            try:
                manager_profile = user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required for HR managers."
                )

            if manager_profile.department_id is None:
                raise DRFPermissionDenied(
                    "A department is required for HR managers."
                )

            return queryset.filter(
                journey__employee__department_id=(
                    manager_profile.department_id
                )
            )

        if user.role == "EMPLOYEE":
            return queryset.filter(
                Q(journey__employee__user_id=user.pk)
                | Q(assigned_to_id=user.pk)
            ).distinct()

        return queryset.none()

    def get_serializer_class(self):
        if getattr(self, "action", None) == "assign":
            return OnboardingTaskAssignmentSerializer

        if getattr(self, "action", None) == "transition":
            return OnboardingTaskTransitionSerializer

        if getattr(self, "action", None) == "update_details":
            return OnboardingTaskUpdateSerializer

        return OnboardingTaskDetailSerializer

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)

        if page is not None:
            serializer = OnboardingTaskDetailSerializer(
                page,
                many=True,
                context=self.get_serializer_context(),
            )
            return self.get_paginated_response(serializer.data)

        serializer = OnboardingTaskDetailSerializer(
            queryset,
            many=True,
            context=self.get_serializer_context(),
        )
        return Response(serializer.data)

    def retrieve(self, request, *args, **kwargs):
        task = self.get_object()
        serializer = OnboardingTaskDetailSerializer(
            task,
            context=self.get_serializer_context(),
        )
        return Response(serializer.data)

    @action(detail=True, methods=["post"])
    def assign(self, request, pk=None):
        task = self.get_object()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            task = TaskAssignmentService.assign_task(
                task_id=task.pk,
                assigned_to_id=serializer.validated_data["assigned_to_id"],
                actor=request.user,
            )
        except DjangoValidationError as exc:
            detail = (
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
            )
            raise ValidationError(detail) from exc

        return Response(
            OnboardingTaskSerializer(
                task,
                context=self.get_serializer_context(),
            ).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"])
    def transition(self, request, pk=None):
        task = self.get_object()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            task = WorkflowEngine.transition_task(
                task_id=task.pk,
                target_status=serializer.validated_data["target_status"],
                actor=request.user,
            )
        except DjangoValidationError as exc:
            detail = (
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
            )
            raise ValidationError(detail) from exc

        return Response(
            OnboardingTaskSerializer(
                task,
                context=self.get_serializer_context(),
            ).data,
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["patch"], url_path="update-details")
    def update_details(self, request, pk=None):
        task = self.get_object()
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            task = TaskAssignmentService.update_task_details(
                task_id=task.pk,
                changes=serializer.validated_data,
                actor=request.user,
            )
        except DjangoValidationError as exc:
            detail = (
                exc.message_dict
                if hasattr(exc, "message_dict")
                else exc.messages
            )
            raise ValidationError(detail) from exc

        return Response(
            OnboardingTaskDetailSerializer(
                task,
                context=self.get_serializer_context(),
            ).data
        )

class DocumentAccessLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only API for authorized HR staff to inspect document audit logs."""

    queryset = DocumentAccessLog.objects.select_related(
        "user",
        "document",
        "document__employee",
    ).all()

    serializer_class = DocumentAccessLogSerializer
    permission_classes = (DocumentAccessLogPermission,)

    filter_backends = (
        DjangoFilterBackend,
        SearchFilter,
        OrderingFilter,
    )
    filterset_class = DocumentAccessLogFilter

    search_fields = (
        "request_path",
        "details",
        "user__email",
        "user__name",
    )

    ordering_fields = (
        "created_at",
        "action",
        "user__email",
    )
    ordering = ("-created_at",)

    def get_queryset(self):
        """Restrict HR managers to their own department's document logs."""

        queryset = super().get_queryset()
        user = self.request.user

        if user.role == "HR_MANAGER":
            try:
                manager_profile = user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "An employee profile is required for HR managers."
                )

            if manager_profile.department_id is None:
                raise DRFPermissionDenied(
                    "A department is required for HR managers."
                )

            queryset = queryset.filter(
                document__employee__department_id=(
                    manager_profile.department_id
                )
            )

        # HR_ADMIN and SUPER_ADMIN retain global access.
        return queryset


class DashboardView(APIView):
    """
    Read-only API endpoint for aggregated HR dashboard metrics.

    HR managers are restricted to their own department.
    Super admins and HR admins retain global access.
    """

    permission_classes = (DashboardPermission,)

    @extend_schema(
        operation_id="employees_dashboard_retrieve",
        summary="Retrieve HR dashboard metrics",
        description=(
            "Returns aggregated HR dashboard metrics across workforce, "
            "compliance, onboarding, operations, security, audit, risk, "
            "and recruitment. Recruitment metrics include job posting "
            "and application status distributions, applications received, "
            "hires during the selected period, and daily application activity. "
            "No candidate personal information is exposed. "
            "SUPER_ADMIN and HR_ADMIN users can access global data or filter "
            "by department. HR_MANAGER users are restricted to their own "
            "department. An HR_MANAGER cannot request another department."
        ),
        parameters=[
            OpenApiParameter(
                name="department_id",
                type=int,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Filter dashboard metrics by department ID.",
            ),
            OpenApiParameter(
                name="site_id",
                type=int,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Filter compliance metrics by site ID.",
            ),
            OpenApiParameter(
                name="expiring_within_days",
                type=int,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Compliance expiration window: 7, 30, 60, or 90 days. Defaults to 30.",
            ),
            OpenApiParameter(
                name="uploaded_within_days",
                type=int,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Recently uploaded documents window: 7, 30, 60, or 90 days. Optional.",
            ),
            OpenApiParameter(
                name="as_of",
                type=OpenApiTypes.DATE,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Reference date in YYYY-MM-DD format. Future dates are rejected.",
            ),
            OpenApiParameter(
                name="days",
                type=int,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Analysis period in days (1–365). Defaults to 7.",
            ),
            OpenApiParameter(
                name="recent_limit",
                type=int,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Maximum number of recent records (1–100). Defaults to 10.",
            ),
        ],
        responses={
            200: DashboardResponseSerializer,
            400: OpenApiResponse(
                description="Invalid query parameters.",
            ),
            401: OpenApiResponse(
                description="Authentication credentials were not provided or are invalid.",
            ),
            403: OpenApiResponse(
                description="The user does not have dashboard access or requested a forbidden department.",
            ),
        },
        tags=["HR Dashboard"],
    )
    def get(self, request):
        """
        Validate filters, enforce department scope,
        and return aggregated dashboard metrics.
        """

        serializer = DashboardFilterSerializer(
            data=request.query_params
        )
        serializer.is_valid(raise_exception=True)

        dashboard_filters = dict(serializer.validated_data)

        if request.user.role == "HR_MANAGER":
            try:
                manager_profile = request.user.employee_profile
            except EmployeeProfile.DoesNotExist:
                raise DRFPermissionDenied(
                    "HR managers must have an employee profile "
                    "with an assigned department."
                )

            manager_department_id = manager_profile.department_id

            if manager_department_id is None:
                raise DRFPermissionDenied(
                    "HR managers must have an employee profile "
                    "with an assigned department."
                )

            requested_department_id = dashboard_filters.get(
                "department_id"
            )

            if (
                requested_department_id is not None
                and requested_department_id != manager_department_id
            ):
                raise DRFPermissionDenied(
                    "You can only access dashboard data "
                    "for your own department."
                )

            dashboard_filters["department_id"] = manager_department_id
            requested_site_id = dashboard_filters.get("site_id")

            if (
                requested_site_id is not None
                and not Site.objects.filter(
                    pk=requested_site_id,
                    department_id=manager_department_id,
                ).exists()
            ):
                raise DRFPermissionDenied(
                    "You can only access sites "
                    "belonging to your own department."
                )
        dashboard_data = DashboardService.get_dashboard(
            **dashboard_filters
        )

        # HR managers can view aggregated security metrics,
        # but not individual IP addresses or request paths.
        if request.user.role == "HR_MANAGER":
            security_metrics = dashboard_data.get("security", {})

            for event in security_metrics.get("recent_events", []):
                event["ip_address"] = None
                event["request_path"] = ""

        return Response(
            dashboard_data,
            status=status.HTTP_200_OK,
        )
