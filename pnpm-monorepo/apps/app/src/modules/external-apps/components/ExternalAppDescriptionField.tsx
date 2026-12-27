import { Textarea } from "@/modules/common/components/form/Textarea";
import { EXTERNAL_APP_DESCRIPTION_MAXIMUM_LENGTH } from "@sam-monorepo/domain";

interface Props {
  readonly defaultValue: string | null;
}

export const ExternalAppDescriptionField = ({ defaultValue }: Props) => (
  <div>
    <Textarea
      label="Beschreibung"
      name="description"
      defaultValue={defaultValue ?? undefined}
      maxLength={EXTERNAL_APP_DESCRIPTION_MAXIMUM_LENGTH}
      hint="(Optional) Steht auf der Kachel der App."
    />
  </div>
);
