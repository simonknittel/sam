# Bruno collection

The API requests for [Bruno](https://www.usebruno.com/). Open this directory as a collection in the Bruno app or in its extension for VS Code.

- `App/` contains requests against the API routes of the Next.js app
- `Discord/` and `Star Citizen/` contain requests against the related third-party APIs
- `environments/` contains the targets `local` and `prod`. Set their secret variables (for example `DISCORD_TOKEN`) in the environment settings of Bruno. The address of `prod` (`appBaseUrl`) is also a secret variable, because the repository must not contain it.
