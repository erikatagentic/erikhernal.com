# erikhernal.com

Erik Hernal's portfolio, built as an engineering notebook. Each case study is a dated entry: the first number is struck through, the corrected one sits beside it in red, and the files behind it are taped in underneath.

It's a static Astro site with no client framework, no analytics and no tracking.

## Commands

Use Node 22 and pnpm 10.

```sh
pnpm install            # install dependencies
pnpm dev                # local dev server
pnpm exec astro build   # build the site into dist/
pnpm preview            # serve the built site
pnpm test               # unit tests for the three check scripts
pnpm lint:copy          # copy rules over every page, component and content file
pnpm check:private      # make sure nothing private ships
pnpm check:links        # every link in dist/ resolves (needs a build and network)
```

## Where things live

- `src/content/work/` holds the four case studies, one markdown file each.
- `src/content/emails/` holds the four emails that point at them.
- `src/data/` holds the taped-in file excerpts, the Clay snapshot, the resume record, the resume figures and the client quotes.
- `src/data/receipts.json` is written by a script in a private repo and committed here. It checks the reply-to address on each email and counts the words, so the public site never holds a key. Don't edit it by hand.

## Copy rules

Every visible string follows these, and `pnpm lint:copy` fails the build when one slips:

- No em or en dashes.
- No exclamation marks.
- Contractions and plain words.
- None of the words in `scripts/banned-words.json`.
- Don't invent claims, numbers, clients or quotes. Every figure on a case page comes from a file.

## Deploys

Pushes to main deploy on Vercel. CI runs the tests, the build and all three checks on every push and pull request.
