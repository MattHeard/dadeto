# Verify staged secret grants

The local operator identity cannot list production secret versions or inspect
secret policies. Run Verify billing secret metadata on main to check the exact
candidate version pins and direct Secret Accessor bindings. The script never
requests a payload and leaves unavailable checks null. Shared access on the
signing and legacy secrets is reported during transition. A successful check
alone cannot establish that inherited or custom roles are safe. Check effective
permissions before retiring shared access and verify both shared flags clear.
