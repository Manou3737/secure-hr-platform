
"""Retry antivirus scans for HR documents awaiting inspection."""

import logging
import uuid

from django.db import transaction
from django.utils import timezone

from employees.antivirus import (
    AntivirusUnavailable,
    MalwareDetected,
    scan_uploaded_file,
)
from employees.models import HRDocument
from employees.storage import (
    hr_document_storage,
    quarantine_hr_document,
)

logger = logging.getLogger(__name__)


class DocumentScanRetryService:
    """Retry antivirus scans without exposing unscanned documents."""

    @classmethod
    def process_pending_documents(cls, limit=50):
        if limit < 1:
            raise ValueError("The batch limit must be greater than zero.")

        documents = list(
            HRDocument.objects.filter(
                status=HRDocument.Status.PENDING_SCAN,
            ).order_by("uploaded_at", "pk")[:limit]
        )

        summary = {
            "processed": 0,
            "clean": 0,
            "quarantined": 0,
            "unavailable": 0,
            "failed": 0,
        }

        for document in documents:
            summary["processed"] += 1

            try:
                with hr_document_storage.open(
                    document.storage_key, "rb"
                ) as uploaded_file:
                    scan_uploaded_file(uploaded_file)

            except MalwareDetected:
                if cls._quarantine(document):
                    summary["quarantined"] += 1

            except AntivirusUnavailable:
                summary["unavailable"] += 1
                logger.warning(
                    "Antivirus unavailable; document remains pending. "
                    "Document ID: %s",
                    document.pk,
                )

            except Exception:
                summary["failed"] += 1
                logger.exception(
                    "Document scan retry failed. Document ID: %s",
                    document.pk,
                )

            else:
                if cls._mark_clean(document):
                    summary["clean"] += 1

        return summary

    @staticmethod
    def _mark_clean(document):
        with transaction.atomic():
            current = (
                HRDocument.objects.select_for_update()
                .filter(pk=document.pk)
                .first()
            )

            if (
                current is None
                or current.status != HRDocument.Status.PENDING_SCAN
                or current.storage_key != document.storage_key
            ):
                return False

            current.status = HRDocument.Status.PENDING_REVIEW
            current.updated_at = timezone.now()
            current.save(update_fields=["status", "updated_at"])

            return True

    @staticmethod
    def _quarantine(document):
        with transaction.atomic():
            current = (
                HRDocument.objects.select_for_update()
                .filter(pk=document.pk)
                .first()
            )

            if (
                current is None
                or current.status != HRDocument.Status.PENDING_SCAN
                or current.storage_key != document.storage_key
            ):
                return False

            original_key = current.storage_key
            quarantine_key = quarantine_hr_document(original_key)

            if not quarantine_key:
                try:
                    hr_document_storage.delete(original_key)
                except Exception:
                    logger.critical(
                        "Infected document could not be moved or deleted. "
                        "Document ID: %s",
                        current.pk,
                        exc_info=True,
                    )

                quarantine_key = (
                    "hr-document-quarantine/blocked/"
                    f"{uuid.uuid4().hex}"
                )

                logger.critical(
                    "Infected document blocked after quarantine failure. "
                    "Document ID: %s",
                    current.pk,
                )

            current.status = HRDocument.Status.QUARANTINED
            current.storage_key = quarantine_key
            current.updated_at = timezone.now()
            current.save(
                update_fields=[
                    "status",
                    "storage_key",
                    "updated_at",
                ]
            )

            return True
