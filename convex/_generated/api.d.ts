/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as asr from "../asr.js";
import type * as bookmarks_mutations from "../bookmarks/mutations.js";
import type * as bookmarks_queries from "../bookmarks/queries.js";
import type * as challenges_cron from "../challenges/cron.js";
import type * as changa_activity from "../changa/activity.js";
import type * as changa_admin from "../changa/admin.js";
import type * as changa_campaignAccounting from "../changa/campaignAccounting.js";
import type * as changa_campaigns from "../changa/campaigns.js";
import type * as changa_collectionCapacity from "../changa/collectionCapacity.js";
import type * as changa_consent from "../changa/consent.js";
import type * as changa_constants from "../changa/constants.js";
import type * as changa_corrections from "../changa/corrections.js";
import type * as changa_curation from "../changa/curation.js";
import type * as changa_evaluation from "../changa/evaluation.js";
import type * as changa_invites from "../changa/invites.js";
import type * as changa_languageRequests from "../changa/languageRequests.js";
import type * as changa_library from "../changa/library.js";
import type * as changa_metrics from "../changa/metrics.js";
import type * as changa_notifications from "../changa/notifications.js";
import type * as changa_permissionPreferences from "../changa/permissionPreferences.js";
import type * as changa_pilotFixtures from "../changa/pilotFixtures.js";
import type * as changa_pilotTelemetry from "../changa/pilotTelemetry.js";
import type * as changa_processing from "../changa/processing.js";
import type * as changa_queuePagination from "../changa/queuePagination.js";
import type * as changa_reputation from "../changa/reputation.js";
import type * as changa_reviewPolicy from "../changa/reviewPolicy.js";
import type * as changa_rights from "../changa/rights.js";
import type * as changa_seedSheng from "../changa/seedSheng.js";
import type * as changa_stats from "../changa/stats.js";
import type * as changa_statsUtils from "../changa/statsUtils.js";
import type * as changa_submissions from "../changa/submissions.js";
import type * as changa_taskLifecycle from "../changa/taskLifecycle.js";
import type * as changa_tasks from "../changa/tasks.js";
import type * as changa_validation from "../changa/validation.js";
import type * as changa_validators from "../changa/validators.js";
import type * as changa_worker from "../changa/worker.js";
import type * as chat from "../chat.js";
import type * as comments_mutations from "../comments/mutations.js";
import type * as comments_queries from "../comments/queries.js";
import type * as communities_mutations from "../communities/mutations.js";
import type * as communities_queries from "../communities/queries.js";
import type * as contributions_mutations from "../contributions/mutations.js";
import type * as contributions_queries from "../contributions/queries.js";
import type * as crons from "../crons.js";
import type * as discover_cron from "../discover/cron.js";
import type * as discover_enrich from "../discover/enrich.js";
import type * as discover_feed from "../discover/feed.js";
import type * as discover_following from "../discover/following.js";
import type * as discover_process from "../discover/process.js";
import type * as discover_reputation from "../discover/reputation.js";
import type * as discover_sources from "../discover/sources.js";
import type * as discover_writers from "../discover/writers.js";
import type * as dms_mutations from "../dms/mutations.js";
import type * as dms_queries from "../dms/queries.js";
import type * as feedback from "../feedback.js";
import type * as feedbackConstants from "../feedbackConstants.js";
import type * as files from "../files.js";
import type * as generation from "../generation.js";
import type * as generationState from "../generationState.js";
import type * as lib_aiQuota from "../lib/aiQuota.js";
import type * as lib_aiSecurity from "../lib/aiSecurity.js";
import type * as lib_betaAccess from "../lib/betaAccess.js";
import type * as lib_capabilities from "../lib/capabilities.js";
import type * as lib_changaPilot from "../lib/changaPilot.js";
import type * as lib_generationContracts from "../lib/generationContracts.js";
import type * as lib_generationPolicy from "../lib/generationPolicy.js";
import type * as lib_rateLimit from "../lib/rateLimit.js";
import type * as lib_textInference from "../lib/textInference.js";
import type * as lib_validation from "../lib/validation.js";
import type * as moderation from "../moderation.js";
import type * as notifications_mutations from "../notifications/mutations.js";
import type * as notifications_queries from "../notifications/queries.js";
import type * as payments_billing from "../payments/billing.js";
import type * as payments_paystack from "../payments/paystack.js";
import type * as payments_usage from "../payments/usage.js";
import type * as posts_mutations from "../posts/mutations.js";
import type * as posts_queries from "../posts/queries.js";
import type * as presence_cron from "../presence/cron.js";
import type * as presence_mutations from "../presence/mutations.js";
import type * as presence_queries from "../presence/queries.js";
import type * as productFeedback from "../productFeedback.js";
import type * as profile_queries from "../profile/queries.js";
import type * as reports from "../reports.js";
import type * as reposts_mutations from "../reposts/mutations.js";
import type * as reposts_queries from "../reposts/queries.js";
import type * as sms from "../sms.js";
import type * as smsRateLimit from "../smsRateLimit.js";
import type * as sunflower from "../sunflower.js";
import type * as translate from "../translate.js";
import type * as tts from "../tts.js";
import type * as users_mutations from "../users/mutations.js";
import type * as users_queries from "../users/queries.js";
import type * as users_utils from "../users/utils.js";
import type * as waitlist_mutations from "../waitlist/mutations.js";
import type * as waitlist_queries from "../waitlist/queries.js";
import type * as waitlist_utils from "../waitlist/utils.js";
import type * as wiki from "../wiki.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  asr: typeof asr;
  "bookmarks/mutations": typeof bookmarks_mutations;
  "bookmarks/queries": typeof bookmarks_queries;
  "challenges/cron": typeof challenges_cron;
  "changa/activity": typeof changa_activity;
  "changa/admin": typeof changa_admin;
  "changa/campaignAccounting": typeof changa_campaignAccounting;
  "changa/campaigns": typeof changa_campaigns;
  "changa/collectionCapacity": typeof changa_collectionCapacity;
  "changa/consent": typeof changa_consent;
  "changa/constants": typeof changa_constants;
  "changa/corrections": typeof changa_corrections;
  "changa/curation": typeof changa_curation;
  "changa/evaluation": typeof changa_evaluation;
  "changa/invites": typeof changa_invites;
  "changa/languageRequests": typeof changa_languageRequests;
  "changa/library": typeof changa_library;
  "changa/metrics": typeof changa_metrics;
  "changa/notifications": typeof changa_notifications;
  "changa/permissionPreferences": typeof changa_permissionPreferences;
  "changa/pilotFixtures": typeof changa_pilotFixtures;
  "changa/pilotTelemetry": typeof changa_pilotTelemetry;
  "changa/processing": typeof changa_processing;
  "changa/queuePagination": typeof changa_queuePagination;
  "changa/reputation": typeof changa_reputation;
  "changa/reviewPolicy": typeof changa_reviewPolicy;
  "changa/rights": typeof changa_rights;
  "changa/seedSheng": typeof changa_seedSheng;
  "changa/stats": typeof changa_stats;
  "changa/statsUtils": typeof changa_statsUtils;
  "changa/submissions": typeof changa_submissions;
  "changa/taskLifecycle": typeof changa_taskLifecycle;
  "changa/tasks": typeof changa_tasks;
  "changa/validation": typeof changa_validation;
  "changa/validators": typeof changa_validators;
  "changa/worker": typeof changa_worker;
  chat: typeof chat;
  "comments/mutations": typeof comments_mutations;
  "comments/queries": typeof comments_queries;
  "communities/mutations": typeof communities_mutations;
  "communities/queries": typeof communities_queries;
  "contributions/mutations": typeof contributions_mutations;
  "contributions/queries": typeof contributions_queries;
  crons: typeof crons;
  "discover/cron": typeof discover_cron;
  "discover/enrich": typeof discover_enrich;
  "discover/feed": typeof discover_feed;
  "discover/following": typeof discover_following;
  "discover/process": typeof discover_process;
  "discover/reputation": typeof discover_reputation;
  "discover/sources": typeof discover_sources;
  "discover/writers": typeof discover_writers;
  "dms/mutations": typeof dms_mutations;
  "dms/queries": typeof dms_queries;
  feedback: typeof feedback;
  feedbackConstants: typeof feedbackConstants;
  files: typeof files;
  generation: typeof generation;
  generationState: typeof generationState;
  "lib/aiQuota": typeof lib_aiQuota;
  "lib/aiSecurity": typeof lib_aiSecurity;
  "lib/betaAccess": typeof lib_betaAccess;
  "lib/capabilities": typeof lib_capabilities;
  "lib/changaPilot": typeof lib_changaPilot;
  "lib/generationContracts": typeof lib_generationContracts;
  "lib/generationPolicy": typeof lib_generationPolicy;
  "lib/rateLimit": typeof lib_rateLimit;
  "lib/textInference": typeof lib_textInference;
  "lib/validation": typeof lib_validation;
  moderation: typeof moderation;
  "notifications/mutations": typeof notifications_mutations;
  "notifications/queries": typeof notifications_queries;
  "payments/billing": typeof payments_billing;
  "payments/paystack": typeof payments_paystack;
  "payments/usage": typeof payments_usage;
  "posts/mutations": typeof posts_mutations;
  "posts/queries": typeof posts_queries;
  "presence/cron": typeof presence_cron;
  "presence/mutations": typeof presence_mutations;
  "presence/queries": typeof presence_queries;
  productFeedback: typeof productFeedback;
  "profile/queries": typeof profile_queries;
  reports: typeof reports;
  "reposts/mutations": typeof reposts_mutations;
  "reposts/queries": typeof reposts_queries;
  sms: typeof sms;
  smsRateLimit: typeof smsRateLimit;
  sunflower: typeof sunflower;
  translate: typeof translate;
  tts: typeof tts;
  "users/mutations": typeof users_mutations;
  "users/queries": typeof users_queries;
  "users/utils": typeof users_utils;
  "waitlist/mutations": typeof waitlist_mutations;
  "waitlist/queries": typeof waitlist_queries;
  "waitlist/utils": typeof waitlist_utils;
  wiki: typeof wiki;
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
