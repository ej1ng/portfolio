// Plays the site's recorded sounds (public/assets/sfx) with as little delay as
// possible. Each sound is downloaded and decoded once, ahead of time, and kept
// in memory, so playing it later is instant (the browser's simpler <audio>
// player takes a noticeable moment to start each time).
const SOUNDS = {
    /** Every click anywhere on the site. */
    click: { src: "/assets/sfx/click.wav", volume: 0.3 },
    /** The mouse arriving on something that highlights (a nav link, a letter of the name...). */
    hover: { src: "/assets/sfx/hover.wav", volume: 0.25 },
} as const; // volume: 0 (silent) to 1 (full)

export type Sound = keyof typeof SOUNDS;

let context: AudioContext | null = null;
let loading = false;
const channels: Partial<Record<Sound, { volume: GainNode; buffer: AudioBuffer | null }>> = {};

// Creates the audio engine and loads the sounds. Safe to call more than once.
// Call it when the page opens, so everything is ready before the first click.
export function prepareSounds() {
    if (typeof window === "undefined" || context || loading) return;
    loading = true;
    try {
        // "interactive" asks the browser for the shortest possible output delay.
        context = new AudioContext({ latencyHint: "interactive" });
        const engine = context;
        for (const [name, { src, volume: level }] of Object.entries(SOUNDS) as [Sound, (typeof SOUNDS)[Sound]][]) {
            const volume = engine.createGain();
            volume.gain.value = level;
            volume.connect(engine.destination);
            const channel = { volume, buffer: null as AudioBuffer | null };
            channels[name] = channel;
            fetch(src)
                .then((response) => response.arrayBuffer())
                .then((data) => engine.decodeAudioData(data))
                .then((decoded) => {
                    channel.buffer = decoded;
                })
                .catch(() => {
                    /* could not load the sound: it stays silent */
                });
        }
    } catch {
        /* no sound support: the site stays silent */
    }
}

// Browsers keep audio switched off until the visitor first presses something.
// Call this on a press (mouse down, key down, touch) so the engine is already
// running by the time a sound is needed.
export function wakeSounds() {
    prepareSounds();
    if (context?.state === "suspended") void context.resume().catch(() => {});
}

export function playSound(name: Sound) {
    wakeSounds();
    const channel = channels[name];
    if (!context || !channel?.buffer) return;
    try {
        // A fresh, lightweight player each time, so quick repeats can overlap.
        const player = context.createBufferSource();
        player.buffer = channel.buffer;
        player.connect(channel.volume);
        player.start();
    } catch {
        /* stay silent */
    }
}
