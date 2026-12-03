import { useCallback, useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Copy,
  Gift,
  KeyRound,
  Leaf,
  LockKeyhole,
  LogOut,
  Moon,
  Snowflake,
  Sparkles,
  Star,
  Terminal,
  TreePine,
  Trophy,
  UserRound,
} from 'lucide-react'
import { api, ApiError, type Challenge, type DayInfo, type LeaderboardRow, type Profile } from './api'
import './App.css'

const KEY_STORAGE = 'avent-key'
const THEME_STORAGE = 'avent-theme'
const themes = [
  { id: 'doux', label: 'Doux', icon: Leaf },
  { id: 'noel', label: 'Noël', icon: TreePine },
  { id: 'console', label: 'Terminal', icon: Terminal },
] as const
type ThemeId = (typeof themes)[number]['id']

function readTheme(): ThemeId {
  const stored = localStorage.getItem(THEME_STORAGE)
  return themes.some((t) => t.id === stored) ? (stored as ThemeId) : 'noel'
}
type Feedback = { type: 'correct' | 'incorrect' | 'error'; message: string } | null

function App() {
  const [theme, setTheme] = useState<ThemeId>(readTheme)
  const [key, setKey] = useState<string | null>(() => localStorage.getItem(KEY_STORAGE))
  const [profile, setProfile] = useState<Profile | null>(null)
  const [openDay, setOpenDay] = useState(0)
  const [days, setDays] = useState<DayInfo[]>([])
  const [selectedDay, setSelectedDay] = useState(0)
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([])
  const [serverError, setServerError] = useState(false)

  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [submitting, setSubmitting] = useState(false)

  const [authMode, setAuthMode] = useState<'register' | 'login'>('register')
  const [nickname, setNickname] = useState('')
  const [loginKey, setLoginKey] = useState('')
  const [authError, setAuthError] = useState('')
  const [copied, setCopied] = useState(false)
  const [showKey, setShowKey] = useState(false)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(THEME_STORAGE, theme)
  }, [theme])

  const refreshLeaderboard = useCallback(() => {
    api.leaderboard().then(({ leaderboard }) => setLeaderboard(leaderboard)).catch(() => {})
  }, [])

  useEffect(() => {
    api
      .days()
      .then(({ openDay, days }) => {
        setOpenDay(openDay)
        setDays(days)
        setSelectedDay(days[days.length - 1]?.day ?? 0)
      })
      .catch(() => setServerError(true))
    refreshLeaderboard()
  }, [refreshLeaderboard])

  useEffect(() => {
    if (!key) {
      setProfile(null)
      return
    }
    api
      .me(key)
      .then(({ profile }) => setProfile(profile))
      .catch((error) => {
        if (error instanceof ApiError && error.status === 401) {
          localStorage.removeItem(KEY_STORAGE)
          setKey(null)
        }
      })
  }, [key])

  const solvedPhases = profile?.solved[selectedDay] ?? []
  const solvedCount = solvedPhases.length

  useEffect(() => {
    if (!selectedDay) return
    api.day(selectedDay, key).then(setChallenge).catch(() => setChallenge(null))
  }, [selectedDay, key, solvedCount])

  const phases = challenge?.phaseTitles ?? ['Facile', 'Modéré', 'Difficile']
  const activePhase = Math.min(solvedCount, phases.length - 1)
  const isComplete = solvedCount === phases.length
  const totalStars = profile?.stars ?? 0
  const rank = profile ? leaderboard.findIndex((row) => row.nickname === profile.nickname) + 1 : 0
  const todayTitle = days.find((d) => d.day === openDay)?.title

  function logIn(newKey: string, newProfile: Profile) {
    localStorage.setItem(KEY_STORAGE, newKey)
    setKey(newKey)
    setProfile(newProfile)
    setAuthError('')
  }

  async function createProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      const { key: newKey, profile: newProfile } = await api.register(nickname)
      logIn(newKey, newProfile)
      setNickname('')
      setShowKey(true)
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Erreur inattendue.')
    }
  }

  async function restoreProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanKey = loginKey.trim().toLowerCase()
    try {
      const { profile: restored } = await api.me(cleanKey)
      logIn(cleanKey, restored)
      setLoginKey('')
    } catch (error) {
      setAuthError(error instanceof ApiError && error.status === 401 ? 'Clé inconnue.' : 'Serveur injoignable.')
    }
  }

  function logOut() {
    localStorage.removeItem(KEY_STORAGE)
    setKey(null)
    setShowKey(false)
  }

  async function submitAnswer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!key || !/^-?\d+$/.test(answer.trim())) return
    setSubmitting(true)
    try {
      const result = await api.answer(selectedDay, answer.trim(), key)
      setProfile(result.profile)
      if (result.correct) {
        setFeedback({ type: 'correct', message: 'Bien joué ! Une étoile de plus ✨' })
        setAnswer('')
        refreshLeaderboard()
      } else {
        setFeedback({ type: 'incorrect', message: 'Pas tout à fait… Prends ton temps et réessaie.' })
      }
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Erreur inattendue.' })
    } finally {
      setSubmitting(false)
    }
  }

  async function copyKey() {
    if (!key) return
    await navigator.clipboard.writeText(key)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  function selectDay(day: number) {
    if (day > openDay) return
    setSelectedDay(day)
    setAnswer('')
    setFeedback(null)
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="L'Avent des énigmes, accueil">
          <span className="brand-mark"><Snowflake size={20} /></span>
          <span>L’Avent <span className="brand-light">des énigmes</span></span>
        </a>
        <div className="topbar-right">
          <span className="season-label"><span className="live-dot" /> ÉDITION {new Date().getFullYear()}</span>
          <div className="theme-switch" role="group" aria-label="Thème">
            {themes.map(({ id, label, icon: Icon }) => (
              <button key={id} aria-pressed={theme === id} onClick={() => setTheme(id)} title={label}>
                <Icon size={13} /><span>{label}</span>
              </button>
            ))}
          </div>
          {profile ? (
            <button className="profile-button" onClick={() => setShowKey(!showKey)}>
              <span className="avatar"><UserRound size={17} /></span>
              <span>{profile.nickname}</span>
              <ChevronRight className="profile-chevron" size={15} />
            </button>
          ) : (
            <a className="login-link" href="#profil">Mon profil <ArrowUpRight size={15} /></a>
          )}
        </div>
      </header>

      {serverError && <p className="server-error">Impossible de joindre le serveur. Réessaie dans un instant.</p>}

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><Sparkles size={14} /> 25 jours, 25 énigmes</div>
          <h1>Un peu de magie.<br /><span>Beaucoup de logique.</span></h1>
          <p>Chaque jour, une nouvelle énigme. Trois niveaux à résoudre, trois étoiles à gagner. À toi de jouer !</p>
        </div>
        <div className="hero-card">
          <div className="hero-card-icon"><Gift size={22} /></div>
          <div className="hero-card-content">
            <span className="hero-card-label">TON DÉFI DU JOUR</span>
            <strong>Jour {Math.max(openDay, 1)} <span>·</span> {todayTitle ?? 'Bientôt'}</strong>
            <span className="hero-card-hint">{openDay === 0 ? 'Rendez-vous le 1er décembre' : '3 étapes pour décrocher les étoiles'}</span>
          </div>
          <div className="hero-snow"><Snowflake size={73} /></div>
        </div>
      </section>

      <div className="content-grid">
        <section className="calendar-panel">
          <div className="section-heading">
            <div>
              <span className="section-kicker">LE CALENDRIER</span>
              <h2>Les petites fenêtres</h2>
            </div>
            <span className="calendar-counter">{openDay}<span> / 25 ouvertes</span></span>
          </div>
          <div className="calendar-grid" aria-label="Calendrier des énigmes">
            {Array.from({ length: 25 }, (_, index) => {
              const day = index + 1
              const daySolved = profile?.solved[day] ?? []
              const phaseCount = days.find((d) => d.day === day)?.phaseCount ?? 3
              const isLocked = day > openDay
              const isSelected = selectedDay === day
              return (
                <button
                  className={`day-tile${isSelected ? ' selected' : ''}${isLocked ? ' locked' : ''}${daySolved.length === phaseCount ? ' completed' : ''}`}
                  key={day}
                  onClick={() => selectDay(day)}
                  disabled={isLocked}
                  aria-label={`Jour ${day}${isLocked ? ', verrouillé' : `, ${daySolved.length} étoiles`}`}
                  aria-pressed={isSelected}
                >
                  {isLocked ? <LockKeyhole size={15} /> : <span className="day-number">{day.toString().padStart(2, '0')}</span>}
                  {!isLocked && <span className="tile-stars">{Array.from({ length: phaseCount }, (_, star) => <Star key={star} size={8} fill={daySolved.includes(star) ? 'currentColor' : 'none'} />)}</span>}
                </button>
              )
            })}
          </div>
          <div className="calendar-legend">
            <span><i className="legend-dot open" /> À découvrir</span>
            <span><i className="legend-dot done" /> Énigme résolue</span>
            <span><LockKeyhole size={12} /> Encore un peu de patience</span>
          </div>
          <div className="local-note">
            <Moon size={16} />
            <span>Les énigmes s’ouvrent chaque jour du 1<sup>er</sup> au 25 décembre. Reviens demain pour la suite !</span>
          </div>
        </section>

        <aside className="side-column">
          <section className="challenge-card">
            {challenge ? (
              <>
                <div className="challenge-topline">
                  <span className="challenge-day">ÉNIGME N° {String(challenge.day).padStart(2, '0')}</span>
                  {isComplete && <span className="solved-badge"><Check size={12} /> TERMINÉE</span>}
                </div>
                <h2>{challenge.title}</h2>
                <div className="phase-track" style={{ gridTemplateColumns: `repeat(${phases.length}, 1fr)` }} aria-label={`Étape ${activePhase + 1} sur ${phases.length}`}>
                  {phases.map((phase, index) => {
                    const state = solvedPhases.includes(index) ? 'done' : index === activePhase && !isComplete ? 'active' : ''
                    return (
                      <div className={`phase-step ${state}`} key={phase}>
                        <div className="phase-marker">{state === 'done' ? <Check size={13} /> : <Star size={12} />}</div>
                        <span>{phase}</span>
                      </div>
                    )
                  })}
                </div>
                {isComplete ? (
                  <div className="complete-message">
                    <div className="complete-stars">{phases.map((phase) => <Star key={phase} fill="currentColor" />)}</div>
                    <h3>{phases.length === 4 ? 'Quatre' : 'Trois'} étoiles, bravo !</h3>
                    <p>Tu as percé tous les secrets de cette énigme.</p>
                  </div>
                ) : (
                  <>
                    <div className="prompt-box">
                      <span className="prompt-label">TON ÉNIGME · {phases[activePhase].toUpperCase()}</span>
                      <div className="markdown-content"><ReactMarkdown>{challenge.phases[activePhase]?.prompt ?? ''}</ReactMarkdown></div>
                    </div>
                    <form className="answer-form" onSubmit={submitAnswer}>
                      <label htmlFor="answer">Ta réponse <span>un nombre entier</span></label>
                      <div className="answer-row">
                        <input
                          id="answer"
                          inputMode="numeric"
                          pattern="-?[0-9]+"
                          placeholder="Ex. 42"
                          value={answer}
                          onChange={(event) => {
                            setAnswer(event.target.value)
                            setFeedback(null)
                          }}
                          required
                        />
                        {/* Le pavé numérique de l'iPhone n'a pas de touche « - ». */}
                        <button
                          className="sign-button"
                          type="button"
                          aria-label="Changer le signe"
                          title="Changer le signe"
                          onClick={() => {
                            setAnswer(answer.startsWith('-') ? answer.slice(1) : `-${answer}`)
                            setFeedback(null)
                          }}
                        >
                          ±
                        </button>
                        <button className="submit-button" type="submit" disabled={!profile || submitting}>Valider <ChevronRight size={16} /></button>
                      </div>
                      {feedback?.type === 'incorrect' && <p className="feedback error">{feedback.message}</p>}
                      {feedback?.type === 'error' && <p className="feedback error">{feedback.message}</p>}
                      {feedback?.type === 'correct' && <p className="feedback success"><Check size={14} /> {feedback.message}</p>}
                      {!profile && <p className="feedback profile-hint"><a href="#profil">Crée ton profil</a> ou connecte-toi avec ta clé pour jouer.</p>}
                    </form>
                  </>
                )}
              </>
            ) : (
              <p className="no-challenge">{openDay === 0 ? 'Les énigmes arrivent le 1er décembre…' : 'Chargement de l’énigme…'}</p>
            )}
          </section>

          <section className="score-card">
            <div className="score-icon"><Trophy size={18} /></div>
            <div className="score-copy">
              <span>TON TABLEAU DE BORD</span>
              <strong>{totalStars} <small>étoile{totalStars > 1 ? 's' : ''}</small></strong>
            </div>
            <div className="score-divider" />
            <div className="score-rank"><span>CLASSEMENT</span><strong>{rank === 1 ? '1ᵉʳ' : rank > 1 ? `${rank}ᵉ` : '—'}</strong></div>
          </section>

          <section className="leaderboard-card">
            <span className="section-kicker">CLASSEMENT GÉNÉRAL</span>
            {leaderboard.length === 0 ? (
              <p className="leaderboard-empty">Personne n’a encore d’étoile. Sois le premier !</p>
            ) : (
              <ol className="leaderboard-list">
                {leaderboard.slice(0, 10).map((row, index) => (
                  <li key={row.nickname} className={row.nickname === profile?.nickname ? 'me' : ''}>
                    <span className="lb-rank">{index + 1}</span>
                    <span className="lb-name">{row.nickname}</span>
                    <span className="lb-stars">{row.stars} <Star size={11} fill="currentColor" /></span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>

      {!profile && (
        <section className="profile-setup" id="profil">
          <div className="setup-icon">{authMode === 'register' ? <UserRound size={19} /> : <KeyRound size={19} />}</div>
          <div className="setup-copy">
            <strong>{authMode === 'register' ? 'Prêt·e à collectionner les étoiles ?' : 'Bon retour parmi nous !'}</strong>
            <span>
              {authMode === 'register' ? 'Choisis un pseudo, tu recevras une clé secrète. ' : 'Colle ta clé secrète pour retrouver ta progression. '}
              <button
                className="link-button"
                onClick={() => {
                  setAuthMode(authMode === 'register' ? 'login' : 'register')
                  setAuthError('')
                }}
              >
                {authMode === 'register' ? 'J’ai déjà une clé' : 'Créer un nouveau profil'}
              </button>
            </span>
            {authError && <span className="auth-error">{authError}</span>}
          </div>
          {authMode === 'register' ? (
            <form onSubmit={createProfile} className="profile-form">
              <input aria-label="Ton pseudo" maxLength={20} minLength={2} onChange={(e) => setNickname(e.target.value)} placeholder="Ton pseudo" required value={nickname} />
              <button type="submit">Créer mon profil <ChevronRight size={15} /></button>
            </form>
          ) : (
            <form onSubmit={restoreProfile} className="profile-form">
              <input aria-label="Ta clé secrète" onChange={(e) => setLoginKey(e.target.value)} placeholder="Ta clé (32 caractères)" required value={loginKey} spellCheck={false} autoComplete="off" />
              <button type="submit">Me connecter <ChevronRight size={15} /></button>
            </form>
          )}
        </section>
      )}

      <footer className="footer">
        <span>Fait avec <span className="footer-heart">♥</span> et un soupçon de magie.</span>
        <span>Une aventure à savourer jusqu’au 25 décembre <Snowflake size={13} /></span>
      </footer>

      {profile && key && showKey && (
        <div className="key-popover" role="dialog" aria-label="Clé de profil">
          <button className="popover-close" onClick={() => setShowKey(false)} aria-label="Fermer">×</button>
          <span className="section-kicker">TON PROFIL SECRET</span>
          <strong>{profile.nickname}</strong>
          <p>Cette clé est ton seul moyen de retrouver ton compte sur un autre appareil ou navigateur. <b>Note-la précieusement</b> et ne la partage avec personne.</p>
          <div className="key-row"><code>{key}</code><button onClick={copyKey} aria-label="Copier la clé">{copied ? <Check size={15} /> : <Copy size={15} />}</button></div>
          <button className="logout-button" onClick={logOut}><LogOut size={13} /> Se déconnecter</button>
        </div>
      )}
    </main>
  )
}

export default App
