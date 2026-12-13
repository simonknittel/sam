"use client";

import { TextInput } from "@/modules/common/components/form/TextInput";
import {
  FLOW_NAME_MAXIMUM_LENGTH,
  SLUG_MAX_LENGTH,
  slugify,
} from "@sam-monorepo/domain";
import { useState } from "react";

interface Props {
  readonly initialName?: string;
}

/** The slug follows the name until the user changes the slug */
export const FlowNameAndSlugFields = ({ initialName = "" }: Props) => {
  const [name, setName] = useState(initialName);
  const [slug, setSlug] = useState(() => slugify(initialName));
  const [isSlugEdited, setIsSlugEdited] = useState(false);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!isSlugEdited) setSlug(slugify(value));
  };

  const handleSlugChange = (value: string) => {
    setIsSlugEdited(true);
    setSlug(value);
  };

  return (
    <>
      <TextInput
        name="name"
        label="Name"
        value={name}
        onChange={(event) => handleNameChange(event.target.value)}
        maxLength={FLOW_NAME_MAXIMUM_LENGTH}
        required
        autoFocus
      />

      <TextInput
        name="slug"
        label="Slug"
        className="mt-4"
        hint={`Teil der URL: /app/career/${slug || "…"}`}
        value={slug}
        onChange={(event) => handleSlugChange(event.target.value)}
        maxLength={SLUG_MAX_LENGTH}
        required
      />
    </>
  );
};
