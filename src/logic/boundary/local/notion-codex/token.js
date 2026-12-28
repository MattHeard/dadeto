/**
 * Select the first configured nonblank Notion API token.
 * @param {Record<string,unknown>} env Environment values.
 * @param {string[]} names Ordered variable names.
 * @returns {{ok:true,value:{envName:string,token:string}} | {ok:false,error:string}} Resolution result.
 */
export function parseNotionToken(env, names) {
  for (const envName of names) {
    const value = env[envName];
    if (typeof value === 'string' && value.trim()) {
      return { ok: true, value: { envName, token: value.trim() } };
    }
  }
  return {
    ok: false,
    error: `Missing Notion API token. Set one of: ${names.join(', ')}.`,
  };
}
