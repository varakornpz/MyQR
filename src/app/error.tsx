'use client';
export default function ErrorPage({ reset }: { reset: () => void }) { return <main className="standalone"><div className="setup-panel"><h1>Could not load data</h1><p>Try again or check the server connection.</p><button className="button primary" onClick={reset}>Try again</button></div></main>; }
