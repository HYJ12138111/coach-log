// Hand a file to the iPad share sheet.
// Returns 'shared' | 'cancelled' | 'blocked' | 'downloaded'.
// 'blocked' = the browser refused (e.g. the tap's user activation expired); the caller must ask for another tap.
export async function deliverFile(file, nav, download) {
  if (nav && typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: file.name })
      return 'shared'
    } catch (err) {
      return err && err.name === 'AbortError' ? 'cancelled' : 'blocked'
    }
  }
  download(file)
  return 'downloaded'
}
