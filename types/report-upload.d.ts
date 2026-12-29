export type Nonempty = string & { readonly __nonempty: unique symbol };
export type UploadTarget = {
  bucketName: Nonempty;
  prefix: Nonempty;
  paths: readonly [string, ...string[]];
};
export type UploadOptions = {
  bucketName: string;
  prefix: string;
  paths: string[];
};
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };
