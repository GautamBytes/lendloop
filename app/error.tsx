"use client";

import { Brand } from "./tool-art";

export default function CatalogError({ reset }: { reset: () => void }) {
  return (
    <>
      <header className="site-header">
        <div className="shell header-inner">
          <Brand />
        </div>
      </header>
      <main className="shell board">
        <div className="board-heading">
          <div>
            <h1>The tool board couldn’t load</h1>
            <p>Try loading it again.</p>
          </div>
          <button
            type="button"
            className="button button-primary"
            onClick={reset}
          >
            Try again
          </button>
        </div>
      </main>
    </>
  );
}
