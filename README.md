# ChangeRadar — The Hidden Impact Detector

Know what a change could break before it breaks.

ChangeRadar is a Jira app that helps teams understand the impact of a change before they ship it. A small update to one issue can affect other tasks, dependencies and documentation. ChangeRadar brings those connections into one place so teams can spot risks earlier and make better decisions.

## What ChangeRadar does

- Impact Analysis: Analyse a Jira issue and identify related work that may be affected.
- Affected Issues: View Jira issues connected to the selected change.
- Dependency Graph: Explore relationships and dependencies between issues.
- Risk Overview: See potential risks identified during analysis.
- Confluence Context: Identify relevant Confluence documentation connected to the work.
- Analysis History: Revisit previous impact assessments.
- Settings: Manage available analysis preferences.
- Jira Dashboard: Access the features through a dedicated ChangeRadar page inside Jira.

## How it works

1. Open ChangeRadar from the Apps section in Jira.
2. Enter a Jira issue key, such as `KAN-6`.
3. Select Analyse Impact.
4. ChangeRadar retrieves relevant Jira and Confluence context.
5. Review the affected issues, dependencies, potential risks and related documentation.
6. Use the results to understand what may need attention before making the change.

## Built with

- Atlassian Forge
- Jira REST API
- Confluence REST API
- Forge KVS for persistent history and settings
- React
- JavaScript
- Atlassian UI Kit
- Atlassian Rovo

## App structure

- Jira global page: ChangeRadar dashboard.
- Forge backend functions: Handle issue analysis and Jira operations.
- Resolver functions: Connect the frontend to backend operations.
- Rovo agent and actions: Support AI-assisted impact analysis and related operations.
- Forge KVS: Stores analysis history and user settings.

## Permissions

ChangeRadar requests these Atlassian permissions:

- `read:jira-work` — Read Jira issues and related work.
- `write:jira-work` — Support Jira comment operations.
- `read:content:confluence` — Read relevant Confluence content for impact analysis.

## Installation

ChangeRadar is built on Atlassian Forge.

Use the installation links below to install the development app:

- Jira installation: https://developer.atlassian.com/console/install/b28f4b1c-d78f-48be-8da3-2f300aea66a3?signature=AYABeF%2FcX4N3%2BYRKMeeSCkqAFEoAAAADAAdhd3Mta21zAEthcm46YXdzOmttcyUzQTA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB337cKxFRax3w2GJflUU3IwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE1QzpZzlu%2BZiawB7wIBEIA7RdzUyP5APddVj7tOv72VwWyB7c12diJPPQ6X8AuL6S7qZBeN3wR1AME40SmyD0eVbm%2FlDkDyGk3SalkAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHVNWBuT7EU2eSCKvT6OVPrAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMOCwMSHsHaBs%2BNFhxAgEQgDuk7I88jrIvCFdGSSzyE6KtEPskQ89G04BFmLqMAMwNi5CD2CnkfDTTp5KO8JqfqYVwkD053CzjHn6JkgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTIzNDM6a2V5LzZjMTIwYmEwLTRjZDUtNDk4NS1iODJlLTQwYTA0OTUyY2M1NwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHVNWBuT7EU2eSCKvT6OVPrAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMOCwMSHsHaBs%2BNFhxAgEQgDuk7I88jrIvCFdGSSzyE6KtEPskQ89G04BFmLqMAMwNi5CD2CnkfDTTp5KO8JqfqYVwkD053CzjHn6JkgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTIzNDM6a2V5LzZjMTIwYmEwLTRjZDUtNDk4NS1iODJlLTQwYTA0OTUyY2M1Nw%3D%3D&product=jira
- Confluence installation: Use the Confluence installation link provided in the project submission.

After installation, open Jira and select ChangeRadar from the Apps menu.

## Run locally

Clone the repository:

    git clone https://github.com/archiep867-sys/ChangeRadar---The-Hidden-Impact-Detector.git

Move into the project:

    cd ChangeRadar---The-Hidden-Impact-Detector

Install dependencies:

    npm install

Log in to Forge:

    forge login

Deploy to your development environment:

    forge deploy

Install the app:

    forge install

Start the development tunnel:

    forge tunnel

## Repository

GitHub: https://github.com/archiep867-sys/ChangeRadar---The-Hidden-Impact-Detector

## Current status

ChangeRadar includes a Jira dashboard with impact analysis, dependency navigation, history and settings. It is designed to make the connections between changes and related work easier to understand.

## What's next

- Improve dependency detection and visualisation.
- Make risk assessments more detailed.
- Expand the explanations behind affected-item results.
- Improve recommendations based on detected impact.
- Extend the use of Atlassian context across connected projects.
