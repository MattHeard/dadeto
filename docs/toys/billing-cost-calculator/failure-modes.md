# Failure modes

- A parse error calls for checking for stray commas or multiple JSON values.
- A missing rate calls for matching usage meter names to the rates object.
- A path weight error calls for checking that weights sum to 10,000.
- A blank editor on initial load calls for checking that both JavaScript
  modules are served as JavaScript by the deployed site.
