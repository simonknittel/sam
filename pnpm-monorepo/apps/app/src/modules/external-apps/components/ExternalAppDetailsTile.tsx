"use client";

import { TextInput } from "@/modules/common/components/form/TextInput";
import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import { Tile } from "@/modules/common/components/Tile";
import type { EditableExternalApp } from "@sam-monorepo/application";
import {
  APP_TAG_LABELS,
  AppTag,
  EXTERNAL_APP_NAME_MAXIMUM_LENGTH,
  SLUG_MAX_LENGTH,
  SLUG_PATTERN,
} from "@sam-monorepo/domain";
import { useId, useState } from "react";
import { updateExternalAppDetails } from "../actions/updateExternalAppDetails";
import { toDetailsChanges } from "../utils/externalAppDetailsChanges";
import { getExternalAppHref } from "../utils/externalAppHref";
import { EXTERNAL_APP_SECTIONS } from "../utils/externalAppSections";
import { ExternalAppDescriptionField } from "./ExternalAppDescriptionField";
import { ExternalAppForm } from "./ExternalAppForm";
import { ExternalAppIconField } from "./ExternalAppIconField";

interface Props {
  readonly app: EditableExternalApp;
}

export const ExternalAppDetailsTile = ({ app }: Props) => {
  const featuredId = useId();
  const publishedId = useId();
  const [slug, setSlug] = useState(app.slug);

  return (
    <Tile
      id={EXTERNAL_APP_SECTIONS.details.id}
      heading={EXTERNAL_APP_SECTIONS.details.label}
    >
      <ExternalAppForm
        externalAppId={app.id}
        action={(formData) =>
          updateExternalAppDetails(toDetailsChanges(app, formData))
        }
        confirmation={
          slug === app.slug
            ? null
            : {
                title: "Adresse ändern?",
                description:
                  "Alle bisherigen Links zu dieser App funktionieren danach nicht mehr. Favoriten bleiben erhalten.",
                confirmLabel: "Ändern",
              }
        }
      >
        <div>
          <TextInput
            label="Name"
            name="name"
            defaultValue={app.name}
            required
            maxLength={EXTERNAL_APP_NAME_MAXIMUM_LENGTH}
          />
        </div>

        <div>
          <TextInput
            label="Adresse"
            name="slug"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            required
            maxLength={SLUG_MAX_LENGTH}
            pattern={SLUG_PATTERN.source}
            title="Kleinbuchstaben, Ziffern und einzelne Bindestriche"
            hint={`Die App ist unter ${getExternalAppHref(slug)} erreichbar.`}
          />
        </div>

        <ExternalAppDescriptionField defaultValue={app.description} />

        <ExternalAppIconField defaultValue={app.icon} />

        <fieldset>
          <legend className="text-white/90">Tags</legend>

          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
            {Object.values(AppTag).map((tag) => (
              <YesNoCheckbox
                key={tag}
                name="tags[]"
                value={tag}
                defaultChecked={app.tags.includes(tag)}
                yesLabel={APP_TAG_LABELS[tag]}
                noLabel={APP_TAG_LABELS[tag]}
                labelClassName="w-auto!"
              />
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor={featuredId} className="mb-1 block">
            Featured
          </label>
          <YesNoCheckbox
            id={featuredId}
            name="isFeatured"
            value="true"
            defaultChecked={app.isFeatured}
          />
        </div>

        <div>
          <label htmlFor={publishedId} className="mb-1 block">
            Veröffentlicht
          </label>
          <YesNoCheckbox
            id={publishedId}
            name="isPublished"
            value="true"
            defaultChecked={app.isPublished}
          />
          <p className="mt-1 text-xs text-white/40">
            Einen Entwurf können nur die Verantwortlichen und Nutzer mit der
            Berechtigung „Externe Apps verwalten“ öffnen.
          </p>
        </div>
      </ExternalAppForm>
    </Tile>
  );
};
