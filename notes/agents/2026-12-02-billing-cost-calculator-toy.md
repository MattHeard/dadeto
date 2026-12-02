# Billing calculator toy publishing

The browser build copies root core modules but does not expose cloud billing
modules wholesale. Move the pure cost calculator to the shared core root so
the JSON browser action and CLI can import the same implementation. Verify
the shared module in the generated and deployed asset trees as well as the
blog link. The example uses the previously modeled author UUID paths.
