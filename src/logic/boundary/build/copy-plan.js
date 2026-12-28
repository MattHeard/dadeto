/**
 * Identify declared batches without reading paths or copying the input list.
 * Empty or absent lists are no-ops, as are non-array inputs.
 * @template {{files?:unknown}} T
 * @param {T|undefined} plan Candidate file declaration.
 * @returns {{plan:T}|null} The original active plan, or no batch.
 */
export function parseCopyPlan(plan) {
  if (!plan) return null;
  const files = plan.files;
  if (!Array.isArray(files) || files.length === 0) return null;
  return { plan };
}
