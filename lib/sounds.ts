// Plays the site's recorded sounds (public/assets/sfx) with as little delay as
// possible. Each sound is downloaded and decoded once, ahead of time, and kept
// in memory, so playing it later is instant (the browser's simpler <audio>
// player takes a noticeable moment to start each time).
const SOUNDS = {
    /** A click on the page itself: empty space, text, the grey boxes. */
    click: { src: "/assets/sfx/click.wav", volume: 0.3 },
    /** A click that does something: a link, a button, a tab, a star. */
    select: { src: "/assets/sfx/select.wav", volume: 0.3 },
    /** The mouse arriving on something that highlights (a nav link, a letter of the name...).
     *  Silent until there is a hover.wav to play. */
    hover: { src: "/assets/sfx/hover.wav", volume: 0.25 },
} as const; // volume: 0 (silent) to 1 (full)

export type Sound = keyof typeof SOUNDS;

// How long the engine takes to come up to full volume when it is first
// switched on, so the very first sound eases in instead of landing at full
// level on a page that has been silent until then.
const FADE_IN = 0.25; // seconds

let context: AudioContext | null = null;
let master: GainNode | null = null; // every sound passes through this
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
        master = engine.createGain();
        master.connect(engine.destination);
        for (const [name, { src, volume: level }] of Object.entries(SOUNDS) as [Sound, (typeof SOUNDS)[Sound]][]) {
            const volume = engine.createGain();
            volume.gain.value = level;
            volume.connect(master);
            const channel = { volume, buffer: null as AudioBuffer | null };
            channels[name] = channel;
            fetch(src)
                .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject()))
                .then((data) => engine.decodeAudioData(data))
                .then((decoded) => {
                    channel.buffer = decoded;
                })
                .catch(() => {
                    /* no such file, or it could not be read: that sound stays silent */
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
    if (context?.state !== "suspended") return;
    const engine = context;
    void engine
        .resume()
        .then(() => {
            // Just switched on: come up from silence over FADE_IN seconds.
            if (!master) return;
            const now = engine.currentTime;
            master.gain.cancelScheduledValues(now);
            master.gain.setValueAtTime(0, now);
            master.gain.linearRampToValueAtTime(1, now + FADE_IN);
        })
        .catch(() => {});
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
