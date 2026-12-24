/** Nhạc và tiếng động tạo bằng WebAudio, không dùng tệp âm thanh nào. */
export interface AudioSettings {
  music: number
  sfx: number
  muted: boolean
}
type Mood = 'sang' | 'trua' | 'chieu' | 'toi' | 'dauGia'
/** Mỗi ca một không khí: nhịp, giọng, độ vang và mức rộn ràng riêng */
const MOODS: Record<Mood, { step: number; root: number; vol: number; long: number; wave: OscillatorType; bass: number; drum: number; tunes: number[] }> = {
  sang: { step: 0.29, root: 329.63, vol: 0.15, long: 1, wave: 'triangle', bass: 8, drum: 0, tunes: [0, 4, 0, 1] },
  trua: { step: 0.215, root: 293.66, vol: 0.17, long: 0.55, wave: 'triangle', bass: 4, drum: 2, tunes: [2, 5, 1, 5] },
  chieu: { step: 0.27, root: 293.66, vol: 0.16, long: 0.9, wave: 'triangle', bass: 8, drum: 1, tunes: [0, 1, 2, 3] },
  toi: { step: 0.34, root: 246.94, vol: 0.17, long: 1.5, wave: 'sine', bass: 8, drum: 0, tunes: [6, 3, 7, 3] },
  dauGia: { step: 0.155, root: 293.66, vol: 0.2, long: 0.35, wave: 'triangle', bass: 8, drum: 3, tunes: [0, 1, 2, 3] },
}

let ctx: AudioContext | null = null
let master: GainNode
let musicBus: GainNode
let sfxBus: GainNode
let noise: AudioBuffer
let sizzle: GainNode
let street: GainNode
let rainBus: GainNode
let settings: AudioSettings = { music: 0.5, sfx: 0.7, muted: false }
let mood: Mood = 'chieu'
let nextMood: Mood = 'chieu'
let beat = 0
let nextAt = 0
let inGame = false

export function setAudio(s: AudioSettings) {
  settings = s
  if (!ctx) return
  const t = ctx.currentTime
  master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.05)
  musicBus.gain.setTargetAtTime(s.music * 0.5, t, 0.05)
  sfxBus.gain.setTargetAtTime(s.sfx, t, 0.05)
}

/** Trình duyệt chỉ cho phát tiếng sau lần chạm đầu tiên */
export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume()
    return
  }
  ctx = new AudioContext()
  master = ctx.createGain()
  master.connect(ctx.destination)
  musicBus = ctx.createGain()
  musicBus.connect(master)
  sfxBus = ctx.createGain()
  sfxBus.connect(master)
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  // tiếng xào nấu và tiếng phố chạy nền, chỉnh to nhỏ theo cảnh
  sizzle = loop('highpass', 4200, 0.7)
  street = loop('lowpass', 420, 0.6)
  rainBus = loop('bandpass', 1500, 0.35)
  setAudio(settings)
  nextAt = ctx.currentTime + 0.1
  setInterval(schedule, 120)
}
function loop(type: BiquadFilterType, freq: number, q: number) {
  const src = ctx!.createBufferSource()
  src.buffer = noise
  src.loop = true
  const f = ctx!.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  const g = ctx!.createGain()
  g.gain.value = 0
  src.connect(f).connect(g).connect(sfxBus)
  src.start()
  return g
}

export function setScene(o: { playing: boolean; cooking: number; busy: number; auction: boolean; shift: Exclude<Mood, 'dauGia'>; rain: boolean; map: boolean }) {
  inGame = true
  nextMood = o.auction ? 'dauGia' : o.shift
  if (!ctx) return
  sizzle.gain.setTargetAtTime(o.playing ? Math.min(0.05, o.cooking * 0.014) : 0, ctx.currentTime, 0.3)
  street.gain.setTargetAtTime(o.playing ? 0.05 + o.busy * 0.05 : 0.02, ctx.currentTime, 0.6)
  rainBus.gain.setTargetAtTime(o.rain ? (o.map ? 0.05 : 0.09) : 0, ctx.currentTime, 0.9)
}

function pluck(freq: number, at: number, dur: number, vol: number, bus: GainNode, type: OscillatorType = 'triangle') {
  const o = ctx!.createOscillator()
  const g = ctx!.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq * 1.012, at)
  o.frequency.exponentialRampToValueAtTime(freq, at + 0.05)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(vol, at + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur)
  o.connect(g).connect(bus)
  o.start(at)
  o.stop(at + dur + 0.02)
}
function hit(at: number, freq: number, vol: number, bus: GainNode, dur = 0.12) {
  const s = ctx!.createBufferSource()
  s.buffer = noise
  const f = ctx!.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  const g = ctx!.createGain()
  g.gain.setValueAtTime(vol, at)
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur)
  s.connect(f).connect(g).connect(bus)
  s.start(at, Math.random())
  s.stop(at + dur + 0.02)
}

// thang âm ngũ cung, giai điệu tự ghép theo từng câu 16 nhịp
const SCALE = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21]
const note = (i: number, root = 293.66) => root * 2 ** (SCALE[Math.max(0, Math.min(SCALE.length - 1, i))]! / 12)
const PHRASES = [
  [4, -1, 5, 4, 3, -1, 2, -1, 3, -1, 4, 3, 1, -1, -1, -1],
  [2, -1, 3, 4, 5, -1, 4, -1, 6, -1, 5, 4, 3, -1, -1, -1],
  [5, -1, 7, 5, 4, -1, 3, 4, 2, -1, 3, -1, 1, -1, 0, -1],
  [0, -1, 2, 3, 4, -1, 3, -1, 2, 3, 1, -1, 0, -1, -1, -1],
  [5, -1, -1, 6, 7, -1, 6, 5, 4, -1, -1, 5, 6, -1, -1, -1],
  [4, 5, 7, 5, 4, 3, 4, -1, 3, 4, 5, 4, 3, 2, 3, -1],
  [3, -1, -1, 2, -1, -1, 1, -1, 2, -1, -1, 3, -1, -1, -1, -1],
  [1, -1, -1, 2, -1, -1, 4, -1, 3, -1, -1, 1, -1, -1, 0, -1],
]
const BASS = [0, 2, 3, 0]

function schedule() {
  if (!ctx || ctx.state !== 'running') return
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05
  while (nextAt < ctx.currentTime + 0.35) {
    const i = beat % 16
    // đổi ca thì chờ hết câu nhạc rồi mới chuyển điệu; đấu giá thì vào nhịp ngay ô kế tiếp
    if (nextMood !== mood && (i === 0 || (nextMood === 'dauGia' && i % 4 === 0))) mood = nextMood
    const m = MOODS[mood]
    const bar = Math.floor(beat / 16)
    const n = PHRASES[m.tunes[bar % 4]!]![i]!
    if (n >= 0) pluck(note(n, m.root), nextAt, m.long, m.vol, musicBus, m.wave)
    if (mood !== 'dauGia' && n >= 0 && i % 8 === 0) pluck(note(n, m.root) * 1.5, nextAt + 0.02, m.long * 0.9, 0.05, musicBus, 'sine')
    if (i % m.bass === 0) pluck(note(BASS[bar % 4]!, m.root) / 2, nextAt, 1.4, m.bass === 4 ? 0.1 : 0.16, musicBus, 'sine')
    if (m.drum === 3) {
      if (i % 2 === 0) hit(nextAt, 180, 0.5, musicBus, 0.13)
      if (i % 4 === 2) hit(nextAt, 1800, 0.12, musicBus, 0.06)
    } else if (m.drum === 2) {
      if (i % 4 === 0) hit(nextAt, 220, 0.12, musicBus, 0.09)
      if (i % 2 === 1) hit(nextAt, 3200, 0.025, musicBus, 0.04)
    } else if (m.drum === 1 && i % 4 === 2) hit(nextAt, 2600, 0.03, musicBus, 0.05)
    beat++
    nextAt += m.step
  }
  // thỉnh thoảng có tiếng còi xe ngoài phố
  if (inGame && Math.random() < 0.012) {
    const t = ctx.currentTime
    pluck(620, t, 0.14, 0.03, sfxBus, 'square')
    pluck(620, t + 0.18, 0.16, 0.03, sfxBus, 'square')
  }
}

export type Sound = 'chuongBep' | 'bam' | 'loi' | 'bua' | 'thang' | 'chuong' | 'lencap' | 'dap' | 'no' | 'nut'
let lastCoin = 0
let run = 0
/** Tiếng xu khi khách trả tiền: trả liên tiếp thì mỗi lần lên một nốt, ngớt khách thì về nốt đầu */
export function coin() {
  if (!ctx || ctx.state !== 'running') return
  const t = ctx.currentTime
  if (t - lastCoin < 0.09) return
  run = t - lastCoin < 2.6 ? Math.min(SCALE.length - 1, run + 1) : 0
  lastCoin = t
  const f = note(run, 880)
  pluck(f, t, 0.12, 0.07, sfxBus, 'sine')
  pluck(f * 1.335, t + 0.06, 0.24, 0.07, sfxBus, 'sine')
  if (run >= 5) pluck(f * 2, t + 0.12, 0.3, 0.03, sfxBus, 'sine')
}
let lastBell = 0
export function play(s: Sound) {
  if (!ctx || ctx.state !== 'running') return
  const t = ctx.currentTime
  switch (s) {
    case 'chuongBep':
      // chuông bấm trên quầy bếp: một tiếng đanh, ngân ngắn
      if (t - lastBell < 0.8) return
      lastBell = t
      pluck(2093, t, 0.55, 0.06, sfxBus, 'sine')
      pluck(4186, t, 0.2, 0.025, sfxBus, 'sine')
      hit(t, 5200, 0.05, sfxBus, 0.03)
      break
    case 'bam':
      hit(t, 1100, 0.18, sfxBus, 0.05)
      break
    case 'loi':
      pluck(196, t, 0.22, 0.16, sfxBus, 'square')
      break
    case 'bua':
      hit(t, 300, 0.9, sfxBus, 0.14)
      hit(t + 0.02, 900, 0.5, sfxBus, 0.08)
      break
    case 'dap':
      hit(t, 260, 1, sfxBus, 0.12)
      pluck(1480, t, 0.3, 0.07, sfxBus, 'square')
      break
    case 'no':
      hit(t, 700, 0.8, sfxBus, 0.5)
      ;[0, 2, 4, 5, 7].forEach((k, i) => pluck(note(k, 587), t + i * 0.06, 0.7, 0.13, sfxBus))
      break
    case 'nut':
      hit(t, 2400, 0.4, sfxBus, 0.09)
      pluck(330, t + 0.05, 0.3, 0.1, sfxBus)
      pluck(247, t + 0.2, 0.4, 0.1, sfxBus)
      break
    case 'chuong':
      pluck(880, t, 0.9, 0.14, sfxBus, 'sine')
      pluck(1174, t + 0.16, 1.1, 0.12, sfxBus, 'sine')
      break
    case 'lencap':
    case 'thang':
      ;[0, 2, 3, 5].forEach((k, i) => pluck(note(k + (s === 'thang' ? 2 : 0), 440), t + i * 0.09, 0.45, 0.14, sfxBus))
      break
  }
}
