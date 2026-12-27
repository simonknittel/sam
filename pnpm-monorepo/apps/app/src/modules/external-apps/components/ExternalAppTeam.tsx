import { CitizenLink } from "@/modules/common/components/CitizenLink";
import type { EditableExternalApp } from "@sam-monorepo/application";

interface Props {
  readonly team: EditableExternalApp["team"];
}

export const ExternalAppTeam = ({ team }: Props) => {
  if (team.length === 0)
    return <span className="text-neutral-500 italic">Niemand</span>;

  return (
    <ul className="flex flex-wrap gap-x-3">
      {team.map((citizen) => (
        <li key={citizen.id}>
          <CitizenLink citizen={citizen} />
        </li>
      ))}
    </ul>
  );
};
