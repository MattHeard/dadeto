# Dendrite daily publication workflow

The existing production deploy credential is broader than the history
publisher needs. Use a federated token for the dedicated publisher and
derive the valuation date from the GitHub run creation time so reruns
target the same date. The local cloud identity could not read project IAM
policy, so provider provisioning still needs cloud-side verification.
