# AuraOCE — Build Backlog

## Features to Build

### YouTube Auto-Upload on Video File Pick
When an author picks a video file in the ChapterEditor Video tab:
1. File uploads to Supabase Storage → URL populates the **Upload** field
2. File simultaneously uploads to a single controlled YouTube channel via YouTube Data API v3 → URL populates the **URL** field

**Setup required (one-time):**
- Google Cloud project + YouTube Data API v3 enabled
- OAuth flow run once for the channel account → `refresh_token` stored as Supabase secrets (`YOUTUBE_REFRESH_TOKEN`, `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`)
- Edge Function handles token refresh + YouTube resumable upload automatically

**Notes:**
- Single channel, single account — no per-user OAuth needed
- Keep app in Google "testing" mode (internal tool, no verification review required)
- YouTube videos take a few minutes to process after upload before they're playable

---

### Video-to-Transcript → AI Source Payload
When a video is uploaded, automatically generate a transcript that becomes the source payload for AI question generation.

**Pipeline:**
1. Video uploaded to Supabase Storage
2. Edge Function extracts audio track (ffmpeg WASM or Deno shell)
3. Audio sent to OpenAI Whisper (`/v1/audio/transcriptions`) → plain text transcript
4. Transcript stored in `Aura_Lessons` (new `transcript` column or inside `contents` JSONB)
5. Transcript used as source payload when generating checkpoint questions via the sparkle button — questions are grounded in what's actually said in the video

**Notes:**
- OpenAI Whisper: ~$0.006/minute, language-agnostic, high accuracy
- Alternative: Google Speech-to-Text (same Cloud project as YouTube setup)
- Transcript also feeds the teaching script generator
- Builds a searchable content library over time
- If YouTube auto-upload is live, YouTube's auto-caption API can sometimes provide transcripts for free as a fallback
