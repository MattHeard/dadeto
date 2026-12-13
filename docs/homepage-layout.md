# Composing the homepage

Run `npm run generate -- --panels` to try the panels preset in
`public/index.html`. Run `npm run generate` to restore the normal homepage.
Both commands regenerate the same file. The normal build keeps the original
layout, including the sticky masthead and footer.

Edit `panelLayout` in `src/core/build/homepage.js` to customize the preset.
The generator supplies `intro`, `links`, `filters` and `posts` as HTML.
Keep each once to preserve navigation, post IDs and toy controls.
Use `+` to stack blocks. Each grid accepts any number of
`[widthInCharacters, html]` columns. Here the outer widths and one gap
sum to 80 cells. The nested columns and their gap occupy 53 cells.

```js
export const panelLayout = ({ intro, links, filters, posts }) =>
  intro +
  grid(
    [26, panel('Now', 'Writing about games and small tools.', 4)],
    [53, panel('Explore', grid(
      [26, panel('Notes', 'Recent experiments')],
      [26, panel('Toys', 'Playable sketches')]
    ))]
  ) +
  links + filters + posts;
```

A panel takes a plain-text heading, trusted HTML and an optional minimum
height in rows including the heading. Escape any untrusted text with
`escapeHtml` before inserting it into a body. Content can grow past the
minimum. Columns wrap in source order with one row between lines and shrink
to the available width on small screens. Widths and minimum heights must
be positive integers. Keep interactive toys in a full-width feed for room
to expand.

For a separate build, import `generateBlogOuter` from `src/build/generator.js`
and call `generateBlogOuter(blog, layout)` with your own composition function.
Omit the second argument for the standard layout.
