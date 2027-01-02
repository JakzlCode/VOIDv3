// The hosted source tar needs the same relative links as the repository README.
// The standalone builder uses its compact docs/source/README.md separately.
export async function withSourceMedia(root, version, createArchive) {
  return createArchive(['.github/media','report.md','compatibility.md','first.json',
    'browser.json','memory.json','measurements.json','chromium.json','opera.json','interactive.json','everyday.json']);
}
