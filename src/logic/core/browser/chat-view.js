/**
 * @param {{pending:boolean,error:string}} state Current chat request state.
 * @returns {{text:string,error:'true'|'false',disabled:boolean}} Status and control values.
 */
export function chatView(state) {
  return {
    text: state.pending
      ? 'Waiting for the reply…'
      : state.error || 'Messages stay in this page until you leave.',
    error: state.error ? 'true' : 'false',
    disabled: state.pending,
  };
}
