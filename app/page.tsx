"use client";

import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { Board } from "./board";
import { useClerkConfigured } from "./providers";
import {
  Arrow,
  Brand,
  categoryLabels,
  ToolDrawing,
  Workshop,
} from "./tool-art";

export default function Home() {
  const clerkConfigured = useClerkConfigured();
  return clerkConfigured ? <WithSignIn /> : <PublicCatalog signIn={false} />;
}

function WithSignIn() {
  const { isSignedIn } = useAuth();
  const { isAuthenticated, isLoading } = useConvexAuth();

  if (isLoading) {
    return (
      <>
        <header className="site-header">
          <div className="shell header-inner">
            <Brand />
          </div>
        </header>
        <main className="shell session-loading" aria-busy="true">
          Loading LendLoop…
        </main>
      </>
    );
  }

  if (!isAuthenticated)
    return (
      <PublicCatalog
        signIn={!isSignedIn}
        sessionUnavailable={isSignedIn === true}
      />
    );
  return (
    <>
      <header className="site-header">
        <div className="shell header-inner">
          <Brand />
          <UserButton />
        </div>
      </header>
      <Board />
      <Footer />
    </>
  );
}

function PublicCatalog({
  signIn,
  sessionUnavailable = false,
}: {
  signIn: boolean;
  sessionUnavailable?: boolean;
}) {
  const tools = useQuery(api.board.publicListings, {});
  return (
    <>
      <a className="skip-link" href="#catalog">
        Skip to available tools
      </a>
      <header className="site-header">
        <div className="shell header-inner">
          <Brand />
          <nav aria-label="Main navigation" className="header-nav">
            <a href="#catalog" className="header-link">
              Browse tools
            </a>
            {signIn && (
              <SignInButton mode="modal">
                <button type="button" className="button button-quiet">
                  Sign in <Arrow />
                </button>
              </SignInButton>
            )}
            {sessionUnavailable && <UserButton />}
          </nav>
        </div>
      </header>
      <main>
        <div className="shell">
          <section className="hero" aria-labelledby="hero-heading">
            <div className="hero-copy">
              <h1 id="hero-heading">
                Borrow what you need.
                <br /> Lend what you don’t.
              </h1>
              <p>
                Find tools your neighbors can lend and share the ones you have
                at home.
              </p>
              {signIn ? (
                <SignInButton mode="modal">
                  <button type="button" className="button button-primary">
                    Sign in to lend or borrow <Arrow />
                  </button>
                </SignInButton>
              ) : (
                <p className="auth-note">
                  {sessionUnavailable
                    ? "Your session couldn’t connect to the tool board. Sign out and try again."
                    : "Sign-in is unavailable on this instance."}
                </p>
              )}
            </div>
            <Workshop />
          </section>
          <section
            id="catalog"
            className="catalog"
            aria-labelledby="catalog-heading"
          >
            <div className="catalog-heading">
              <h2 id="catalog-heading">Available tools</h2>
              {tools && tools.length > 0 && (
                <span>
                  {tools.length} {tools.length === 1 ? "tool" : "tools"}
                </span>
              )}
            </div>
            {tools === undefined && (
              <p className="notice" role="status">
                Loading available tools…
              </p>
            )}
            {tools?.length === 0 && (
              <p className="notice">
                There are no tools available right now. Check back soon.
              </p>
            )}
            {tools && tools.length > 0 && (
              <ul className="tool-grid" aria-label="Available tools">
                {tools.map((tool) => (
                  <li className="tool-card" key={tool.id}>
                    <ToolDrawing category={tool.category} />
                    <div className="tool-card-copy">
                      <h3>{tool.name}</h3>
                      <p className="category-label">
                        {categoryLabels[tool.category]}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <Brand />
      </div>
    </footer>
  );
}
