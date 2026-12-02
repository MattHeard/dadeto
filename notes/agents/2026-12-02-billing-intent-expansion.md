# Story creation and report cost traces

The story submission batch understates the likely cost variation. Following
the story create trigger in Terraform revealed a contents index rebuild whose
size depends on the existing catalog. Measure that stage independently.
The report endpoint uses a separate duplicate read and write. The catalog
records its conflict path and leaves moderation decisions as separate intents.
