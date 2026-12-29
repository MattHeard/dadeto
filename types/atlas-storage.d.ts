/** Keep the operation result type across the exclusive file lock. */
export interface BundleFiles {
  readCurrent(): Promise<string>;
  writeAtomically(json: string): Promise<void>;
  withLock<T>(operation: () => Promise<T>): Promise<T>;
}
