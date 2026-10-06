"use client";

import { ContactTextLink } from "@/components/ContactTextLink";

export function ContactInstagramLink({
  href,
  handle,
}: {
  href: string;
  handle: string;
}) {
  return (
    <ContactTextLink href={href} label={`Instagram @${handle}`}>
      @{handle}
    </ContactTextLink>
  );
}
