// Every sound, synthesised: no audio files. Urethane on floorboards, the pop
// and clack of an ollie, a truck on a ruler, and a three-chord pop-punk loop
// that never gets to the bridge. Nothing plays until the first touch (browsers
// insist), and the effects and the band each have a volume of their own.
//
// Phones need three more things. An iPhone plays Web Audio as "ambient" sound,
// which the silent switch mutes, so the page asks for "playback" like a video
// would. iOS also suspends (or "interrupts") the context whenever something
// else takes the speaker, so every later tap wakes it again. And it allows only
// a few contexts per page, so leaving the game closes this one.

const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

/** How wheels sound on something: how loud, and the pitch of the noise from a crawl to flat out. */
export type Surface = { vol: number; from: number; to: number }

/** The band's four bars. Each root is a bar's chord (a MIDI note), and each row of the lead is that bar's eight quavers (0 is a rest). */
export type Song = { bpm: number; roots: number[]; lead: number[][] }

export type PlaceSound = {
  roll: { floor: Surface; soft: Surface }
  song: Song
  /** What the place itself sounds like (rain, a clock): start it into `out`, at a steady level a little under the wheels, and return what stops it. `noise` is two seconds of white noise to loop. */
  air?: (ctx: AudioContext, out: AudioNode, noise: AudioBuffer) => () => void
}

// How far ahead of the context's clock a sound is scheduled. By the time the
// audio thread sees an envelope, currentTime has already moved on (further on
// a phone, which renders in bigger chunks), and an envelope that starts in the
// past loses its loudest part: a 70 ms pop scheduled for "now" came out at a
// fifth of its level. 25 ms late is not felt; a pop that is not heard is.
const AHEAD = 0.025

/** A volume slider's 0 to 1 as a gain: squared, so the slider's travel sounds even to the ear. */
const gainFor = (v: number) => Math.max(0, Math.min(1, v)) ** 2

export class Audio {
  private ctx: AudioContext | null = null
  private sfx!: GainNode
  private band!: GainNode
  private sfxVol!: GainNode
  private bandVol!: GainNode
  private amp!: WaveShaperNode
  private noise!: AudioBuffer
  private rollGain!: GainNode
  private rollFilter!: BiquadFilterNode
  private grindGain!: GainNode
  private grindFilter!: BiquadFilterNode
  private timer: ReturnType<typeof setInterval> | null = null
  private step = 0
  private nextT = 0
  /** Each 0 to 1, as the sliders set them. */
  sound = 0.6
  music = 0.6
  private playing = false
  private place: PlaceSound | null = null
  private airOff: (() => void) | null = null
  private airGain!: GainNode

  /** Call from a tap. Safe to call again. */
  unlock() {
    if (this.ctx) {
      this.wake()
      return
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    // Safari 16.4+: play through the silent switch, as a game with a soundtrack should.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'playback'
    const ctx = (this.ctx = new AC())
    if (ctx.state !== 'running') void ctx.resume()
    for (const ev of ['pointerup', 'touchend', 'keydown'] as const) window.addEventListener(ev, this.wake, { passive: true })
    // Each bus is compressed on its own and its volume comes after the
    // compressor: one turned down ahead of it would mostly be turned back up.
    const bus = (level: number) => {
      const comp = ctx.createDynamicsCompressor()
      comp.threshold.value = -14
      comp.ratio.value = 5
      const vol = ctx.createGain()
      vol.gain.value = 0
      const g = ctx.createGain()
      g.gain.value = level
      g.connect(comp).connect(vol).connect(ctx.destination)
      return [g, vol]
    }
    ;[this.sfx, this.sfxVol] = bus(0.9)
    ;[this.band, this.bandVol] = bus(0)
    const len = ctx.sampleRate * 2
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1

    // The guitar amp: everything through one overdriven stage, so chords growl together.
    this.amp = ctx.createWaveShaper()
    const curve = new Float32Array(1024)
    for (let i = 0; i < 1024; i++) {
      const x = (i / 512 - 1) * 5
      curve[i] = Math.tanh(x)
    }
    this.amp.curve = curve
    const cab = ctx.createBiquadFilter()
    cab.type = 'lowpass'
    cab.frequency.value = 3400
    const ampOut = ctx.createGain()
    ampOut.gain.value = 0.32
    this.amp.connect(cab).connect(ampOut).connect(this.band)

    // Loops that run all the time, faded up when they apply.
    const loop = (filter: BiquadFilterNode) => {
      const src = ctx.createBufferSource()
      src.buffer = this.noise
      src.loop = true
      const g = ctx.createGain()
      g.gain.value = 0
      src.connect(filter).connect(g).connect(this.sfx)
      src.start()
      return g
    }
    this.rollFilter = ctx.createBiquadFilter()
    this.rollFilter.type = 'bandpass'
    this.rollFilter.Q.value = 0.7
    this.rollGain = loop(this.rollFilter)
    const gf = ctx.createBiquadFilter()
    gf.type = 'bandpass'
    gf.frequency.value = 3100
    gf.Q.value = 3.5
    this.grindFilter = gf
    this.grindGain = loop(gf)
    this.airGain = ctx.createGain()
    this.airGain.gain.value = 0
    this.airGain.connect(this.sfx)
    this.startAir()
    this.apply()
  }

  private apply() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.sfxVol.gain.setTargetAtTime(gainFor(this.sound), t, 0.03)
    this.bandVol.gain.setTargetAtTime(gainFor(this.music), t, 0.03)
    this.band.gain.setTargetAtTime(this.music > 0 && this.playing ? 0.9 : 0, t, 0.15)
    this.airGain.gain.setTargetAtTime(this.playing ? 1 : 0, t, 0.4)
    const want = this.music > 0 && this.playing
    if (want && !this.timer) {
      this.nextT = t + 0.08
      this.timer = setInterval(() => this.schedule(), 50)
    } else if (!want && this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  /** Sound like this place from now on. */
  at(place: PlaceSound) {
    this.place = place
    this.step = 0
    this.startAir()
  }

  private startAir() {
    this.airOff?.()
    this.airOff = null
    if (this.ctx && this.place?.air) this.airOff = this.place.air(this.ctx, this.airGain, this.noise)
  }

  /** The two volumes, each 0 to 1. */
  set(sound: number, music: number) {
    this.sound = sound
    this.music = music
    this.apply()
  }

  /** Start or stop the band (it plays during a session). */
  play(on: boolean) {
    if (on && !this.playing) this.step = 0
    this.playing = on
    this.apply()
  }

  /** Resume after the system took the speaker away (a call, another tab, the lock screen). Runs on every tap. */
  private wake = () => {
    const ctx = this.ctx
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume()
  }

  dispose() {
    for (const ev of ['pointerup', 'touchend', 'keydown'] as const) window.removeEventListener(ev, this.wake)
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.airOff?.()
    this.airOff = null
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close()
    this.ctx = null
  }

  // ---- effects ----

  private burst(freq: number, q: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass', at = 0) {
    const ctx = this.ctx
    if (!ctx || this.sound <= 0) return
    const t = ctx.currentTime + AHEAD + at
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    src.connect(f).connect(g).connect(this.sfx)
    src.start(t, Math.random())
    src.stop(t + dur + 0.02)
  }

  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0, dest?: AudioNode) {
    const ctx = this.ctx
    if (!ctx || (this.sound <= 0 && !dest)) return
    const t = ctx.currentTime + AHEAD + at
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f0, t)
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(dest ?? this.sfx)
    o.start(t)
    o.stop(t + dur + 0.02)
  }

  /** Every frame: how fast the wheels are turning, and on what. */
  roll(speed: number, soft: boolean, rolling: boolean) {
    if (!this.ctx || !this.place) return
    const t = this.ctx.currentTime
    const v = rolling ? Math.min(1, speed / 6) : 0
    const on = soft ? this.place.roll.soft : this.place.roll.floor
    this.rollGain.gain.setTargetAtTime(v * on.vol, t, 0.04)
    this.rollFilter.frequency.setTargetAtTime(on.from + v * (on.to - on.from), t, 0.05)
  }

  grind(on: boolean) {
    if (!this.ctx) return
    this.grindGain.gain.setTargetAtTime(on ? 0.34 : 0, this.ctx.currentTime, 0.02)
    if (on) this.burst(2400, 2, 0.08, 0.5)
  }

  /** Every frame of a grind: the scrape rises with speed, and chatters. */
  scrape(speed: number) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.grindFilter.frequency.setTargetAtTime(2300 + Math.min(1, speed / 6) * 1800 + Math.random() * 500, t, 0.015)
    this.grindGain.gain.setTargetAtTime(0.3 + Math.random() * 0.1, t, 0.015)
  }

  pop() {
    this.burst(1900, 1.2, 0.07, 0.8)
    this.tone(210, 70, 0.09, 0.7)
  }

  land(hard: number) {
    const v = Math.min(1, 0.4 + hard / 9)
    this.burst(900, 0.8, 0.09, 0.7 * v, 'lowpass')
    this.tone(140, 50, 0.12, 0.8 * v)
    this.burst(2600, 2, 0.04, 0.3 * v, 'bandpass', 0.012)
  }

  /** A fingertip flicking the board off: a soft skin-on-grip brush and a little wooden knock. */
  kick() {
    this.burst(3200, 0.9, 0.05, 0.35, 'highpass')
    this.tone(320, 160, 0.05, 0.35, 'triangle')
  }

  bonk() {
    this.tone(180, 90, 0.07, 0.5, 'triangle')
    this.burst(700, 1, 0.06, 0.4, 'lowpass')
  }

  bail() {
    this.tone(160, 38, 0.32, 0.9, 'sawtooth')
    this.burst(500, 0.7, 0.35, 0.8, 'lowpass')
    for (let i = 0; i < 4; i++) this.burst(1500 + Math.random() * 1500, 2, 0.05, 0.4, 'bandpass', 0.08 + i * 0.09 + Math.random() * 0.03)
  }

  /** A trick landed in the combo: one note up the scale for each. */
  tick(n: number) {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
    this.tone(midi(64 + scale[Math.min(n, scale.length - 1)]), midi(64 + scale[Math.min(n, scale.length - 1)]), 0.09, 0.22, 'square')
  }

  bank(mult: number) {
    const top = Math.min(4, 1 + Math.floor(mult / 2))
    for (let i = 0; i <= top; i++) this.tone(midi(76 + [0, 4, 7, 12, 16][i]), midi(76 + [0, 4, 7, 12, 16][i]), 0.14, 0.2, 'square', i * 0.055)
  }

  /** The stoke meter filling: a power chord run up the neck, over a cymbal. */
  stoked() {
    this.burst(5200, 0.7, 0.7, 0.3, 'highpass')
    ;[52, 59, 64, 71, 76].forEach((n, i) => this.tone(midi(n), midi(n), 0.3, 0.2, 'sawtooth', i * 0.06))
  }

  /** The second flick taking: a whip round, going up, and a chime on the end of it. */
  special() {
    this.burst(1100, 0.8, 0.16, 0.5)
    this.burst(3600, 1.5, 0.14, 0.4, 'bandpass', 0.07)
    this.tone(330, 1320, 0.16, 0.24, 'square')
    this.tone(midi(88), midi(88), 0.22, 0.16, 'triangle', 0.15)
  }

  /** Four little wheels dragged sideways: a squeak and a scrub. */
  swivel() {
    this.burst(1500, 3, 0.17, 0.6)
    this.tone(900, 620, 0.13, 0.12, 'triangle', 0.02)
  }

  /** Something picked up: a rising ping for each. */
  item(n: number) {
    const f = midi(76 + [0, 2, 4, 7, 9, 12][Math.min(5, n - 1)])
    this.tone(f, f, 0.12, 0.3, 'triangle')
    this.tone(f * 2, f * 2, 0.3, 0.16, 'sine', 0.05)
  }

  /** A goal done: a stamp, then three notes up. */
  goal() {
    this.burst(500, 0.8, 0.09, 0.8, 'lowpass')
    ;[64, 68, 71, 76].forEach((n, i) => this.tone(midi(n), midi(n), 0.2, 0.26, 'square', 0.05 + i * 0.07))
  }

  /** The secret: a run of odd little bells. */
  secret() {
    ;[76, 82, 79, 85, 88, 94].forEach((n, i) => this.tone(midi(n), midi(n), 0.4, 0.2, 'sine', i * 0.09))
  }

  buy() {
    this.tone(midi(83), midi(83), 0.08, 0.25, 'square')
    this.tone(midi(88), midi(88), 0.3, 0.25, 'square', 0.08)
  }

  nope() {
    this.tone(150, 110, 0.16, 0.3, 'square')
  }

  /** The school bell that ends a session. */
  bell() {
    for (let i = 0; i < 14; i++) {
      this.tone(1975, 1975, 0.06, 0.16, 'square', i * 0.055)
      this.tone(2637, 2637, 0.06, 0.1, 'square', i * 0.055)
    }
  }

  // ---- the band ----

  private schedule() {
    const ctx = this.ctx
    if (!ctx || !this.place) return
    const quaver = 60 / this.place.song.bpm / 2
    while (this.nextT < ctx.currentTime + 0.18) {
      this.playStep(this.place.song, quaver, this.step, this.nextT - ctx.currentTime)
      this.step = (this.step + 1) % 128
      this.nextT += quaver
    }
  }

  private guitar(note: number, at: number, dur: number, cutoff: number, vol: number) {
    const ctx = this.ctx!
    const t = ctx.currentTime + AHEAD + at
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = cutoff
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    for (const semis of [0, 7, 12]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = midi(note + semis)
      o.detune.value = (Math.random() - 0.5) * 14
      o.connect(f)
      o.start(t)
      o.stop(t + dur + 0.02)
    }
    f.connect(g).connect(this.amp)
  }

  private drum(kind: 'kick' | 'snare' | 'hat' | 'crash', at: number) {
    const ctx = this.ctx!
    const t = ctx.currentTime + AHEAD + at
    const hit = (freq: number, type: BiquadFilterType, dur: number, vol: number) => {
      const src = ctx.createBufferSource()
      src.buffer = this.noise
      const f = ctx.createBiquadFilter()
      f.type = type
      f.frequency.value = freq
      const g = ctx.createGain()
      g.gain.setValueAtTime(vol, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + dur)
      src.connect(f).connect(g).connect(this.band)
      src.start(t, Math.random())
      src.stop(t + dur + 0.02)
    }
    if (kind === 'kick') this.tone(150, 42, 0.16, 0.5, 'sine', at, this.band)
    else if (kind === 'snare') {
      hit(1800, 'bandpass', 0.14, 0.34)
      this.tone(210, 150, 0.08, 0.2, 'triangle', at, this.band)
    } else if (kind === 'hat') hit(8000, 'highpass', 0.035, 0.1)
    else hit(5200, 'highpass', 0.9, 0.16)
  }

  private playStep(song: Song, quaver: number, step: number, at: number) {
    const bar = Math.floor(step / 8)
    const s = step % 8
    const chorus = bar >= 8
    const root = song.roots[bar % 4]
    // Drums.
    if (s === 0 || s === 4 || (chorus && s === 5) || (!chorus && s === 3 && bar % 2 === 1)) this.drum('kick', at)
    if (s === 2 || s === 6) this.drum('snare', at)
    if (bar % 4 === 3 && s === 7) this.drum('snare', at)
    this.drum(step % 64 === 0 ? 'crash' : 'hat', at)
    // Guitar: palm-muted in the verse, wide open in the chorus.
    if (chorus) {
      if (s === 0 || s === 3 || s === 5 || s === 6) this.guitar(root, at, quaver * (s === 0 ? 2.6 : 1.7), 2600, 0.16)
    } else this.guitar(root, at, quaver * 0.62, s % 4 === 0 ? 1300 : 760, s % 4 === 0 ? 0.17 : 0.13)
    // Bass.
    this.tone(midi(root - 12), midi(root - 12), quaver * 0.9, 0.2, 'triangle', at, this.band)
    // The lead: only when the chorus comes round.
    if (chorus) {
      const n = song.lead[bar % 4][s]
      if (n) this.tone(midi(n), midi(n), quaver * 1.5, 0.05, 'square', at, this.band)
    }
  }
}
