import express from 'express'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CHALLENGES_DIR = join(ROOT, 'challenges')
const DATA_DIR = process.env.DATA_DIR ?? join(ROOT, 'data')
const DB_FILE = join(DATA_DIR, 'db.json')
const DIST_DIR = join(ROOT, 'dist')
const PORT = Number(process.env.PORT ?? 3001)
// Préfixe d'URL sous lequel le site est publié (ex. « /advent/ » derrière un reverse proxy).
const BASE_PATH = `/${(process.env.BASE_PATH ?? '/').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/')
const PHASES = ['Facile', 'Modéré', 'Difficile']
const BONUS_PHASE = 'Expert'
const WRONG_ANSWER_COOLDOWN_MS = 5_000

// ---------- Énigmes ----------

function loadChallenges() {
  const challenges = new Map()
  for (const file of readdirSync(CHALLENGES_DIR)) {
    const match = file.match(/^day-(\d+)\.md$/)
    if (!match) continue
    const day = Number(match[1])
    const markdown = readFileSync(join(CHALLENGES_DIR, file), 'utf8')
    const title = markdown.match(/^# Jour \d+ — (.+)$/m)?.[1]?.trim() ?? `Jour ${day}`
    const blocks = markdown.split(/^## (Facile|Modéré|Difficile|Expert)\s*$/m)
    const phases = []
    for (let i = 1; i < blocks.length; i += 2) {
      const body = blocks[i + 1] ?? ''
      const answer = body.match(/<!--\s*answer:\s*(-?\d+)\s*-->/)?.[1]
      if (answer === undefined) throw new Error(`${file} : réponse manquante pour « ${blocks[i]} »`)
      phases.push({
        title: blocks[i],
        prompt: body.replace(/<!--\s*answer:\s*-?\d+\s*-->/g, '').trim(),
        answer: BigInt(answer),
      })
    }
    const titles = phases.map((p) => p.title).join()
    if (titles !== PHASES.join() && titles !== [...PHASES, BONUS_PHASE].join()) {
      throw new Error(`${file} : il faut les sections ${PHASES.join(', ')} dans cet ordre, puis éventuellement ${BONUS_PHASE}`)
    }
    challenges.set(day, { day, title, phases })
  }
  return challenges
}

const isProduction = process.env.NODE_ENV === 'production'
let challengesCache = loadChallenges()
// Hors production, on relit les .md à chaque requête pour pouvoir les éditer à chaud.
function getChallenges() {
  if (!isProduction) challengesCache = loadChallenges()
  return challengesCache
}

function openDay() {
  if (process.env.ADVENT_OPEN_DAY) return Math.max(0, Math.min(Number(process.env.ADVENT_OPEN_DAY), 25))
  const now = new Date()
  if (now.getMonth() !== 11) return 0
  return Math.min(now.getDate(), 25)
}

// ---------- Stockage ----------

mkdirSync(DATA_DIR, { recursive: true })
const db = existsSync(DB_FILE) ? JSON.parse(readFileSync(DB_FILE, 'utf8')) : { players: {} }

function persist() {
  const tmp = `${DB_FILE}.tmp`
  writeFileSync(tmp, JSON.stringify(db, null, 2))
  renameSync(tmp, DB_FILE)
}

// Seul le hash de la clé est stocké : une fuite de db.json ne donne accès à aucun compte.
const hashKey = (key) => createHash('sha256').update(key).digest('hex')

function findPlayer(req) {
  const key = req.get('authorization')?.replace(/^Bearer\s+/i, '').trim().toLowerCase()
  if (!key || !/^[a-f0-9]{32}$/.test(key)) return null
  const id = hashKey(key)
  return db.players[id] ? { id, player: db.players[id] } : null
}

function publicProfile(player) {
  const solved = {}
  let stars = 0
  for (const [day, phases] of Object.entries(player.solved)) {
    solved[day] = phases.map((p) => p.phase)
    stars += phases.length
  }
  return { nickname: player.nickname, solved, stars }
}

// ---------- API ----------

const app = express()
app.use(express.json({ limit: '10kb' }))
const router = express.Router()

function auth(required) {
  return (req, res, next) => {
    const found = findPlayer(req)
    if (!found && required) return res.status(401).json({ error: 'Clé inconnue.' })
    req.playerId = found?.id
    req.player = found?.player
    next()
  }
}

router.post('/api/register', (req, res) => {
  const nickname = String(req.body?.nickname ?? '').trim().replace(/\s+/g, ' ')
  if (!/^[\p{L}\p{N} _.-]{2,20}$/u.test(nickname)) {
    return res.status(400).json({ error: 'Pseudo invalide (2 à 20 caractères : lettres, chiffres, espace, _ . -).' })
  }
  const taken = Object.values(db.players).some((p) => p.nickname.toLowerCase() === nickname.toLowerCase())
  if (taken) return res.status(409).json({ error: 'Ce pseudo est déjà pris.' })

  const key = randomBytes(16).toString('hex')
  const player = { nickname, createdAt: new Date().toISOString(), solved: {}, attempts: [] }
  db.players[hashKey(key)] = player
  persist()
  res.status(201).json({ key, profile: publicProfile(player) })
})

router.get('/api/me', auth(true), (req, res) => {
  res.json({ profile: publicProfile(req.player) })
})

router.get('/api/days', (_req, res) => {
  const challenges = getChallenges()
  const current = openDay()
  const days = []
  for (let day = 1; day <= current; day++) {
    const challenge = challenges.get(day)
    if (challenge) days.push({ day, title: challenge.title, phaseCount: challenge.phases.length })
  }
  res.json({ openDay: current, days })
})

router.get('/api/days/:day', auth(false), (req, res) => {
  const day = Number(req.params.day)
  const challenge = getChallenges().get(day)
  if (!challenge || day > openDay()) return res.status(404).json({ error: 'Énigme non disponible.' })

  // Une étape n'est révélée qu'une fois la précédente résolue.
  const solvedCount = req.player?.solved[day]?.length ?? 0
  const visible = challenge.phases.slice(0, solvedCount + 1)
  res.json({
    day,
    title: challenge.title,
    phaseTitles: challenge.phases.map((p) => p.title),
    phases: visible.map(({ title, prompt }) => ({ title, prompt })),
  })
})

const lastWrongAnswer = new Map()

router.post('/api/days/:day/answer', auth(true), (req, res) => {
  const day = Number(req.params.day)
  const challenge = getChallenges().get(day)
  if (!challenge || day > openDay()) return res.status(404).json({ error: 'Énigme non disponible.' })

  const raw = String(req.body?.answer ?? '').trim()
  if (!/^-?\d{1,30}$/.test(raw)) return res.status(400).json({ error: 'La réponse doit être un nombre entier.' })

  const solved = (req.player.solved[day] ??= [])
  const phase = solved.length
  if (phase >= challenge.phases.length) return res.status(409).json({ error: 'Énigme déjà terminée.' })

  const cooldownKey = `${req.playerId}:${day}`
  const waitMs = (lastWrongAnswer.get(cooldownKey) ?? 0) + WRONG_ANSWER_COOLDOWN_MS - Date.now()
  if (waitMs > 0) {
    return res.status(429).json({ error: `Patiente ${Math.ceil(waitMs / 1000)} s avant de réessayer.` })
  }

  const correct = BigInt(raw) === challenge.phases[phase].answer
  const now = new Date().toISOString()
  req.player.attempts.push({ day, phase, answer: raw, correct, at: now })
  if (correct) {
    solved.push({ phase, at: now })
    lastWrongAnswer.delete(cooldownKey)
  } else {
    lastWrongAnswer.set(cooldownKey, Date.now())
  }
  persist()
  res.json({ correct, profile: publicProfile(req.player) })
})

router.get('/api/leaderboard', (_req, res) => {
  const rows = Object.values(db.players)
    .map((p) => {
      const times = Object.values(p.solved).flat().map((s) => s.at).sort()
      return { nickname: p.nickname, stars: times.length, lastStarAt: times.at(-1) ?? null }
    })
    .filter((r) => r.stars > 0)
    // À égalité, celui qui a atteint son score en premier passe devant.
    .sort((a, b) => b.stars - a.stars || a.lastStarAt.localeCompare(b.lastStarAt))
    .slice(0, 100)
  res.json({ leaderboard: rows })
})

router.use('/api', (_req, res) => res.status(404).json({ error: 'Route inconnue.' }))

if (existsSync(DIST_DIR)) {
  router.use(express.static(DIST_DIR))
  router.get(/.*/, (_req, res) => res.sendFile(join(DIST_DIR, 'index.html')))
}

app.use(BASE_PATH, router)
if (BASE_PATH !== '/') app.get('/', (_req, res) => res.redirect(BASE_PATH))

app.listen(PORT, () => {
  console.log(`🎄 Serveur prêt sur http://localhost:${PORT}${BASE_PATH} (jour ouvert : ${openDay()}, ${getChallenges().size} énigmes)`)
})
