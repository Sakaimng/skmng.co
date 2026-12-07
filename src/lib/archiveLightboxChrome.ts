/** Body flag while the archive lightbox layer is open. */
export const ARCHIVE_LIGHTBOX_OPEN_ATTR = "data-archive-lightbox-open";
/**
 * Brief post-close shield so the same tap/click that dismissed CLOSE cannot
 * retarget onto a grid card and reopen the viewer (mobile Safari especially).
 */
export const ARCHIVE_LIGHTBOX_GUARD_ATTR = "data-archive-lightbox-guard";

export function setArchiveLightboxOpen(active: boolean) {
  if (typeof document === "undefined") return;
  if (active) {
    document.body.setAttribute(ARCHIVE_LIGHTBOX_OPEN_ATTR, "1");
  } else {
    document.body.removeAttribute(ARCHIVE_LIGHTBOX_OPEN_ATTR);
  }
}

export function setArchiveLightboxClickGuard(active: boolean) {
  if (typeof document === "undefined") return;
  if (active) {
    document.body.setAttribute(ARCHIVE_LIGHTBOX_GUARD_ATTR, "1");
  } else {
    document.body.removeAttribute(ARCHIVE_LIGHTBOX_GUARD_ATTR);
  }
}

export function clearArchiveLightboxOpen() {
  setArchiveLightboxOpen(false);
  // Do not clear the post-close click guard here — unmount cleanup of the open
  // flag runs in the same commit as close and would drop the shield too early.
}
