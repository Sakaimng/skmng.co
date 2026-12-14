import { ARCHIVE_CHROME_BRIGHT_ATTR } from "@/lib/archiveChromeAttrs";
import {
  deferrableClearArchiveBright,
  setArchiveBrightImmediate,
} from "@/lib/chromeHandoff";

export { ARCHIVE_CHROME_BRIGHT_ATTR };

export function setArchiveChromeBright(active: boolean) {
  setArchiveBrightImmediate(active);
}

export function clearArchiveChromeBright() {
  deferrableClearArchiveBright();
}

export function syncArchiveChromeBright(gridRoot: HTMLElement | null | undefined) {
  if (!gridRoot) {
    clearArchiveChromeBright();
    return;
  }

  const bright =
    gridRoot.hasAttribute("data-archive-interactive") &&
    !gridRoot.hasAttribute("data-archive-dim");
  setArchiveChromeBright(bright);
}
