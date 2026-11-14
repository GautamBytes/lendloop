/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as board from "../board.js";
import type * as crons from "../crons.js";
import type * as domain from "../domain.js";
import type * as fixtures from "../fixtures.js";
import type * as http from "../http.js";
import type * as outbox from "../outbox.js";
import type * as reminders from "../reminders.js";
import type * as signature from "../signature.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  board: typeof board;
  crons: typeof crons;
  domain: typeof domain;
  fixtures: typeof fixtures;
  http: typeof http;
  outbox: typeof outbox;
  reminders: typeof reminders;
  signature: typeof signature;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
