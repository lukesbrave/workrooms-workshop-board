# Workshop board (Workrooms plugin)

Every piece of BraveBrand content as a card in the column of the station it's at: Idea garden, Script desk, Shoot,
Edit, Clips, Package, Publish, Learn. Install from GitHub in Workrooms (Settings → Plugins → Manage plugins → Add).

## What it shows

- Cards: title, who has it now (circle: L Luke, SD Script desk, O Otto, C Claude, PD Package desk, Le Learn) and one
  status line. "Needs you" marks what waits on Luke; the column shows a count. Hover for the details.
- Live data (written by content-workshop `tools/live-feed.py` into the board Canvas under `live`): long videos from
  YouTube with their thumbnails (Learn), Social studio posts with small 9:16 previews (Publish), Cutline edits with a
  frame and who's cutting (Edit / Clips).
- Brand filter: All, BraveBrand, Paul Counsel.

## Card details

Click a card for its details: a bigger picture, who has it, where it is in the line (a bar per station), and what can be
done from here: open its chat, Cutline, YouTube or the post; brief the next desk (same as dragging); lock an edit; add a
Learn suggestion to the Idea garden or dismiss it. Esc or a click outside closes it.

Remove: "Let it go" on an idea sends it to the Idea garden's Let go pile; "Remove from board" on anything else only hides
it from the board (layout settings `hide:<id>`). Nothing is deleted at the source (YouTube, Social studio, Cutline,
Content OS). Both have an Undo.

Learn shows only what's published; Learn's suggestions have their own column after it. Zoom with − / + in the top bar,
or pinch / ⌘-scroll over the board (kept per device).

## Handoffs by dragging

Drag a card one station forward and, after a 10-second Undo, the board opens a desk chat and briefs the agent:
Shoot → Edit (Otto: the recording is in Cutline, edit plan first), Edit → Clips (Otto), Edit → Package (Package desk;
only edits marked Locked with the padlock on the card; clips never go to Package). Package → Publish comes with the
direct Cutline → YouTube unlisted upload. Live cards (YouTube, Social studio) don't drag; backward drags only explain why.
The Traffic manager (layout `settings.explore.watchers`) joins each chat.

## Data

Reads three Canvases: board data (15621d03…), the shared layout the Idea garden also writes (73e784e1…), and Learn's
suggestions (e9974f46…). Writes only the layout's `moves` and `locks` parts (merged, newest change wins), so the Idea
garden and every device agree.

## Tests

`node --test tests/*.mjs`
