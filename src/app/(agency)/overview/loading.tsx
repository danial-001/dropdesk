export default function Loading() {
  return <section className="page-content stack" aria-busy="true" aria-label="Loading">
    <span className="skeleton skeleton-heading"/>
    <span className="skeleton skeleton-block"/>
    <span className="skeleton skeleton-block"/>
  </section>;
}