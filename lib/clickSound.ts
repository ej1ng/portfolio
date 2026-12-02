// Plays the recorded click in public/assets/sfx/click.wav.
const SOUND = "/assets/sfx/click.wav";
const VOLUME = 0.3; // 0 (silent) to 1 (full)
// A few copies of the sound, so quick clicks in a row can overlap instead of
// cutting each other off.
const COPIES = 3;

let players: HTMLAudioElement[] | null = null;

export function playClick() {
    try {
        // The players are created the first time a click is needed.
        players ??= Array.from({ length: COPIES }, () => {
            const audio = new Audio(SOUND);
            audio.preload = "auto";
            audio.volume = VOLUME;
            return audio;
        });
        // Use a copy that is not busy; if they all are, restart the first one.
        const player = players.find((audio) => audio.paused || audio.ended) ?? players[0];
        player.currentTime = 0;
        // play() fails if the browser blocks sound; stay silent in that case.
        void player.play().catch(() => {});
    } catch {
        // No sound support: stay silent.
    }
}
