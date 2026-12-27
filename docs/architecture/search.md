# Search

One search index holds the content of all apps. Ctrl+K with its page "Spynet durchsuchen", the wiki search and the MCP tools find their hits in it. Below the breakpoint `lg`, a button in the flyout of the mobile action bar opens the menu of Ctrl+K. Each of these searches in the app has a link to the [results page](#the-results-page).

```mermaid
flowchart LR
  database[("PostgreSQL")] -- "all content, every 5 minutes" --> job["search-index (Lambda)"]
  job -- "new, changed and deleted content" --> index[("Meilisearch")]
  hosts["App and MCP server"] --> useCase["findSearchHits()"]
  useCase -- "1. the visible ids" --> database
  useCase -- "2. the query with these ids" --> index
```

## Permissions

The search index does not know the permissions. For each search, PostgreSQL gives the ids of the items that the actor can see, with the same rules as the lists of the apps. The search engine finds only in these ids, and `findSearchHits()` checks each hit again. Thus a deletion and a lost permission apply at once, also when the index is older. The title and the preview come from the index: after a change of a text, they can show the old text until the next run of the index job.

The admin mode works like in the apps: off, an admin finds only what the admin can see without it; on, all content. One exception: Game MFD dashboards that other citizens did not share stay out, because the app does not open them for an admin.

The search finds a citizen by the current and the earlier confirmed values of the names and the IDs. The Discord IDs and the TeamSpeak IDs have their own read permissions, thus they are in separate fields of the index (`RestrictedKeywordKind`). The search engine searches and gives these fields only for an actor who has the permission.

An item can be visible although its page is not (for example a role without `role;manage`). The web app leaves out such a hit, because a hit is a link. The MCP server gives it without a path.

## Two kinds of hits

| Kind       | Finds                                                                            | Index                                                                                 |
| ---------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Exact      | The words of the search, also with small typing errors, in names, tags and texts | `sam_content`: one document for each item                                             |
| By meaning | Texts about the same topic with different words                                  | `sam_passages`: the texts in passages of up to 350 characters, each with an embedding |

The exact search also finds synonyms, for example "Stealth" for "Tarnung". Their list is in [`meilisearchSynonyms.ts`](../../pnpm-monorepo/packages/infrastructure/src/search/meilisearchSynonyms.ts).

A long text has many topics, and one embedding would mix them. Thus each passage has its own embedding, and an item appears with its best passage. Only wiki pages, events, tasks and notes have hits by meaning (`hasMeaning`): the other types have mostly names, and a name has no meaning that a language model can compare.

The language model uses the CPU of the server for each search by meaning. The Unleash flag `DisableSearchByMeaning` turns this search off in all places, and the exact hits stay. The flag does not stop the index job: it still calculates the embeddings of new and changed texts.

Past events and closed tasks are outdated, and all other content is current (`SearchContentAge`). Ctrl+K finds only current content. A filter on the results page selects current or outdated content, and the MCP tool `search` finds both. PostgreSQL applies this filter together with the permissions, thus a closed task goes out of the hits at once. Where the search finds them, they count less than current items, and hits by meaning show all current items first.

In Ctrl+K, a user can limit the search to one type of content, and on the results page to several types. `listSearchContentTypes()` gives only the types in which the user can find something. While the search field of Ctrl+K is empty, its placeholder names these types one after the other.

The same search runs in all places. Only the types of content are different: Ctrl+K and the MCP tool `search` find all types, the page "Spynet durchsuchen" of Ctrl+K finds the types of the app Spynet, and the wiki search finds the pages of one wiki or of one briefing. The tool settings of an MCP client do not limit the hits of `search`.

## The results page

The page `/app/search` shows all exact hits in pages, with longer previews. The search term, the filters and the page are in the URL. The page shows the hits by meaning only below the first page of the exact hits, with the same limit as the other searches.

- The search gives only the items that match, never the complete index. For a search with several words, these are also the items that have only the first words. They come after the items with all words, but a past item with all words can come after a current item with only the first word.
- Meilisearch counts and gives at most 1000 hits (`SEARCH_MAXIMUM_RESULTS`).
- A search by meaning has no natural end, because each text is similar to the search to some degree. Thus it has a minimum score and a maximum number of hits.
- The wiki of a briefing and the wiki of a ship variant have no link to the results page, because the page cannot limit the search to them.

## The records of a search

Each text that the search gets leaves a record of the attempt in the app log, also while the user types and when the search fails. The search by meaning and the next pages of the results page belong to the same attempt.

Each search leaves a second record when it is finished: when the user opens a hit, closes the search or replaces its text, and for an MCP client after each call. A search that continues on the results page leaves this record there. A text that opens an entry of the menu or a wiki tag does not leave it. The traces also contain the search terms while the user types, because the browser sends them in the URL of the request.

| Record                                 | Content                                                                      | Reader                                |
| -------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------- |
| "Search attempted" in the app log      | The search term, the filter, the place and the user                          | The maintainers, for search analytics |
| "Search finished" in the app log       | The same, with the number of hits and the opened hit                         | The maintainers, for search analytics |
| An event in the system log (web app)   | The search term, the filter and the place                                    | Users who can read the system log     |
| An event in the system log (MCP tools) | The arguments of the tool, like for each read tool of the MCP server         | Users who can read the system log     |

The app log usually contains no personal data. Its two records of the searches are the one exception, see [`searchLog.ts`](../../pnpm-monorepo/packages/application/src/search/searchLog.ts).

## The index job

The use case `synchronizeSearchIndex()` reads all content, compares its hashes with the hashes in the index, and sends only the difference. Thus the index repairs itself, and an empty index fills again. A run stops early while Meilisearch still processes the changes of an earlier run, and it fails when this takes more than one hour. The job sends the settings of an index only after a change, because Meilisearch loads the language model again for each update of the settings.

## How to add a type of content

1. Add the type to `SearchContentType` in `domain`.
2. Add a `SearchContentDefinition` in `application/src/search/contents`, with the visibility rule of the existing list of the app, and register it in `SEARCH_CONTENT_DEFINITIONS`. If an item of the type can become outdated, add the type to `OUTDATABLE_SEARCH_CONTENT_TYPES`, and make `loadVisibleIds()` obey `age`.
3. Add its cases to `findSearchHits.integration.test.ts`.
4. Add the names and the icon of the type to the app.
