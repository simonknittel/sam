-- Each widget of the Game MFD has its own accent color. Each widget gets the
-- color of its dashboard, thus the dashboards keep their look. Then the
-- column of the dashboard goes away: the release that is in production fails
-- on the dashboards from this moment (see docs/development/releasing.md).
--
-- Each statement can run again: the right operand of `||` wins, thus a
-- widget keeps a color that it already has.

UPDATE "GameMfdDashboard" AS dashboard
SET "document" = jsonb_set(
    dashboard."document",
    '{pages}',
    (
        SELECT coalesce(
            jsonb_agg(
                jsonb_set(
                    page,
                    '{widgets}',
                    (
                        SELECT coalesce(
                            jsonb_agg(
                                jsonb_build_object('accent_color', dashboard."accentColor") || widget
                                ORDER BY widget_index
                            ),
                            '[]'::jsonb
                        )
                        FROM jsonb_array_elements(page -> 'widgets') WITH ORDINALITY AS widgets (widget, widget_index)
                    )
                )
                ORDER BY page_index
            ),
            '[]'::jsonb
        )
        FROM jsonb_array_elements(dashboard."document" -> 'pages') WITH ORDINALITY AS pages (page, page_index)
    )
);

-- AlterTable
ALTER TABLE "GameMfdDashboard" DROP COLUMN IF EXISTS "accentColor";
