# Page processor standalone write counts

The skip paths can update the submission outside a batch. Include the
direct update in the same attempt-local tally. Keep confirmation
dependent on the Firestore adapter returning successfully.
