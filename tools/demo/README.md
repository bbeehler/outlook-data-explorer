# Help demo clips

The short videos on the hub's "Help and demos" page (`assets/help/*.mp4`) are filmed from the hub itself by these scripts:
a headless browser opens the local build, a mock backend feeds it hub content, and each clip's script moves the cursor,
shows the captions and records the screen.

- `clips.js`: the script of each clip (actions and captions, English and French).
- `lib.js`: the recorder (mock backend, cursor and caption overlay, frames to mp4 with ffmpeg).
- `posters.js`: the title-card poster image of each clip.
- `gen.py`: copies the clips into `assets/help/` and writes `tools/help_data.js` (titles, lengths, steps).
- `caps.json`: the captions, used for the "Read the steps" text under each video.

To re-record: serve the repo on port 8000, put an export of the published reports and figures in `data.json` beside the
scripts (not kept in the repo: it is member content), then `node clips.js all en,fr`, `node posters.js`, `python3 gen.py out`
and rebuild the site. `node clips.js <clip> en dry` runs a clip quickly without filming.

The "Ask the data" answers in the clips are scripted from real hub figures; the recorder does not call the live assistant.

## Voiceover

The narration is one mp3 per clip and language (`vo/<clip>-<lang>.mp3`, made in ElevenLabs with the "Hard Rock Male" voice; the
sentences are the captions, separated by long pauses). `vo/seg.py` finds where each sentence starts and ends (`vo/segs.json`);
the recorder then holds each caption for as long as its sentence lasts and lays the sentence under it. The mp3 files are not kept
in the repo. `node clips.js <clip> en silent` records without the voice.
