// Plays the site's recorded sounds (public/assets/sfx) with as little delay as
// possible. Each sound is downloaded and decoded once, ahead of time, and kept
// in memory, so playing it later is instant (the browser's simpler <audio>
// player takes a noticeable moment to start each time).
const SOUNDS = {
    /** A click on the page itself: empty space, text, the grey boxes. */
    click: { src: "/assets/sfx/click.wav", volume: 0.3 },
    /** A click that does something: a link, a button, a tab, a star. */
    select: { src: "/assets/sfx/select.wav", volume: 0.3 },
    /** The mouse arriving on something that highlights (a nav link, a letter of the name...). */
    hover: { src: "/assets/sfx/hover.wav", volume: 0.25 },
} as const; // volume: 0 (silent) to 1 (full)

export type Sound = keyof typeof SOUNDS;

// How long the engine takes to come up to full volume when it is first
// switched on, so the very first sound eases in instead of landing at full
// level on a page that has been silent until then.
const FADE_IN = 0.25; // seconds
// A sound asked for within this long after a press is held until the engine
// has switched on (which takes a few milliseconds), so the press's own sound
// is not lost. Anything later than that, while the engine is still off, is dropped.
const HOLD_AFTER_PRESS = 300; // milliseconds

type Channel = { volume: GainNode; buffer: AudioBuffer | null };

let context: AudioContext | null = null;
let master: GainNode | null = null; // every sound passes through this
let loading = false;
const channels: Partial<Record<Sound, Channel>> = {};
// Set while the engine is switching on after a press, and when that press was.
let waking: Promise<void> | null = null;
let wokeAt = 0;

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
            const channel: Channel = { volume, buffer: null };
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
// Call this on a press (mouse down, key down, touch), and only on a press: it
// switches the engine on, which the browser allows only then.
export function wakeSounds() {
    prepareSounds();
    if (!context || context.state !== "suspended" || waking) return;
    const engine = context;
    wokeAt = performance.now();
    waking = engine
        .resume()
        .then(() => {
            // Just switched on: come up from silence over FADE_IN seconds.
            if (!master) return;
            const now = engine.currentTime;
            master.gain.cancelScheduledValues(now);
            master.gain.setValueAtTime(0, now);
            master.gain.linearRampToValueAtTime(1, now + FADE_IN);
        })
        .catch(() => {})
        .finally(() => {
            waking = null;
        });
}

function start(channel: Channel) {
    if (!context || !channel.buffer) return;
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

export function playSound(name: Sound) {
    const channel = channels[name];
    if (!context || !channel?.buffer) return;
    if (context.state === "running") return start(channel);
    // The engine is off. If a press just switched it on and it is not quite
    // running yet, play as soon as it is (the press's own click). Otherwise
    // drop the sound: a sound started while the engine is off would wait and
    // play the moment it came on, and a dozen hovers before the first click
    // would pile up that way and all go off at once.
    if (waking && performance.now() - wokeAt < HOLD_AFTER_PRESS) {
        void waking.then(() => {
            if (context?.state === "running") start(channel);
        });
    }
}
