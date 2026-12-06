/** Soft-close or instantly dismiss every open language menu. */
export const LANGUAGE_MENU_CLOSE_EVENT = "skmng:language-menu-close";

export type LanguageMenuCloseDetail = {
  /** Skip the rise/blur outro — used when the mobile dock is taking over. */
  immediate?: boolean;
};

export function closeLanguageMenus(options?: LanguageMenuCloseDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<LanguageMenuCloseDetail>(LANGUAGE_MENU_CLOSE_EVENT, {
      detail: { immediate: options?.immediate === true },
    }),
  );
}
