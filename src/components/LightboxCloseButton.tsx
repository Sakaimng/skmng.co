"use client";

import {
  forwardRef,
  useCallback,
  useRef,
  type ButtonHTMLAttributes,
  type MouseEvent as ReactMouseEvent,
  type Ref,
} from "react";

import { useLocale } from "@/components/LocaleProvider";

type LightboxCloseButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "type" | "children"
> & {
  label?: string;
};

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (!ref) return;
  if (typeof ref === "function") ref(value);
  else ref.current = value;
}

/**
 * Shared lightbox / overlay CLOSE control — same type, size, and corner
 * as the site ONLINE chrome across archive, graph, project, and book.
 * Dismiss outro (label + shell) is owned by `playLightboxOutro`.
 */
export const LightboxCloseButton = forwardRef<
  HTMLButtonElement,
  LightboxCloseButtonProps
>(function LightboxCloseButton(
  { className = "", label, onClick, onPointerDown, disabled, ...props },
  ref,
) {
  const { messages } = useLocale();
  const leavingRef = useRef(false);

  const setRefs = useCallback(
    (node: HTMLButtonElement | null) => {
      assignRef(ref, node);
    },
    [ref],
  );

  const handleClick = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>) => {
      if (disabled || leavingRef.current) {
        event.preventDefault();
        return;
      }
      leavingRef.current = true;
      event.preventDefault();
      event.stopPropagation();
      onClick?.(event);
    },
    [disabled, onClick],
  );

  return (
    <button
      {...props}
      ref={setRefs}
      type="button"
      disabled={disabled}
      className={`lightbox-close${className ? ` ${className}` : ""}`}
      onPointerDown={(event) => {
        // Keep dismiss from bubbling into backdrop swipe / retargeting.
        event.stopPropagation();
        onPointerDown?.(event);
      }}
      onClick={handleClick}
    >
      {label ?? messages.mobileNav.close}
    </button>
  );
});
