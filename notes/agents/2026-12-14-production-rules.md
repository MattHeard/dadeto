The active restored database was absent from the Firebase release list.
A source search found no browser Firestore SDK or REST calls. Use a
dedicated deny-all file, emulator tests isolated from cloud credentials
and a create-only named release. Check the actual release content and
re-run the backend preflight. The Terraform story rules allow public
creates and must stay separate.
