// Library assets record their delivery path as `/media/<id>`, which the public site serves. The Admin
// reads the same asset through the API route, so every Admin image maps that path to `/api/media/<id>`.
// Other URLs (provider avatars, external images) pass through unchanged.
const libraryPath = /^\/media\/([A-Za-z0-9_-]+)$/;

export function libraryMediaUrl(url: string) {
  const match = libraryPath.exec(url);

  return match ? `/api/media/${match[1]}` : url;
}
