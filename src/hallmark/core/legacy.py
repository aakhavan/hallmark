"""Names that live outside this repository. Values stay; code imports them from here.

Postgres roles, schemas and the test-bed password defaults, the target-repo
state folder (``<target>/governor/``), the dbt profile name, the publish
branch prefix, persisted table and file names, Slack action ids on messages
already posted, and the default Slack channel. Nothing here is renamed.
"""

from __future__ import annotations

# Postgres schema the build role owns.
DEV_SCHEMA = "dev_governor"

# Database roles (testbed/sql/roles.sql).
ROLE_ADMIN = "governor_admin"
ROLE_BUILD = "governor_build"
ROLE_ASK = "governor_ask"
ROLE_DEPLOY = "governor_deploy"
ROLE_ANALYST = "governor_analyst"
ROLE_FINANCE_ADMIN = "governor_finance_admin"

# Test-bed password defaults. A deployment overrides them with env.
PASSWORD_ADMIN = "governor_local"
PASSWORD_BUILD = "governor_build_local"
PASSWORD_ASK = "governor_ask_local"
PASSWORD_DEPLOY = "governor_deploy_local"

# Inside a target repo: ``<target>/governor/`` and the dbt profile key.
TARGET_DIR = "governor"
DBT_PROFILE = "governor"

# Git branch on the target repo: ``governor/build-<id8>`` (already published).
BRANCH_PREFIX = "governor/build-"
PUBLISHED_FILE = "governor_published.json"

# Registry tables and the checkpoint tombstone. Persisted; not renamed.
CERTIFIED_TABLE = "governor_certified"
GAPS_TABLE = "governor_gaps"
FINISHED_THREADS = "governor_finished_threads"

# Slack action ids. Buttons on already-posted messages send these; the channel
# default is the existing channel name.
APPROVE_ACTION = "governor_approve"
REJECT_ACTION = "governor_reject"
PUBLISH_ACTION = "governor_publish"
REJECT_MODAL = "governor_reject_modal"
SLACK_CHANNEL = "governor"
