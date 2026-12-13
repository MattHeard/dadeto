/**
 * Mount the optional layout editor beside the feed filters. Keep the actual
 * article nodes, including their input values and handlers, throughout edits.
 * @param {Document} doc Homepage document.
 * @returns {void}
 */
export function initializeHomeLayout(doc) {
  const articles = Array.from(
    doc.querySelectorAll('#container > article.entry')
  );
  const posts = articles.filter(
    article => !article.classList.contains('release-beta')
  );
  const nav = doc.querySelector('.filter-button')?.parentElement;
  if (!nav || !posts.length) return;

  /**
   * Populate an element using text content for post titles.
   * @template {HTMLElement} T
   * @param {T} node New element.
   * @param {string} className CSS classes.
   * @param {string} text Initial text.
   * @returns {T} Created element.
   */
  const make = (node, className, text = '') => {
    node.className = className;
    node.textContent = text;
    return node;
  };
  /**
   * Create a non-submitting control.
   * @param {string} label Button text.
   * @param {() => void} action Layout change.
   * @returns {HTMLButtonElement} Control.
   */
  const button = (label, action) => {
    const control = make(doc.createElement('button'), 'layout-action', label);
    control.type = 'button';
    control.addEventListener('click', action);
    return control;
  };
  const board = make(doc.createElement('div'), 'layout-board');
  const feed = make(doc.createElement('details'), 'layout-panel layout-feed');
  feed.open = true;
  feed.append(make(doc.createElement('summary'), '', 'Posts'));
  const names = posts.map(
    post => post.querySelector('h2')?.textContent.trim() || post.id
  );

  /**
   * Sync column sizes and prevent duplicate article IDs.
   * @returns {void}
   */
  function refresh() {
    for (const row of board.children) {
      const element = /** @type {HTMLElement} */ (row);
      element.style.setProperty('--count', String(row.childElementCount));
    }
    for (const select of board.querySelectorAll('.layout-picker')) {
      const picker = /** @type {HTMLSelectElement} */ (select);
      posts.forEach((post, index) => {
        picker.options[index + 1].disabled = !feed.contains(post);
      });
    }
  }

  /**
   * Return the original node to its chronological position.
   * @param {HTMLElement} panel Panel to close.
   * @returns {void}
   */
  function removePanel(panel) {
    const stack = /** @type {HTMLElement} */ (panel.parentElement);
    const column = /** @type {HTMLElement} */ (stack.parentElement);
    const row = /** @type {HTMLElement} */ (column.parentElement);
    const post = panel.querySelector('article');
    if (post) {
      const next = articles
        .slice(articles.indexOf(post) + 1)
        .find(item => feed.contains(item));
      feed.insertBefore(post, next || null);
    }
    panel.remove();
    if (!stack.childElementCount) column.remove();
    if (!row.childElementCount) row.remove();
    refresh();
  }

  /**
   * Insert a picker above the feed or after existing panels.
   * @param {HTMLElement} stack Destination stack.
   * @returns {void}
   */
  function addPanel(stack) {
    const panel = make(doc.createElement('section'), 'layout-slot');
    const details = make(doc.createElement('details'), 'layout-panel');
    details.open = true;
    const title = make(doc.createElement('summary'), '', 'New panel');
    const wrapper = make(
      doc.createElement('span'),
      'select-wrapper layout-choice'
    );
    const picker = make(doc.createElement('select'), 'layout-picker');
    wrapper.append(picker);
    picker.ariaLabel = 'Choose a post or toy';
    picker.append(
      make(doc.createElement('option'), '', 'Choose a post or toy…')
    );
    picker.options[0].disabled = true;
    names.forEach((name, i) =>
      picker.append(
        make(doc.createElement('option'), '', `${posts[i].id} · ${name}`)
      )
    );
    picker.selectedIndex = 0;
    picker.addEventListener('change', () => {
      const index = picker.selectedIndex - 1;
      title.textContent = names[index];
      wrapper.replaceWith(posts[index]);
      title.focus();
      refresh();
    });
    details.append(title, wrapper);
    const close = button('Remove', () => removePanel(panel));
    panel.append(details, close);
    stack.insertBefore(panel, stack.querySelector('.layout-feed'));
    refresh();
    picker.focus();
  }

  /**
   * Move the neighboring stack intact, preserving disclosure state.
   * @param {HTMLElement} column Left column.
   * @returns {void}
   */
  function merge(column) {
    const next = /** @type {HTMLElement} */ (column.nextElementSibling);
    const stack = /** @type {HTMLElement} */ (column.lastElementChild);
    const source = /** @type {HTMLElement} */ (next.lastElementChild);
    for (const panel of Array.from(source.children)) {
      stack.insertBefore(panel, stack.querySelector('.layout-feed'));
    }
    next.remove();
    refresh();
  }

  /**
   * Keep the long feed last when columns wrap on phones.
   * @param {HTMLElement} row Parent row.
   * @param {HTMLElement} [previous] Column being split.
   * @returns {HTMLElement} New stack.
   */
  function addColumn(row, previous) {
    const column = make(doc.createElement('div'), 'layout-column');
    const stack = make(doc.createElement('div'), 'layout-stack');
    const tools = make(doc.createElement('div'), 'layout-tools');
    const mergeButton = button('Merge →', () => merge(column));
    mergeButton.classList.add('layout-merge');
    tools.append(
      button('+ Panel', () => addPanel(stack)),
      button('Split', () => {
        const other = addColumn(row, column);
        if (stack.childElementCount > 1) {
          other.append(stack.children[0]);
          refresh();
        } else addPanel(other);
      }),
      mergeButton,
      button('+ Row', () => addRow(row))
    );
    column.append(tools, stack);
    if (!previous) row.append(column);
    else if (previous.contains(feed)) previous.before(column);
    else previous.after(column);
    return stack;
  }

  /**
   * Insert a row above the chosen row.
   * @param {HTMLElement} before Reference row.
   * @returns {void}
   */
  function addRow(before) {
    const row = make(doc.createElement('div'), 'layout-row');
    before.before(row);
    addPanel(addColumn(row));
  }

  /**
   * Show or hide layout controls.
   * @param {boolean} active Editing state.
   * @returns {void}
   */
  function setEditing(active) {
    board.classList.toggle('editing', active);
    edit.textContent = active ? 'Done' : 'Layout';
    edit.setAttribute('aria-pressed', String(active));
    reset.hidden = !active;
  }
  const edit = button('Layout', () => {
    if (!board.isConnected) {
      articles[0].before(board);
      const row = make(doc.createElement('div'), 'layout-row');
      board.append(row);
      addColumn(row).append(feed);
      feed.append(...articles);
      refresh();
    }
    setEditing(!board.classList.contains('editing'));
  });
  const reset = button('Reset layout', () => {
    board.replaceWith(...articles);
    board.replaceChildren();
    feed.open = true;
    setEditing(false);
    edit.focus();
  });
  reset.hidden = true;
  nav.append(edit, reset);
}
