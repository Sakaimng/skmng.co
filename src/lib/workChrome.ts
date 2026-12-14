import { WORK_CHROME_ATTR } from "@/lib/workChromeAttrs";
import {
  deferrableClearWorkChrome,
  setWorkChromeImmediate,
} from "@/lib/chromeHandoff";

export { WORK_CHROME_ATTR };

export function setWorkChrome(active: boolean) {
  if (active) {
    setWorkChromeImmediate(true);
    return;
  }
  deferrableClearWorkChrome();
}

export function clearWorkChrome() {
  setWorkChrome(false);
}
