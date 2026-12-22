/**
 * ChangeRadar — The Hidden Impact Detector
 * Forge UI Kit frontend (render: native).
 *
 * Architecture:
 *   - Entry point for the jira:globalPage module. No build step needed;
 *     the Forge CLI bundles this automatically on `forge deploy`.
 *   - Only @forge/react components are used. No raw HTML. No third-party UI.
 *   - React hooks are imported from 'react' (useState, useCallback, useMemo).
 *   - The backend analyzeImpact() function is called via invoke() from
 *     @forge/bridge. All displayed data comes from the live response.
 *   - ForgeReconciler.render() mounts the app — required for render:native.
 *   - useProductContext() provides the correct Jira site URL (not window.location).
 *
 * Key API constraints confirmed from @atlaskit/forge-react-types:
 *   - Box: only backgroundColor, padding*, role, testId, xcss — no border* props
 *   - Link: children must be a plain string; must live inside <Text>
 *   - LoadingButton: use this (not Button) when isLoading is needed
 *   - Textfield: only onChange/onBlur/onFocus — no onKeyDown
 *   - Heading: 'as' accepts h1–h6, div, span
 *   - Text: supports align, color, size, weight, maxLines
 *   - Inline/Stack: 'spread' prop is valid
 */

import React, { useState, useCallback, useMemo } from "react";
import { invoke } from "@forge/bridge";

import ForgeReconciler, {
  Box,
  Inline,
  Stack,
  Text,
  Heading,
  Button,
  LoadingButton,
  Textfield,
  Badge,
  Lozenge,
  SectionMessage,
  SectionMessageAction,
  Spinner,
  Tabs,
  Tab,
  TabList,
  TabPanel,
  Tag,
  TagGroup,
  Link,
  Strong,
  Em,
  Pressable,
  xcss,
  useProductContext,
} from "@forge/react";

// ─── Design token helpers ────────────────────────────────────────────────
// xcss is imported from @forge/react above.
// These style objects are computed once at module level — they are static
// and do not need to be inside a component.

// Card style: surface background with a subtle border radius via xcss.
const cardStyle = xcss({
  borderRadius: "border.radius.100",
});

const cardSelectedStyle = xcss({
  borderRadius: "border.radius.100",
});

const evidenceBoxStyle = xcss({
  borderRadius: "border.radius.050",
});

// ─── Constants ────────────────────────────────────────────────────────────

/**
 * Maps the backend confidence label to a Lozenge appearance.
 * 'removed' → red  — high impact, draws attention.
 * 'inprogress' → blue — medium confidence.
 * 'moved' → purple/grey — low confidence.
 */
const CONFIDENCE_APPEARANCE = {
  High: "removed",
  Medium: "inprogress",
  Low: "moved",
};

/**
 * Maps Jira status names to Lozenge appearances.
 */
const STATUS_APPEARANCE = {
  "In Progress": "inprogress",
  Done: "success",
  "To Do": "default",
  Closed: "success",
  Open: "default",
};

// ─── MetricCard ───────────────────────────────────────────────────────────

/**
 * Compact metric summary card.
 * Displays a large count and a descriptor label beneath it.
 */
function MetricCard({ label, value }) {
  return (
    <Box
      padding="space.300"
      backgroundColor="color.background.neutral"
      xcss={cardStyle}
    >
      <Stack space="space.100" alignInline="center">
        <Heading as="h2">{String(value)}</Heading>
        <Text size="small" color="color.text.subtlest">
          {label}
        </Text>
      </Stack>
    </Box>
  );
}

// ─── IssueRow ─────────────────────────────────────────────────────────────

/**
 * A single row in the Jira issues results list.
 *
 * Shows: issue key (linked), relationship type, confidence, link type,
 * summary, status, issue type, evidence text and shared terminology tags.
 *
 * Note: Link children must be a plain string, so the issue key is passed
 * directly as text. Strong is used outside the Link for bold styling.
 */
function IssueRow({ issue, siteUrl }) {
  const issueUrl = `${siteUrl}/browse/${issue.key}`;
  const isConfirmed = issue.relationshipType === "confirmed";

  return (
    <Box
      padding="space.200"
      backgroundColor="color.background.neutral"
      xcss={cardStyle}
    >
      <Stack space="space.150">
        {/* Top row: issue key link, relationship lozenge, confidence, status */}
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Inline space="space.100" alignBlock="center">
            {/* Link children must be a plain string */}
            <Text>
              <Link href={issueUrl} openNewTab>
                {issue.key}
              </Link>
            </Text>
            <Lozenge appearance={isConfirmed ? "success" : "default"}>
              {isConfirmed ? "Confirmed" : "Inferred"}
            </Lozenge>
            <Lozenge
              appearance={CONFIDENCE_APPEARANCE[issue.confidence] || "default"}
            >
              {issue.confidence}
            </Lozenge>
            {issue.linkType && (
              <Lozenge appearance="inprogress">{issue.linkType}</Lozenge>
            )}
          </Inline>
          <Inline space="space.100" alignBlock="center">
            <Lozenge appearance={STATUS_APPEARANCE[issue.status] || "default"}>
              {issue.status}
            </Lozenge>
            <Text size="small" color="color.text.subtlest">
              {issue.issueType}
            </Text>
          </Inline>
        </Inline>

        {/* Issue summary */}
        <Text>
          <Strong>{issue.summary}</Strong>
        </Text>

        {/* Evidence from the backend */}
        <Text size="small" color="color.text.subtle">
          <Em>{issue.evidence}</Em>
        </Text>

        {/* Shared terminology tags */}
        {issue.sharedTerms && issue.sharedTerms.length > 0 && (
          <TagGroup>
            {issue.sharedTerms.slice(0, 8).map((term) => (
              <Tag key={term} text={term} />
            ))}
          </TagGroup>
        )}
      </Stack>
    </Box>
  );
}

// ─── ConfluenceDocRow ─────────────────────────────────────────────────────

/**
 * A single row in the Confluence documents results list.
 *
 * Shows: page title (linked), confidence, match percentage, evidence,
 * excerpt snippet and shared terminology tags.
 */
function ConfluenceDocRow({ doc, siteUrl }) {
  // Backend returns relative paths like /wiki/spaces/ENG/pages/123.
  // Prepend the site base URL to make them absolute.
  const pageUrl = doc.url
    ? doc.url.startsWith("http")
      ? doc.url
      : `${siteUrl}${doc.url}`
    : null;

  return (
    <Box
      padding="space.200"
      backgroundColor="color.background.neutral"
      xcss={cardStyle}
    >
      <Stack space="space.150">
        {/* Top row: title link, lozenges, match score */}
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Inline space="space.100" alignBlock="center">
            {pageUrl ? (
              <Text>
                <Link href={pageUrl} openNewTab>
                  {doc.title}
                </Link>
              </Text>
            ) : (
              <Text>
                <Strong>{doc.title}</Strong>
              </Text>
            )}
            <Lozenge appearance="moved">Confluence</Lozenge>
            <Lozenge
              appearance={CONFIDENCE_APPEARANCE[doc.confidence] || "default"}
            >
              {doc.confidence}
            </Lozenge>
          </Inline>
          <Text size="small" color="color.text.subtlest">
            {(doc.similarityScore * 100).toFixed(0)}% match
          </Text>
        </Inline>

        {/* Evidence */}
        <Text size="small" color="color.text.subtle">
          <Em>{doc.evidence}</Em>
        </Text>

        {/* Excerpt — truncated to avoid overwhelming the view */}
        {doc.excerpt && (
          <Text size="small" color="color.text.subtlest">
            {doc.excerpt.length > 200
              ? `${doc.excerpt.slice(0, 200)}…`
              : doc.excerpt}
          </Text>
        )}

        {/* Shared terms */}
        {doc.sharedTerms && doc.sharedTerms.length > 0 && (
          <TagGroup>
            {doc.sharedTerms.slice(0, 8).map((term) => (
              <Tag key={term} text={term} />
            ))}
          </TagGroup>
        )}
      </Stack>
    </Box>
  );
}

// ─── NodeDetailPanel ──────────────────────────────────────────────────────

/**
 * Full detail panel for a selected Impact Map node.
 *
 * Shows: title/key (linked), confidence, relationship type, status,
 * link type, evidence box, Confluence excerpt and shared terms.
 */
function NodeDetailPanel({ selectedNode, siteUrl }) {
  if (!selectedNode) return null;

  const { item, type } = selectedNode;
  const isConfluence = type === "confluence";
  const isSource = type === "source";

  const url = isConfluence
    ? item.url
      ? item.url.startsWith("http")
        ? item.url
        : `${siteUrl}${item.url}`
      : null
    : `${siteUrl}/browse/${item.key}`;

  const panelLabel = isConfluence
    ? "Confluence Page"
    : isSource
      ? "Source Issue"
      : "Affected Issue";

  const displayKey = isConfluence ? item.title : item.key;
  const displaySummary = isConfluence ? item.title : item.summary;

  return (
    <Box
      padding="space.300"
      backgroundColor="color.background.selected"
      xcss={cardSelectedStyle}
    >
      <Stack space="space.200">
        {/* Panel heading */}
        <Heading as="h4">{panelLabel}</Heading>

        {/* Title / key with link */}
        <Inline space="space.150" alignBlock="center">
          {url ? (
            <Text>
              <Link href={url} openNewTab>
                {displayKey}
              </Link>
            </Text>
          ) : (
            <Text>
              <Strong>{displayKey}</Strong>
            </Text>
          )}
          {!isSource && item.confidence && (
            <Lozenge
              appearance={CONFIDENCE_APPEARANCE[item.confidence] || "default"}
            >
              {item.confidence} confidence
            </Lozenge>
          )}
          {!isSource && !isConfluence && (
            <Lozenge
              appearance={
                item.relationshipType === "confirmed" ? "success" : "default"
              }
            >
              {item.relationshipType === "confirmed"
                ? "Confirmed dependency"
                : "Inferred risk"}
            </Lozenge>
          )}
        </Inline>

        {/* Summary */}
        {displaySummary && <Text>{displaySummary}</Text>}

        {/* Jira status + type row */}
        {!isConfluence && item.status && (
          <Inline space="space.100" alignBlock="center">
            <Text size="small" color="color.text.subtlest">
              Status:
            </Text>
            <Lozenge appearance={STATUS_APPEARANCE[item.status] || "default"}>
              {item.status}
            </Lozenge>
            <Text size="small" color="color.text.subtlest">
              {item.issueType}
            </Text>
          </Inline>
        )}

        {/* Link type for confirmed Jira links */}
        {!isConfluence && item.linkType && (
          <Inline space="space.100" alignBlock="center">
            <Text size="small" color="color.text.subtlest">
              Link type:
            </Text>
            <Text size="small">
              <Em>{item.linkType}</Em>
            </Text>
          </Inline>
        )}

        {/* Evidence box */}
        {item.evidence && (
          <Box
            padding="space.150"
            backgroundColor="color.background.neutral"
            xcss={evidenceBoxStyle}
          >
            <Stack space="space.050">
              <Text size="small" color="color.text.subtlest">
                Evidence
              </Text>
              <Text size="small">{item.evidence}</Text>
            </Stack>
          </Box>
        )}

        {/* Confluence excerpt */}
        {isConfluence && item.excerpt && (
          <Box
            padding="space.150"
            backgroundColor="color.background.neutral"
            xcss={evidenceBoxStyle}
          >
            <Stack space="space.050">
              <Text size="small" color="color.text.subtlest">
                Excerpt
              </Text>
              <Text size="small" color="color.text.subtle">
                {item.excerpt.length > 300
                  ? `${item.excerpt.slice(0, 300)}…`
                  : item.excerpt}
              </Text>
            </Stack>
          </Box>
        )}

        {/* Shared terms */}
        {item.sharedTerms && item.sharedTerms.length > 0 && (
          <Stack space="space.050">
            <Text size="small" color="color.text.subtlest">
              Shared terminology
            </Text>
            <TagGroup>
              {item.sharedTerms.map((t) => (
                <Tag key={t} text={t} />
              ))}
            </TagGroup>
          </Stack>
        )}

        {/* Open in product link */}
        {url && (
          <Text>
            <Link href={url} openNewTab>
              {isConfluence ? "Open in Confluence" : "Open in Jira"}
            </Link>
          </Text>
        )}
      </Stack>
    </Box>
  );
}

// ─── ImpactMapNode ────────────────────────────────────────────────────────

/**
 * xcss style objects for node types.
 * Each node gets a coloured left-border accent and transition via xcss.
 */
const nodeBaseStyle = xcss({
  borderRadius: "border.radius.100",
  transition: "box-shadow 0.15s ease, background-color 0.1s ease",
  cursor: "pointer",
  borderLeft: "3px solid transparent",
});
const nodeSourceStyle = xcss({
  borderRadius: "border.radius.100",
  transition: "box-shadow 0.15s ease",
  cursor: "pointer",
  borderLeft: "4px solid var(--ds-border-brand)",
  boxShadow: "0 2px 8px var(--ds-shadow-raised)",
});
const nodeConfirmedStyle = xcss({
  borderRadius: "border.radius.100",
  transition: "box-shadow 0.15s ease",
  cursor: "pointer",
  borderLeft: "3px solid var(--ds-border-success)",
});
const nodeInferredStyle = xcss({
  borderRadius: "border.radius.100",
  transition: "box-shadow 0.15s ease",
  cursor: "pointer",
  borderLeft: "3px dashed var(--ds-border-discovery)",
});
const nodeDocStyle = xcss({
  borderRadius: "border.radius.100",
  transition: "box-shadow 0.15s ease",
  cursor: "pointer",
  borderLeft: "3px solid var(--ds-border-warning)",
});
const nodeSelectedStyle = xcss({
  borderRadius: "border.radius.100",
  outline: "2px solid var(--ds-border-focused)",
  outlineOffset: "2px",
  boxShadow: "0 4px 12px var(--ds-shadow-overlay)",
});

/**
 * GraphNode — a Pressable node card for the dependency graph.
 *
 * Uses Pressable (not Button) so there is no button chrome.
 * The left-border colour and style (solid/dashed) encode the relationship type.
 * Hovering highlights the node via local state.
 * Clicking selects the node and opens the detail panel.
 */
function GraphNode({ item, type, isSelected, onSelect }) {
  const [hovered, setHovered] = useState(false);

  const isSource = type === "source";
  const isConfluence = type === "confluence";
  const isConfirmed = item.relationshipType === "confirmed";

  const nodeLabel = isConfluence ? item.title || "Confluence Page" : item.key;
  const rawSubtitle = isConfluence ? item.title : item.summary;
  const subtitle =
    rawSubtitle && rawSubtitle.length > 55
      ? `${rawSubtitle.slice(0, 55)}…`
      : rawSubtitle || "";

  // Choose background colour based on selection/hover state
  let bg = "color.background.neutral";
  if (isSelected) bg = "color.background.selected";
  else if (hovered) bg = "color.background.neutral.hovered";
  else if (isSource) bg = "color.background.brand.subtlest";

  // Pick the xcss border-accent style
  const accentStyle = isSource
    ? nodeSourceStyle
    : isConfirmed
      ? nodeConfirmedStyle
      : isConfluence
        ? nodeDocStyle
        : nodeInferredStyle;

  return (
    <Pressable
      backgroundColor={bg}
      padding="space.150"
      xcss={[accentStyle, isSelected ? nodeSelectedStyle : nodeBaseStyle]}
      onClick={() => onSelect(isSelected ? null : { item, type })}
    >
      <Stack space="space.075">
        {/* Node header row */}
        <Inline space="space.075" alignBlock="center" spread="space-between">
          <Text
            size="small"
            color={isSelected ? "color.text.selected" : "color.text"}
          >
            <Strong>{nodeLabel}</Strong>
          </Text>
          <Inline space="space.050" alignBlock="center">
            {isSource && <Lozenge appearance="inprogress">Source</Lozenge>}
            {!isSource && !isConfluence && (
              <Lozenge appearance={isConfirmed ? "success" : "default"}>
                {isConfirmed ? "Confirmed" : "Inferred"}
              </Lozenge>
            )}
            {isConfluence && <Lozenge appearance="moved">Doc</Lozenge>}
            {!isSource && item.confidence && (
              <Lozenge
                appearance={
                  item.confidence === "High"
                    ? "removed"
                    : item.confidence === "Medium"
                      ? "inprogress"
                      : "moved"
                }
              >
                {item.confidence}
              </Lozenge>
            )}
          </Inline>
        </Inline>
        {/* Subtitle */}
        {subtitle ? (
          <Text size="small" color="color.text.subtlest">
            {subtitle}
          </Text>
        ) : null}
        {/* Score for non-source, non-confirmed nodes */}
        {!isSource && !isConfirmed && item.similarityScore !== undefined && (
          <Text size="small" color="color.text.subtlest">
            {(item.similarityScore * 100).toFixed(0)}% match
          </Text>
        )}
      </Stack>
    </Pressable>
  );
}

// ─── Edge ────────────────────────────────────────────────────────────────

/**
 * Visual edge connector between source and dependent nodes.
 * Solid line for confirmed, dashed for inferred/docs.
 */
function Edge({ type }) {
  const isConfirmed = type === "confirmed";
  const isDoc = type === "doc";
  const char = isConfirmed ? "━━━━━━━━━" : "╌╌╌╌╌╌╌╌╌";
  const color = isConfirmed
    ? "color.text.success"
    : isDoc
      ? "color.text.warning"
      : "color.text.discovery";
  return (
    <Box padding="space.0">
      <Text color={color} align="center" size="small">
        {char}
      </Text>
    </Box>
  );
}

// ─── ImpactMap ────────────────────────────────────────────────────────────

/**
 * Interactive dependency graph for ChangeRadar.
 *
 * Layout — three vertical lanes rendered side-by-side:
 *   Left lane:   confirmed dependencies (solid green left-border, ━ edges)
 *   Centre lane: source issue (brand-coloured, elevated)
 *   Right lane:  inferred risks + Confluence docs (dashed edges)
 *
 * Features:
 *   - Zoom: Range slider scales the graph container via CSS transform
 *   - Fit-to-screen: resets scale to 1.0
 *   - Filters: hide/show node groups
 *   - Node selection: clicking a node opens NodeDetailPanel in a sidebar
 *   - Edge encoding: ━ solid = confirmed, ╌ dashed = inferred, ┄ doc
 *   - Hover: background lightens on hover via Pressable state
 *   - All data comes from the backend analyzeImpact() response
 *
 * UI Kit constraint note:
 *   Forge render:native does not support canvas, SVG, or D3. This graph is
 *   built entirely from @forge/react Pressable, Box, Inline, Stack and xcss.
 *   Edge lines are Unicode box-drawing characters in Text components.
 *   CSS transform via xcss provides scale zoom on the graph container.
 */
function ImpactMap({ result, siteUrl }) {
  const [selectedNode, setSelectedNode] = useState(null);
  const [filter, setFilter] = useState("all");
  const [zoom, setZoom] = useState(100); // percentage 50–150

  const {
    sourceIssue,
    potentiallyAffectedIssues = [],
    confluenceDocuments = [],
  } = result;

  const confirmed = potentiallyAffectedIssues.filter(
    (i) => i.relationshipType === "confirmed",
  );
  const inferred = potentiallyAffectedIssues.filter(
    (i) => i.relationshipType === "inferred",
  );

  const showConfirmed = filter === "all" || filter === "confirmed";
  const showInferred = filter === "all" || filter === "inferred";
  const showDocs = filter === "all" || filter === "docs";
  const totalNodes =
    1 + potentiallyAffectedIssues.length + confluenceDocuments.length;

  // Build visible node lists respecting the active filter
  const visibleConfirmed = showConfirmed ? confirmed : [];
  const visibleInferred = showInferred ? inferred : [];
  const visibleDocs = showDocs ? confluenceDocuments : [];

  const hasLeft = visibleConfirmed.length > 0;
  const hasRight = visibleInferred.length > 0 || visibleDocs.length > 0;

  // xcss transform for zoom — applied to the graph canvas container
  const graphScale = zoom / 100;
  const graphContainerStyle = xcss({
    transform: `scale(${graphScale})`,
    transformOrigin: "top center",
    transition: "transform 0.2s ease",
  });

  return (
    <Stack space="space.300">
      {/* ── Toolbar ─────────────────────────────────────────────── */}
      <Inline space="space.150" alignBlock="center" spread="space-between">
        {/* Left: title + node count */}
        <Stack space="space.025">
          <Heading as="h3">Dependency Graph</Heading>
          <Text size="small" color="color.text.subtle">
            {totalNodes} node{totalNodes !== 1 ? "s" : ""}
            {selectedNode
              ? " — click node to deselect"
              : " — click any node to inspect"}
          </Text>
        </Stack>

        {/* Right: zoom + filter controls */}
        <Inline space="space.200" alignBlock="center">
          {/* Zoom controls */}
          <Inline space="space.100" alignBlock="center">
            <Text size="small" color="color.text.subtlest">
              Zoom
            </Text>
            <Button
              appearance="subtle"
              spacing="compact"
              isDisabled={zoom <= 50}
              onClick={() => setZoom((z) => Math.max(50, z - 10))}
            >
              −
            </Button>
            <Text size="small" color="color.text.subtle">
              {zoom}%
            </Text>
            <Button
              appearance="subtle"
              spacing="compact"
              isDisabled={zoom >= 150}
              onClick={() => setZoom((z) => Math.min(150, z + 10))}
            >
              +
            </Button>
            <Button
              appearance="subtle"
              spacing="compact"
              onClick={() => setZoom(100)}
            >
              Fit
            </Button>
          </Inline>

          {/* Filter buttons */}
          <Inline space="space.075" alignBlock="center">
            <Button
              appearance={filter === "all" ? "primary" : "subtle"}
              spacing="compact"
              onClick={() => setFilter("all")}
            >
              All
            </Button>
            <Button
              appearance={filter === "confirmed" ? "primary" : "subtle"}
              spacing="compact"
              onClick={() => setFilter("confirmed")}
            >
              Confirmed {confirmed.length > 0 && `(${confirmed.length})`}
            </Button>
            <Button
              appearance={filter === "inferred" ? "primary" : "subtle"}
              spacing="compact"
              onClick={() => setFilter("inferred")}
            >
              Inferred {inferred.length > 0 && `(${inferred.length})`}
            </Button>
            <Button
              appearance={filter === "docs" ? "primary" : "subtle"}
              spacing="compact"
              onClick={() => setFilter("docs")}
            >
              Docs{" "}
              {confluenceDocuments.length > 0 &&
                `(${confluenceDocuments.length})`}
            </Button>
          </Inline>
        </Inline>
      </Inline>

      {/* ── Legend ──────────────────────────────────────────────── */}
      <Inline space="space.200" alignBlock="center">
        <Text size="small" color="color.text.subtlest">
          Legend:
        </Text>
        <Inline space="space.075" alignBlock="center">
          <Text size="small" color="color.text.brand">
            ▌
          </Text>
          <Lozenge appearance="inprogress">Source</Lozenge>
        </Inline>
        <Inline space="space.075" alignBlock="center">
          <Text size="small" color="color.text.success">
            ━
          </Text>
          <Lozenge appearance="success">Confirmed</Lozenge>
          <Text size="small" color="color.text.subtlest">
            explicit Jira link
          </Text>
        </Inline>
        <Inline space="space.075" alignBlock="center">
          <Text size="small" color="color.text.discovery">
            ╌
          </Text>
          <Lozenge appearance="default">Inferred</Lozenge>
          <Text size="small" color="color.text.subtlest">
            term overlap
          </Text>
        </Inline>
        <Inline space="space.075" alignBlock="center">
          <Text size="small" color="color.text.warning">
            ┄
          </Text>
          <Lozenge appearance="moved">Doc</Lozenge>
          <Text size="small" color="color.text.subtlest">
            Confluence page
          </Text>
        </Inline>
      </Inline>

      {/* ── Graph canvas (zoomable) + detail sidebar ─────────────── */}
      <Inline space="space.300" alignBlock="start">
        {/* Graph canvas */}
        <Box xcss={graphContainerStyle}>
          <Stack space="space.0">
            {/* ─ Three-lane graph layout ─────────────────────────── */}
            <Inline space="space.200" alignBlock="start">
              {/* LEFT LANE — confirmed dependencies */}
              {hasLeft && (
                <Stack space="space.150">
                  <Box
                    padding="space.100"
                    backgroundColor="color.background.success.subtler"
                    xcss={cardStyle}
                  >
                    <Text size="small" color="color.text.success">
                      <Strong>━ CONFIRMED ({visibleConfirmed.length})</Strong>
                    </Text>
                  </Box>
                  {visibleConfirmed.map((issue) => (
                    <Stack key={issue.key} space="space.050">
                      <GraphNode
                        item={issue}
                        type="confirmed"
                        isSelected={
                          selectedNode?.type === "confirmed" &&
                          selectedNode?.item?.key === issue.key
                        }
                        onSelect={setSelectedNode}
                      />
                      <Edge type="confirmed" />
                    </Stack>
                  ))}
                </Stack>
              )}

              {/* CENTRE LANE — source node */}
              <Stack space="space.150" alignInline="center">
                <Box
                  padding="space.100"
                  backgroundColor="color.background.brand.subtlest"
                  xcss={cardStyle}
                >
                  <Text size="small" color="color.text.brand">
                    <Strong>⚡ SOURCE</Strong>
                  </Text>
                </Box>
                <GraphNode
                  item={sourceIssue}
                  type="source"
                  isSelected={selectedNode?.type === "source"}
                  onSelect={setSelectedNode}
                />

                {/* Connector branching downward */}
                {(hasLeft || hasRight) && (
                  <Box padding="space.050">
                    <Text color="color.text.subtlest" align="center">
                      {hasLeft && hasRight
                        ? "┌─────────┬─────────┐"
                        : hasLeft
                          ? "┌─────────┘"
                          : "└─────────┐"}
                    </Text>
                  </Box>
                )}
              </Stack>

              {/* RIGHT LANE — inferred risks + Confluence docs */}
              {hasRight && (
                <Stack space="space.150">
                  {visibleInferred.length > 0 && (
                    <Box
                      padding="space.100"
                      backgroundColor="color.background.discovery.subtler"
                      xcss={cardStyle}
                    >
                      <Text size="small" color="color.text.discovery">
                        <Strong>╌ INFERRED ({visibleInferred.length})</Strong>
                      </Text>
                    </Box>
                  )}
                  {visibleInferred.map((issue) => (
                    <Stack key={issue.key} space="space.050">
                      <GraphNode
                        item={issue}
                        type="inferred"
                        isSelected={
                          selectedNode?.type === "inferred" &&
                          selectedNode?.item?.key === issue.key
                        }
                        onSelect={setSelectedNode}
                      />
                      <Edge type="inferred" />
                    </Stack>
                  ))}

                  {visibleDocs.length > 0 && (
                    <Box
                      padding="space.100"
                      backgroundColor="color.background.warning.subtler"
                      xcss={cardStyle}
                    >
                      <Text size="small" color="color.text.warning">
                        <Strong>📄 DOCS ({visibleDocs.length})</Strong>
                      </Text>
                    </Box>
                  )}
                  {visibleDocs.map((doc, idx) => (
                    <Stack key={doc.url || idx} space="space.050">
                      <GraphNode
                        item={doc}
                        type="confluence"
                        isSelected={
                          selectedNode?.type === "confluence" &&
                          selectedNode?.item === doc
                        }
                        onSelect={setSelectedNode}
                      />
                      <Edge type="doc" />
                    </Stack>
                  ))}
                </Stack>
              )}
            </Inline>
          </Stack>
        </Box>

        {/* DETAIL SIDEBAR — shown when a node is selected */}
        {selectedNode && (
          <Box
            padding="space.0"
            xcss={xcss({
              minWidth: "280px",
              maxWidth: "340px",
              flexShrink: "0",
            })}
          >
            <Stack space="space.150">
              <Inline
                space="space.100"
                alignBlock="center"
                spread="space-between"
              >
                <Text size="small" color="color.text.subtlest">
                  NODE DETAILS
                </Text>
                <Button
                  appearance="subtle"
                  spacing="compact"
                  onClick={() => setSelectedNode(null)}
                >
                  ✕ Close
                </Button>
              </Inline>
              <NodeDetailPanel selectedNode={selectedNode} siteUrl={siteUrl} />
            </Stack>
          </Box>
        )}
      </Inline>

      {/* ── Empty state when filter has no results ───────────────── */}
      {filter !== "all" &&
        ((filter === "confirmed" && confirmed.length === 0) ||
          (filter === "inferred" && inferred.length === 0) ||
          (filter === "docs" && confluenceDocuments.length === 0)) && (
          <Box
            padding="space.300"
            backgroundColor="color.background.neutral"
            xcss={cardStyle}
          >
            <Text color="color.text.subtlest" align="center">
              No {filter} items for this issue.
            </Text>
          </Box>
        )}
    </Stack>
  );
}

// ─── AnalysisResults ──────────────────────────────────────────────────────

/**
 * Full results view, rendered after a successful backend response.
 *
 * Layout:
 *   1. Source issue banner (key, summary, status, description)
 *   2. Four metric cards
 *   3. Summary banner (backend-generated text)
 *   4. Tabs: Dependency Map | Jira Issues | Confluence Docs
 */
function AnalysisResults({ result, siteUrl }) {
  const {
    sourceIssue,
    potentiallyAffectedIssues = [],
    confluenceDocuments = [],
    summary,
    confluenceError,
    searchError,
  } = result;

  const confirmed = potentiallyAffectedIssues.filter(
    (i) => i.relationshipType === "confirmed",
  );
  const inferred = potentiallyAffectedIssues.filter(
    (i) => i.relationshipType === "inferred",
  );
  // Potential risks = High or Medium confidence inferred issues
  const risks = potentiallyAffectedIssues.filter(
    (i) => i.confidence === "High" || i.confidence === "Medium",
  );

  return (
    <Stack space="space.400">
      {/* ── Source issue banner ─────────────────────────────────── */}
      <Box
        padding="space.300"
        backgroundColor="color.background.selected"
        xcss={cardStyle}
      >
        <Stack space="space.150">
          <Inline space="space.150" alignBlock="center" spread="space-between">
            <Heading as="h3">
              {sourceIssue.key}: {sourceIssue.summary}
            </Heading>
            <Inline space="space.100" alignBlock="center">
              <Lozenge
                appearance={STATUS_APPEARANCE[sourceIssue.status] || "default"}
              >
                {sourceIssue.status}
              </Lozenge>
              <Lozenge appearance="inprogress">{sourceIssue.issueType}</Lozenge>
            </Inline>
          </Inline>
          {sourceIssue.description && (
            <Text size="small" color="color.text.subtle">
              {sourceIssue.description.length > 200
                ? `${sourceIssue.description.slice(0, 200)}…`
                : sourceIssue.description}
            </Text>
          )}
        </Stack>
      </Box>

      {/* ── Metric cards ────────────────────────────────────────── */}
      <Inline space="space.200">
        <MetricCard
          label="Affected Issues"
          value={potentiallyAffectedIssues.length}
        />
        <MetricCard label="Confirmed Dependencies" value={confirmed.length} />
        <MetricCard label="Potential Risks" value={risks.length} />
        <MetricCard
          label="Confluence Documents"
          value={confluenceDocuments.length}
        />
      </Inline>

      {/* ── Summary banner from backend ─────────────────────────── */}
      <SectionMessage appearance="information" title="Analysis complete">
        <Text>{summary}</Text>
        {searchError && <Text>Jira search: {searchError}</Text>}
        {confluenceError && <Text>Confluence: {confluenceError}</Text>}
      </SectionMessage>

      {/* ── Tabbed results ──────────────────────────────────────── */}
      <Tabs id="results-tabs">
        <TabList>
          <Tab>Dependency Graph</Tab>
          <Tab>Jira Issues ({potentiallyAffectedIssues.length})</Tab>
          <Tab>Confluence ({confluenceDocuments.length})</Tab>
        </TabList>

        {/* Tab 1 — Dependency Map */}
        <TabPanel>
          <Box padding="space.300">
            <ImpactMap result={result} siteUrl={siteUrl} />
          </Box>
        </TabPanel>

        {/* Tab 2 — Jira Issues */}
        <TabPanel>
          <Box padding="space.300">
            <Stack space="space.300">
              {confirmed.length > 0 && (
                <Stack space="space.150">
                  <Inline space="space.100" alignBlock="center">
                    <Heading as="h4">Confirmed Dependencies</Heading>
                    <Badge appearance="primary">{confirmed.length}</Badge>
                  </Inline>
                  <Text size="small" color="color.text.subtle">
                    These issues have explicit Jira issue links to{" "}
                    {sourceIssue.key}.
                  </Text>
                  {confirmed.map((issue) => (
                    <IssueRow key={issue.key} issue={issue} siteUrl={siteUrl} />
                  ))}
                </Stack>
              )}

              {inferred.length > 0 && (
                <Stack space="space.150">
                  <Inline space="space.100" alignBlock="center">
                    <Heading as="h4">Inferred Risks</Heading>
                    <Badge>{inferred.length}</Badge>
                  </Inline>
                  <Text size="small" color="color.text.subtle">
                    These issues share terminology with {sourceIssue.key} and
                    may be affected. Relationships are inferred from term
                    overlap — not confirmed by Jira links.
                  </Text>
                  {inferred.map((issue) => (
                    <IssueRow key={issue.key} issue={issue} siteUrl={siteUrl} />
                  ))}
                </Stack>
              )}

              {potentiallyAffectedIssues.length === 0 && (
                <Box
                  padding="space.300"
                  backgroundColor="color.background.neutral"
                  xcss={cardStyle}
                >
                  <Stack space="space.100" alignInline="center">
                    {searchError ? (
                      <>
                        <Text color="color.text.subtlest">
                          Jira search did not complete.
                        </Text>
                        <Text size="small" color="color.text.subtlest">
                          {searchError}
                        </Text>
                      </>
                    ) : (
                      <>
                        <Text color="color.text.subtlest">
                          No related Jira issues found.
                        </Text>
                        <Text size="small" color="color.text.subtlest">
                          This issue has no explicit links and no overlapping
                          terminology with other open issues in the project.
                        </Text>
                      </>
                    )}
                  </Stack>
                </Box>
              )}
            </Stack>
          </Box>
        </TabPanel>

        {/* Tab 3 — Confluence Docs */}
        <TabPanel>
          <Box padding="space.300">
            <Stack space="space.200">
              {confluenceError && (
                <SectionMessage
                  appearance="warning"
                  title="Confluence unavailable"
                >
                  <Text>{confluenceError}</Text>
                </SectionMessage>
              )}

              {confluenceDocuments.length > 0 && (
                <Stack space="space.150">
                  <Inline space="space.100" alignBlock="center">
                    <Heading as="h4">Related Confluence Pages</Heading>
                    <Badge>{confluenceDocuments.length}</Badge>
                  </Inline>
                  <Text size="small" color="color.text.subtle">
                    Pages found by searching Confluence for terminology from{" "}
                    {sourceIssue.key}. Matches are based on term overlap —
                    confirm relevance manually.
                  </Text>
                  {confluenceDocuments.map((doc, idx) => (
                    <ConfluenceDocRow
                      key={doc.url || idx}
                      doc={doc}
                      siteUrl={siteUrl}
                    />
                  ))}
                </Stack>
              )}

              {!confluenceError && confluenceDocuments.length === 0 && (
                <Box
                  padding="space.300"
                  backgroundColor="color.background.neutral"
                  xcss={cardStyle}
                >
                  <Stack space="space.100" alignInline="center">
                    <Text color="color.text.subtlest">
                      No related Confluence pages found.
                    </Text>
                    <Text size="small" color="color.text.subtlest">
                      No pages matched the terminology from this issue.
                    </Text>
                  </Stack>
                </Box>
              )}
            </Stack>
          </Box>
        </TabPanel>
      </Tabs>
    </Stack>
  );
}

// ─── Sidebar navigation ───────────────────────────────────────────────────
// The five sections that appear in the left nav.
// 'impact' is the primary working section; the others are stubs that
// provide structure and can be filled out in future iterations.
const NAV_SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "impact", label: "Impact Analysis" },
  { id: "map", label: "Dependency Graph" },
  { id: "history", label: "History" },
  { id: "settings", label: "Settings" },
];

// ─── App (root) ───────────────────────────────────────────────────────────

/**
 * Root component for the ChangeRadar global page.
 *
 * State machine (analysis):
 *   idle    → no analysis started; show input + hint
 *   loading → analysis in flight; show spinner
 *   result  → analysis complete; show AnalysisResults
 *   error   → analysis or validation failed; show error message
 *
 * siteUrl comes from useProductContext(), which returns the actual Jira
 * site base URL (e.g. https://changeradar-dev.atlassian.net).
 * window.location is NOT used because Forge UI Kit runs in an iframe whose
 * host is the Forge CDN, not the customer's Atlassian site.
 */
function App() {
  // ── Sidebar nav ──────────────────────────────────────────────────────
  const [activeSection, setActiveSection] = useState("impact");

  // ── Analysis state ───────────────────────────────────────────────────
  const [issueKey, setIssueKey] = useState("");
  const [status, setStatus] = useState("idle");
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [history, setHistory] = useState([]);
  const [settings, setSettings] = useState(null);
  const [note, setNote] = useState("");

  const openSection = async (id) => {
    setActiveSection(id);
    setNote("");
    try {
      if (id === "history") setHistory(await invoke("getHistory"));
      if (id === "settings") setSettings(await invoke("getSettings"));
    } catch (e) {
      setNote(`Could not load: ${e.message}`);
    }
  };

  const save = async () => {
    try {
      setSettings(await invoke("saveSettings", settings));
      setNote("Settings saved.");
    } catch (e) {
      setNote(`Could not save: ${e.message}`);
    }
  };

  const changes = (entry, index) => {
    const old = history.slice(index + 1).find((h) => h.issueKey === entry.issueKey);
    if (!old) return "First saved analysis for this issue.";
    const names = (r) => [
      ...r.potentiallyAffectedIssues.map((i) => i.key),
      ...r.confluenceDocuments.map((d) => d.title),
    ];
    const now = names(entry.result);
    const before = names(old.result);
    const added = now.filter((x) => !before.includes(x));
    const removed = before.filter((x) => !now.includes(x));
    return `Added: ${added.join(", ") || "none"}. Removed: ${removed.join(", ") || "none"}.`;
  };

  // ── Site URL from Forge context ───────────────────────────────────────
  // useProductContext() is provided by @forge/react and returns FullContext,
  // which contains siteUrl (the Jira site, e.g. https://example.atlassian.net).
  // It may return undefined on first render while the context initialises.
  const context = useProductContext();
  const siteUrl = useMemo(() => context?.siteUrl ?? "", [context?.siteUrl]);

  /**
   * Submit the issue key to the backend resolver.
   * invoke('analyzeImpact', ...) calls the resolver defined at the bottom of
   * src/index.js, which delegates to the existing analyzeImpact() function.
   * No backend logic is duplicated here.
   */
  const handleAnalyse = useCallback(async () => {
    const trimmedKey = issueKey.trim().toUpperCase();
    if (!trimmedKey) return;

    setStatus("loading");
    setResult(null);
    setErrorMsg("");

    try {
      // 'analyzeImpact' must match the resolver.define() key in src/index.js.
      const data = await invoke("analyzeImpact", { issueKey: trimmedKey });

      if (data?.error) {
        setStatus("error");
        setErrorMsg(data.error);
        return;
      }

      setResult(data);
      setStatus("result");
      // Switch to the dependency map tab automatically on success.
      setActiveSection("map");
    } catch (err) {
      setStatus("error");
      setErrorMsg(
        err?.message || "An unexpected error occurred. Please try again.",
      );
    }
  }, [issueKey]);

  const handleReset = useCallback(() => {
    setStatus("idle");
    setResult(null);
    setErrorMsg("");
    setActiveSection("impact");
  }, []);

  // ── Render helpers ────────────────────────────────────────────────────

  /** Overview stub — brief product description */
  const renderOverview = () => (
    <Stack space="space.400">
      <Stack space="space.100">
        <Heading as="h2">Overview</Heading>
        <Text color="color.text.subtle">
          ChangeRadar scans your Jira project and Confluence space to surface
          hidden downstream impact before a change breaks something.
        </Text>
      </Stack>
      <Box
        padding="space.300"
        backgroundColor="color.background.neutral"
        xcss={cardStyle}
      >
        <Stack space="space.200">
          <Heading as="h4">How it works</Heading>
          <Text size="small" color="color.text.subtle">
            1. Enter a Jira issue key in Impact Analysis.
          </Text>
          <Text size="small" color="color.text.subtle">
            2. ChangeRadar fetches the issue and searches the project using JQL.
          </Text>
          <Text size="small" color="color.text.subtle">
            3. Each related issue is scored using Jaccard token-overlap
            similarity.
          </Text>
          <Text size="small" color="color.text.subtle">
            4. Confluence pages are searched for matching terminology.
          </Text>
          <Text size="small" color="color.text.subtle">
            5. Results are grouped into confirmed dependencies and inferred
            risks.
          </Text>
        </Stack>
      </Box>
      <Box
        padding="space.300"
        backgroundColor="color.background.neutral"
        xcss={cardStyle}
      >
        <Stack space="space.100">
          <Heading as="h4">Relationship types</Heading>
          <Inline space="space.200" alignBlock="center">
            <Lozenge appearance="success">Confirmed</Lozenge>
            <Text size="small" color="color.text.subtle">
              Explicit issue link in Jira
            </Text>
          </Inline>
          <Inline space="space.200" alignBlock="center">
            <Lozenge appearance="default">Inferred</Lozenge>
            <Text size="small" color="color.text.subtle">
              Shared terminology — not a Jira link
            </Text>
          </Inline>
          <Inline space="space.200" alignBlock="center">
            <Lozenge appearance="moved">Doc</Lozenge>
            <Text size="small" color="color.text.subtle">
              Confluence page with matching terms
            </Text>
          </Inline>
        </Stack>
      </Box>
      <Button appearance="primary" onClick={() => setActiveSection("impact")}>
        Start analysis
      </Button>
    </Stack>
  );

  /** Impact Analysis — the core input + results view */
  const renderImpact = () => (
    <Stack space="space.400">
      <Stack space="space.100">
        <Heading as="h2">Impact Analysis</Heading>
        <Text color="color.text.subtle">
          Identify which issues and Confluence pages may be affected by a
          change.
        </Text>
      </Stack>

      {/* Issue input panel */}
      <Box
        padding="space.300"
        backgroundColor="color.background.neutral"
        xcss={cardStyle}
      >
        <Stack space="space.200">
          <Heading as="h4">Analyse a Jira Issue</Heading>
          <Text size="small" color="color.text.subtle">
            Enter a Jira issue key to discover which other issues and Confluence
            pages may be affected by changes to it.
          </Text>
          <Inline space="space.150" alignBlock="end">
            <Box>
              <Stack space="space.050">
                <Text size="small" color="color.text.subtlest">
                  Issue Key
                </Text>
                {/*
                  Textfield accepts: onChange, onBlur, onFocus.
                  onKeyDown is NOT a valid prop in Forge UI Kit.
                */}
                <Textfield
                  name="issueKey"
                  placeholder="e.g. KAN-4"
                  value={issueKey}
                  onChange={(e) => setIssueKey(e.target.value)}
                  isDisabled={status === "loading"}
                  width="medium"
                />
              </Stack>
            </Box>
            {/*
              LoadingButton is used because Button does not have an isLoading prop.
            */}
            <LoadingButton
              appearance="primary"
              isLoading={status === "loading"}
              isDisabled={!issueKey.trim() || status === "loading"}
              onClick={handleAnalyse}
            >
              Analyse Impact
            </LoadingButton>
            {(status === "result" || status === "error") && (
              <Button appearance="subtle" onClick={handleReset}>
                New search
              </Button>
            )}
          </Inline>
        </Stack>
      </Box>

      {/* Loading state */}
      {status === "loading" && (
        <Box padding="space.400">
          <Stack space="space.200" alignInline="center">
            <Spinner size="large" label="Analysing impact…" />
            <Text color="color.text.subtle">
              Fetching issue details, searching related issues and scanning
              Confluence…
            </Text>
          </Stack>
        </Box>
      )}

      {/* Error state */}
      {status === "error" && (
        <SectionMessage appearance="error" title="Analysis failed">
          <Text>{errorMsg}</Text>
          <SectionMessageAction onClick={handleReset}>
            Try again
          </SectionMessageAction>
        </SectionMessage>
      )}

      {/* Idle hint */}
      {status === "idle" && (
        <Box
          padding="space.400"
          backgroundColor="color.background.neutral"
          xcss={cardStyle}
        >
          <Stack space="space.150" alignInline="center">
            <Text color="color.text.subtlest">
              Enter a Jira issue key above and click Analyse Impact to begin.
            </Text>
            <Text size="small" color="color.text.subtlest">
              ChangeRadar identifies confirmed Jira dependencies and infers
              related issues using term-overlap analysis. Confluence pages
              containing relevant terminology are also surfaced.
            </Text>
          </Stack>
        </Box>
      )}

      {/* Results */}
      {status === "result" && result && (
        <AnalysisResults result={result} siteUrl={siteUrl} />
      )}
    </Stack>
  );

  /** Dependency Map — shows the map view when a result is available */
  const renderMap = () => {
    if (!result) {
      return (
        <Stack space="space.300">
          <Heading as="h2">Dependency Map</Heading>
          <Box
            padding="space.400"
            backgroundColor="color.background.neutral"
            xcss={cardStyle}
          >
            <Stack space="space.150" alignInline="center">
              <Text color="color.text.subtlest">No analysis loaded yet.</Text>
              <Text size="small" color="color.text.subtlest">
                Run an Impact Analysis first to populate the dependency map.
              </Text>
              <Button
                appearance="primary"
                onClick={() => setActiveSection("impact")}
              >
                Go to Impact Analysis
              </Button>
            </Stack>
          </Box>
        </Stack>
      );
    }
    return (
      <Stack space="space.300">
        <Heading as="h2">Dependency Map</Heading>
        <Text color="color.text.subtle">
          Showing results for <Strong>{result.sourceIssue?.key}</Strong>
        </Text>
        <ImpactMap result={result} siteUrl={siteUrl} />
      </Stack>
    );
  };

  const renderHistory = () => (
    <Stack space="space.300">
      <Heading as="h2">History</Heading>
      {note && <Text>{note}</Text>}
      {history.length === 0 && <Text>No saved analyses yet.</Text>}
      {history.map((entry, index) => (
        <Stack key={entry.id} space="space.050">
          <Text>
            <Strong>{entry.issueKey}</Strong> {new Date(entry.createdAt).toLocaleString()}
          </Text>
          <Text>{changes(entry, index)}</Text>
          <Button
            onClick={() => {
              setResult(entry.result);
              setStatus("result");
              setActiveSection("impact");
            }}
          >
            Open report
          </Button>
        </Stack>
      ))}
    </Stack>
  );

  const renderSettings = () => (
    <Stack space="space.300">
      <Heading as="h2">Settings</Heading>
      {note && <Text>{note}</Text>}
      {settings && (
        <Stack space="space.200">
          <Text>Jira issues to scan: {settings.maxResults}</Text>
          <Inline space="space.100">
            {[10, 20, 50].map((n) => (
              <Button
                key={n}
                appearance={settings.maxResults === n ? "primary" : "default"}
                onClick={() => setSettings({ ...settings, maxResults: n })}
              >
                {n}
              </Button>
            ))}
          </Inline>
          <Button
            onClick={() =>
              setSettings({ ...settings, includeConfluence: !settings.includeConfluence })
            }
          >
            Confluence search: {settings.includeConfluence ? "On" : "Off"}
          </Button>
          <Button appearance="primary" onClick={save}>Save</Button>
        </Stack>
      )}
    </Stack>
  );

  const renderSection = () => {
    switch (activeSection) {
      case "overview":
        return renderOverview();
      case "impact":
        return renderImpact();
      case "map":
        return renderMap();
      case "history":
        return renderHistory();
      case "settings":
        return renderSettings();
      default:
        return renderImpact();
    }
  };

  return (
    <Box padding="space.400">
      <Stack space="space.400">
        {/* ── App header ────────────────────────────────────────── */}
        <Inline space="space.200" alignBlock="center" spread="space-between">
          <Stack space="space.050">
            <Heading as="h1">ChangeRadar</Heading>
            <Text color="color.text.subtle">
              Know what a change will break before it breaks.
            </Text>
          </Stack>
          {result && (
            <Lozenge appearance="success">
              Last: {result.sourceIssue?.key}
            </Lozenge>
          )}
        </Inline>

        {/* ── Sidebar nav + content layout ─────────────────────── */}
        <Inline space="space.400" alignBlock="start">
          {/* Sidebar */}
          <Box
            padding="space.200"
            backgroundColor="color.background.neutral"
            xcss={cardStyle}
          >
            <Stack space="space.100">
              <Text size="small" color="color.text.subtlest">
                NAVIGATION
              </Text>
              {NAV_SECTIONS.map(({ id, label }) => (
                <Button
                  key={id}
                  appearance={activeSection === id ? "primary" : "subtle"}
                  spacing="compact"
                  shouldFitContainer
                  onClick={() => openSection(id)}
                >
                  {label}
                </Button>
              ))}
            </Stack>
          </Box>

          {/* Main content */}
          <Box padding="space.0">{renderSection()}</Box>
        </Inline>
      </Stack>
    </Box>
  );
}

// ─── Mount ────────────────────────────────────────────────────────────────
// ForgeReconciler.render() is REQUIRED for Forge UI Kit render:native apps.
// Without this call the component tree is never submitted to Forge's
// custom reconciler and nothing appears in Jira.
ForgeReconciler.render(<App />);
