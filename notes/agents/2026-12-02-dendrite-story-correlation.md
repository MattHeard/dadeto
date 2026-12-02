# Story submission and processor correlation

The submission document crosses the HTTP and Firestore trigger boundary.
Keep a random pricing ID on that document to join stages without exposing
story or author identifiers. Treat processor return as a status signal.
It can also describe a replay that exits after seeing a processed marker.
