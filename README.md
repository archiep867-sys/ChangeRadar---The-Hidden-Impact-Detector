ChangeRadar — The Hidden Impact Detector

Know what a change will break before it breaks.

ChangeRadar helps teams understand the impact of a Jira change before it creates problems elsewhere.

A Jira issue rarely exists on its own. It can be linked to other issues, share dependencies with ongoing work, or relate to documentation in Confluence. ChangeRadar brings this context together so teams can see what might be affected before moving forward.

Features

Impact Analysis: Enter a Jira issue key to find related work.

Dependency Graph: Visualise confirmed and inferred relationships between Jira issues.

Confluence Search: Find documentation related to the issue using matching terminology.

Impact Evidence: See why an issue or document was identified as potentially affected.

Analysis History: Save previous analyses and compare changes in affected issues and documents.

Custom Settings: Choose how many Jira issues to scan and whether to include Confluence search.

Rovo Agent: Use ChangeRadar actions through an Atlassian Rovo agent to analyse issues, retrieve comments and add comments.

How it works

Open ChangeRadar from Jira Apps.

Enter an issue key, such as KAN-6.

ChangeRadar retrieves the issue details from Jira.

It searches the same Jira project for related issues.

It checks existing Jira issue links to identify confirmed dependencies.

It compares issue summaries and descriptions using token overlap and Jaccard similarity to identify inferred relationships.

It searches Confluence for pages containing related terminology.

Results are displayed with relationship types, confidence levels and supporting evidence.

Confirmed relationships come from existing Jira issue links.

Inferred relationships are detected through text similarity. They are suggestions, not automatically confirmed dependencies.

Built with

Atlassian Forge

React

Forge UI Kit

JavaScript

Forge Resolver

Jira REST API

Confluence REST API

Forge KVS for persistent history and settings

Atlassian Rovo

Forge modules

The app includes:

Jira global page — ChangeRadar dashboard.

Forge functions — Jira issue analysis and comment operations.

Rovo agent — ChangeRadar Impact Agent.

Rovo actions — Fetch comments, add comments and analyse impact.

Resolver functions — Connect the dashboard to backend operations.

Permissions

The app requests the following Atlassian scopes:

Scope

Purpose

read:jira-work

Read Jira issues and related work.

write:jira-work

Support Jira comment operations.

read:content:confluence

Read Confluence content.

search:confluence

Search for related Confluence pages.

storage:app

Store analysis history and settings.

Installation and access

Jira development site:
https://changeradar-dev.atlassian.net

Open ChangeRadar:
https://changeradar-dev.atlassian.net/jira/apps/b28f4b1c-d78f-48be-8da3-2f300aea66a3/0e6a2218-5478-4109-8185-a08c3a70beab

For installation on another Atlassian site, use the Forge installation link supplied for the app.

How to test

Open the Jira site and launch ChangeRadar from Apps.

Navigate to Impact Analysis.

Enter an existing Jira issue key, for example KAN-6.

Click Analyse Impact.

Review the affected issues, confirmed dependencies and potential risks.

Open Dependency Graph to explore the relationships.

Review related Confluence pages.

Open History to view saved analyses and compare previous results.

Open Settings to change the Jira scan limit or enable/disable Confluence search.

Try the ChangeRadar Impact Agent through Rovo.

The results depend on the Jira issues, issue links, permissions and Confluence content available to the user.

Project links

GitHub: https://github.com/archiep867-sys/ChangeRadar---The-Hidden-Impact-Detector

Jira: https://changeradar-dev.atlassian.net

Built for

Codegeist 2026 — Build with context. Ship with confidence.

ChangeRadar is built to help teams see beyond the immediate change and make better-informed decisions about the work connected to it.
