// The workspace is served at the directory URL, with a trailing slash.
export function workspaceURL(path, entry=globalThis.location.href) {
  return new URL(path.replace(/^\//,''), entry);
}
