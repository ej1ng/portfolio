// Plays the site's sounds with as little delay as possible. The click and select
// sounds are recordings (public/assets/sfx): each is downloaded and decoded once,
// ahead of time, and kept in memory, so playing it later is instant (the browser's
// simpler <audio> player takes a noticeable moment to start each time). The hover
// sound is not a recording: it is a soft tone made on the spot (HOVER, below).
const SOUNDS = {
    /** A click on the page itself: empty space, text, the grey boxes. */
    click: { src: "/assets/sfx/click.wav", volume: 0.3 },
    /** A click that does something: a link, a button, a tab, a star. */
    select: { src: "/assets/sfx/select.wav", volume: 0.3 },
    /** The mouse arriving on something that highlights (a nav link, a letter of the name...). */
    hover: { make: playHover, volume: 0.15 },
} as const satisfies Record<string, Recording | Synth>; // volume: 0 (silent) to 1 (full)

export type Sound = keyof typeof SOUNDS;

// The hover sound: a quiet, mellow tone that breathes in and out instead of
// clicking. It takes `attack` seconds to swell up and `release` seconds to die
// away, so a mouse drifting across the nav makes a soft shimmer rather than a
// row of ticks. Tune these by ear; the levels are relative to SOUNDS.hover.volume.
const HOVER = {
    /** Pitch in Hz. 330 is the E above middle C; lower is mellower, higher is brighter. */
    pitch: 330,
    /** Each hover lands this many cents off that pitch, at random (100 cents = a
        semitone). A quick run of hovers then shimmers instead of stacking into one
        louder note. 0 = always exactly in tune. */
    drift: 6,
    /** Level of the pitched part, 0 to 1. 0 = no note at all, only the breath below. */
    tone: 1,
    /** The octave above, mixed into the tone at this fraction. 0 = a pure sine
        (hollow, like a wet glass rim); more adds a little warmth. */
    warmth: 0.22,
    /** A whisper of filtered air under the tone, 0 to 1. 0 = none; 0.15 is faint
        breath, and much past 0.3 it starts to sound like sand. */
    breath: 0.15,
    /** Seconds to swell up to full. */
    attack: 0.08,
    /** Seconds to die away again. */
    release: 0.4,
};

// How long the engine takes to come up to full volume when it is first
// switched on, so the very first sound eases in instead of landing at full
// level on a page that has been silent until then.
const FADE_IN = 0.25; // seconds
// A sound asked for within this long after a press is held until the engine
// has switched on (which takes a few milliseconds), so the press's own sound
// is not lost. Anything later than that, while the engine is still off, is dropped.
const HOLD_AFTER_PRESS = 300; // milliseconds

/** A sound played from a file. */
type Recording = { src: string; volume: number };
/** A sound made on the spot: `make` builds and starts it, playing into `out`. */
type Synth = { make: (engine: AudioContext, out: AudioNode) => void; volume: number };

type Channel = { volume: GainNode; buffer: AudioBuffer | null; make: Synth["make"] | null };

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
        for (const [name, sound] of Object.entries(SOUNDS) as [Sound, Recording | Synth][]) {
            const volume = engine.createGain();
            volume.gain.value = sound.volume;
            volume.connect(master);
            const channel: Channel = { volume, buffer: null, make: null };
            channels[name] = channel;
            if (!("src" in sound)) {
                channel.make = sound.make;
                continue;
            }
            fetch(sound.src)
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

const ready = (channel: Channel) => channel.buffer !== null || channel.make !== null;

function start(channel: Channel) {
    if (!context || !ready(channel)) return;
    try {
        if (channel.make) return channel.make(context, channel.volume);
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
    if (!context || !channel || !ready(channel)) return;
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

// ---------------------------------------------------------------------------
// The hover sound itself.

// A second of plain hiss, made once and reused for every breath.
let noise: AudioBuffer | null = null;
function hiss(engine: AudioContext) {
    if (noise) return noise;
    noise = engine.createBuffer(1, engine.sampleRate, engine.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    return noise;
}

// Builds one hover: a sine (plus a quieter one an octave up, for warmth) and a
// band of filtered hiss tuned near it, all shaped by one swell that rises over
// `attack` and fades over `release`. Everything is created fresh and thrown away
// when it stops, so hovers in quick succession simply overlap.
function playHover(engine: AudioContext, out: AudioNode) {
    const now = engine.currentTime;
    const end = now + HOVER.attack + HOVER.release;

    const swell = engine.createGain();
    swell.gain.setValueAtTime(0, now);
    swell.gain.linearRampToValueAtTime(1, now + HOVER.attack);
    swell.gain.exponentialRampToValueAtTime(0.001, end); // dies away like a struck note
    swell.connect(out);

    const pitch = HOVER.pitch * 2 ** (((Math.random() * 2 - 1) * HOVER.drift) / 1200);

    if (HOVER.tone > 0) {
        // Sine at the pitch, and a quieter sine an octave above it.
        const partials: [number, number][] = [
            [1, 1],
            [2, HOVER.warmth],
        ];
        for (const [harmonic, level] of partials) {
            if (level <= 0) continue;
            const oscillator = engine.createOscillator(); // a sine, unless told otherwise
            oscillator.frequency.value = pitch * harmonic;
            const gain = engine.createGain();
            gain.gain.value = (HOVER.tone * level) / (1 + HOVER.warmth);
            oscillator.connect(gain).connect(swell);
            oscillator.start(now);
            oscillator.stop(end);
        }
    }

    if (HOVER.breath > 0) {
        // Hiss through a narrow band-pass filter two octaves above the pitch: a soft
        // "hoo" of air with no note. A wider band (lower Q) sounds sandy.
        const air = engine.createBufferSource();
        air.buffer = hiss(engine);
        const filter = engine.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = pitch * 4;
        filter.Q.value = 3;
        const gain = engine.createGain();
        gain.gain.value = HOVER.breath;
        air.connect(filter).connect(gain).connect(swell);
        air.start(now);
        air.stop(end);
    }
}
