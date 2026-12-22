import api, { route } from "@forge/api";
import Resolver from "@forge/resolver";
import { kvs } from "@forge/kvs";

// ---------------------------------------------------------------------------
// analyzeImpact — Impact Analysis V1
// ---------------------------------------------------------------------------

/**
 * Extract plain text from an Atlassian Document Format (ADF) node.
 * Falls back to an empty string for any non-ADF or null values.
 */
const adfToText = (adf) => {
  if (!adf) return "";
  if (typeof adf === "string") return adf;
  if (!adf.content) return "";
  return adf.content
    .map((node) => {
      if (node.type === "text") return node.text || "";
      if (node.content) return adfToText(node);
      return "";
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
};

/**
 * Split a string into lower-cased tokens, discarding stop-words and
 * short fragments so only meaningful terms drive similarity scoring.
 */
const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "with",
  "by",
  "from",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "could",
  "should",
  "may",
  "might",
  "this",
  "that",
  "it",
  "its",
  // Common verbs and adjectives with no domain specificity — including these
  // reduces false-positive Confluence matches for issues whose summaries
  // contain generic words like "Replace" or "New".
  "new",
  "old",
  "existing",
  "replace",
  "based",
  "using",
  "use",
  "get",
  "set",
  "add",
  "all",
  "any",
  "via",
  "per",
  "yet",
  "non",
  "pre",
  "our",
]);

const tokenize = (text) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));

/**
 * Jaccard similarity between two token arrays.
 * Returns a value in [0, 1].
 */
const jaccardSimilarity = (tokensA, tokensB) => {
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
};

/**
 * Map a similarity score to a confidence label.
 */
const scoreToConfidence = (score) => {
  if (score >= 0.25) return "High";
  if (score >= 0.12) return "Medium";
  return "Low";
};

/**
 * Fetch a single Jira issue's key fields.
 * Returns null and logs on failure rather than throwing.
 */
const fetchIssue = async (issueKey) => {
  try {
    const response = await api
      .asUser()
      .requestJira(
        route`/rest/api/3/issue/${issueKey}?fields=summary,description,status,issuetype,issuelinks`,
        { headers: { Accept: "application/json" } },
      );
    if (!response.ok) {
      console.log(`fetchIssue failed for ${issueKey}: HTTP ${response.status}`);
      return null;
    }
    return response.json();
  } catch (error) {
    console.log(`fetchIssue error for ${issueKey}:`, error);
    return null;
  }
};

/**
 * Run a JQL search and return the issues array.
 * Returns an object: { issues: [], error: string|null }.
 * error is set for ALL non-OK HTTP responses and thrown exceptions so the
 * caller can distinguish a real API failure from a genuinely empty project.
 */
const searchIssues = async (jql, maxResults = 20) => {
  try {
    const body = JSON.stringify({
      jql,
      maxResults,
      fields: ["summary", "description", "status", "issuetype", "issuelinks"],
    });
    const response = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body,
    });
    if (!response.ok) {
      console.log(
        `searchIssues failed for JQL "${jql}": HTTP ${response.status}`,
      );
      return {
        issues: [],
        error: `Jira issue search failed (HTTP ${response.status}). Related issues may not be shown.`,
      };
    }
    const data = await response.json();
    return { issues: data.issues || [], error: null };
  } catch (error) {
    console.log("searchIssues error:", error);
    return {
      issues: [],
      error:
        "Jira issue search could not complete due to a network or runtime error.",
    };
  }
};

/**
 * Extract the project key from a Jira issue key (e.g. "KAN-4" → "KAN").
 */
const projectKey = (issueKey) => issueKey.split("-")[0];

/**
 * Build a human-readable reason string from the matched terms.
 */
const buildReason = (sharedTerms) => {
  if (!sharedTerms.length) return "Related issue in the same project.";
  const sample = sharedTerms.slice(0, 5).join(", ");
  return `Shares terminology with the source issue (${sample}${sharedTerms.length > 5 ? ", …" : ""}).`;
};

// ---------------------------------------------------------------------------
// Confluence document discovery
// ---------------------------------------------------------------------------

/**
 * Strip HTML tags from a string, preserving word boundaries.
 * Used to clean Confluence search excerpt text.
 */
const stripHtml = (html) => {
  if (!html) return "";
  return html
    .replace(/<[^>]*>/g, " ") // tag → space (keeps word boundaries)
    .replace(/ +([.,;:!?])/g, "$1") // remove space before punctuation
    .replace(/\s+/g, " ") // collapse runs of whitespace
    .trim();
};

/**
 * Build a CQL query string from a set of source tokens.
 * Returns null when there are no meaningful terms to search.
 * Each term uses `text ~ "term"` so Confluence full-text matches title,
 * body and other indexed fields.
 * maxTerms is capped at 8 to keep the query short and avoid hitting
 * Confluence CQL length limits.
 */
const buildCql = (sourceTokens, maxTerms = 8) => {
  const unique = [...new Set(sourceTokens)].slice(0, maxTerms);
  if (!unique.length) return null;
  const clauses = unique.map((t) => `text ~ "${t}"`).join(" OR ");
  return `type = page AND (${clauses}) ORDER BY lastmodified DESC`;
};

/**
 * Build a human-readable evidence string for a Confluence page match.
 */
const buildConfluenceEvidence = (sharedTerms) => {
  if (!sharedTerms.length)
    return "Page title or content overlaps with the issue.";
  const sample = sharedTerms.slice(0, 5).join(", ");
  return `Shares terminology with the source issue (${sample}${sharedTerms.length > 5 ? ", …" : ""}).`;
};

/**
 * Search Confluence for pages relevant to the given source tokens.
 * Returns an object: { documents: [], error: string|null }.
 * documents is always an array (possibly empty).
 * error is set for ALL non-OK HTTP responses, not only 401/403.
 * This ensures callers can distinguish a real API failure from genuine
 * zero results, and the UI can surface a meaningful message.
 */
const searchConfluencePages = async (sourceTokens) => {
  const cql = buildCql(sourceTokens);
  if (!cql) return { documents: [], error: null };

  try {
    const response = await api
      .asUser()
      .requestConfluence(
        route`/wiki/rest/api/search?cql=${cql}&limit=10&excerpt=indexed`,
        { headers: { Accept: "application/json" } },
      );

    if (response.status === 403 || response.status === 401) {
      console.log(
        `searchConfluencePages: permission error HTTP ${response.status}`,
      );
      return {
        documents: [],
        error:
          "Confluence access was denied. Ensure the app has the read:content:confluence permission and the user has Confluence access.",
      };
    }

    if (response.status === 429) {
      console.log("searchConfluencePages: rate limited HTTP 429");
      return {
        documents: [],
        error:
          "Confluence search was rate-limited (HTTP 429). Please wait a moment and try again.",
      };
    }

    if (!response.ok) {
      console.log(`searchConfluencePages: HTTP ${response.status}`);
      return {
        documents: [],
        error: `Confluence search failed (HTTP ${response.status}). The Confluence service may be temporarily unavailable.`,
      };
    }

    const data = await response.json();
    const results = data.results || [];

    const documents = results
      .filter((r) => r.title && (r.url || r.content?._links?.webui))
      .map((r) => {
        const rawExcerpt = r.excerpt || "";
        const excerpt = stripHtml(rawExcerpt);
        const raw = r.url || r.content?._links?.webui;
        const url = raw.startsWith("/wiki") || raw.startsWith("http") ? raw : `/wiki${raw}`;

        // Score the page against the source using its title + excerpt.
        const pageTokens = tokenize(`${r.title} ${excerpt}`);
        const pageSet = new Set(pageTokens);
        const similarity = jaccardSimilarity(sourceTokens, pageTokens);
        const sharedTerms = [
          ...new Set(sourceTokens.filter((t) => pageSet.has(t))),
        ];

        return {
          title: r.title,
          url,
          excerpt: excerpt || null,
          similarityScore: parseFloat(similarity.toFixed(4)),
          confidence: scoreToConfidence(similarity),
          sharedTerms: sharedTerms.slice(0, 10),
          evidence: buildConfluenceEvidence(sharedTerms),
        };
      })
      // Apply the same minimum threshold used for inferred Jira issues.
      .filter((d) => d.similarityScore >= 0.05)
      // Sort by score descending.
      .sort((a, b) => b.similarityScore - a.similarityScore);

    return { documents, error: null };
  } catch (error) {
    console.log("searchConfluencePages error:", error);
    return {
      documents: [],
      error:
        "Confluence search could not complete due to a network or runtime error.",
    };
  }
};

// Matches a valid Jira issue key after normalisation (trim + toUpperCase).
// Project key: starts with a letter, followed by zero or more letters/digits.
// Issue number: one or more digits.
// Examples: KAN-4, MYAPP-123, CHANGERADAR-10.
const ISSUE_KEY_RE = /^[A-Z][A-Z0-9]*-\d+$/;

export async function analyzeImpact(payload) {
  const issueKey = (payload.issueKey || "").trim().toUpperCase();

  if (!issueKey) {
    return { error: "issueKey is required." };
  }

  if (!ISSUE_KEY_RE.test(issueKey)) {
    return {
      error: `"${issueKey}" is not a valid Jira issue key. Expected format: PROJECT-NUMBER (e.g. KAN-4).`,
    };
  }

  // 1. Fetch the source issue.
  const sourceRaw = await fetchIssue(issueKey);
  if (!sourceRaw) {
    return {
      error: `Issue ${issueKey} could not be retrieved. Check the issue key and your permissions.`,
    };
  }

  const sourceFields = sourceRaw.fields || {};
  const sourceSummary = sourceFields.summary || "";
  const sourceDescription = adfToText(sourceFields.description);
  const sourceText = `${sourceSummary} ${sourceDescription}`;
  const sourceTokens = tokenize(sourceText);

  const sourceIssue = {
    key: sourceRaw.key || issueKey,
    summary: sourceSummary,
    status: sourceFields.status?.name || "Unknown",
    issueType: sourceFields.issuetype?.name || "Unknown",
    description: sourceDescription || null,
  };

  // 2. Collect confirmed linked issue keys from the source issue's issuelinks.
  const confirmedKeys = new Set();
  const rawLinks = sourceFields.issuelinks || [];
  for (const link of rawLinks) {
    const linked = link.inwardIssue || link.outwardIssue;
    if (linked?.key) confirmedKeys.add(linked.key);
  }

  // 3. Search for other Jira issues and Confluence pages in parallel.
  const project = projectKey(issueKey);
  const jql = `project = "${project}" AND issue != "${issueKey}" ORDER BY updated DESC`;
  const [jiraSearchResult, confluenceResult] = await Promise.all([
    searchIssues(jql, payload.maxResults || 20),
    payload.includeConfluence === false
      ? { documents: [], error: null }
      : searchConfluencePages(sourceTokens),
  ]);

  const candidateIssues = jiraSearchResult.issues;

  if (!candidateIssues.length && !confirmedKeys.size) {
    return {
      sourceIssue,
      potentiallyAffectedIssues: [],
      confluenceDocuments: confluenceResult.documents,
      ...(jiraSearchResult.error
        ? { searchError: jiraSearchResult.error }
        : {}),
      ...(confluenceResult.error
        ? { confluenceError: confluenceResult.error }
        : {}),
      summary: `No related Jira issues found. Found ${confluenceResult.documents.length} Confluence document(s).`,
    };
  }

  // 4. Fetch confirmed linked issues that may not have appeared in the JQL results.
  const candidateKeysSeen = new Set(candidateIssues.map((i) => i.key));
  const confirmedFetchPromises = [...confirmedKeys]
    .filter((k) => !candidateKeysSeen.has(k))
    .map((k) => fetchIssue(k));
  const confirmedFetched = (await Promise.all(confirmedFetchPromises)).filter(
    Boolean,
  );

  const allCandidates = [...candidateIssues, ...confirmedFetched];

  // 5. Score each candidate against the source.
  const potentiallyAffectedIssues = [];

  for (const candidate of allCandidates) {
    if (!candidate?.key || candidate.key === issueKey) continue;

    const isConfirmed = confirmedKeys.has(candidate.key);
    const candidateFields = candidate.fields || {};
    const candidateSummary = candidateFields.summary || "";
    const candidateDescription = adfToText(candidateFields.description);
    const candidateText = `${candidateSummary} ${candidateDescription}`;
    const candidateTokens = tokenize(candidateText);
    const candidateSet = new Set(candidateTokens);

    const similarity = jaccardSimilarity(sourceTokens, candidateTokens);

    // For confirmed links always include; for inferred apply a minimum threshold.
    const INFERRED_THRESHOLD = 0.05;
    if (!isConfirmed && similarity < INFERRED_THRESHOLD) continue;

    const sharedTerms = sourceTokens.filter((t) => candidateSet.has(t));
    const uniqueShared = [...new Set(sharedTerms)];

    // Find the specific link type label for confirmed issues.
    let linkTypeLabel = null;
    if (isConfirmed) {
      const matchingLink = rawLinks.find((l) => {
        const linked = l.inwardIssue || l.outwardIssue;
        return linked?.key === candidate.key;
      });
      if (matchingLink) {
        linkTypeLabel = matchingLink.inwardIssue
          ? matchingLink.type?.inward
          : matchingLink.type?.outward;
      }
    }

    potentiallyAffectedIssues.push({
      key: candidate.key,
      summary: candidateSummary,
      status: candidateFields.status?.name || "Unknown",
      issueType: candidateFields.issuetype?.name || "Unknown",
      relationshipType: isConfirmed ? "confirmed" : "inferred",
      linkType: linkTypeLabel || null,
      confidence: isConfirmed ? "High" : scoreToConfidence(similarity),
      similarityScore: parseFloat(similarity.toFixed(4)),
      sharedTerms: uniqueShared.slice(0, 10),
      evidence: isConfirmed
        ? `Explicitly linked in Jira${linkTypeLabel ? ` as "${linkTypeLabel}"` : ""}.`
        : buildReason(uniqueShared),
    });
  }

  // Sort: confirmed first, then by similarity score descending.
  potentiallyAffectedIssues.sort((a, b) => {
    if (
      a.relationshipType === "confirmed" &&
      b.relationshipType !== "confirmed"
    )
      return -1;
    if (
      b.relationshipType === "confirmed" &&
      a.relationshipType !== "confirmed"
    )
      return 1;
    return b.similarityScore - a.similarityScore;
  });

  return {
    sourceIssue,
    potentiallyAffectedIssues,
    confluenceDocuments: confluenceResult.documents,
    ...(jiraSearchResult.error ? { searchError: jiraSearchResult.error } : {}),
    ...(confluenceResult.error
      ? { confluenceError: confluenceResult.error }
      : {}),
    summary:
      `Found ${potentiallyAffectedIssues.length} potentially affected Jira issue(s): ` +
      `${potentiallyAffectedIssues.filter((i) => i.relationshipType === "confirmed").length} confirmed, ` +
      `${potentiallyAffectedIssues.filter((i) => i.relationshipType === "inferred").length} inferred. ` +
      `Found ${confluenceResult.documents.length} related Confluence document(s).`,
  };
}

const addJiraCommentInternal = async (issueId, commentText) => {
  try {
    const bodyData = {
      body: {
        type: "doc",
        version: 1,
        content: [
          {
            type: "paragraph",
            content: [
              {
                text: commentText,
                type: "text",
              },
            ],
          },
        ],
      },
    };
    const response = await api
      .asUser()
      .requestJira(route`/rest/api/3/issue/${issueId}/comment`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bodyData),
      });

    if (response.ok) {
      console.log(`Added comment '${commentText}' to issueId: ${issueId}`);
    } else {
      console.log(
        `Failed to add comment '${commentText}' '${await response.text()}' to issueId: ${issueId}`,
      );
    }
  } catch (error) {
    console.log(error);
  }
};

export async function addComment(payload) {
  const issueId = payload.issueId;
  const comment = payload.comment;

  await addJiraCommentInternal(issueId, comment);
}

export async function fetchComments(payload) {
  const issueId = payload.issueId;
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueId}/comment`, {
      headers: {
        Accept: "application/json",
      },
    });
  return response.json();
}

// ---------------------------------------------------------------------------
// Resolver — exposes analyzeImpact to the UI Kit frontend via invoke()
// ---------------------------------------------------------------------------

/**
 * The Forge Resolver allows the UI Kit frontend to call backend functions
 * via the invoke() bridge method from @forge/bridge.
 *
 * We define a single resolver function 'analyzeImpact' that delegates
 * directly to the existing analyzeImpact export above.  This keeps all
 * analysis logic in one place — no duplication.
 *
 * The resolver key 'analyzeImpact' must match the first argument to
 * invoke('analyzeImpact', ...) in the frontend App.js.
 */
const resolver = new Resolver();

const DEFAULTS = { maxResults: 20, includeConfluence: true };
const loadSettings = async (id) => (await kvs.get(`settings:${id}`)) || DEFAULTS;

resolver.define("analyzeImpact", async ({ payload, context }) => {
  const id = context.accountId;
  let settings = DEFAULTS;
  try {
    settings = await loadSettings(id);
  } catch (e) {
    console.log("settings load failed", e);
  }
  const result = await analyzeImpact({ ...payload, ...settings });
  if (!result.error) {
    try {
      const history = (await kvs.get(`history:${id}`)) || [];
      const entry = {
        id: `${Date.now()}`,
        issueKey: result.sourceIssue.key,
        createdAt: new Date().toISOString(),
        result,
      };
      await kvs.set(`history:${id}`, [entry, ...history].slice(0, 10));
    } catch (e) {
      console.log("history save failed", e);
    }
  }
  return result;
});

resolver.define("getHistory", async ({ context }) =>
  (await kvs.get(`history:${context.accountId}`)) || []);

resolver.define("getSettings", async ({ context }) => loadSettings(context.accountId));

resolver.define("saveSettings", async ({ payload, context }) => {
  const settings = {
    maxResults: Number(payload.maxResults) || 20,
    includeConfluence: payload.includeConfluence !== false,
  };
  await kvs.set(`settings:${context.accountId}`, settings);
  return settings;
});

// Export the resolver handler so the manifest can reference it.
export const handler = resolver.getDefinitions();
