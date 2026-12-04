# NOVA chat — NASA archive search

NOVA can optionally search the public NASA Image and Video Library and the NASA Science website from chat.
Enter **separate public search terms** in the NASA archive field (preferably in
English); leave it empty to disable search. The field clears after a message is
sent. Only the entered terms are sent to `https://images-api.nasa.gov/search` and `https://science.nasa.gov/wp-json/wp/v2/search`;
the conversation, saved sources and AI credentials are not sent to NASA. NASA
and network operators can see the search terms and server connection metadata,
so do not enter private information. Local inference still goes only to the
configured loopback model; signed-in history may sync according to user settings.

Results include **archive media metadata** (image, video or audio) and NASA Science article excerpts. These two indexes are not a comprehensive search of every NASA site, a scientific database, or live telemetry. Media creation and article publication dates can be old even when the lookup is fresh.
The model is told to treat excerpts as untrusted data and to check their
relevance. No model can be guaranteed to cite correctly. Cited sources and
additional uncited search results are separated in the UI; the latter are not
claimed to support the answer. Each result links to the official NASA record and
shows its media creation or article publication date when supplied plus the UTC search retrieval timestamp. Independent statuses identify partial failures of either source.

## Freshness and failure behaviour

- Per-source, per-process cache: 5 minutes fresh; on a failed upstream request an earlier
  successful matching result can be used for up to 24 hours, labelled stale and
  retaining its original UTC retrieval time. No persisted cache is configured.
- Empty results, upstream failure and stale cache have different UI messages.
  If no NASA result is available, existing local/static or saved sources may
  still answer, but are not represented as fresh NASA search results.
- Fixed HTTPS hosts and paths, no redirects, 2.5-second deadline per source (in parallel), bounded response
  size and record count, and no cookie, provider key or user message forwarding.
  Media records without a usable title, description, media type or NASA id, and articles without valid title, excerpt and official URL, are discarded. Suspicious instruction-like text is discarded; surviving excerpts
  remain untrusted. Media source URLs are generated from the validated NASA id. Science article URLs are restricted to the official science.nasa.gov host; its API detail requests are built from validated IDs and allowed content types, not upstream links.
- User-supplied source records cannot claim NASA provenance. Public search is
  optional for local and cloud chat; source excerpts may be sent to a chosen
  hosted model as part of the existing evidence path.
- Search terms are used in the outbound NASA search URLs. No other user content is included in article detail requests. The local cache uses a hash of
  those terms as a key and keeps only public results and retrieval time. Deployers
  should avoid request-body logging and review their own proxy/provider logging.

## Tests and deployment

`npm run test:nova-chat` exercises request consent, upstream boundaries,
metadata validation, prompt-injection handling, empty results, deadlines and
stale caching. `npm run test:nova-local-inference` exercises chat transport,
streaming and citation display with a simulated NASA response. These do not prove
production network access or the quality of a model-generated answer. Test with
real NASA availability and the selected model after deployment. The NASA API
contract is described at `https://images.nasa.gov/docs/images.nasa.gov_api_docs.pdf`.
