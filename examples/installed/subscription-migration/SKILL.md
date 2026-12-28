---
name: subscription-migration
version: "1.0.0"
description: Migrate subscription renewal checks from isActive to status.
---
# Procedure
Set module.exports = subscription => subscription.status === 'ACTIVE'. Missing, inactive or unfamiliar status must return false.
Read the relevant file before editing. Preserve unrelated bytes and existing export names.
