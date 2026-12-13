import { PageHeader } from '../components/PageHeader';
import { HOW_IT_WORKS, sortNewestFirst } from '../content/howItWorks';

export default function HowItWorksPage() {
  const { title, intro, sections, releaseNotes } = HOW_IT_WORKS;
  return (
    <>
      <PageHeader title={title} description={intro} />
      {sections.map((s, i) => (
        <section key={`${i}-${s.heading}`} className="resource-section" aria-labelledby={`hiw-${i}`}>
          <h2 id={`hiw-${i}`}>{s.heading}</h2>
          <p>{s.body}</p>
        </section>
      ))}
      <section className="resource-section" aria-labelledby="hiw-notes">
        <h2 id="hiw-notes">Release notes</h2>
        {releaseNotes.length === 0 ? (
          <p className="muted">No release notes yet.</p>
        ) : (
          <ul className="plain-list">
            {sortNewestFirst(releaseNotes).map((n, i) => (
              <li key={`${n.date}-${i}`}><time dateTime={n.date}>{n.date}</time>: {n.text}</li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
