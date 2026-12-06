// Your song, described to the film. Edit this file to retime the film to a different track.
// The skill in skills/wrapped-sync-music explains how to measure these.
//
// Every anchor is a time in seconds into YOUR track. The film stretches each chapter to fit.
// The defaults below are the track the film was authored against (77.3 BPM, 4/4), so they change nothing.
// With no song at all, leave this file alone: the film still works, it just is not cut to anything.

export const music = {
  /** Path to the audio file, relative to the repo root. `null` exports a silent film. Keep your song out of public repos unless you own it. */
  file: null,

  /** Tempo and the time of any one beat: drives the pulse of the first and last cube. */
  bpm: 77.327,
  firstBeat: 0.7177,

  /** Fade the song out over this many seconds, ending at `anchors.end`. */
  fadeOut: 4.5,

  anchors: {
    year: 12.35,       // the first full section enters (after the intro): the skyline starts to rise
    turn: 28.4833,     // a drop-out or breakdown: the two-line turn of the story
    hero: 33.05,       // the next section enters: your biggest project
    second: 52.7,      // a change inside that section: your second project
    // Eight evenly felt hits (a stutter, a build, or just eight strong downbeats): the countdown lands on these.
    hits: [62.04, 64.1, 66.18, 68.24, 70.32, 72.38, 74.46, 76.52],
    months: 77.6167,   // a second drop-out: repos by month
    themes: 86.85,     // the last big section enters: what you cared about
    persona: 103.6333, // the quietest passage before the end
    finale: 111.6667,  // the drop: the archetype title slams in
    end: 120,          // where the film ends (the picture and the song fade out into this)
  },
};
