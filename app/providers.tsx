"use client";

import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { createContext, useContext, type ReactNode } from "react";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;
const ClerkConfigured = createContext(false);

export function useClerkConfigured() {
  return useContext(ClerkConfigured);
}

export function Providers({ children }: { children: ReactNode }) {
  if (!convex) {
    return (
      <main className="setup-notice">
        <h1>LendLoop</h1>
        <p>
          Add NEXT_PUBLIC_CONVEX_URL to .env.local, then restart the app to
          connect the tool library.
        </p>
      </main>
    );
  }
  if (!publishableKey)
    return <ConvexProvider client={convex}>{children}</ConvexProvider>;

  return (
    <ClerkProvider publishableKey={publishableKey}>
      <ClerkConfigured.Provider value>
        <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
          {children}
        </ConvexProviderWithClerk>
      </ClerkConfigured.Provider>
    </ClerkProvider>
  );
}
