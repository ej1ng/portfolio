// Plays the recorded click in public/assets/sfx/click.wav with as little delay
// as possible. The sound is downloaded and decoded once, ahead of time, and kept
// in memory, so playing it later is instant (the browser's simpler <audio>
// player takes a noticeable moment to start each time).
const SOUND = "/assets/sfx/click.wav";
const VOLUME = 0.3; // 0 (silent) to 1 (full)

let context: AudioContext | null = null;
let volume: GainNode | null = null;
let sound: AudioBuffer | null = null;
let loading = false;

// Creates the audio engine and loads the sound. Safe to call more than once.
// Call it when the page opens, so everything is ready before the first click.
export function prepareClick() {
    if (typeof window === "undefined" || context || loading) return;
    loading = true;
    try {
        // "interactive" asks the browser for the shortest possible output delay.
        context = new AudioContext({ latencyHint: "interactive" });
        volume = context.createGain();
        volume.gain.value = VOLUME;
        volume.connect(context.destination);
        const engine = context;
        fetch(SOUND)
            .then((response) => response.arrayBuffer())
            .then((data) => engine.decodeAudioData(data))
            .then((decoded) => {
                sound = decoded;
            })
            .catch(() => {
                /* could not load the sound: clicks stay silent */
            });
    } catch {
        /* no sound support: clicks stay silent */
    }
}

// Browsers keep audio switched off until the visitor first presses something.
// Call this on a press (mouse down, key down, touch) so the engine is already
// running by the time the click sound is needed.
export function wakeClick() {
    prepareClick();
    if (context?.state === "suspended") void context.resume().catch(() => {});
}

export function playClick() {
    wakeClick();
    if (!context || !volume || !sound) return;
    try {
        // A fresh, lightweight player for each click, so quick clicks can overlap.
        const player = context.createBufferSource();
        player.buffer = sound;
        player.connect(volume);
        player.start();
    } catch {
        /* stay silent */
    }
}
