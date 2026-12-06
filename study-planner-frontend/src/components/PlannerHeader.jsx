export default function PlannerHeader({ title, detail, onSignOut, children }) {
  return (
    <header>
      <a className="skip-link" href="#planner-content">Skip to content</a>
      <div className="masthead wrap">
        <span className="wordmark"><span className="book-mark" aria-hidden="true" />Study planner</span>
        {onSignOut && <button className="sign-out" onClick={onSignOut}>Sign out</button>}
      </div>
      <div className="title-band">
        <div className="wrap title-row">
          <div><h1>{title}</h1>{detail && <p>{detail}</p>}</div>
          {children}
        </div>
      </div>
    </header>
  );
}
