# Dendrite reader evidence collection

Project only the load balancer fields that the summarizer needs. Keep raw
requests out of artifacts. Reject an export at the query limit so a
truncated day cannot pass as complete evidence.
