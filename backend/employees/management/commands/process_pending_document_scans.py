"""Retry antivirus scans for pending HR documents."""

from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from employees.services.document_scan_retry import (
    DocumentScanRetryService,
)

SCAN_RETRY_LOCK_ID = 726194004


class Command(BaseCommand):
    help = "Retry antivirus scans for pending HR documents."

    def add_arguments(self, parser):
        parser.add_argument(
            "--limit",
            type=int,
            default=50,
            help="Maximum number of documents to process (default: 50).",
        )

    def handle(self, *args, **options):
        limit = options["limit"]

        if limit < 1:
            raise CommandError("--limit must be greater than zero.")

        lock_acquired = False

        try:
            if connection.vendor == "postgresql":
                with connection.cursor() as cursor:
                    cursor.execute(
                        "SELECT pg_try_advisory_lock(%s)",
                        [SCAN_RETRY_LOCK_ID],
                    )
                    lock_acquired = cursor.fetchone()[0]

                if not lock_acquired:
                    self.stdout.write(
                        self.style.WARNING(
                            "Skipped: another antivirus scan is running."
                        )
                    )
                    return

            summary = (
                DocumentScanRetryService.process_pending_documents(
                    limit=limit,
                )
            )

        except Exception as exc:
            raise CommandError(
                "Pending document scan processing failed."
            ) from exc

        finally:
            if lock_acquired:
                with connection.cursor() as cursor:
                    cursor.execute(
                        "SELECT pg_advisory_unlock(%s)",
                        [SCAN_RETRY_LOCK_ID],
                    )

        self.stdout.write(
            self.style.SUCCESS("Antivirus retry processing completed.")
        )

        for key, value in summary.items():
            self.stdout.write(f"{key.capitalize()}: {value}")
