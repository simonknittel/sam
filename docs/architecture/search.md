# Search

One search index holds the content of all apps. Ctrl+K, the wiki search, the [results page](#the-results-page) and the MCP tools find their hits in it. To add a type of content, see [Add a type of search content](../development/extending-features.md#add-a-type-of-search-content).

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

The search finds a citizen by the current and the earlier confirmed values of the names and the IDs. The Discord IDs and the TeamSpeak IDs have their own read permissions, thus they are in separate fields of the index. The search engine searches these fields only for an actor who has the permission.

An item can be visible although its page is not (for example a role without `role;manage`). The web app leaves out such a hit, because a hit is a link. The MCP server gives it without a path.

## Two kinds of hits

| Kind | Finds | Index |
| - | - | - |
| Exact | The words of the search and their synonyms, also with small typing errors, in names, tags and texts | `sam_content`: one document for each item |
| By meaning | Texts about the same topic with different words | `sam_passages`: the texts in short passages, each with an embedding |

A long text has many topics, and one embedding would mix them. Thus each passage has its own embedding, and an item appears with its best passage. Only the types with long texts have hits by meaning, for example the wiki pages: the other types have mostly names, and a name has no meaning that a language model can compare.

The language model uses the CPU of the server for each search by meaning. The Unleash flag `DisableSearchByMeaning` turns this search off in all places, and the exact hits stay. The flag does not stop the index job: it still calculates the embeddings of new and changed texts.

Past events and closed tasks are outdated, and all other content is current. Ctrl+K finds only current content. A filter on the results page selects current or outdated content, and the MCP tool `search` finds both. PostgreSQL applies this filter together with the permissions, thus a closed task goes out of the hits at once. Where the search finds them, they count less than current items, and hits by meaning show all current items first.

A user can limit the search to types of content. The app offers only the types in which the user can find something.

The same search runs in all places. Only the types of content are different: Ctrl+K and the MCP tool `search` find all types, the page "Spynet durchsuchen" of Ctrl+K finds the types of the app Spynet, and the wiki search finds the pages of one wiki or of one briefing. The tool settings of an MCP client do not limit the hits of `search`.

## The results page

The page `/app/search` shows all exact hits in pages, with longer previews. It shows the hits by meaning only below the first page of the exact hits.

- The search gives only the items that match, never the complete index. For a search with several words, these are also the items that have only the first words. They come after the items with all words, but a past item with all words can come after a current item with only the first word.
- The number of hits has a maximum (`SEARCH_MAXIMUM_RESULTS`).
- A search by meaning has no natural end, because each text is similar to the search to some degree. Thus it has a minimum score and a maximum number of hits.
- The wiki of a briefing and the wiki of a ship variant have no link to the results page, because the page cannot limit the search to them.

## The records of a search

Each text that the search gets leaves a record of the attempt in the app log, also while the user types and when the search fails.

Each search leaves a second record when it is finished: when the user opens a hit, closes the search or replaces its text, and for an MCP client after each call. The traces also contain the search terms while the user types, because the browser sends them in the URL of the request.

| Record | Content | Reader |
| - | - | - |
| "Search attempted" in the app log | The search term, the filter, the place and the user | The maintainers, for search analytics |
| "Search finished" in the app log | The same, with the number of hits and the opened hit | The maintainers, for search analytics |
| An event in the system log (web app) | The search term, the filter and the place | Users who can read the system log |
| An event in the system log (MCP tools) | The arguments of the tool | Users who can read the system log |

The app log usually contains no personal data. Its two records of the searches are the one exception, see [`searchLog.ts`](../../pnpm-monorepo/packages/application/src/search/searchLog.ts).

## The index job

The job reads all content, compares its hashes with the hashes in the index, and sends only the difference. Thus the index repairs itself, and an empty index fills again. A run stops early while Meilisearch still processes the changes of an earlier run, and it fails when this takes more than one hour. The job sends the settings of an index only after a change, because Meilisearch loads the language model again for each update of the settings.
