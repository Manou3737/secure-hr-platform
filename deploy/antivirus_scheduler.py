
"""Retry pending HR document antivirus scans every five minutes."""

from pathlib import Path
import logging
import subprocess
import sys
import time

CHECK_INTERVAL_SECONDS = 300
COMMAND_TIMEOUT_SECONDS = 1800
HEARTBEAT_FILE = Path("/tmp/antivirus-scheduler.heartbeat")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
)
logger = logging.getLogger("antivirus_scheduler")


def update_heartbeat():
    """Update the scheduler liveness heartbeat."""
    try:
        HEARTBEAT_FILE.touch()
        return True
    except OSError:
        logger.exception(
            "Unable to update antivirus scheduler heartbeat."
        )
        return False


def run_scan_command():
    """Run the Django pending document scan retry command."""
    command = [
        sys.executable,
        "manage.py",
        "process_pending_document_scans",
        "--limit",
        "50",
    ]

    logger.info("Starting pending document antivirus scans.")

    try:
        result = subprocess.run(
            command,
            cwd="/app",
            check=False,
            timeout=COMMAND_TIMEOUT_SECONDS,
            capture_output=True,
            text=True,
        )
    except subprocess.TimeoutExpired:
        logger.error(
            "Antivirus processing timed out after %s seconds.",
            COMMAND_TIMEOUT_SECONDS,
        )
        return False
    except OSError:
        logger.exception("Unable to start antivirus processing.")
        return False

    if result.stdout.strip():
        logger.info("Antivirus command output:\n%s", result.stdout.strip())

    if result.stderr.strip():
        logger.warning("Antivirus command errors:\n%s", result.stderr.strip())

    if "another antivirus scan is running" in result.stdout.lower():
        logger.warning(
            "Antivirus scan skipped because another run holds the lock. "
            "It will be retried."
        )
        return False

    if result.returncode == 0:
        logger.info("Antivirus processing completed successfully.")
        return True

    logger.error(
        "Antivirus processing failed with exit code %s.",
        result.returncode,
    )
    return False


def main():
    logger.info(
        "Antivirus scheduler started. Interval: %s seconds.",
        CHECK_INTERVAL_SECONDS,
    )

    while True:
        cycle_started = time.monotonic()

        run_scan_command()
        update_heartbeat()

        elapsed = time.monotonic() - cycle_started
        sleep_seconds = max(0, CHECK_INTERVAL_SECONDS - elapsed)

        logger.info(
            "Next antivirus scan cycle in %.1f seconds.",
            sleep_seconds,
        )
        time.sleep(sleep_seconds)


if __name__ == "__main__":
    main()
