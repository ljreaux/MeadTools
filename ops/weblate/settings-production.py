"""Persistent production scheduling overrides for the Weblate Docker image."""

from celery.schedules import crontab

# Use a separate name: Weblate re-registers its built-in `commit-pending`
# task with an hourly interval when Celery starts. Respect each component's
# pending-change age (zero for the production translation components).
CELERY_BEAT_SCHEDULE = {
    "meadtools-commit-pending-quarter-hour": {
        "task": "weblate.trans.tasks.commit_pending",
        "schedule": crontab(minute="*/15"),
    },
}
