import { Link } from "@/modules/common/components/Link";
import {
  FavoriteButton,
  FavoriteButtonSize,
} from "@/modules/favorites/components/FavoriteButton";
import { FavoriteSubject } from "@sam-monorepo/domain";
import { FaStar } from "react-icons/fa";
import { WikiPageIcon } from "./WikiPageIcon";

interface WikiSidebarFavoritePage {
  readonly id: string;
  readonly title: string;
  readonly iconId: string | null;
  readonly href: string;
}

interface Props {
  readonly pages: WikiSidebarFavoritePage[];
}

export const WikiSidebarFavorites = ({ pages }: Props) => {
  return (
    <div>
      <p className="px-2 font-mono text-sm text-white/40 uppercase">
        Favoriten
      </p>

      {pages.length > 0 ? (
        <ul className="mt-1 flex flex-col">
          {pages.map((page) => (
            <li
              key={page.id}
              className="group/favorite flex items-center gap-2 pr-2"
            >
              <Link
                href={page.href}
                // Not prefetched, like the links of the tree
                prefetch={false}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-secondary px-2 py-1 text-neutral-300 hover:text-interaction-300"
                title={page.title}
              >
                {page.iconId ? (
                  <WikiPageIcon iconId={page.iconId} />
                ) : (
                  <FaStar className="size-3 flex-none text-amber-400" />
                )}
                <span className="truncate" title={page.title}>
                  {page.title}
                </span>
              </Link>

              {/* Only on hover or focus, like the star of the apps menu. It
              keeps its space and stays reachable with the keyboard. */}
              <FavoriteButton
                subject={FavoriteSubject.WikiPage}
                subjectId={page.id}
                subjectName={page.title}
                isFavorite
                size={FavoriteButtonSize.Small}
                className="text-xs opacity-0 group-focus-within/favorite:opacity-100 group-hover/favorite:opacity-100"
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 px-2 text-xs text-white/20 italic">
          Du hast bisher keine Favoriten.
        </p>
      )}
    </div>
  );
};
