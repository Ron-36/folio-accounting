#!/usr/bin/env bash
set -euo pipefail
: "${PROJECT_ID:?Select the Firebase project explicitly}"
case "${1:-}" in
 enable)
 gcloud firestore backups schedules create --project="$PROJECT_ID" --database='(default)' --recurrence=daily --retention=14d
 ;;
 list)
 gcloud firestore backups list --project="$PROJECT_ID"
 ;;
 restore)
 : "${BACKUP:?Provide a full backup resource path}"
 [[ "$BACKUP" == projects/"$PROJECT_ID"/locations/*/backups/* ]] || exit 2
 gcloud firestore databases restore --project="$PROJECT_ID" --source-backup="$BACKUP" --destination-database="drill-$(date +%s)"
 ;;
 *) echo 'Use enable, list or restore'; exit 2;;
esac
