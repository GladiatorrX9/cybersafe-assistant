/** What people's phones record in, and Gemini reads. */
export const AUDIO: Record<string, string> = {
  opus: "audio/ogg", ogg: "audio/ogg", oga: "audio/ogg", mp3: "audio/mp3", m4a: "audio/m4a", mp4: "audio/m4a", aac: "audio/aac", wav: "audio/wav", flac: "audio/flac", webm: "audio/webm",
};
export const MAX_AUDIO_BYTES = 4_000_000;
export const MAX_AUDIO_SECONDS = 300;
