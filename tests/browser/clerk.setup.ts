import { test as setup } from "./fixture";
import { clerkSetup } from "@clerk/testing/playwright";

setup("prepare Clerk development testing", async () => {
  await clerkSetup();
});
