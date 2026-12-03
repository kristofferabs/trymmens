type GuidePageProps = {
  onBack?: () => void;
  backLabel?: string;
};

const STEPS = [
  {
    icon: "🔐",
    title: "Join the cabin",
    text: "Open the app and enter the party password. No account is needed.",
  },
  {
    icon: "🎬",
    title: "Bring a clip",
    text: "In My clips, add a title and YouTube link, preview it, and keep it private until you are ready. Then make it public.",
  },
  {
    icon: "🌲",
    title: "The organizer builds the lineup",
    text: "The organizer chooses a reveal time, reorders public clips, and can rehearse the whole show without changing real scores.",
  },
  {
    icon: "📺",
    title: "One video on the big screen",
    text: "Showroom mode activates one clip at a time. Everyone watches that clip while the organizer controls the pace.",
  },
  {
    icon: "⭐",
    title: "Phones open for scoring",
    text: "When the organizer opens rating, guests give one overall score: 0–7 in whole numbers, then 8.0–10.0 in tenths. Only the active clip accepts scores.",
  },
  {
    icon: "🔒",
    title: "Scores stay secret",
    text: "Everyone can see how many people voted. Guests and organizer see no average or placing until the final reveal.",
  },
  {
    icon: "➡️",
    title: "Close, reset if needed, and advance",
    text: "The organizer closes voting and moves to the next clip. Premature scores can be reset before the show continues.",
  },
  {
    icon: "🏆",
    title: "Reveal the winners",
    text: "At the end, the organizer closes voting and reveals the ranking together. The leaderboard slides in from last place to first.",
  },
];

export default function GuidePage({ onBack, backLabel = "Back" }: GuidePageProps) {
  return (
    <div className="guide-page">
      <div className="guide-hero cabin-card">
        <span className="hero-icon" aria-hidden="true">🛷</span>
        <span className="card-kicker">The quick party guide</span>
        <h1>From first clip to final crown</h1>
        <p>
          One shared big-screen show, one active video, and phones only voting
          when the organizer says it is time.
        </p>
      </div>

      <section className="guide-roles">
        <article className="cabin-card">
          <span aria-hidden="true">📱</span>
          <div>
            <h2>Guest</h2>
            <p>Join, publish clips, score the active video, and enjoy the reveal.</p>
          </div>
        </article>
        <article className="cabin-card">
          <span aria-hidden="true">🎤</span>
          <div>
            <h2>Organizer</h2>
            <p>Set the lineup, run the big screen, open rating, and reveal results.</p>
          </div>
        </article>
      </section>

      <section className="guide-steps" aria-label="Showroom process">
        {STEPS.map((step, index) => (
          <article className="guide-step cabin-card" key={step.title}>
            <div className="guide-step-number">{index + 1}</div>
            <div className="guide-step-copy">
              <span aria-hidden="true">{step.icon}</span>
              <h2>{step.title}</h2>
              <p>{step.text}</p>
            </div>
          </article>
        ))}
      </section>

      <aside className="guide-tip cabin-card">
        <span aria-hidden="true">💡</span>
        <div>
          <h2>Good to know</h2>
          <p>
            Rehearsal is only a practice run. Its demo scores never touch the
            real party scores, so the organizer can restart and test as often as needed.
          </p>
        </div>
      </aside>

      {onBack && (
        <button className="primary-button guide-back" onClick={onBack} type="button">
          {backLabel}
        </button>
      )}
    </div>
  );
}
